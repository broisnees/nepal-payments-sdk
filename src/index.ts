import { createHmac } from "node:crypto";

type Mode = "sandbox" | "production";
type Merchant = { productCode: string; secretKey: string };
type Khalti = { secretKey: string; websiteUrl: string };
export type Options = (
  | { mode: "sandbox"; esewa?: true | Merchant }
  | { mode: "production"; esewa?: Merchant }
) & { khalti?: Khalti; fetch?: typeof fetch };

type Purchase = { attemptId: string; amountPaisa: number; returnUrl: string };
type Identity = Pick<Purchase, "attemptId" | "amountPaisa"> & { mode: Mode };
type Esewa = { provider: "esewa"; productCode: string };
type Reference = { provider: "khalti"; pidx: string };
export type Receipt = Identity & (Esewa | Reference);
export type Checkout = Purchase &
  (
    | { provider: "esewa"; failureUrl?: string }
    | { provider: "khalti"; description: string }
  );
type Form = {
  receipt: Identity & Esewa;
  action: { type: "post"; url: string; fields: Record<string, string> };
};
type Redirect = {
  receipt: Identity & Reference;
  action: { type: "redirect"; url: string };
};
export type Verification =
  | { status: "paid"; transactionId: string }
  | { status: "pending" | "cancelled" | "expired" | "refunded" | "review" };

export class PaymentError extends Error {
  readonly code: "input" | "gateway" | "mismatch";
  constructor(code: PaymentError["code"], message: string) {
    super(message);
    this.name = "PaymentError";
    this.code = code;
  }
}

function requireInput(ok: unknown, message: string): asserts ok {
  if (!ok) throw new PaymentError("input", message);
}

function checkIdentity(id: Identity) {
  requireInput(
    typeof id.attemptId === "string" && /^[A-Za-z0-9-]+$/.test(id.attemptId),
    "Invalid attemptId",
  );
  requireInput(
    Number.isSafeInteger(id.amountPaisa) && id.amountPaisa > 0,
    "Expected positive integer paisa",
  );
}

function secureURL(value: string) {
  requireInput(
    URL.canParse(value) && new URL(value).protocol === "https:",
    "Expected an absolute HTTPS URL",
  );
  return value;
}

function match(ok: boolean) {
  if (!ok)
    throw new PaymentError(
      "mismatch",
      "Gateway response does not match the saved receipt",
    );
}

function paid(id: unknown): Verification {
  match(typeof id === "string" && id.trim().length > 0);
  return { status: "paid", transactionId: String(id) };
}

function rupees(paisa: number) {
  const digits = String(paisa).padStart(3, "0");
  return digits.slice(0, -2) + "." + digits.slice(-2);
}

function matchesRupees(value: unknown, paisa: number) {
  const parts = /^(\d+)(?:\.(\d{1,2}))?$/.exec(String(value));
  return (
    !!parts && Number(parts[1] + (parts[2] ?? "").padEnd(2, "0")) === paisa
  );
}

export function createPayments(options: Options) {
  const { mode, fetch: send = globalThis.fetch } = options;
  requireInput(
    mode === "sandbox" || mode === "production",
    "Select sandbox or production",
  );
  const sandbox = mode === "sandbox";
  const esewa =
    options.esewa === true
      ? { productCode: "EPAYTEST", secretKey: "8gBm/:&EnhH.1/q" }
      : options.esewa && { ...options.esewa };
  const khalti = options.khalti && { ...options.khalti };
  requireInput(esewa || khalti, "Configure at least one merchant account");
  if (esewa) {
    requireInput(
      esewa.productCode?.trim() && esewa.secretKey?.trim(),
      "Missing eSewa credentials",
    );
    requireInput(
      sandbox || esewa.productCode !== "EPAYTEST",
      "Test credentials require sandbox mode",
    );
  }
  if (khalti) {
    requireInput(khalti.secretKey?.trim(), "Missing Khalti credentials");
    secureURL(khalti.websiteUrl);
  }

  async function request(
    url: string,
    data?: object,
  ): Promise<Record<string, unknown>> {
    try {
      const response = await send(url, {
        redirect: "error",
        signal: AbortSignal.timeout(15000),
        ...(data && {
          method: "POST",
          headers: {
            Authorization: "Key " + khalti!.secretKey,
            "Content-Type": "application/json",
          },
          body: JSON.stringify(data),
        }),
      });
      const body: unknown = await response.json();
      if (!body || typeof body !== "object" || Array.isArray(body))
        throw Error();
      const result = body as Record<string, unknown>;
      const closed =
        response.status === 400 &&
        url.endsWith("/lookup/") &&
        (result.status === "Expired" || result.status === "User canceled");
      if (!response.ok && !closed) throw Error();
      return result;
    } catch {
      throw new PaymentError(
        "gateway",
        "Could not confirm the gateway response",
      );
    }
  }

  const base = sandbox
    ? "https://dev.khalti.com/api/v2/epayment/"
    : "https://khalti.com/api/v2/epayment/";

  function checkout(input: Checkout & { provider: "esewa" }): Promise<Form>;
  function checkout(
    input: Checkout & { provider: "khalti" },
  ): Promise<Redirect>;
  function checkout(input: Checkout): Promise<Form | Redirect>;
  async function checkout(input: Checkout): Promise<Form | Redirect> {
    const { attemptId, amountPaisa, provider, returnUrl } = input;
    const identity = { mode, attemptId, amountPaisa };
    checkIdentity(identity);
    secureURL(returnUrl);
    if (provider === "esewa") {
      requireInput(esewa, "Configure eSewa first");
      const { productCode, secretKey } = esewa;
      const total = rupees(amountPaisa);
      const signed = {
        total_amount: total,
        transaction_uuid: attemptId,
        product_code: productCode,
      };
      const payload = Object.entries(signed)
        .map(([key, value]) => key + "=" + value)
        .join(",");
      const fields = {
        ...signed,
        amount: total,
        tax_amount: "0",
        product_service_charge: "0",
        product_delivery_charge: "0",
        success_url: returnUrl,
        failure_url: secureURL(input.failureUrl ?? returnUrl),
        signed_field_names: Object.keys(signed).join(","),
        signature: createHmac("sha256", secretKey)
          .update(payload)
          .digest("base64"),
      };
      const url = sandbox
        ? "https://rc-epay.esewa.com.np/api/epay/main/v2/form"
        : "https://epay.esewa.com.np/api/epay/main/v2/form";
      return {
        receipt: { ...identity, provider, productCode },
        action: { type: "post", url, fields },
      };
    }
    requireInput(provider === "khalti" && khalti, "Configure Khalti first");
    requireInput(
      amountPaisa >= 1000 && input.description?.trim(),
      "Khalti requires a description and at least NPR 10",
    );
    const { pidx, payment_url } = await request(base + "initiate/", {
      return_url: returnUrl,
      website_url: khalti.websiteUrl,
      amount: amountPaisa,
      purchase_order_id: attemptId,
      purchase_order_name: input.description,
    });
    if (
      typeof pidx !== "string" ||
      !pidx.trim() ||
      typeof payment_url !== "string" ||
      !URL.canParse(payment_url)
    ) {
      throw new PaymentError("gateway", "Invalid Khalti checkout");
    }
    const destination = new URL(payment_url);
    if (
      destination.protocol !== "https:" ||
      !destination.hostname.endsWith(".khalti.com") ||
      destination.searchParams.get("pidx") !== pidx
    ) {
      throw new PaymentError(
        "gateway",
        "Unexpected Khalti checkout destination",
      );
    }
    return {
      receipt: { ...identity, provider, pidx },
      action: { type: "redirect", url: payment_url },
    };
  }

  async function verify(receipt: Receipt): Promise<Verification> {
    const { amountPaisa, attemptId } = receipt;
    checkIdentity(receipt);
    match(receipt.mode === mode);
    if (receipt.provider === "esewa") {
      requireInput(esewa, "Configure eSewa first");
      match(esewa.productCode === receipt.productCode);
      const query = new URLSearchParams({
        product_code: esewa.productCode,
        transaction_uuid: attemptId,
        total_amount: rupees(amountPaisa),
      });
      const host = sandbox ? "https://rc.esewa.com.np" : "https://esewa.com.np";
      const result = await request(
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
    requireInput(
      receipt.provider === "khalti" && khalti && receipt.pidx?.trim(),
      "Khalti requires a saved pidx",
    );
    const { pidx } = receipt;
    const result = await request(base + "lookup/", { pidx });
    match(result.pidx === pidx);
    switch (result.status) {
      case "Completed":
        match(result.total_amount === amountPaisa && result.refunded !== true);
        return paid(result.transaction_id);
      case "Initiated":
      case "Pending":
        return { status: "pending" };
      case "Expired":
        return { status: "expired" };
      case "User canceled":
        return { status: "cancelled" };
      case "Refunded":
        return { status: "refunded" };
      default:
        return { status: "review" };
    }
  }

  return { checkout, verify };
}
