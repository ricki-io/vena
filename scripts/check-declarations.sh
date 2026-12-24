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
    if blood check >diagnostic 2>&1 || ! grep -Fq "$expected" diagnostic; then
        echo "Expected a compile error containing '$expected'" >&2
        cat diagnostic >&2
        exit 1
    fi
    echo "Rejected as expected — $expected"
}

reject_access() {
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
    reject "$1"
}

reject_fields() {
    cat > demo/main.blood <<END
namespace demo
@derive(vena.Validate)
pub struct Example {
    $2
}
pub fn main() {}
END
    reject "$1"
}

reject_access 'declare @vena.auth or public: true' '@http.get(path: "/")'
reject_access 'public routes cannot require @vena.auth' '@http.get(path: "/", public: true)
    @vena.auth(scope: "read")'
reject_access 'scope must be nonempty' '@http.get(path: "/")
    @vena.auth(scope: " ")'
reject_access 'requires one scope argument' '@http.get(path: "/")
    @vena.auth(role: "read")'
reject_access 'scope must be a string' '@http.get(path: "/")
    @vena.auth(scope: true)'
reject_access 'duplicate_definition: vena.auth' '@http.get(path: "/")
    @vena.auth(scope: "read")
    @vena.auth(scope: "write")'

reject_fields 'invalid string length bounds' '@vena.Validate(min_len: 4, max_len: 2) label: str,'
reject_fields 'invalid string length bounds' '@vena.Validate(required: true, max_len: 0) text: str,'
reject_fields 'min cannot exceed max' '@vena.Validate(min: 5, max: 3) total: u64,'
reject_fields 'min and max require an integer' '@vena.Validate(min: 1) label: str,'
reject_fields 'text rules require str' '@vena.Validate(max_len: 2) count: Option<u16>,'
reject_fields 'required needs str or Option' '@vena.Validate(required: true) enabled: bool,'
reject_fields 'validation field names must be nonempty and unique' '@vena.Validate(name: "label", min: 1) count: i64,
    @vena.Validate(required: true) label: str,'
reject_fields 'literal_out_of_range' '@vena.Validate(max: 256) total: u8,'
