import { createPayments } from "nepal-payments-sdk";
import {
  closeAttempt,
  findReceipt,
  recordPayment,
  reserveAttempt,
  saveReceipt,
} from "./store.ts";

const origin = process.env.APP_ORIGIN!; // https://shop.example

export const payments = createPayments({
  mode: "sandbox",
  allowedReturnOrigins: [origin],
  esewa: true,
  khalti: {
    secretKey: process.env.KHALTI_SECRET_KEY!,
    websiteUrl: origin,
  },
});

const enabled = ["esewa", "khalti"] as const;

export async function startCheckout(
  userId: string,
  orderId: string,
  requested: unknown,
) {
  const provider = enabled.find((name) => name === requested);
  if (!provider) return null;
  const attempt = await reserveAttempt(userId, orderId, provider);
  if (!attempt) return null;

  const { receipt, action } = await payments.checkout({
    provider,
    attemptId: attempt.id,
    amountPaisa: attempt.amountPaisa,
    returnUrl: origin + "/return/" + attempt.id,
  });
  await saveReceipt(receipt);
  return action;
}

export async function settle(
  attemptId: string,
  callback?: Record<string, string>,
) {
  const receipt = await findReceipt(attemptId);
  if (!receipt) return null;
  const result = await payments.verify(receipt, callback);
  if (result.status === "paid") {
    await recordPayment(attemptId, result.transactionId);
  } else if (result.status !== "pending") {
    await closeAttempt(attemptId, result.status);
  }
  return result.status;
}
