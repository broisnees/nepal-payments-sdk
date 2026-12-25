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
