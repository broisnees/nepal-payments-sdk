// Writes every documented server file to a folder for type checking:
//   node test-examples.mjs <dir>
import { cpSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { files } from "./provider-page.mjs";
import { providers } from "./providers.mjs";

const out = process.argv[2];
if (!out) throw Error("Usage: node test-examples.mjs <dir>");
for (const id of Object.keys(providers)) {
  const dir = join(out, id);
  mkdirSync(dir, { recursive: true });
  cpSync(new URL("examples/store.ts", import.meta.url), join(dir, "store.ts"));
  for (const [name, source] of Object.entries(files(id)))
    writeFileSync(join(dir, name), source + "\n");
}
