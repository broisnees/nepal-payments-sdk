import test from "node:test";
import assert from "node:assert/strict";
import { createPayments, PaymentError } from "../src/index.ts";

const order = {
  attemptId: "A-1",
  amountPaisa: 12550,
  returnUrl: "https://tea.example/return/A-1",
};
const khalti = { secretKey: "demo", websiteUrl: "https://tea.example" };
const esewaReceipt = {
  mode: "sandbox",
  provider: "esewa",
  attemptId: "A-1",
  amountPaisa: 12550,
  productCode: "EPAYTEST",
} as const;
const khaltiReceipt = {
  mode: "sandbox",
  provider: "khalti",
  attemptId: "A-1",
  amountPaisa: 12550,
  pidx: "K1",
} as const;
const complete = {
  status: "COMPLETE",
  product_code: "EPAYTEST",
  transaction_uuid: "A-1",
  total_amount: "125.50",
  ref_id: "E1",
};
const completed = {
  pidx: "K1",
  status: "Completed",
  transaction_id: "T1",
  total_amount: 12550,
  refunded: false,
};

function shop(data: object, status = 200) {
  const calls: Request[] = [];
  const client = createPayments({
    mode: "sandbox",
    esewa: true,
    khalti,
    fetch: async (url, options) => {
      calls.push(new Request(url, options));
      return Response.json(data, { status });
    },
  });
  return { ...client, calls };
}

test("eSewa signs the exact posted total locally", async () => {
  const app = shop({});
  const { action, receipt } = await app.checkout({
    ...order,
    provider: "esewa",
  });
  assert.equal(app.calls.length, 0);
  assert.deepEqual(receipt, esewaReceipt);
  assert.equal(
    action.fields.signature,
    "Gs46H4QAN1EGpWccOLTDQpsc81RFD+Mo4vPG7BHaDaQ=",
  );
  assert.equal(action.fields.total_amount, "125.50");
  assert.equal(new URL(action.url).hostname, "rc-epay.esewa.com.np");
});

test("eSewa status uses the stored attempt and no Khalti authorization", async () => {
  const app = shop(complete);
  assert.deepEqual(await app.verify(esewaReceipt), {
    status: "paid",
    transactionId: "E1",
  });
  assert.equal(app.calls[0].headers.has("Authorization"), false);
  assert.equal(
    new URL(app.calls[0].url).searchParams.get("transaction_uuid"),
    "A-1",
  );
});

test("Khalti submits paisa and keeps the reference for lookup", async () => {
  const app = shop({
    pidx: "K1",
    payment_url: "https://test-pay.khalti.com/?pidx=K1",
  });
  const { receipt, action } = await app.checkout({
    ...order,
    provider: "khalti",
    description: "Tea",
  });
  assert.deepEqual(receipt, khaltiReceipt);
  assert.equal(action.type, "redirect");
  const req = app.calls[0];
  assert.equal(req.url, "https://dev.khalti.com/api/v2/epayment/initiate/");
  assert.equal(req.headers.get("Authorization"), "Key demo");
  assert.equal((await req.json()).amount, 12550);
  const lookup = shop(completed);
  assert.deepEqual(await lookup.verify(receipt), {
    status: "paid",
    transactionId: "T1",
  });
  assert.deepEqual(await lookup.calls[0].json(), { pidx: "K1" });
});

test("a successful status cannot override conflicting payment evidence", async () => {
  for (const change of [
    { transaction_uuid: "other" },
    { product_code: "other" },
    { total_amount: "125.51" },
    { ref_id: null },
  ]) {
    await assert.rejects(
      shop({ ...complete, ...change }).verify(esewaReceipt),
      { code: "mismatch" },
    );
  }
  for (const change of [
    { pidx: "K2" },
    { total_amount: undefined },
    { total_amount: 125 },
    { refunded: true },
    { transaction_id: null },
  ]) {
    await assert.rejects(
      shop({ ...completed, ...change }).verify(khaltiReceipt),
      { code: "mismatch" },
    );
  }
});

test("non-final and unrecognized responses never become paid", async () => {
  assert.deepEqual(await shop({ status: "NOT_FOUND" }).verify(esewaReceipt), {
    status: "pending",
  });
  // A buyer stuck on Khalti's OTP page has no transaction yet.
  const started = { ...completed, status: "Initiated", transaction_id: null };
  assert.deepEqual(await shop(started).verify(khaltiReceipt), {
    status: "pending",
  });
  assert.deepEqual(
    await shop({ ...completed, status: "Expired" }, 400).verify(khaltiReceipt),
    { status: "expired" },
  );
  assert.deepEqual(
    await shop({ ...completed, status: "Partial" }).verify(khaltiReceipt),
    { status: "review" },
  );
  await assert.rejects(shop(completed, 500).verify(khaltiReceipt), {
    code: "gateway",
  });
});

test("rejects invalid inputs before any request", async () => {
  const app = shop({});
  for (const amountPaisa of [0, 1.5, -1000, NaN, Number.MAX_SAFE_INTEGER + 1]) {
    await assert.rejects(
      app.checkout({ ...order, provider: "esewa", amountPaisa }),
      { code: "input" },
    );
  }
  await assert.rejects(app.verify({ ...khaltiReceipt, mode: "production" }), {
    code: "mismatch",
  });
  assert.equal(app.calls.length, 0);
});

test("an unsafe redirect is rejected without repeating the charge request", async () => {
  const app = shop({
    pidx: "K1",
    payment_url: "https://other.example/?pidx=K1",
  });
  await assert.rejects(
    app.checkout({ ...order, provider: "khalti", description: "Tea" }),
    { code: "gateway" },
  );
  assert.equal(app.calls.length, 1);
});

test("gateway errors keep their cause without quoting the response", async () => {
  async function causeOf(reply: () => Response) {
    const app = createPayments({
      mode: "sandbox",
      khalti,
      fetch: async () => reply(),
    });
    try {
      await app.verify(khaltiReceipt);
    } catch (error) {
      assert.ok(error instanceof PaymentError);
      assert.equal(error.code, "gateway");
      assert.equal(error.message, "Could not confirm the gateway response");
      return error.cause;
    }
    assert.fail("Expected a gateway error");
  }
  const offline = new TypeError("fetch failed");
  assert.equal(
    await causeOf(() => {
      throw offline;
    }),
    offline,
  );
  // Hamro Pay ends error responses this way.
  const cutShort = () =>
    new ReadableStream({
      start(c) {
        c.enqueue(new TextEncoder().encode('{"code": 16}'));
        c.error(new TypeError("terminated"));
      },
    });
  const redirect = { status: 302, headers: { Location: "https://x.example/private" } };
  for (const [reply, message] of [
    [() => new Response("private", redirect), "Gateway sent a redirect (HTTP 302)"],
    [() => new Response(null), "Gateway sent an empty response (HTTP 200)"],
    [() => new Response("private"), "Gateway response is not JSON (HTTP 200)"],
    [() => new Response("<private>", { status: 502 }), "Gateway refused the request (HTTP 502)"],
    [() => new Response(cutShort(), { status: 401 }), "Gateway refused the request (HTTP 401)"],
    [() => Response.json(["private"]), "Gateway response is not a JSON object (HTTP 200)"],
    [() => Response.json({ detail: "private" }, { status: 401 }), "Gateway refused the request (HTTP 401)"],
    [() => new Response("x".repeat(1048577)), "Gateway response exceeds 1 MiB (HTTP 200)"],
  ] as const)
    assert.equal(((await causeOf(reply)) as Error).message, message);
});
