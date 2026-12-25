import test, { after } from "node:test";
import assert from "node:assert/strict";
import { createHmac, generateKeyPairSync } from "node:crypto";
import { fileURLToPath } from "node:url";
import { convertV4MiniflareOptions, Miniflare, Response } from "miniflare";
import { rolldown } from "rolldown";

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

const privateKeyPem = generateKeyPairSync("rsa", { modulusLength: 2048 })
  .privateKey.export({ format: "pem", type: "pkcs8" })
  .toString();
const options = {
  mode: "sandbox",
  esewa: true,
  khalti: { secretKey: "K", websiteUrl: "https://shop.example" },
  fonepay: {
    merchantCode: "ABC",
    secretKey: "key",
    username: "user",
    password: "password",
  },
  nepalpay: {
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
    privateKeyPem,
  },
  connectips: {
    merchantId: 9,
    appId: "A",
    appName: "Shop",
    password: "secret",
    privateKeyPem,
  },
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
    clientSecret: "secret",
  },
  cybersource: { profileId: "P", accessKey: "A", secretKey: "S" },
};

const cybersourceFields: Record<string, string> = {
  req_reference_number: "T100",
  req_transaction_uuid: "T100",
  req_profile_id: "P",
  req_currency: "NPR",
  req_amount: "10",
  req_transaction_type: "sale",
  transaction_id: "ref",
  auth_amount: "10",
  decision: "ACCEPT",
};
cybersourceFields.signed_field_names = [
  ...Object.keys(cybersourceFields),
  "signed_field_names",
].join(",");
cybersourceFields.signature = createHmac("sha256", "S")
  .update(
    Object.entries(cybersourceFields)
      .map(([k, v]) => k + "=" + v)
      .join(","),
  )
  .digest("base64");

const fonepayPaid = {
  prn: "T100",
  merchantCode: "ABC",
  paymentStatus: "success",
  requestedAmount: "10.00",
  fonepayTraceId: "ref",
};
const fonepayQR = { success: true, statusCode: 201, status: "CREATED", qrMessage: "qr" };
const flows: {
  name: string;
  input: object;
  start?: object;
  settled: object[];
  callback?: object;
}[] = [
  {
    name: "esewa",
    input: { provider: "esewa" },
    settled: [
      {
        status: "COMPLETE",
        product_code: "EPAYTEST",
        transaction_uuid: "T100",
        total_amount: "10.00",
        ref_id: "ref",
      },
    ],
  },
  {
    name: "khalti",
    input: { provider: "khalti" },
    start: { pidx: "x", payment_url: "https://test-pay.khalti.com/?pidx=x" },
    settled: [
      {
        pidx: "x",
        status: "Completed",
        transaction_id: "ref",
        total_amount: 1000,
        refunded: false,
      },
    ],
  },
  { name: "fonepay", input: { provider: "fonepay" }, settled: [fonepayPaid] },
  {
    name: "fonepay dynamic QR",
    input: { provider: "fonepay", flow: "dynamic-qr", returnUrl: undefined },
    start: fonepayQR,
    // The QR status omits the amount, which triggers the second lookup.
    settled: [{ ...fonepayPaid, requestedAmount: undefined }, fonepayPaid],
  },
  {
    name: "nepalpay",
    input: { provider: "nepalpay", returnUrl: undefined },
    start: {
      responseCode: "000",
      data: { qrString: "qr", validationTraceId: "V" },
    },
    settled: [
      {
        responseCode: "200",
        responseBody: [
          {
            tranType: "PMT",
            merchantBillNo: "T100",
            amount: 10,
            acquirerId: "00000001",
            debitStatus: "000",
            creditStatus: "000",
            nQrTxnId: "ref",
          },
        ],
      },
    ],
  },
  {
    name: "connectips",
    input: { provider: "connectips" },
    settled: [
      {
        merchantId: 9,
        appId: "A",
        referenceId: "T100",
        txnAmt: "1000",
        status: "SUCCESS",
      },
    ],
  },
  {
    name: "npx",
    input: { provider: "npx" },
    start: { code: "0", data: { ProcessId: "p" } },
    settled: [
      {
        code: "0",
        data: {
          ProcessId: "p",
          MerchantTxnId: "T100",
          Amount: "10",
          PaymentCurrency: "NPR",
          Status: "Success",
          GatewayReferenceNo: "ref",
        },
      },
    ],
  },
  {
    name: "hamropay",
    input: { provider: "hamropay" },
    start: { merchantId: "M", sessionId: "s" },
    settled: [{ merchantTxnId: "T100", status: "COMPLETED", amount: 10 }],
  },
  {
    name: "cybersource",
    input: {
      provider: "cybersource",
      billing: {
        firstName: "A",
        lastName: "B",
        email: "a@example.com",
        city: "Patan",
        address: "Street",
      },
    },
    settled: [],
    callback: cybersourceFields,
  },
];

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
