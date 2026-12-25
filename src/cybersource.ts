import { createHmac, timingSafeEqual } from "node:crypto";
import type {
  Attempt,
  Billing,
  CyberSourceConfig,
  CyberReceipt,
  Mode,
  ResultByProvider,
  Verification,
} from "./types.ts";
import {
  fieldsValid,
  match,
  matchesRupees,
  paid,
  requireInput,
  rupees,
} from "./shared.ts";

export function cybersource(config: CyberSourceConfig, mode: Mode) {
  const { accessKey, profileId, secretKey } = config;
  fieldsValid(accessKey, profileId, secretKey);
  const url =
    mode === "sandbox"
      ? "https://testsecureacceptance.cybersource.com/pay"
      : "https://secureacceptance.cybersource.com/pay";
  function sign(data: Readonly<Record<string, string>>, names: string[]) {
    const message = names.map((name) => name + "=" + data[name]).join(",");
    return createHmac("sha256", secretKey).update(message).digest("base64");
  }
  function checkout(
    attempt: Attempt,
    returnUrl: string,
    b: Billing,
  ): ResultByProvider["cybersource"] {
    requireInput(
      b && attempt.attemptId.length <= 50,
      "Expected billing details and ID up to 50 characters",
    );
    const fields = {
      access_key: accessKey,
      profile_id: profileId,
      transaction_uuid: attempt.attemptId,
      signed_field_names: "",
      unsigned_field_names: "",
      signed_date_time: new Date().toISOString().replace(/\.\d{3}Z$/, "Z"),
      locale: "en-us",
      transaction_type: "sale",
      reference_number: attempt.attemptId,
      amount: rupees(attempt.amountPaisa),
      currency: "NPR",
      bill_to_forename: b.firstName,
      bill_to_surname: b.lastName,
      bill_to_email: b.email,
      bill_to_address_line1: b.address,
      bill_to_address_city: b.city,
      bill_to_address_country: "NP",
      override_custom_receipt_page: returnUrl,
      override_custom_cancel_page: returnUrl,
    };
    fieldsValid(b.firstName, b.lastName, b.email, b.address, b.city, returnUrl);
    const names = Object.keys(fields);
    fields.signed_field_names = names.join(",");
    return {
      receipt: { ...attempt, provider: "cybersource", profileId },
      action: {
        type: "post",
        url,
        fields: { ...fields, signature: sign(fields, names) },
      },
    };
  }
  async function verify(
    r: CyberReceipt,
    data?: Readonly<Record<string, string>>,
  ): Promise<Verification> {
    requireInput(
      data &&
        typeof data.signed_field_names === "string" &&
        data.signed_field_names.length <= 8192 &&
        typeof data.signature === "string",
      "Missing CyberSource signed response",
    );
    const names = data.signed_field_names.split(",");
    const required = [
      "signed_field_names",
      "req_reference_number",
      "req_transaction_uuid",
      "req_profile_id",
      "req_currency",
      "req_amount",
      "req_transaction_type",
      "decision",
    ];
    match(
      r.profileId === profileId &&
        new Set(names).size === names.length &&
        required.every((k) => names.includes(k)) &&
        names.every(
          (k) =>
            /^[a-zA-Z0-9_]+$/.test(k) &&
            Object.hasOwn(data, k) &&
            typeof data[k] === "string",
        ),
    );
    const expected = Buffer.from(sign(data, names)),
      actual = Buffer.from(data.signature);
    match(
      expected.length === actual.length && timingSafeEqual(expected, actual),
    );
    match(
      data.req_reference_number === r.attemptId &&
        data.req_transaction_uuid === r.attemptId &&
        data.req_profile_id === profileId &&
        data.req_currency === "NPR" &&
        data.req_transaction_type === "sale" &&
        matchesRupees(data.req_amount, r.amountPaisa),
    );
    if (data.decision === "CANCEL") return { status: "cancelled" };
    if (data.decision === "DECLINE") return { status: "failed" };
    if (data.decision !== "ACCEPT") return { status: "review" };
    match(
      names.includes("transaction_id") &&
        names.includes("auth_amount") &&
        matchesRupees(data.auth_amount, r.amountPaisa),
    );
    return paid(data.transaction_id);
  }
  return { checkout, verify };
}
