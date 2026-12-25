import { execFileSync } from "node:child_process";
import { readFileSync, rmSync, writeFileSync } from "node:fs";
import { build } from "rolldown";

rmSync("dist", { recursive: true, force: true });
await build({
  input: "src/index.ts",
  platform: "node",
  output: { file: "dist/index.js", format: "esm", minify: true },
});

execFileSync(
  process.execPath,
  [
    "node_modules/typescript/bin/tsc",
    "-p",
    "tsconfig.build.json",
    "--emitDeclarationOnly",
  ],
  { stdio: "inherit" },
);

for (const name of ["index", "shared", "types"]) {
  const file = "dist/" + name + ".d.ts";
  const declaration = readFileSync(file, "utf8").replace(/\.ts"/g, '.js"');
  writeFileSync(file, declaration);
}
