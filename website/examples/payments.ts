import { createPayments, PaymentError } from "nepal-payments-sdk";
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

// For return routes. A failed lookup leaves the order pending.
export async function returnStatus(attemptId: string) {
  try {
    return await settle(attemptId);
  } catch (error) {
    if (!(error instanceof PaymentError)) throw error;
    console.error("Unresolved payment", attemptId, error.code, error.cause);
    return "pending";
  }
}
