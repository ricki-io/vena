#!/bin/sh
# Install from a Vena source checkout or an extracted platform release.
set -eu
cd "$(dirname "$0")"
prefix=${PREFIX:-"$HOME/.local"}
case "$prefix" in /*) ;; *) echo 'Use an absolute PREFIX' >&2; exit 1 ;; esac
dest="$prefix/lib/vena/0.1.0"
link="$prefix/bin/vena"
if [ -e "$dest" ] || [ -e "$link" ] || [ -L "$link" ]; then
    echo "Vena already exists in $prefix. Choose another PREFIX to keep both installations." >&2
    exit 1
fi
mkdir -p "$prefix/bin" "$prefix/lib/vena"
stage=$(mktemp -d "$prefix/lib/vena/.stage.XXXXXX")
trap 'rm -rf "$stage"' EXIT
trap 'exit 1' INT TERM HUP
mkdir -p "$stage/cli/.blood" "$stage/bin" "$stage/vena"
cp -R cli/src cli/workspace.blood cli/templates "$stage/cli/"
cp -R templates web "$stage/"
cp bin/vena "$stage/bin/"
cp vena/*.blood "$stage/vena/"
if [ -x ./prebuilt/vena ]; then
    cp ./prebuilt/vena "$stage/cli/.blood/vena"
else
    (cd "$stage/cli" && "${BLOOD_BIN:-blood}" build tool.main --release -o .blood/vena)
fi
"$stage/cli/.blood/vena" --version
mv "$stage" "$dest"
ln -s "$dest/cli/.blood/vena" "$link"
echo "Installed $link. Add $prefix/bin and Blood 0.0.22 to PATH."
