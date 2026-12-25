import { createPayments } from "nepal-payments-sdk";

const payments = createPayments({ mode: "sandbox", esewa: true });
const { receipt, action } = await payments.checkout({
  provider: "esewa",
  attemptId: crypto.randomUUID(),
  amountPaisa: 12550,
  returnUrl: "https://shop.example/return",
});
console.log(receipt.provider, action.type, action.fields.total_amount);
