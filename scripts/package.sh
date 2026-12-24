#!/bin/sh
# Build the native CLI for the current host and exercise the installable archive.
set -eu
cd "$(dirname "$0")/.."
case "$(uname -s)-$(uname -m)" in
    Darwin-arm64) platform=macos-arm64 ;;
    Linux-x86_64) platform=linux-x86_64 ;;
    Linux-aarch64) platform=linux-arm64 ;;
    *) echo 'Unsupported release host' >&2; exit 1 ;;
esac
name=vena-0.1.0-$platform
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
trap 'exit 1' INT TERM HUP
mkdir -p dist "$tmp/$name/prebuilt"
out="$PWD/dist/$name.tar.gz"
git archive HEAD -- bin cli templates vena web install.sh README.md docs > "$tmp/source.tar"
cd "$tmp/$name"
tar -xf "$tmp/source.tar"
(cd cli && blood build tool.main --release -o ../prebuilt/vena)
# Package only the tracked tree and compiled executable.
mv cli/.blood "$tmp/build-cache" 2>/dev/null || test ! -e cli/.blood
cd "$tmp"
COPYFILE_DISABLE=1 tar -czf "$out" "$name"
PREFIX="$tmp/test" sh "$name/install.sh"
"$tmp/test/bin/vena" new "$tmp/smoke"
cd smoke
./bin/vena make route Hello --public
./bin/vena make resource Task --api
./bin/vena test
./bin/vena routes > "$tmp/routes"
grep -q 'GET /v1/hello' "$tmp/routes"
grep -q 'DELETE /v1/tasks/{id}' "$tmp/routes"
echo "Verified $out"
