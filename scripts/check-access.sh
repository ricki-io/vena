#!/bin/sh
# Compile invalid API declarations outside the working tree and check the diagnostic.
set -eu
cd "$(dirname "$0")/.."
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
mkdir "$tmp/vena" "$tmp/demo"
cp workspace.blood package.lock "$tmp/"
cp vena/*.blood "$tmp/vena/"
cp demo/package.blood "$tmp/demo/"
cd "$tmp"
blood pkg fetch --offline
reject() {
    expected=$1
    attrs=$2
    cat > demo/main.blood <<END
namespace demo
@derive(http.Api, vena.Access)
pub service Example {
    $attrs
    fn read() -> str
}
pub fn main() {}
END
    if blood check >diagnostic 2>&1 || ! grep -Fq "$expected" diagnostic; then
        echo "Expected a compile error containing '$expected'" >&2
        cat diagnostic >&2
        exit 1
    fi
    echo "Rejected as expected — $expected"
}

reject 'declare @vena.auth or public: true' '@http.get(path: "/")'
reject 'public routes cannot require @vena.auth' '@http.get(path: "/", public: true)
    @vena.auth(scope: "read")'
reject 'scope must be nonempty' '@http.get(path: "/")
    @vena.auth(scope: " ")'
reject 'requires one scope argument' '@http.get(path: "/")
    @vena.auth(role: "read")'
reject 'scope must be a string' '@http.get(path: "/")
    @vena.auth(scope: true)'
reject 'duplicate_definition: vena.auth' '@http.get(path: "/")
    @vena.auth(scope: "read")
    @vena.auth(scope: "write")'
