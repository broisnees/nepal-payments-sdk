import assert from "node:assert/strict";
import { createPayments } from "nepal-payments-sdk";

const attemptId = crypto.randomUUID();
let response = { status: "PENDING" };
const payments = createPayments({
  mode: "sandbox",
  esewa: true,
  fetch: async () => Response.json(response),
});
const { receipt, action } = await payments.checkout({
  provider: "esewa",
  attemptId,
  amountPaisa: 12550,
  returnUrl: "https://shop.example/return/" + attemptId,
});

assert.equal(action.fields.total_amount, "125.50");
assert.equal((await payments.verify(receipt)).status, "pending");

response = {
  status: "COMPLETE",
  product_code: "EPAYTEST",
  transaction_uuid: attemptId,
  total_amount: "125.50",
  ref_id: "demo-payment-1",
};
assert.deepEqual(await payments.verify(receipt), {
  status: "paid",
  transactionId: "demo-payment-1",
});

response.total_amount = "125.00";
await assert.rejects(payments.verify(receipt), { code: "mismatch" });
console.log("Passed: pending, paid, wrong amount");
