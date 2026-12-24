#!/usr/bin/env bash
set -euo pipefail
: "${SUPABASE_DB_URL:?Missing SUPABASE_DB_URL}"
: "${SUPABASE_URL:?Missing SUPABASE_URL}"
ref="${SUPABASE_URL#https://}"
ref="${ref%%.*}"
if [[ "$SUPABASE_DB_URL" != "postgresql://postgres.$ref:"*"@"*".pooler.supabase.com:5432/postgres"* ]]; then
  echo 'Expected a Session pooler URI for this same project on port 5432.'
  exit 1
fi
export PGCONNECT_TIMEOUT=25 PGSSLMODE=require
# One transaction, serialized with an advisory lock. Fail on changed migration history.
{
  echo 'select pg_advisory_xact_lock(758213704);'
  echo 'create schema if not exists pantry_private;'
  echo 'revoke all on schema pantry_private from public, anon, authenticated;'
  echo 'create table if not exists pantry_private.migrations (filename text primary key, digest text not null, installed timestamptz default now());'
  echo 'revoke all on pantry_private.migrations from public, anon, authenticated;'
  for path in supabase/migrations/*.sql; do
    name=$(basename "$path")
    [[ "$name" =~ ^[0-9]{12,14}_[a-z0-9_]+\.sql$ ]] || exit 1
    hash=$(sha256sum "$path" | cut -d ' ' -f1)
    echo "do \$\$ begin if exists(select 1 from pantry_private.migrations where filename='$name' and digest<>'$hash') then raise exception 'Migration modified: $name'; end if; end \$\$;"
    echo "select not exists(select 1 from pantry_private.migrations where filename='$name') as apply_now \gset"
    echo '\if :apply_now'
    echo "\echo Installing $name"
    cat "$path"
    echo
    echo "insert into pantry_private.migrations(filename,digest) values ('$name','$hash');"
    echo '\endif'
  done
} | psql -X -v ON_ERROR_STOP=1 --single-transaction --dbname="$SUPABASE_DB_URL" -f -
