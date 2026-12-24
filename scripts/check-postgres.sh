#!/bin/sh
# Use a private socket directory and an isolated, disposable PostgreSQL cluster.
set -eu
cd "$(dirname "$0")/.."
root=$PWD
app="$PWD/.blood/flags"
test -x "$app"
tmp=$(mktemp -d /tmp/vena-pg.XXXXXX)
cd "$tmp"
dbport=$((33000 + $$ % 10000))
port=$((43000 + $$ % 10000))
host=127.0.0.1
base="http://$host:$port/v1/flags"
pid=
stop() {
    if [ -n "$pid" ]; then
        kill "$pid" 2>/dev/null || :
        wait "$pid" || :
        pid=
    fi
}
ctl() { env -i LC_ALL=C PATH="$PATH" pg_ctl -D "$tmp/data" -w -s "$@"; }
cleanup() {
    stop
    if [ -f data/postmaster.pid ]; then ctl -m fast stop; fi
    cd /
    rm -rf "$tmp"
}
trap cleanup EXIT
trap 'exit 1' INT TERM HUP
sql() {
    env -i LC_ALL=C PATH="$PATH" psql -XAtq -v ON_ERROR_STOP=1 -h "$tmp" -p "$dbport" -U vena -d postgres -c "$1"
}
export VENA_PORT="$port" VENA_READER_KEY=demo-reader VENA_EDITOR_KEY=demo-editor
export VENA_LOG=true VENA_BODY_LIMIT=16384
reject_startup() {
    VENA_DATABASE_URL="$1" "$app" >reject.log 2>&1 &
    pid=$!
    for _ in $(seq 1 100); do
        if ! kill -0 "$pid" 2>/dev/null; then break; fi
        sleep 0.1
    done
    if kill -0 "$pid" 2>/dev/null; then echo 'Expected startup to fail' >&2; exit 1; fi
    if wait "$pid"; then exit 1; fi
    pid=
    if grep -Fq "$1" reject.log || grep -q 'PostgreSQL ready' reject.log; then exit 1; fi
}
start() {
    VENA_DATABASE_URL="$url" "$app" >app.log 2>&1 &
    pid=$!
    for _ in $(seq 1 150); do
        kill -0 "$pid"
        if curl --noproxy '*' -fs --max-time 1 "$base/beta" >/dev/null; then break; fi
        sleep 0.1
    done
    grep -q "applied $1 migrations" app.log
    if grep -Fq "$password" app.log; then exit 1; fi
}
# Each invocation has its own output files, including concurrent writes.
request() (
    method=$1 path=$2 expected=$3 token=$4
    file=$(mktemp "$tmp/request.XXXXXX")
    if [ "$method" = PUT ]; then
        set -- --data "{\"enabled\":$5}"
    else
        set --
    fi
    code=$(curl --noproxy '*' -sS --max-time 5 -X "$method" -H "Authorization: Bearer $token" \
        -H 'Content-Type: application/json' -D "$file.headers" -o "$file" -w '%{http_code}' "$@" "$base/$path")
    if [ "$code" != "$expected" ]; then echo "$method $path returned $code, expected $expected" >&2; exit 1; fi
    grep -iq '^Cache-Control: no-store' "$file.headers"
    if [ "$code" -ge 400 ]; then
        grep -Fq "\"status\":$code" "$file"
        if grep -Eq 'flag_history|test_reject' "$file"; then exit 1; fi
    else
        cat "$file"
    fi
)
off='{"key":"beta","enabled":false}'
on='{"key":"beta","enabled":true}'
state() {
    current=$(request GET beta 200 demo-editor)
    history=$(request GET beta/history 200 demo-reader)
    test "$current" = "$1"
    test "$history" = "$2"
}
if curl --noproxy '*' -s --max-time 1 "$base/beta" >/dev/null; then exit 1; fi
reject_startup invalid-database-url
password=$(od -An -N18 -tx1 /dev/urandom | tr -d ' \n')
printf '%s\n' "$password" >password
env -i LC_ALL=C PATH="$PATH" initdb -D "$tmp/data" -U vena --no-locale -E UTF8 \
    --auth-local=trust --auth-host=scram-sha-256 --pwfile="$tmp/password" >/dev/null
ctl -l "$tmp/server.log" -o "-h $host -k $tmp -p $dbport" start || { cat server.log >&2; exit 1; }
url="postgres://vena:$password@$host:$dbport/postgres?sslmode=disable"

# A failed second statement must leave the entire migration unapplied.
sql 'CREATE TABLE flag_history (id INTEGER)'
reject_startup "$url"
test "$(sql "SELECT to_regclass('flags') IS NULL")" = t
test "$(sql 'SELECT count(*) FROM schema_migrations')" = 0
sql 'DROP TABLE flag_history'
start 2
state "$off" "[$off]"
request GET missing 404 demo-editor
request PUT missing 404 demo-editor true
request GET missing/history 404 demo-editor
request PUT beta 403 demo-reader true
writers=
for i in 1 2 3 4; do
    request PUT beta 200 demo-editor true >"write-$i" &
    writers="$writers $!"
done
for writer in $writers; do wait "$writer"; done
for i in 1 2 3 4; do test "$(cat "write-$i")" = "$on"; done
state "$on" "[$off,$on]"
grep -Fq '"method":"GET","route":"/v1/flags/{key}","status":200,' app.log
if grep -Eq 'demo-editor|demo-reader|/flags/beta|/flags/missing' app.log; then exit 1; fi
stop

start 0
state "$on" "[$off,$on]"
sql 'ALTER TABLE flag_history ADD CONSTRAINT test_reject CHECK (enabled) NOT VALID'
request PUT beta 500 demo-editor false
state "$on" "[$off,$on]"
sql 'ALTER TABLE flag_history DROP CONSTRAINT test_reject'
reply=$(request PUT beta 200 demo-editor false)
test "$reply" = "$off"
state "$off" "[$off,$on,$off]"
stop
test "$(sql 'SELECT count(*) FROM schema_migrations')" = 2
sql "UPDATE schema_migrations SET checksum = 'changed' WHERE version = 1"
reject_startup "$url"
test "$(sql 'SELECT count(*) FROM flag_history')" = 3
sql 'CREATE DATABASE tasks'
export VENA_DATABASE_URL="postgres://vena:$password@$host:$dbport/tasks?sslmode=disable"
sh "$root/scripts/check-resource.sh" "$root" "$tmp" "$port"
tasks_sql() {
    env -i LC_ALL=C PATH="$PATH" psql -XAtq -v ON_ERROR_STOP=1 -h "$tmp" -p "$dbport" -U vena -d tasks -c "$1"
}
test "$(tasks_sql "SELECT to_regclass('tasks') IS NULL")" = t
test "$(tasks_sql 'SELECT count(*) FROM schema_migrations')" = 0
cd "$tmp/tasks"
.blood/server --migrate
tasks_sql "UPDATE schema_migrations SET checksum = 'changed'"
if .blood/server --rollback >reject.log 2>&1; then exit 1; fi
test "$(tasks_sql "SELECT to_regclass('tasks') IS NOT NULL")" = t
echo 'PostgreSQL passed — migrations, persistence, authorization, duplicate writes and rollback'
