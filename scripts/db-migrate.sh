#!/usr/bin/env bash
# Apply pending SQL migrations in supabase/migrations/ to $DATABASE_URL.
# Each file runs once, inside a transaction, and is recorded in public._migrations.
set -euo pipefail
cd "$(dirname "$0")/.."

if [ -z "${DATABASE_URL:-}" ] && [ -f .env.local ]; then
  set -a; . ./.env.local; set +a
fi
: "${DATABASE_URL:?DATABASE_URL is not set (add it to .env.local)}"

PSQL=(psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -q -X)

"${PSQL[@]}" -c "create table if not exists public._migrations (
  name text primary key, applied_at timestamptz not null default now());
  alter table public._migrations enable row level security;" >/dev/null

applied=$("${PSQL[@]}" -tA -c "select name from public._migrations")

for f in supabase/migrations/*.sql; do
  name=$(basename "$f")
  if grep -qxF "$name" <<<"$applied"; then
    echo "  skip  $name"
    continue
  fi
  echo "  apply $name"
  "${PSQL[@]}" -1 -f "$f" -c "insert into public._migrations (name) values ('$name')"
done
echo "done."
