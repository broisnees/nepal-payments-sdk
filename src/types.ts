export type Mode = "sandbox" | "production";
export type Provider = "esewa" | "khalti" | "fonepay" | "nepalpay";

export interface EsewaConfig {
  productCode: string;
  secretKey: string;
}
export interface KhaltiConfig {
  secretKey: string;
  websiteUrl: string;
}
export interface FonepayConfig {
  merchantCode: string;
  secretKey: string;
  username: string;
  password: string;
  /** Optional bank-issued sandbox verification endpoint. */
  sandboxVerificationUrl?: string;
}
export interface NepalpayConfig {
  acquirerId: string;
  merchantId: string;
  merchantName: string;
  merchantCategoryCode: number;
  merchantCity: string;
  merchantPostalCode: string;
  storeLabel: string;
  terminalLabel: string;
  username: string;
  password: string;
  privateKeyPem: string;
}

export type Options = (
  | { mode: "sandbox"; esewa?: true | EsewaConfig }
  | { mode: "production"; esewa?: EsewaConfig }
) & {
  khalti?: KhaltiConfig;
  fonepay?: FonepayConfig;
  nepalpay?: NepalpayConfig;
  fetch?: typeof fetch;
};

export interface Order {
  attemptId: string;
  amountPaisa: number;
  description?: string;
}
export type Checkout = Order &
  (
    | { provider: "nepalpay"; returnUrl?: string }
    | { provider: Provider; returnUrl: string; failureUrl?: string }
  );

export interface Attempt {
  attemptId: string;
  amountPaisa: number;
  mode: Mode;
}
export type EsewaReceipt = Attempt & { provider: "esewa"; productCode: string };
export type KhaltiReceipt = Attempt & { provider: "khalti"; pidx: string };
export type FonepayReceipt = Attempt & {
  provider: "fonepay";
  merchantCode: string;
};
export type NepalpayReceipt = Attempt & {
  provider: "nepalpay";
  merchantId: string;
  acquirerId: string;
  validationTraceId: string;
};
export type Receipt =
  | EsewaReceipt
  | KhaltiReceipt
  | FonepayReceipt
  | NepalpayReceipt;

export type Post = {
  type: "post";
  url: string;
  fields: Record<string, string>;
};
export type Redirect = { type: "redirect"; url: string };
export type QR = { type: "qr"; text: string; imageBase64?: string };

export interface ResultByProvider {
  esewa: { receipt: EsewaReceipt; action: Post };
  khalti: { receipt: KhaltiReceipt; action: Redirect };
  fonepay: { receipt: FonepayReceipt; action: Redirect };
  nepalpay: { receipt: NepalpayReceipt; action: QR };
}
export type CheckoutResult = ResultByProvider[Provider];
export type Verification =
  | { status: "paid"; transactionId: string }
  | {
      status:
        | "pending"
        | "failed"
        | "cancelled"
        | "expired"
        | "refunded"
        | "review";
    };
