// Runs every gateway with the runtime's own fetch:
//   node test/runtime-check.ts, bun test/runtime-check.ts, deno run -A test/runtime-check.ts
import assert from "node:assert/strict";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { createPayments, PaymentError, type Options } from "../src/index.ts";
import { flows, options } from "./flows.ts";

const replies: { status: number; body?: object }[] = [];
let calls = 0;
const server = createServer((_request, response) => {
  calls++;
  const { status, body } = replies.shift() ?? { status: 599 };
  response.writeHead(status, { Location: "/followed" });
  response.end(body && JSON.stringify(body));
});
await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
const local = "http://127.0.0.1:" + (server.address() as AddressInfo).port;

const payments = createPayments({
  ...(options as Options),
  fetch: (url, init) => fetch(local + new URL(String(url)).pathname, init),
});

for (const { name, input, start, settled, callback } of flows) {
  calls = 0;
  const bodies = start ? [start, ...settled] : settled;
  replies.push(...bodies.map((body) => ({ status: 200, body })));
  const { receipt } = await payments.checkout({
    attemptId: "T100",
    amountPaisa: 1000,
    returnUrl: "https://shop.example/return",
    ...input,
  } as Parameters<typeof payments.checkout>[0]);
  const result = await payments.verify(
    receipt,
    callback as Record<string, string>,
  );
  assert.equal(result.status, "paid", name);
  assert.equal(calls, bodies.length, name);
}

const receipt = {
  mode: "sandbox",
  provider: "esewa",
  attemptId: "T100",
  amountPaisa: 1000,
  productCode: "EPAYTEST",
} as const;
for (const [status, reason] of [
  [302, "Gateway sent a redirect (HTTP 302)"],
  [307, "Gateway sent a redirect (HTTP 307)"],
  [401, "Gateway refused the request (HTTP 401)"],
] as const) {
  calls = 0;
  replies.push({ status, body: {} });
  await assert.rejects(payments.verify(receipt), (error) => {
    assert.ok(error instanceof PaymentError);
    assert.equal((error.cause as Error).message, reason);
    return true;
  });
  assert.equal(calls, 1, "a redirect was followed");
}
server.close();
console.log(`${flows.length} gateway flows passed`);
