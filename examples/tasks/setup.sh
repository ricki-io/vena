#!/bin/sh
# Attach the framework from this checkout. Only ignored framework assets are refreshed.
set -eu
cd "$(dirname "$0")"
mkdir -p vena web cli/src cli/templates bin
for file in ../../vena/*.blood; do
    case "$file" in *_tests.blood) continue ;; esac
    cp "$file" vena/
done
cp ../../web/* web/
cp ../../cli/workspace.blood cli/
cp ../../cli/src/*.blood cli/src/
cp ../../cli/templates/*.tpl cli/templates/
cp ../../bin/vena bin/
