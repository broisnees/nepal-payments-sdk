import test, { after } from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { convertV4MiniflareOptions, Miniflare, Response } from "miniflare";
import { rolldown } from "rolldown";
import { flows, options } from "../flows.ts";

const bundle = await rolldown({
  input: fileURLToPath(new URL("worker.ts", import.meta.url)),
  platform: "node",
});
const { output } = await bundle.generate({ format: "esm" });
await bundle.close();

const replies: (() => Response)[] = [];
const requested: string[] = [];
// Only nodejs_compat is set. The first date is the oldest I support.
const runtimes = ["2024-09-23", "2026-12-01"].map((compatibilityDate) => ({
  compatibilityDate,
  worker: new Miniflare(convertV4MiniflareOptions({
    modules: true,
    script: output[0].code,
    compatibilityDate,
    compatibilityFlags: ["nodejs_compat"],
    outboundService(request) {
      requested.push(request.url);
      const reply = replies.shift();
      return reply ? reply() : new Response("unexpected call", { status: 599 });
    },
  })),
}));
after(() => Promise.all(runtimes.map(({ worker }) => worker.dispose())));

for (const { compatibilityDate, worker } of runtimes) {
  const run = async (method: string, ...args: unknown[]): Promise<any> => {
    const response = await worker.dispatchFetch("https://worker.example/", {
      method: "POST",
      body: JSON.stringify({ options, method, args }),
    });
    return response.json();
  };
  const json = (data: object) => () => Response.json(data);

  for (const { name, input, start, settled, callback } of flows)
    test(`Workers ${compatibilityDate}: ${name} checkout and verify`, async () => {
      requested.length = 0;
      replies.length = 0;
      if (start) replies.push(json(start));
      const checkout = await run("checkout", {
        attemptId: "T100",
        amountPaisa: 1000,
        returnUrl: "https://shop.example/return",
        ...input,
      });
      assert.equal(checkout.error, undefined);
      replies.push(...settled.map(json));
      const result = await run("verify", checkout.value.receipt, callback);
      assert.equal(result.error, undefined);
      assert.equal(result.value.status, "paid");
      assert.equal(requested.length, settled.length + (start ? 1 : 0));
    });

  test(`Workers ${compatibilityDate}: a redirect is refused, never followed`, async () => {
    for (const status of [301, 302, 303, 307, 308]) {
      requested.length = 0;
      replies.length = 0;
      const paid = json(flows[0].settled[0]);
      replies.push(
        () =>
          new Response(null, {
            status,
            headers: { Location: "https://other.example/?token=private" },
          }),
        paid,
      );
      const { error } = await run("verify", {
        mode: "sandbox",
        provider: "esewa",
        attemptId: "T100",
        amountPaisa: 1000,
        productCode: "EPAYTEST",
      });
      assert.equal(error.code, "gateway");
      assert.equal(error.cause, `Error: Gateway sent a redirect (HTTP ${status})`);
      assert.equal(requested.length, 1);
    }
  });
}
