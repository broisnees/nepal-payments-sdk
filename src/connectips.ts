import { createPrivateKey, sign } from "node:crypto";
import type {
  Attempt,
  ConnectIPSConfig,
  ConnectReceipt,
  Mode,
  ResultByProvider,
  Verification,
} from "./types.ts";
import {
  basic,
  fieldsValid,
  jsonPost,
  match,
  paid,
  requireInput,
} from "./shared.ts";

export function connectips(
  config: ConnectIPSConfig,
  mode: Mode,
  send: typeof fetch,
) {
  const { merchantId, appId, appName, password, privateKeyPem } = config;
  fieldsValid(appId, appName, password);
  requireInput(
    Number.isSafeInteger(merchantId) &&
      merchantId > 0 &&
      appId.length <= 15 &&
      appName.length <= 30 &&
      !appId.includes("=") &&
      !appName.includes("="),
    "Invalid connectIPS account",
  );
  const key = createPrivateKey(privateKeyPem);
  requireInput(
    key.asymmetricKeyType === "rsa" &&
      (key.asymmetricKeyDetails?.modulusLength ?? 0) >= 2048,
    "Expected RSA 2048 or stronger",
  );
  const base =
    mode === "sandbox"
      ? "https://uat.connectips.com"
      : "https://login.connectips.com";
  const date = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kathmandu",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
  function token(fields: Record<string, string>) {
    const message = Object.entries(fields)
      .map(([k, v]) => k + "=" + v)
      .join(",");
    return sign("sha256", Buffer.from(message), key).toString("base64");
  }
  function checkout(
    attempt: Attempt,
    description: string,
  ): ResultByProvider["connectips"] {
    fieldsValid(description);
    requireInput(
      attempt.attemptId.length <= 20 &&
        description.length <= 50 &&
        !description.includes("="),
      "Invalid connectIPS ID or description",
    );
    const fields = {
      MERCHANTID: String(merchantId),
      APPID: appId,
      APPNAME: appName,
      TXNID: attempt.attemptId,
      TXNDATE: date.format().replaceAll("/", "-"),
      TXNCRNCY: "NPR",
      TXNAMT: String(attempt.amountPaisa),
      REFERENCEID: attempt.attemptId,
      REMARKS: description,
      PARTICULARS: description,
      TOKEN: "TOKEN",
    };
    fields.TOKEN = token(fields);
    return {
      receipt: { ...attempt, provider: "connectips", merchantId, appId },
      action: {
        type: "post",
        url: base + "/connectipswebgw/loginpage",
        fields,
      },
    };
  }
  async function verify(r: ConnectReceipt): Promise<Verification> {
    match(r.appId === appId && r.merchantId === merchantId);
    const result = await jsonPost(
      send,
      base + "/connectipswebws/api/creditor/validatetxn",
      { Authorization: basic(appId, password) },
      {
        merchantId,
        appId,
        referenceId: r.attemptId,
        txnAmt: r.amountPaisa,
        token: token({
          MERCHANTID: String(merchantId),
          APPID: appId,
          REFERENCEID: r.attemptId,
          TXNAMT: String(r.amountPaisa),
        }),
      },
    );
    if (result.status === "ERROR") return { status: "pending" };
    match(
      (result.merchantId === merchantId ||
        result.merchantId === String(merchantId)) &&
        result.appId === appId &&
        result.referenceId === r.attemptId,
    );
    if (result.status === "FAILED") return { status: "failed" };
    if (result.status !== "SUCCESS") return { status: "review" };
    match(
      result.txnAmt === r.amountPaisa ||
        result.txnAmt === String(r.amountPaisa),
    );
    return paid(r.attemptId);
  }
  return { checkout, verify };
}
