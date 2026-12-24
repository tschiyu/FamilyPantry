-- App data is available only through the authenticated RPC. Keep this schema private.
create schema if not exists pantry_private;
revoke all on schema pantry_private from public, anon, authenticated;
create table pantry_private.homes (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 1 and 32),
  owner_id uuid not null references auth.users(id) on delete restrict,
  invite uuid unique, expires timestamptz,
  rev bigint not null default 1,
  doc jsonb not null default '{"schema":1,"items":[],"shopping":[],"log":[],"days":3}',
  edited timestamptz not null default now()
);
create table pantry_private.members (
  uid uuid primary key references auth.users(id) on delete cascade,
  home uuid not null references pantry_private.homes(id) on delete cascade,
  nickname text not null check (char_length(nickname) between 1 and 24)
);
create index members_home on pantry_private.members(home);
create table pantry_private.copies (
  id uuid primary key default gen_random_uuid(),
  home uuid not null references pantry_private.homes(id) on delete cascade,
  created timestamptz not null default clock_timestamp(),
  manual boolean not null,
  doc jsonb not null
);
create index copies_home on pantry_private.copies(home,manual,created desc);
alter table pantry_private.homes enable row level security;
alter table pantry_private.members enable row level security;
alter table pantry_private.copies enable row level security;
revoke all on all tables in schema pantry_private from public, anon, authenticated;

create or replace function public.pantry(action text, payload jsonb default '{}')
returns jsonb language plpgsql security definer set search_path = '' as $fn$
declare
  u uuid := auth.uid();
  f uuid;
  h pantry_private.homes%rowtype;
  nextdoc jsonb;
  nick text := btrim(payload->>'nick');
  manual_copy boolean := action='backup';
  owner boolean;
begin
  if u is null then raise exception 'login_required'; end if;
  select home into f from pantry_private.members where uid=u;
  if action in ('create','join') then
    if f is not null then raise exception 'already_joined'; end if;
    if action='create' then
      insert into pantry_private.homes(title,owner_id) values (btrim(payload->>'title'),u) returning id into f;
    else
      update pantry_private.homes set invite=null, expires=null, rev=rev+1
        where invite=(payload->>'code')::uuid and expires>now() returning id into f;
      if f is null then raise exception 'invalid_invite'; end if;
    end if;
    insert into pantry_private.members(uid,home,nickname) values (u,f,nick);
  elsif f is null then
    if action='read' then return '{"home":null}'; end if;
    raise exception 'no_family';
  end if;
  select * into h from pantry_private.homes where id=f for update;
  if not exists(select 1 from pantry_private.members where uid=u and home=f) then raise exception 'no_family'; end if;
  owner := h.owner_id=u;
  if action in ('invite','revoke','remove','restore','backup','backups','rename') and not owner then
    raise exception 'owner_only';
  end if;
  if action='read' and h.rev=(payload->>'rev')::bigint and f=(payload->>'home')::uuid then
    return '{"same":true}';
  end if;
  if action in ('save','restore','backup','remove','rename','invite','revoke','leave') and
    (h.rev is distinct from (payload->>'rev')::bigint or f is distinct from (payload->>'home')::uuid) then
    raise exception 'stale_revision';
  end if;
  if action in ('save','restore','backup') then
    if action='save' then
      nextdoc := payload->'doc';
      if (nextdoc->>'schema'='1' and jsonb_typeof(nextdoc->'items')='array'
        and jsonb_typeof(nextdoc->'shopping')='array' and jsonb_typeof(nextdoc->'log')='array'
        and (nextdoc->>'days')::integer between 0 and 90 and octet_length(nextdoc::text)<=1000000) is not true then
        raise exception 'invalid_data';
      end if;
    elsif action='restore' then
      select doc into nextdoc from pantry_private.copies where home=f and id=(payload->>'id')::uuid;
      if not found then raise exception 'missing_copy'; end if;
    end if;
    insert into pantry_private.copies(home,manual,doc) values(f,manual_copy,h.doc);
    delete from pantry_private.copies where id in (
      select id from pantry_private.copies where home=f and manual=manual_copy
      order by created desc offset (case when manual_copy then 5 else 20 end));
    if not manual_copy then
      update pantry_private.homes set doc=nextdoc, rev=rev+1, edited=now() where id=f;
    end if;
  elsif action='backups' then
    return jsonb_build_object('copies',coalesce((select jsonb_agg(jsonb_build_object(
      'id',id,'created',created,'manual',manual,'count',jsonb_array_length(doc->'items')) order by created desc)
      from pantry_private.copies where home=f),'[]'::jsonb));
  elsif action='invite' then
    update pantry_private.homes set invite=gen_random_uuid(),expires=now()+interval '24 hours',rev=rev+1 where id=f;
  elsif action='revoke' then
    update pantry_private.homes set invite=null,expires=null,rev=rev+1 where id=f;
  elsif action='rename' then
    update pantry_private.homes set title=btrim(payload->>'title'),rev=rev+1 where id=f;
  elsif action in ('remove','leave') then
    delete from pantry_private.members where home=f and uid<>h.owner_id and
      uid=case when action='leave' then u else (payload->>'uid')::uuid end;
    if not found then raise exception 'cannot_remove'; end if;
    update pantry_private.homes set invite=null,expires=null,rev=rev+1 where id=f;
    if action='leave' then return '{"home":null}'; end if;
  elsif action not in ('read','create','join') then raise exception 'unknown_action';
  end if;
  select * into h from pantry_private.homes where id=f;
  return jsonb_build_object('home',f,'title',h.title,'rev',h.rev,'doc',h.doc,'owner',owner,
    'invite',case when owner and h.expires>now() then h.invite end,'expires',case when owner then h.expires end,
    'edited',h.edited,'members',(select jsonb_agg(jsonb_build_object('uid',uid,'nick',nickname,'owner',uid=h.owner_id)
     order by (uid=h.owner_id) desc,nickname) from pantry_private.members where home=f));
end
$fn$;
revoke all on function public.pantry(text,jsonb) from public,anon,authenticated;
grant execute on function public.pantry(text,jsonb) to authenticated;
notify pgrst, 'reload schema';
