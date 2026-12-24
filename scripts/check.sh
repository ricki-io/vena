#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
blood pkg fetch
blood check
blood test
(cd cli && blood test)
blood build demo.main -o .blood/flags
sh scripts/check-declarations.sh
