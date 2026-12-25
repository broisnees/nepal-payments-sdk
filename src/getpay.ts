import { createHash, timingSafeEqual } from "node:crypto";
import type {
  Attempt,
  GetPayConfig,
  GetPayReceipt,
  Mode,
  ResultByProvider,
  Verification,
} from "./types.ts";
import {
  fieldsValid,
  isRecord,
  jsonPost,
  match,
  matchesRupees,
  PaymentError,
  requireInput,
  secureURL,
} from "./shared.ts";

export function getpay(config: GetPayConfig, mode: Mode, send: typeof fetch) {
  const { papInfo, oprKey, websiteDomain, businessName, imageUrl } = config;
  fieldsValid(papInfo, oprKey, businessName);
  secureURL(imageUrl);
  const origin = new URL(secureURL(websiteDomain)).origin;
  const baseUrl =
    (mode === "sandbox"
      ? "https://uat-bank-getpay.nchl.com.np"
      : "https://ecom-getpay.nchl.com.np") +
    "/ecom-web-checkout/v1/secure-merchant/transactions";
  function checkout(
    attempt: Attempt,
    returnUrl: string,
  ): ResultByProvider["getpay"] {
    requireInput(
      new URL(returnUrl).origin === origin,
      "GetPay needs a registered callback origin",
    );
    return {
      receipt: { ...attempt, provider: "getpay", papInfo },
      action: {
        type: "getpay",
        options: {
          papInfo,
          oprKey,
          websiteDomain,
          businessName,
          imageUrl,
          insKey: "",
          clientRequestId: attempt.attemptId,
          price: attempt.amountPaisa / 100,
          currency: "NPR",
          baseUrl,
          callbackUrl: { successUrl: returnUrl, failUrl: returnUrl },
        },
      },
    };
  }
  async function verify(
    r: GetPayReceipt,
    callback?: Readonly<Record<string, string>>,
  ): Promise<Verification> {
    match(r.papInfo === papInfo);
    const token = callback?.token;
    requireInput(
      typeof token === "string" && token.length <= 2048,
      "Missing GetPay token",
    );
    let parsed: unknown;
    try {
      parsed = JSON.parse(Buffer.from(token, "base64").toString("utf8"));
    } catch {
      throw new PaymentError("input", "Invalid GetPay token");
    }
    requireInput(
      isRecord(parsed) &&
        typeof parsed.id === "string" &&
        /^[A-Za-z0-9-]{1,128}$/.test(parsed.id) &&
        typeof parsed.oprSecret === "string",
      "Invalid GetPay token fields",
    );
    const expected = createHash("sha256")
      .update(oprKey + parsed.id)
      .digest();
    const actual = Buffer.from(parsed.oprSecret, "base64");
    match(
      expected.length === actual.length && timingSafeEqual(expected, actual),
    );
    const response = await jsonPost(
      send,
      baseUrl + "/merchant-status",
      {},
      { id: parsed.id, papInfo },
    );
    const data = response.data;
    if (response.status !== 0 || !isRecord(data))
      throw new PaymentError("gateway", "Invalid GetPay response");
    match(
      data.clientId === r.attemptId &&
        data.currency === "NPR" &&
        matchesRupees(data.amount, r.amountPaisa),
    );
    // The operator key is public. This status cannot establish merchant ownership.
    return data.status === "PENDING"
      ? { status: "pending" }
      : { status: "review" };
  }
  return { checkout, verify };
}
