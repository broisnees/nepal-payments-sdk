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
echo 'import { createPayments, type Receipt } from "nepal-payments-sdk"; export const make = createPayments; export type R = Receipt;' > legacy.ts
node "$tsc" --strict --noEmit --target es2022 --module commonjs --moduleResolution node10 legacy.ts
result=$(node checkout.js)
echo "$result"
test "$result" = "esewa post 125.50"
node --input-type=commonjs -e 'if (typeof require("nepal-payments-sdk").createPayments !== "function") process.exit(1)'
node --test ./*.test.ts
