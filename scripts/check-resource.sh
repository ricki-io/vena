#!/bin/sh
# Called only by check-postgres.sh inside its disposable cluster.
set -eu
root=$1
tmp=$2
port=$3
cd "$tmp"
"$root/bin/vena" new "$tmp/tasks" --vendor
cd tasks
./bin/vena make resource Task --api
cp app/services/api.blood "$tmp/routes"
if ./bin/vena make resource Task --api 2>/dev/null; then exit 1; fi
cmp app/services/api.blood "$tmp/routes"
reject_marker="$tmp/original-main"
cp app/main.blood "$reject_marker"
sed '/vena:models/d' "$reject_marker" > app/main.blood
if ./bin/vena make resource Note --api 2>/dev/null; then exit 1; fi
test ! -e app/models/note.blood
cmp app/services/api.blood "$tmp/routes"
cp "$reject_marker" app/main.blood
./bin/vena test
./bin/vena build
if ./bin/vena migrate rollback 2>/dev/null; then exit 1; fi
./bin/vena migrate
.blood/server --migrate 2>&1 | grep -q 'Applied 0 migrations'
./bin/vena db seed
.blood/server --seed 2>&1 | grep -q 'Seeded 0 rows'
export VENA_DEBUG=true
base="http://127.0.0.1:$port/v1/tasks"
.blood/server > "$tmp/requests" 2>&1 &
pid=$!
stop() { kill "$pid" 2>/dev/null || :; wait "$pid" || :; }
trap stop EXIT
trap 'exit 1' INT TERM HUP
for _ in $(seq 1 100); do
    kill -0 "$pid"
    if curl --noproxy '*' -fs --max-time 1 "http://127.0.0.1:$port/v1/health" >/dev/null; then break; fi
    sleep 0.1
done
call() {
    verb=$1 target=$2 expected=$3 token=$4
    if [ "$#" -eq 5 ]; then set -- --data "$5"; else set --; fi
    code=$(curl --noproxy '*' -sS --max-time 5 -X "$verb" -H "Authorization: Bearer $token" \
        -H 'Content-Type: application/json' -D "$tmp/headers" -o "$tmp/reply" -w '%{http_code}' "$@" "$base$target")
    if [ "$code" != "$expected" ]; then echo "$verb $target expected $expected got $code" >&2; cat "$tmp/reply"; exit 1; fi
    grep -iq '^X-Request-ID: v-' "$tmp/headers"
}
call GET '' 401 invalid
call GET '' 200 demo-reader
grep -Fq '[{"id":1,"title":"First Task","done":false}]' "$tmp/reply"
call POST '' 403 demo-reader '{'
call POST '' 422 demo-editor '{"title":" "}'
call POST '' 201 demo-editor '{"title":"confidential","done":true}'
grep -Fq '"id":2' "$tmp/reply"
call GET '/2' 200 demo-reader
call GET '?page=2&per_page=1' 200 demo-reader
grep -Fq '[{"id":2,"title":"confidential","done":true}]' "$tmp/reply"
call GET '?done=false' 200 demo-reader
grep -Fq '[{"id":1,"title":"First Task","done":false}]' "$tmp/reply"
call GET '?per_page=101' 400 demo-reader
call PUT '/2' 200 demo-editor '{"title":"Updated","done":false}'
grep -Fq '"title":"Updated"' "$tmp/reply"
call DELETE '/2' 403 demo-reader
call DELETE '/2' 200 demo-editor
call GET '/2' 404 demo-reader
grep -Fq '"status":404' "$tmp/reply"
curl --noproxy '*' -sS --max-time 3 -H 'Accept: text/html' "http://127.0.0.1:$port/missing" | grep -q 'vena routes'
grep -Fq '"route":"/v1/tasks/{id}"' "$tmp/requests"
if grep -Eq 'confidential|demo-editor|demo-reader|per_page=' "$tmp/requests"; then exit 1; fi
stop
trap - EXIT
./bin/vena migrate rollback --yes
echo 'Generated Tasks API passed — auth, CRUD, validation, filters, pagination, diagnostics and rollback'
