import test from "node:test";
import assert from "node:assert/strict";
import {
  createHash,
  createHmac,
  generateKeyPairSync,
  verify,
} from "node:crypto";
import { createPayments } from "../src/index.ts";

const order = {
  attemptId: "T1",
  amountPaisa: 1000,
  returnUrl: "https://shop.example/return",
};
const { privateKey, publicKey } = generateKeyPairSync("rsa", {
  modulusLength: 2048,
});
function fixture(...responses: unknown[]) {
  const requests: Request[] = [];
  const client = createPayments({
    mode: "sandbox",
    allowedReturnOrigins: ["https://shop.example"],
    esewa: true,
    connectips: {
      merchantId: 9,
      appId: "A",
      appName: "Shop",
      password: "secret",
      privateKeyPem: privateKey
        .export({ format: "pem", type: "pkcs8" })
        .toString(),
    },
    khalti: { secretKey: "K", websiteUrl: "https://shop.example" },
    npx: {
      merchantId: "9",
      merchantName: "Shop",
      username: "name",
      password: "abc",
      secretKey: "key",
    },
    hamropay: {
      merchantId: "M",
      clientId: "C",
      apiKey: "K",
      clientSecret: "abcdefg",
    },
    cybersource: { profileId: "P", accessKey: "A", secretKey: "S" },
    getpay: {
      papInfo: "P",
      oprKey: "K",
      businessName: "Shop",
      websiteDomain: "https://shop.example",
      imageUrl: "https://shop.example/logo",
    },
    fetch: async (url, options) => {
      requests.push(new Request(url, options));
      return Response.json(responses.shift());
    },
  });
  return { ...client, requests };
}
test("connectIPS signs Nepal date and paisa, checks merchant and reference", async () => {
  const result = {
    merchantId: 9,
    appId: "A",
    referenceId: "T1",
    txnAmt: "1000",
    status: "SUCCESS",
  };
  const c = fixture(result, { ...result, merchantId: 8 });
  const { receipt, action } = await c.checkout({
    ...order,
    provider: "connectips",
  });
  const { TOKEN, ...fields } = action.fields;
  assert.match(fields.TXNDATE, /^\d\d-\d\d-\d{4}$/);
  assert.equal(fields.TXNAMT, "1000");
  const text =
    Object.entries(fields)
      .map(([k, v]) => k + "=" + v)
      .join(",") + ",TOKEN=TOKEN";
  assert.ok(
    verify(
      "sha256",
      Buffer.from(text),
      publicKey,
      Buffer.from(TOKEN, "base64"),
    ),
  );
  assert.equal((await c.verify(receipt)).status, "paid");
  await assert.rejects(c.verify(receipt), { code: "mismatch" });
});
test("Hamro Pay matches signing vector and checks rupee amount", async () => {
  const result = { merchantTxnId: "T1", status: "COMPLETED", amount: 10 };
  const c = fixture({ merchantId: "M", sessionId: "s" }, result, {
    ...result,
    amount: 1000,
  });
  const { receipt } = await c.checkout({ ...order, provider: "hamropay" });
  assert.equal(
    c.requests[0].headers.get("Signature"),
    "7MhTBtP9MzyiNUg7P/ljNqxHxrUPQSAHhNpAD9bPlacsF2lMj8GAka1pVKD7MSMnNdBLqCwz9SoY4l+2RHdpxA==",
  );
  assert.equal((await c.verify(receipt)).status, "paid");
  await assert.rejects(c.verify(receipt), { code: "mismatch" });
});
test("NPX binds multipart checkout and payment currency to the stored process", async () => {
  const data = {
    ProcessId: "p",
    MerchantTxnId: "T1",
    Amount: "10",
    PaymentCurrency: "NPR",
    Status: "Success",
    GatewayReferenceNo: "G",
  };
  const c = fixture(
    { code: "0", data: { ProcessId: "p" } },
    { code: "0", data },
    { code: "0", data: { ...data, ProcessId: "q" } },
    { code: "0", data: { ...data, PaymentCurrency: "USD" } },
  );
  const { action, receipt } = await c.checkout({ ...order, provider: "npx" });
  assert.equal(action.enctype, "multipart/form-data");
  assert.equal(
    (await c.requests[0].json()).Signature,
    createHmac("sha512", "key").update("10.009ShopT1").digest("hex"),
  );
  assert.equal((await c.verify(receipt)).status, "paid");
  for (let i = 0; i < 2; i++)
    await assert.rejects(c.verify(receipt), { code: "mismatch" });
});
test("CyberSource requires signed sale, amount and transaction fields", async () => {
  const c = fixture();
  const { receipt } = await c.checkout({
    ...order,
    provider: "cybersource",
    billing: {
      firstName: "A",
      lastName: "B",
      email: "a@example.com",
      city: "Patan",
      address: "Street",
    },
  });
  function sign(data: Record<string, string>) {
    data.signed_field_names = Object.keys({
      ...data,
      signed_field_names: "",
    }).join(",");
    const text = Object.entries(data)
      .map(([k, v]) => k + "=" + v)
      .join(",");
    return {
      ...data,
      signature: createHmac("sha256", "S").update(text).digest("base64"),
    };
  }
  const fields = {
    req_reference_number: "T1",
    req_transaction_uuid: "T1",
    req_profile_id: "P",
    req_currency: "NPR",
    req_amount: "10",
    req_transaction_type: "sale",
    transaction_id: "t",
    auth_amount: "10",
  };
  const valid = sign({ ...fields, decision: "ACCEPT" });
  assert.equal((await c.verify(receipt, valid)).status, "paid");
  for (const response of [
    { ...valid, auth_amount: "11" },
    { ...sign(fields), decision: "ACCEPT" },
    sign({ ...fields, req_reference_number: "other", decision: "ACCEPT" }),
  ])
    await assert.rejects(c.verify(receipt, response), { code: "mismatch" });
});
test("GetPay public token cannot establish merchant ownership", async () => {
  const c = fixture({
    status: 0,
    data: { status: "SUCCESS", currency: "NPR", clientId: "T1", amount: 10 },
  });
  const { receipt, action } = await c.checkout({
    ...order,
    provider: "getpay",
  });
  assert.equal(action.options.price, 10);
  await assert.rejects(c.verify(receipt, { token: "invalid" }));
  assert.equal(c.requests.length, 0);
  const token = Buffer.from(
    JSON.stringify({
      id: "abc",
      oprSecret: createHash("sha256").update("Kabc").digest("base64"),
    }),
  ).toString("base64");
  assert.equal((await c.verify(receipt, { token })).status, "review");
});
test("callback restrictions apply before any outbound requests", async () => {
  const c = fixture();
  for (const url of [
    "https://shop.example.other/",
    "https://user@shop.example/",
    "https://shop.example/#fragment",
    "http://shop.example/",
  ]) {
    await assert.rejects(
      c.checkout({ ...order, provider: "khalti", returnUrl: url }),
    );
    await assert.rejects(
      c.checkout({ ...order, provider: "esewa", failureUrl: url }),
    );
  }
  assert.equal(c.requests.length, 0);
});
test("reject duplicate Khalti identifiers, unapproved hosts and oversized responses", async () => {
  for (const payment_url of [
    "https://test-pay.khalti.com/?pidx=x&pidx=y",
    "https://other.khalti.com/?pidx=x",
    "https://test-pay.khalti.com/?pidx=x",
  ]) {
    const c = fixture({
      payment_url,
      pidx: "x",
      extra:
        payment_url === "https://test-pay.khalti.com/?pidx=x" &&
        "x".repeat(1048577),
    });
    await assert.rejects(c.checkout({ ...order, provider: "khalti" }), {
      code: "gateway",
    });
  }
});
