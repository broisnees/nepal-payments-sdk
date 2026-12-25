import { createHmac } from "node:crypto";
import type {
  Attempt,
  FonepayConfig,
  FonepayReceipt,
  Mode,
  ResultByProvider,
  Verification,
} from "./types.ts";
import {
  basic,
  match,
  matchesRupees,
  paid,
  request,
  requireInput,
  rupees,
  secureURL,
} from "./shared.ts";

const path = "/merchant/merchantDetailsForThirdParty/txnVerification";

export function fonepay(config: FonepayConfig, mode: Mode, send: typeof fetch) {
  const { merchantCode, secretKey, username, password } = config;
  requireInput(
    merchantCode?.trim() && secretKey?.trim() && username?.trim() && password,
    "Missing Fonepay credentials",
  );
  const sandbox = mode === "sandbox";
  const redirect = sandbox
    ? "https://dev-clientapi.fonepay.com/api/merchantRequest"
    : "https://clientapi.fonepay.com/api/merchantRequest";
  const endpoint = sandbox
    ? secureURL(
        config.sandboxVerificationUrl ??
          "https://dev-merchantapi.fonepay.com/api" + path,
      )
    : "https://merchantapi.fonepay.com/api" + path;
  if (sandbox)
    requireInput(
      new URL(endpoint).hostname === "dev-merchantapi.fonepay.com",
      "Unexpected Fonepay host",
    );
  const date = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Kathmandu",
    month: "2-digit",
    day: "2-digit",
    year: "numeric",
  });
  const sign = (text: string) =>
    createHmac("sha512", secretKey).update(text).digest("hex");
  const authorization = basic(username, password);

  function checkout(
    attempt: Attempt,
    url: string,
    description: string,
  ): ResultByProvider["fonepay"] {
    requireInput(
      attempt.attemptId.length >= 3 && attempt.attemptId.length <= 25,
      "Fonepay reference must be 3–25 characters",
    );
    requireInput(
      !url.includes(",") &&
        !description.includes(",") &&
        url.length <= 150 &&
        description.length <= 160,
      "Fonepay URL or description too long",
    );
    const fields = {
      PID: merchantCode,
      MD: "P",
      PRN: attempt.attemptId,
      AMT: rupees(attempt.amountPaisa),
      CRN: "NPR",
      DT: date.format(),
      R1: description,
      R2: "N/A",
      RU: url,
    };
    const DV = sign(Object.values(fields).join(",")).toUpperCase();
    return {
      receipt: { ...attempt, provider: "fonepay", merchantCode },
      action: {
        type: "redirect",
        url: redirect + "?" + new URLSearchParams({ ...fields, DV }),
      },
    };
  }

  async function verify(receipt: FonepayReceipt): Promise<Verification> {
    match(receipt.merchantCode === merchantCode);
    const body = JSON.stringify({
      prn: receipt.attemptId,
      merchantCode,
      amount: rupees(receipt.amountPaisa),
    });
    const auth = sign(
      [username, password, "POST", "application/json", path, body].join(","),
    );
    const result = await request(send, endpoint, {
      method: "POST",
      body,
      headers: {
        Authorization: authorization,
        auth,
        "Content-Type": "application/json",
      },
    });
    match(
      result.prn === receipt.attemptId && result.merchantCode === merchantCode,
    );
    switch (
      typeof result.paymentStatus === "string" &&
      result.paymentStatus.toLowerCase()
    ) {
      case "success":
        match(matchesRupees(result.requestedAmount, receipt.amountPaisa));
        return paid(result.fonepayTraceId);
      case "pending":
        return { status: "pending" };
      case "failed":
        return { status: "failed" };
      default:
        return { status: "review" };
    }
  }
  return { checkout, verify };
}
