import { createHmac } from "node:crypto";
import type {
  Attempt,
  HamroPayConfig,
  HamroReceipt,
  Mode,
  ResultByProvider,
  Verification,
} from "./types.ts";
import {
  PaymentError,
  fieldsValid,
  jsonPost,
  match,
  matchesRupees,
  paid,
  requireInput,
  secureURL,
} from "./shared.ts";

export function hamropay(
  config: HamroPayConfig,
  mode: Mode,
  send: typeof fetch,
) {
  const { merchantId, clientId, apiKey, clientSecret } = config;
  fieldsValid(merchantId, clientId, apiKey, clientSecret);
  const sandbox = mode === "sandbox";
  const api = sandbox
    ? "https://uat-payclient.hamropatro.com"
    : "https://payclient.hamropatro.com";
  const url = sandbox
    ? "https://uat-checkout-pay.hamropatro.com/api/checkout"
    : secureURL(config.gatewayUrl ?? "");
  function signature(...values: string[]) {
    return createHmac("sha512", clientSecret)
      .update([...values, clientId, apiKey].join(","))
      .digest("base64");
  }
  function post(path: string, body: object, Signature: string) {
    return jsonPost(
      send,
      api + "/v1/checkout/" + path,
      { "Client-Id": clientId, "Client-API-Key": apiKey, Signature },
      body,
    );
  }
  async function checkout(
    attempt: Attempt,
    returnUrl: string,
    description: string,
  ): Promise<ResultByProvider["hamropay"]> {
    const merchantTxnId = attempt.attemptId,
      transactionAmount = String(attempt.amountPaisa);
    requireInput(
      merchantTxnId.length <= 25 && description.length <= 250,
      "Hamro Pay field too long",
    );
    const response = await post(
      "sessionId",
      {
        merchantTxnId,
        merchantId,
        transactionAmount,
        successRedirectionUrl: returnUrl,
        failedRedirectionUrl: returnUrl,
        productList: [
          {
            name: description,
            description,
            price: attempt.amountPaisa / 100,
            quantity: 1,
          },
        ],
      },
      signature(merchantTxnId, transactionAmount, merchantId),
    );
    const sessionId = response.sessionId;
    match(response.merchantId === merchantId);
    if (
      typeof sessionId !== "string" ||
      !sessionId.trim() ||
      sessionId.includes(",")
    )
      throw new PaymentError("gateway", "Invalid Hamro Pay session");
    return {
      receipt: { ...attempt, provider: "hamropay", merchantId, sessionId },
      action: {
        type: "post",
        url,
        fields: {
          merchant_id: merchantId,
          session_id: sessionId,
          merchant_transaction_id: merchantTxnId,
          remarks: description,
          token: signature(
            merchantId,
            merchantTxnId,
            sessionId,
            transactionAmount,
          ),
        },
      },
    };
  }
  async function verify(r: HamroReceipt): Promise<Verification> {
    match(r.merchantId === merchantId);
    const id = r.attemptId;
    const result = await post(
      "transaction",
      { merchantId, merchantTxnId: id },
      signature(id, merchantId),
    );
    if (result.status === "NOT_INITIATED") return { status: "pending" };
    match(
      (result.merchantTransactionId ?? result.merchantTxnId) === id &&
        (result.merchantTxnId === undefined || result.merchantTxnId === id) &&
        (result.merchantId === undefined || result.merchantId === merchantId),
    );
    switch (result.status) {
      case "COMPLETED":
        match(matchesRupees(result.amount, r.amountPaisa));
        return paid(result.trackingId || id);
      case "FAILED":
        return { status: "failed" };
      case "PROCESSING":
      case "PENDING":
        return { status: "pending" };
      default:
        return { status: "review" };
    }
  }
  return { checkout, verify };
}
