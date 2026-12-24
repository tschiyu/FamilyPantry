const test = require('node:test'),
  assert = require('node:assert/strict'),
  fs = require('node:fs');
const { PGlite } = require('@electric-sql/pglite');
test('RPC isolation / invitation / revision / backups / removal', async (t) => {
  const db = new PGlite();
  t.after(() => db.close());
  const ids = Array.from({ length: 3 }, () => crypto.randomUUID());
  await db.exec(`create role anon; create role authenticated; create schema auth;
 create table auth.users(id uuid primary key);
 create function auth.uid() returns uuid language sql as $$select current_setting('test.uid')::uuid$$;
 insert into auth.users values ${ids.map((i) => "('" + i + "')").join(',')};`);
  for (const file of fs.readdirSync('supabase/migrations').sort())
    await db.exec(fs.readFileSync('supabase/migrations/' + file, 'utf8'));
  const as = (i) => db.exec("set role authenticated; set test.uid='" + ids[i] + "'");
  const call = async (a, p = {}) =>
    (await db.query('select public.pantry($1,$2::jsonb) as r', [a, JSON.stringify(p)])).rows[0].r;
  await db.exec('set role anon');
  await assert.rejects(call('read'), /permission denied/);
  await as(0);
  await assert.rejects(db.exec('select * from pantry_private.homes'), /permission denied/);
  let h = await call('create', { title: '家', nick: 'A' });
  assert(h.owner);
  h = await call('invite', h);
  let code = h.invite;
  await as(1);
  let m = await call('join', { nick: 'B', code });
  assert(!m.owner && !m.invite);
  assert.equal(m.members.length, 2);
  await assert.rejects(call('backups'), /owner_only/);
  await as(2);
  await assert.rejects(call('join', { nick: 'C', code }), /invalid_invite/);
  let other = await call('create', { title: 'other', nick: 'C' });
  await assert.rejects(call('save', m), /stale_revision/);
  await as(1);
  m.doc.days = 10;
  let changed = await call('save', m);
  await as(0);
  await assert.rejects(call('save', m), /stale_revision/);
  assert((await call('read', changed)).same);
  let old = (await call('backups')).copies[0];
  h = await call('backup', changed);
  await as(2);
  await assert.rejects(call('restore', { ...other, id: old.id }), /missing_copy/);
  await as(0);
  h = await call('restore', { ...h, id: old.id });
  assert.equal(h.doc.days, 3);
  for (let i = 0; i < 23; i++) h = await call('save', h);
  assert.equal((await call('backups')).copies.length, 21);
  h = await call('remove', { ...h, uid: ids[1] });
  await as(1);
  assert.equal((await call('read')).home, null);
  await assert.rejects(call('save', h), /no_family/);
});
