import { createHmac } from "node:crypto";
import type {
  Attempt,
  NPXConfig,
  NPXReceipt,
  Mode,
  ResultByProvider,
  Verification,
} from "./types.ts";
import {
  PaymentError,
  basic,
  fieldsValid,
  isRecord,
  jsonPost,
  match,
  matchesRupees,
  paid,
  rupees,
} from "./shared.ts";

export function npx(config: NPXConfig, mode: Mode, send: typeof fetch) {
  const {
    merchantId: MerchantId,
    merchantName: MerchantName,
    username,
    password,
    secretKey,
  } = config;
  fieldsValid(MerchantId, MerchantName, username, password, secretKey);
  const sandbox = mode === "sandbox";
  const base = sandbox
    ? "https://apisandbox.nepalpayment.com"
    : "https://apigateway.nepalpayment.com";
  const url = sandbox
    ? "https://gatewaysandbox.nepalpayment.com/Payment/Index"
    : "https://gateway.nepalpayment.com/Payment/Index";
  async function post(path: string, body: Record<string, string>) {
    const message = Object.keys(body)
      .sort()
      .map((key) => body[key])
      .join("");
    const Signature = createHmac("sha512", secretKey)
      .update(message)
      .digest("hex");
    const result = await jsonPost(
      send,
      base + path,
      { Authorization: basic(username, password) },
      { ...body, Signature },
    );
    if ((result.code !== "0" && result.code !== 0) || !isRecord(result.data))
      throw new PaymentError("gateway", "NPX request failed");
    return result.data;
  }
  async function checkout(
    attempt: Attempt,
    returnUrl: string,
  ): Promise<ResultByProvider["npx"]> {
    const fields = {
      MerchantId,
      MerchantName,
      Amount: rupees(attempt.amountPaisa),
      MerchantTxnId: attempt.attemptId,
    };
    const { ProcessId } = await post("/GetProcessId", fields);
    if (typeof ProcessId !== "string" || !ProcessId.trim())
      throw new PaymentError("gateway", "Invalid NPX process");
    return {
      receipt: {
        ...attempt,
        provider: "npx",
        merchantId: MerchantId,
        processId: ProcessId,
      },
      action: {
        type: "post",
        url,
        enctype: "multipart/form-data",
        fields: { ...fields, ProcessId, ResponseUrl: returnUrl },
      },
    };
  }
  async function verify(r: NPXReceipt): Promise<Verification> {
    match(
      r.merchantId === MerchantId &&
        typeof r.processId === "string" &&
        !!r.processId,
    );
    const data = await post("/CheckTransactionStatus", {
      MerchantId,
      MerchantName,
      MerchantTxnId: r.attemptId,
    });
    match(data.ProcessId === r.processId && data.MerchantTxnId === r.attemptId);
    switch (data.Status) {
      case "Success":
        match(
          data.PaymentCurrency === "NPR" &&
            matchesRupees(data.Amount, r.amountPaisa),
        );
        return paid(data.GatewayReferenceNo);
      case "Pending":
        return { status: "pending" };
      case "Fail":
        return { status: "failed" };
      default:
        return { status: "review" };
    }
  }
  return { checkout, verify };
}
