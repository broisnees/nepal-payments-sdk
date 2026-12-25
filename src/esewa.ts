import { createHmac } from "node:crypto";
import type {
  Attempt,
  EsewaConfig,
  EsewaReceipt,
  Mode,
  ResultByProvider,
  Verification,
} from "./types.ts";
import {
  match,
  matchesRupees,
  paid,
  request,
  requireInput,
  rupees,
  secureURL,
} from "./shared.ts";

export function esewa(
  config: true | EsewaConfig,
  mode: Mode,
  send: typeof fetch,
) {
  const sandbox = mode === "sandbox";
  const esewa =
    config === true
      ? { productCode: "EPAYTEST", secretKey: "8gBm/:&EnhH.1/q" }
      : { ...config };
  requireInput(
    esewa.productCode?.trim() && esewa.secretKey?.trim(),
    "Missing eSewa credentials",
  );
  requireInput(
    sandbox ||
      (esewa.productCode !== "EPAYTEST" &&
        esewa.secretKey !== "8gBm/:&EnhH.1/q"),
    "Test credentials require sandbox mode",
  );

  function checkout(
    identity: Attempt,
    returnUrl: string,
    failureUrl?: string,
  ): ResultByProvider["esewa"] {
    const { attemptId, amountPaisa } = identity;
    const { productCode, secretKey } = esewa;
    const total = rupees(amountPaisa);
    const signed = {
      total_amount: total,
      transaction_uuid: attemptId,
      product_code: productCode,
    };
    const payload = `total_amount=${total},transaction_uuid=${attemptId},product_code=${productCode}`;
    const fields = {
      ...signed,
      amount: total,
      tax_amount: "0",
      product_service_charge: "0",
      product_delivery_charge: "0",
      success_url: returnUrl,
      failure_url: failureUrl == null ? returnUrl : secureURL(failureUrl),
      signed_field_names: "total_amount,transaction_uuid,product_code",
      signature: createHmac("sha256", secretKey)
        .update(payload)
        .digest("base64"),
    };
    const url = sandbox
      ? "https://rc-epay.esewa.com.np/api/epay/main/v2/form"
      : "https://epay.esewa.com.np/api/epay/main/v2/form";
    return {
      receipt: { ...identity, provider: "esewa", productCode },
      action: { type: "post", url, fields },
    };
  }
  async function verify(receipt: EsewaReceipt): Promise<Verification> {
    const { attemptId, amountPaisa } = receipt;
    match(esewa.productCode === receipt.productCode);
    const query = new URLSearchParams({
      product_code: esewa.productCode,
      transaction_uuid: attemptId,
      total_amount: rupees(amountPaisa),
    });
    const host = sandbox ? "https://rc.esewa.com.np" : "https://esewa.com.np";
    const result = await request(
      send,
      host + "/api/epay/transaction/status/?" + query,
    );
    switch (result.status) {
      case "COMPLETE":
        match(
          result.product_code === esewa.productCode &&
            result.transaction_uuid === attemptId &&
            matchesRupees(result.total_amount, amountPaisa),
        );
        return paid(result.ref_id);
      case "NOT_FOUND":
      case "PENDING":
      case "AMBIGUOUS":
        return { status: "pending" };
      case "CANCELED":
        return { status: "cancelled" };
      case "FULL_REFUND":
        return { status: "refunded" };
      default:
        return { status: "review" };
    }
  }
  return { checkout, verify };
}
