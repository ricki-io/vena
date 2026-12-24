#!/bin/sh
# Exercise the real compiler, a checkout pin, a portable snapshot and the watcher.
set -eu
cd "$(dirname "$0")/.."
tmp=$(mktemp -d "/tmp/vena cli.XXXXXX")
pid=
stop() {
    if [ -n "$pid" ]; then
        kill -TERM "$pid" 2>/dev/null || :
        wait "$pid" || :
        pid=
    fi
}
cleanup() {
    stop
    if [ -f "$tmp/dev.log" ]; then tail -30 "$tmp/dev.log" >&2; fi
    rm -rf "$tmp"
}
trap cleanup EXIT
trap 'exit 1' INT TERM HUP
reject() {
    if "$@" >"$tmp/error" 2>&1; then echo "Unexpected success: $*" >&2; exit 1; fi
    test -s "$tmp/error"
}
unset VENA_LOG VENA_PORT VENA_BODY_LIMIT
project="$tmp/books-api"
cli="$project/bin/vena"
./bin/vena new "$project"
if [ -e .git ]; then
    grep -Fq "$(git rev-parse HEAD)" "$project/package.lock"
    test ! -e "$project/vena"
fi
./bin/vena new "$tmp/portable" --vendor
test -f "$tmp/portable/vena/config.blood"
(cd "$tmp/portable" && ./bin/vena check)
reject ./bin/vena new "$project"
reject ./bin/vena new "$tmp/bad name"
reject ./bin/vena new "$tmp/invalid" --git https://example.invalid/vena.git main
test ! -e "$tmp/bad name"
test ! -e "$tmp/invalid"
cd "$project/app"
reject "$cli" dev --port 65536
"$cli" make model Book
"$cli" make controller Book
"$cli" make middleware Audit
"$cli" make migration CreateBooks
grep -q 'pub fn BookController.index' controllers/book.blood
grep -q 'pub layer Audit' middleware/audit.blood
grep -q 'migration_create_books' migrations/create_books.blood
cp models/book.blood "$tmp/book"
reject "$cli" make model Book
cmp "$tmp/book" models/book.blood
reject "$cli" make controller ../Escape
"$cli" check
"$cli" test
"$cli" build
cd "$project"
"$cli" routes > "$tmp/routes"
printf 'public GET /v1/health -> health (200)\n' | cmp - "$tmp/routes"
.blood/server --routes | cmp - "$tmp/routes"
"$cli" openapi > "$tmp/spec"
.blood/server --openapi | cmp - "$tmp/spec"
grep -Fq '"openapi":"3.1.0"' "$tmp/spec"
grep -Fq '"/v1/health":{"get":{' "$tmp/spec"
grep -Fq '"operationId":"health"' "$tmp/spec"
grep -Fq '"required":["service","status"]' "$tmp/spec"
if grep -q securitySchemes "$tmp/spec"; then exit 1; fi

port=$((21000 + $$ % 10000))
base="http://127.0.0.1:$port"
get() { curl --noproxy '*' -fs --max-time 2 "$base$1" -o "$tmp/reply"; }
health() {
    get /v1/health && grep -Fq "{\"service\":\"books-api\",\"status\":\"$1\"}" "$tmp/reply"
}
until_ready() {
    tries=0
    until "$@"; do
        kill -0 "$pid"
        tries=$((tries+1))
        if [ "$tries" -gt 900 ]; then echo "Timeout: $*" >&2; exit 1; fi
        sleep 0.2
    done
}
if get /v1/health; then echo "Port $port already occupied" >&2; exit 1; fi
printf 'VENA_PORT=private-value\nVENA_LOG=true\n' > .env
reject .blood/server
grep -q VENA_PORT "$tmp/error"
if grep -q private-value "$tmp/error"; then exit 1; fi
VENA_PORT=invalid "$cli" dev --port "$port" > "$tmp/dev.log" 2>&1 &
pid=$!
until_ready health ok
for path in / /docs /docs.js /styles.css /openapi.json; do
    get "$path"
    test -s "$tmp/reply"
done
cmp "$tmp/reply" "$tmp/spec"
get '/v1/health?token=hidden-value'
until_ready grep -q '"method":"GET","route":"/v1/health","status":200,' "$tmp/dev.log"
if grep -q hidden-value "$tmp/dev.log"; then exit 1; fi
src=app/controllers/health.blood
cp "$src" "$tmp/original"
printf '\nfn unfinished(\n' >> "$src"
until_ready grep -q 'keeping the running server' "$tmp/dev.log"
health ok
sed 's/status: "ok"/status: "ready"/' "$tmp/original" > "$src"
until_ready health ready
stop
if get /v1/health; then exit 1; fi
for dir in .blood/dev-*; do test ! -e "$dir"; done
mv "$tmp/dev.log" "$tmp/passed"
echo 'Vena CLI passed — creation, generators, build, routes, OpenAPI, settings, logging, recovery and shutdown'
