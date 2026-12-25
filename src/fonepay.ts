import { createHmac } from "node:crypto";
import type {
  Attempt,
  FonepayConfig,
  FonepayQRResult,
  FonepayReceipt,
  Mode,
  ResultByProvider,
  Verification,
} from "./types.ts";
import {
  basic,
  fieldsValid,
  jsonPost,
  PaymentError,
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

  const qrBase =
    (sandbox
      ? "https://uat-new-merchant-api.fonepay.com"
      : "https://merchantapi.fonepay.com") +
    "/api/merchant/merchantDetailsForThirdParty/";
  async function staticQR(prn: string) {
    fieldsValid(merchantCode);
    requireInput(
      typeof prn === "string" &&
        /^[a-zA-Z0-9-]{1,25}$/.test(prn) &&
        merchantCode.length <= 15,
      "Invalid Fonepay static QR reference or merchant code",
    );
    const host = sandbox
      ? "https://dev-merchantapi.fonepay.com"
      : "https://merchantapi.fonepay.com";
    const result = await jsonPost(
      send,
      host +
        "/api/merchant/merchantDetailsForThirdParty/thirdPartyStaticQrDownload",
      {},
      {
        prn,
        merchantCode,
        username,
        password,
        dataValidation: sign([prn, merchantCode].join(",")),
      },
    );
    if (
      result.success === false ||
      result.errorCode != null ||
      (result.statusCode !== undefined &&
        !["200", "201"].includes(String(result.statusCode))) ||
      (result.status !== undefined &&
        !["OK", "SUCCESS", "CREATED"].includes(String(result.status))) ||
      typeof result.qrMessage !== "string" ||
      !result.qrMessage.trim()
    ) {
      throw new PaymentError(
        "gateway",
        "Fonepay did not return a usable static QR",
      );
    }
    match(
      (result.prn === undefined || result.prn === prn) &&
        (result.merchantCode === undefined ||
          result.merchantCode === merchantCode),
    );
    return { action: { type: "qr" as const, text: result.qrMessage } };
  }

  async function dynamicQR(
    attempt: Attempt,
    description: string,
  ): Promise<FonepayQRResult> {
    const prn = attempt.attemptId;
    fieldsValid(merchantCode, description);
    requireInput(
      prn.length <= 25 && merchantCode.length <= 15 && description.length <= 25,
      "Invalid Fonepay QR reference, merchant code or description",
    );
    const amount = rupees(attempt.amountPaisa);
    const remarks1 = description,
      remarks2 = prn;
    const dataValidation = sign(
      [amount, prn, merchantCode, remarks1, remarks2].join(","),
    );
    const result = await jsonPost(
      send,
      qrBase + "thirdPartyDynamicQrDownload",
      {},
      {
        amount,
        prn,
        merchantCode,
        remarks1,
        remarks2,
        dataValidation,
        username,
        password,
      },
    );
    if (
      result.success === false ||
      result.status !== "CREATED" ||
      (result.statusCode !== 201 && result.statusCode !== "201") ||
      typeof result.qrMessage !== "string" ||
      !result.qrMessage.trim()
    ) {
      throw new PaymentError("gateway", "Fonepay did not return a usable QR");
    }
    match(
      (result.prn === undefined || result.prn === prn) &&
        (result.merchantCode === undefined ||
          result.merchantCode === merchantCode),
    );
    return {
      receipt: {
        ...attempt,
        provider: "fonepay",
        merchantCode,
        flow: "dynamic-qr",
      },
      action: { type: "qr", text: result.qrMessage },
    };
  }

  async function verify(receipt: FonepayReceipt): Promise<Verification> {
    match(receipt.merchantCode === merchantCode);
    if (receipt.flow === undefined) return verifyTransaction(receipt);
    requireInput(receipt.flow === "dynamic-qr", "Unknown Fonepay flow");
    const prn = receipt.attemptId;
    const result = await jsonPost(
      send,
      qrBase + "thirdPartyDynamicQrGetStatus",
      {},
      {
        prn,
        merchantCode,
        username,
        password,
        dataValidation: sign([prn, merchantCode].join(",")),
      },
    );
    match(result.prn === prn && result.merchantCode === merchantCode);
    const status =
      typeof result.paymentStatus === "string" &&
      result.paymentStatus.toLowerCase();
    if (status === "pending" || status === "failed") return { status };
    if (status !== "success") return { status: "review" };
    const trace = paid(result.fonepayTraceId);
    if (result.requestedAmount !== undefined) {
      match(matchesRupees(result.requestedAmount, receipt.amountPaisa));
      return trace;
    }
    // QR status may omit the amount. Bind the transaction lookup to the same trace.
    const confirmed = await verifyTransaction(receipt);
    if (confirmed.status !== "paid" || trace.status !== "paid")
      return { status: "review" };
    match(confirmed.transactionId === trace.transactionId);
    return confirmed;
  }
  async function verifyTransaction(
    receipt: FonepayReceipt,
  ): Promise<Verification> {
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
  return { checkout, dynamicQR, staticQR, verify };
}
