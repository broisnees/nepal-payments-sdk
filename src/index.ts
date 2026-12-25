import { esewa } from "./esewa.ts";
import { khalti } from "./khalti.ts";
import { fonepay } from "./fonepay.ts";
import { nepalpay } from "./nepalpay.ts";
import {
  PaymentError,
  checkIdentity,
  match,
  requireInput,
  secureURL,
} from "./shared.ts";
import type {
  Checkout,
  CheckoutResult,
  Options,
  Receipt,
  ResultByProvider,
  Verification,
} from "./types.ts";

export type * from "./types.ts";
export { PaymentError };

function configured<T>(account: T | undefined): T {
  requireInput(account, "Configure the selected provider first");
  return account;
}

export function createPayments(options: Options) {
  const { mode, fetch: send = globalThis.fetch } = options;
  requireInput(
    mode === "sandbox" || mode === "production",
    "Select sandbox or production",
  );
  const accounts = {
    esewa: options.esewa && esewa(options.esewa, mode, send),
    khalti: options.khalti && khalti(options.khalti, mode, send),
    fonepay: options.fonepay && fonepay(options.fonepay, mode, send),
    nepalpay: options.nepalpay && nepalpay(options.nepalpay, mode, send),
  };
  requireInput(
    Object.values(accounts).some(Boolean),
    "Configure a merchant account",
  );

  function checkout<T extends Checkout>(
    input: T,
  ): Promise<ResultByProvider[T["provider"]]>;
  async function checkout(input: Checkout): Promise<CheckoutResult> {
    const { provider, attemptId, amountPaisa } = input;
    const attempt = { mode, attemptId, amountPaisa };
    checkIdentity(attempt);
    const description = input.description ?? attemptId;
    requireInput(
      typeof description === "string" && description.trim(),
      "Expected a description",
    );
    if (provider === "nepalpay")
      return configured(accounts.nepalpay).checkout(attempt, description);
    const url = secureURL(input.returnUrl);
    switch (provider) {
      case "esewa":
        return configured(accounts.esewa).checkout(
          attempt,
          url,
          input.failureUrl,
        );
      case "khalti":
        return configured(accounts.khalti).checkout(attempt, url, description);
      case "fonepay":
        return configured(accounts.fonepay).checkout(attempt, url, description);
      default:
        throw new PaymentError("input", "Unknown provider");
    }
  }

  async function verify(receipt: Receipt): Promise<Verification> {
    checkIdentity(receipt);
    match(receipt.mode === mode);
    switch (receipt.provider) {
      case "esewa":
        return configured(accounts.esewa).verify(receipt);
      case "khalti":
        return configured(accounts.khalti).verify(receipt);
      case "fonepay":
        return configured(accounts.fonepay).verify(receipt);
      case "nepalpay":
        return configured(accounts.nepalpay).verify(receipt);
      default:
        throw new PaymentError("input", "Unknown provider");
    }
  }
  return { checkout, verify };
}
