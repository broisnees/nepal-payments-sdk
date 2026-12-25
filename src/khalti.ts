import type {
  Attempt,
  KhaltiConfig,
  KhaltiReceipt,
  Mode,
  ResultByProvider,
  Verification,
} from "./types.ts";
import {
  match,
  paid,
  PaymentError,
  request,
  requireInput,
  secureURL,
} from "./shared.ts";

export function khalti(config: KhaltiConfig, mode: Mode, send: typeof fetch) {
  const { secretKey, websiteUrl } = config;
  requireInput(secretKey?.trim(), "Missing Khalti secret");
  secureURL(websiteUrl);
  const sandbox = mode === "sandbox";
  const base = sandbox
    ? "https://dev.khalti.com/api/v2/epayment/"
    : "https://khalti.com/api/v2/epayment/";

  function post(path: "initiate/" | "lookup/", body: object) {
    return request(
      send,
      base + path,
      {
        method: "POST",
        headers: {
          Authorization: "Key " + secretKey,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
      },
      path === "lookup/",
    );
  }
  async function checkout(
    identity: Attempt,
    returnUrl: string,
    description: string,
  ): Promise<ResultByProvider["khalti"]> {
    const { attemptId, amountPaisa } = identity;
    requireInput(amountPaisa >= 1000, "Khalti requires at least NPR 10");
    const { pidx, payment_url } = await post("initiate/", {
      return_url: returnUrl,
      website_url: websiteUrl,
      amount: amountPaisa,
      purchase_order_id: attemptId,
      purchase_order_name: description,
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
      destination.origin !==
        (sandbox ? "https://test-pay.khalti.com" : "https://pay.khalti.com") ||
      destination.username ||
      destination.password ||
      destination.searchParams.getAll("pidx").length !== 1 ||
      destination.searchParams.get("pidx") !== pidx
    ) {
      throw new PaymentError(
        "gateway",
        "Unexpected Khalti checkout destination",
      );
    }
    return {
      receipt: { ...identity, provider: "khalti", pidx },
      action: { type: "redirect", url: payment_url },
    };
  }

  async function verify(receipt: KhaltiReceipt): Promise<Verification> {
    const { amountPaisa } = receipt;
    requireInput(receipt.pidx?.trim(), "Missing Khalti pidx");
    const { pidx } = receipt;
    const result = await post("lookup/", { pidx });
    match(result.pidx === pidx);
    switch (result.status) {
      case "Completed":
        match(result.total_amount === amountPaisa && result.refunded === false);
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
