#!/bin/sh
set -eu
temp=$(mktemp -d)
trap 'rm -rf "$temp"' EXIT
npm pack --silent --pack-destination "$temp"
cp examples/checkout.ts "$temp/"
tsc="$PWD/node_modules/typescript/bin/tsc"
for spec in test/*.test.ts; do
  sed 's|"../src/index.ts"|"nepal-payments-sdk"|' "$spec" > "$temp/$(basename "$spec")"
done
cd "$temp"
echo '{"private":true,"type":"module"}' > package.json
npm install --ignore-scripts --offline --no-audit --no-fund ./nepal-payments-sdk-*.tgz
node "$tsc" --strict --target es2022 --module nodenext checkout.ts
result=$(node checkout.js)
echo "$result"
test "$result" = "esewa post 125.50"
node --test ./*.test.ts
