import { getpay } from "./getpay.ts";
import { cybersource } from "./cybersource.ts";
import { npx } from "./npx.ts";
import { hamropay } from "./hamropay.ts";
import { connectips } from "./connectips.ts";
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
  FonepayQRCheckout,
  FonepayQRResult,
  StaticQRInput,
  FonepayStaticQRInput,
  StaticQRResult,
  QR,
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
  const origins =
    options.allowedReturnOrigins &&
    new Set(
      options.allowedReturnOrigins.map(
        (value) => new URL(secureURL(value)).origin,
      ),
    );
  function callbackUrl(value: string) {
    const url = secureURL(value);
    requireInput(
      !origins || origins.has(new URL(url).origin),
      "Unapproved return origin",
    );
    return url;
  }
  const accounts = {
    getpay: options.getpay && getpay(options.getpay, mode, send),
    cybersource: options.cybersource && cybersource(options.cybersource, mode),
    npx: options.npx && npx(options.npx, mode, send),
    hamropay: options.hamropay && hamropay(options.hamropay, mode, send),
    connectips:
      options.connectips && connectips(options.connectips, mode, send),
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
  ): Promise<
    T extends FonepayQRCheckout
      ? FonepayQRResult
      : ResultByProvider[T["provider"]]
  >;
  async function checkout(input: Checkout): Promise<CheckoutResult> {
    const { provider, attemptId, amountPaisa } = input;
    const attempt = { mode, attemptId, amountPaisa };
    checkIdentity(attempt);
    const description = input.description ?? attemptId;
    requireInput(
      typeof description === "string" && description.trim(),
      "Expected a description",
    );
    if (input.flow !== undefined) {
      requireInput(
        input.provider === "fonepay" && input.flow === "dynamic-qr",
        "Unknown checkout flow",
      );
      return configured(accounts.fonepay).dynamicQR(attempt, description);
    }
    if (provider === "nepalpay")
      return configured(accounts.nepalpay).checkout(attempt, description);
    const url = callbackUrl(input.returnUrl);
    switch (provider) {
      case "getpay":
        return configured(accounts.getpay).checkout(attempt, url);
      case "cybersource":
        return configured(accounts.cybersource).checkout(
          attempt,
          url,
          input.billing,
        );
      case "npx":
        return configured(accounts.npx).checkout(attempt, url);
      case "hamropay":
        return configured(accounts.hamropay).checkout(
          attempt,
          url,
          description,
        );
      case "connectips":
        return configured(accounts.connectips).checkout(attempt, description);
      case "esewa":
        return configured(accounts.esewa).checkout(
          attempt,
          url,
          input.failureUrl === undefined
            ? undefined
            : callbackUrl(input.failureUrl),
        );
      case "khalti":
        return configured(accounts.khalti).checkout(attempt, url, description);
      case "fonepay":
        return configured(accounts.fonepay).checkout(attempt, url, description);
      default:
        throw new PaymentError("input", "Unknown provider");
    }
  }

  async function verify(
    receipt: Receipt,
    callback?: Readonly<Record<string, string>>,
  ): Promise<Verification> {
    checkIdentity(receipt);
    match(receipt.mode === mode);
    switch (receipt.provider) {
      case "getpay":
        return configured(accounts.getpay).verify(receipt, callback);
      case "cybersource":
        return configured(accounts.cybersource).verify(receipt, callback);
      case "npx":
        return configured(accounts.npx).verify(receipt);
      case "hamropay":
        return configured(accounts.hamropay).verify(receipt);
      case "connectips":
        return configured(accounts.connectips).verify(receipt);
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
  function staticQR<T extends StaticQRInput>(
    input: T,
  ): Promise<T extends FonepayStaticQRInput ? { action: QR } : StaticQRResult>;
  async function staticQR(input: StaticQRInput): Promise<{ action: QR }> {
    requireInput(
      input.amountPaisa === undefined,
      "Static QR cannot specify an amount",
    );
    if (input.provider === "fonepay")
      return configured(accounts.fonepay).staticQR(input.prn);
    requireInput(
      input.provider === "nepalpay",
      "Unsupported static QR provider",
    );
    return configured(accounts.nepalpay).staticQR(input);
  }
  return { checkout, verify, staticQR };
}
