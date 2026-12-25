import { readFileSync, existsSync, readdirSync } from "node:fs";
import { join } from "node:path";

const files = readdirSync("dist", { recursive: true }).filter((name) =>
  name.endsWith(".html"),
);
const external = new Set();
const errors = [];
for (const file of files) {
  const html = readFileSync(join("dist", file), "utf8");
  const base = new URL(file, "https://sdk.discerns.app/");
  for (const [, href] of html.matchAll(/(?:href|src|data-page)="([^"]+)"/g)) {
    const url = new URL(href, base);
    if (url.origin !== base.origin) {
      external.add(url.href);
      continue;
    }
    const target = join(
      "dist",
      url.pathname,
      url.pathname.endsWith("/") ? "index.html" : "",
    );
    if (
      !existsSync(target) ||
      (url.hash &&
        !readFileSync(target, "utf8").includes(
          'id="' + url.hash.slice(1) + '"',
        ))
    )
      errors.push(file + " → " + href);
  }
}
if (process.argv.includes("--external")) {
  await Promise.all(
    [...external].map(async (url) => {
      try {
        const response = await fetch(url, {
          signal: AbortSignal.timeout(15000),
        });
        await response.body?.cancel();
        if (!response.ok) errors.push(url + " " + response.status);
      } catch (err) {
        errors.push(url + " " + err.message);
      }
    }),
  );
}
if (errors.length) throw Error(errors.join("\n"));
console.log(
  "Checked " +
    files.length +
    " HTML files" +
    (process.argv.includes("--external")
      ? " and " + external.size + " external destinations"
      : ""),
);
