import test from "node:test";
import assert from "node:assert/strict";
import { createHmac, generateKeyPairSync, verify } from "node:crypto";
import { createPayments } from "../src/index.ts";

const { privateKey, publicKey } = generateKeyPairSync("rsa", {
  modulusLength: 2048,
});
const nepalpay = {
  merchantId: "M1",
  acquirerId: "00000001",
  merchantName: "Tea Shop",
  merchantCity: "Patan",
  merchantPostalCode: "44700",
  merchantCategoryCode: 5021,
  storeLabel: "Shop1",
  terminalLabel: "T1",
  username: "shop",
  password: "test",
  privateKeyPem: privateKey.export({ type: "pkcs8", format: "pem" }).toString(),
};
const fonepay = {
  merchantCode: "ABC",
  secretKey: "test-key",
  username: "user",
  password: "password",
};
const order = {
  attemptId: "A123",
  amountPaisa: 1050,
  description: "Tea",
  returnUrl: "https://shop.example/return",
};
const sale = {
  tranType: "PMT",
  merchantBillNo: "A123",
  amount: 10.5,
  acquirerId: "00000001",
  debitStatus: "000",
  creditStatus: "000",
  nQrTxnId: "QR1",
};
const qr = {
  responseCode: "000",
  data: { qrString: "sample", validationTraceId: "T1" },
};
const report = (...rows: unknown[]) => ({
  responseCode: "200",
  responseBody: rows,
});
function client(...responses: object[]) {
  const calls: Request[] = [];
  const payments = createPayments({
    mode: "sandbox",
    fonepay,
    nepalpay,
    fetch: async (url, init) => {
      calls.push(new Request(url, init));
      return Response.json(responses.shift());
    },
  });
  return { payments, calls };
}

test("Fonepay prepares a local redirect, then authenticates exactly one lookup", async () => {
  const { payments, calls } = client({
    prn: "A123",
    merchantCode: "ABC",
    paymentStatus: "success",
    requestedAmount: "10.50",
    fonepayTraceId: 42,
  });
  const { receipt, action } = await payments.checkout({
    ...order,
    provider: "fonepay",
  });
  assert.equal(calls.length, 0);
  const url = new URL(action.url);
  assert.equal(url.hostname, "dev-clientapi.fonepay.com");
  const fields = url.searchParams;
  const sign = (data: string) =>
    createHmac("sha512", "test-key").update(data).digest("hex");
  assert.equal(
    fields.get("DV"),
    sign(
      "ABC,P,A123,10.50,NPR," +
        fields.get("DT") +
        ",Tea,N/A,https://shop.example/return",
    ).toUpperCase(),
  );
  assert.deepEqual(await payments.verify(receipt), {
    status: "paid",
    transactionId: "42",
  });
  assert.equal(calls.length, 1);
  const req = calls[0];
  assert.equal(new URL(req.url).hostname, "dev-merchantapi.fonepay.com");
  assert.equal(
    req.headers.get("auth"),
    sign(
      "user,password,POST,application/json,/merchant/merchantDetailsForThirdParty/txnVerification," +
        (await req.text()),
    ),
  );
});

test("Fonepay checks the original requested amount and merchant", async () => {
  const data = {
    prn: "A123",
    merchantCode: "ABC",
    paymentStatus: "success",
    requestedAmount: "10.50",
    fonepayTraceId: 42,
  };
  const { payments } = client(
    { ...data, requestedAmount: "1" },
    { ...data, merchantCode: "OTHER" },
    { ...data, requestedAmount: ["10.50"] },
  );
  const { receipt } = await payments.checkout({
    ...order,
    provider: "fonepay",
  });
  for (let i = 0; i < 3; i++)
    await assert.rejects(payments.verify(receipt), { code: "mismatch" });
});

test("NEPALPAY signs the bill and retrieves the matching credit by saved trace", async () => {
  const { payments, calls } = client(
    qr,
    report({ ...sale, debitStatus: "100" }, sale),
  );
  const { receipt, action } = await payments.checkout({
    ...order,
    provider: "nepalpay",
  });
  assert.equal(calls.length, 1);
  assert.equal(action.text, "sample");
  assert.equal(calls[0].url, "https://devopennpi.connectips.com/qr/generateQR");
  const body = await calls[0].json();
  assert.equal(body.transactionAmount, "10.50");
  assert.equal(body.pointOfInitialization, 12);
  assert.ok(
    verify(
      "sha256",
      Buffer.from("00000001,M1,5021,524,10.50,A123,shop"),
      publicKey,
      Buffer.from(body.token, "base64"),
    ),
  );
  assert.deepEqual(await payments.verify(receipt), {
    status: "paid",
    transactionId: "QR1",
  });
  assert.equal(calls.length, 2);
  assert.equal(
    calls[1].url,
    "https://devopennpi.connectips.com/nQR/v1/merchanttxnreport",
  );
  assert.deepEqual(await calls[1].json(), {
    validationTraceId: "T1",
    merchantId: "M1",
    acquirerId: "00000001",
  });
});

test("NEPALPAY holds duplicate, deferred and unrelated records", async () => {
  const { payments } = client(
    qr,
    report(sale, sale),
    report({ ...sale, creditStatus: "DEFER" }),
    report({ ...sale, merchantBillNo: "B2" }),
    report({ ...sale, amount: 11 }),
    report({ ...sale, amount: ["10.50"] }),
  );
  const { receipt } = await payments.checkout({
    ...order,
    provider: "nepalpay",
  });
  for (let i = 0; i < 2; i++)
    assert.equal((await payments.verify(receipt)).status, "review");
  for (let i = 0; i < 3; i++)
    await assert.rejects(payments.verify(receipt), { code: "mismatch" });
});

const dynamic = {
  provider: "fonepay",
  flow: "dynamic-qr",
  attemptId: "A123",
  amountPaisa: 1050,
  description: "Tea",
} as const;
const created = {
  status: "CREATED",
  statusCode: 201,
  success: true,
  qrMessage: "QR data",
};
const success = {
  prn: "A123",
  merchantCode: "ABC",
  paymentStatus: "success",
  fonepayTraceId: 42,
};

test("Fonepay Dynamic QR signs both requests and confirms the same transaction if status omits amount", async () => {
  const { payments, calls } = client(created, success, {
    ...success,
    requestedAmount: "10.50",
  });
  const { receipt, action } = await payments.checkout(dynamic);
  assert.equal(action.text, "QR data");
  assert.deepEqual(action, { type: "qr", text: "QR data" });
  assert.equal(receipt.flow, "dynamic-qr");
  assert.deepEqual(await payments.verify(receipt), {
    status: "paid",
    transactionId: "42",
  });
  const sign = (s: string) =>
    createHmac("sha512", fonepay.secretKey).update(s).digest("hex");
  assert.equal(calls.length, 3);
  assert.equal(
    calls[0].url,
    "https://uat-new-merchant-api.fonepay.com/api/merchant/merchantDetailsForThirdParty/thirdPartyDynamicQrDownload",
  );
  assert.deepEqual(await calls[0].json(), {
    prn: "A123",
    merchantCode: "ABC",
    amount: "10.50",
    remarks1: "Tea",
    remarks2: "A123",
    username: "user",
    password: "password",
    dataValidation: sign("10.50,A123,ABC,Tea,A123"),
  });
  assert.match(calls[1].url, /thirdPartyDynamicQrGetStatus$/);
  assert.equal((await calls[1].json()).dataValidation, sign("A123,ABC"));
  assert.match(calls[2].url, /txnVerification$/);
});

test("Fonepay QR never confirms mismatched payments", async () => {
  for (const change of [
    { merchantCode: "XYZ" },
    { prn: "B" },
    { requestedAmount: 11 },
    { fonepayTraceId: 43 },
  ]) {
    const { payments } = client(
      created,
      { ...success, ...change },
      { ...success, requestedAmount: 10.5 },
    );
    const { receipt } = await payments.checkout(dynamic);
    await assert.rejects(payments.verify(receipt), { code: "mismatch" });
  }
});
test("Fonepay QR waits for confirmation and rejects unusable QR responses", async () => {
  const { payments, calls } = client(
    { ...created, success: false },
    created,
    { ...success, paymentStatus: "pending" },
    { ...success, requestedAmount: "10.50" },
  );
  await assert.rejects(payments.checkout({ ...dynamic, description: "a,b" }), {
    code: "input",
  });
  await assert.rejects(payments.checkout(dynamic), { code: "gateway" });
  const { receipt } = await payments.checkout(dynamic);
  assert.deepEqual(await payments.verify(receipt), { status: "pending" });
  assert.equal((await payments.verify(receipt)).status, "paid");
  assert.equal(calls.length, 4);
});

test("NEPALPAY Static QR signs the bill without an amount and provides no order receipt", async () => {
  const { payments, calls } = client(qr);
  const input = { provider: "nepalpay", billNumber: "SHOP-1" } as const;
  const result = await payments.staticQR(input);
  assert.equal("receipt" in result, false);
  assert.equal(result.action.text, "sample");
  assert.equal(result.validationTraceId, "T1");
  const body = await calls[0].json();
  assert.equal(body.pointOfInitialization, 11);
  assert.equal(body.billNumber, "SHOP-1");
  assert.equal("transactionAmount" in body, false);
  assert.ok(
    verify(
      "sha256",
      Buffer.from("00000001,M1,5021,524,SHOP-1,shop"),
      publicKey,
      Buffer.from(body.token, "base64"),
    ),
  );
  await assert.rejects(payments.staticQR({ ...input, billNumber: "a,b" }), {
    code: "input",
  });
  // @ts-expect-error Static QR has no fixed amount.
  await assert.rejects(payments.staticQR({ ...input, amountPaisa: 100 }), {
    code: "input",
  });
  assert.equal(calls.length, 1);
});

test("Fonepay static QR requests a reusable code without an amount or receipt", async () => {
  const { payments, calls } = client({
    qrMessage: "payload",
    merchantCode: "ABC",
    username: "private",
  });
  const result = await payments.staticQR({
    provider: "fonepay",
    prn: "SHOP-1",
  });
  assert.deepEqual(result, { action: { type: "qr", text: "payload" } });
  assert.equal(calls.length, 1);
  assert.equal(
    calls[0].url,
    "https://dev-merchantapi.fonepay.com/api/merchant/merchantDetailsForThirdParty/thirdPartyStaticQrDownload",
  );
  assert.equal(calls[0].method, "POST");
  assert.deepEqual(await calls[0].json(), {
    prn: "SHOP-1",
    merchantCode: "ABC",
    username: "user",
    password: "password",
    dataValidation: createHmac("sha512", "test-key")
      .update("SHOP-1,ABC")
      .digest("hex"),
  });
});
test("Fonepay static QR rejects invalid input, failed downloads and mismatched identities", async () => {
  const { payments, calls } = client(
    { qrMessage: " " },
    { success: false, qrMessage: "x" },
    { qrMessage: "x", merchantCode: "other" },
    { qrMessage: "x", prn: "other" },
  );
  const input = { provider: "fonepay", prn: "SHOP-1" } as const;
  // @ts-expect-error Static QR has no amount.
  await assert.rejects(payments.staticQR({ ...input, amountPaisa: 1 }), {
    code: "input",
  });
  await assert.rejects(payments.staticQR({ ...input, prn: "a,b" }), {
    code: "input",
  });
  assert.equal(calls.length, 0);
  for (const code of ["gateway", "gateway", "mismatch", "mismatch"])
    await assert.rejects(payments.staticQR(input), { code });
});
