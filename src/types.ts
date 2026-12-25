export type Mode = "sandbox" | "production";
export type Provider =
  | "esewa"
  | "khalti"
  | "fonepay"
  | "nepalpay"
  | "connectips"
  | "hamropay"
  | "npx"
  | "cybersource"
  | "getpay";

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
  connectips?: ConnectIPSConfig;
  hamropay?: HamroPayConfig;
  npx?: NPXConfig;
  cybersource?: CyberSourceConfig;
  getpay?: GetPayConfig;
  allowedReturnOrigins?: readonly string[];
  fetch?: typeof fetch;
};

export interface Order {
  attemptId: string;
  amountPaisa: number;
  description?: string;
}
export type FonepayQRCheckout = Order & {
  provider: "fonepay";
  flow: "dynamic-qr";
  returnUrl?: never;
};
export type FonepayQRResult = {
  receipt: FonepayReceipt & { flow: "dynamic-qr" };
  action: QR;
};
export type FonepayStaticQRInput = {
  provider: "fonepay";
  prn: string;
  amountPaisa?: never;
};
export type StaticQRInput = FonepayStaticQRInput | NepalpayStaticQRInput;
export type NepalpayStaticQRInput = {
  provider: "nepalpay";
  billNumber: string;
  description?: string;
  amountPaisa?: never;
};
export type StaticQRResult = { action: QR; validationTraceId: string };
export type Checkout =
  | FonepayQRCheckout
  | (Order & { flow?: never } & (
        | { provider: "nepalpay"; returnUrl?: string }
        | { provider: "cybersource"; billing: Billing; returnUrl: string }
        | {
            provider: Exclude<Provider, "cybersource">;
            returnUrl: string;
            failureUrl?: string;
          }
      ));

export interface Attempt {
  attemptId: string;
  amountPaisa: number;
  mode: Mode;
}
export type EsewaReceipt = Attempt & { provider: "esewa"; productCode: string };
export type KhaltiReceipt = Attempt & { provider: "khalti"; pidx: string };
export type FonepayReceipt = Attempt & {
  provider: "fonepay";
  flow?: "dynamic-qr";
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
  | NepalpayReceipt
  | ConnectReceipt
  | HamroReceipt
  | NPXReceipt
  | CyberReceipt
  | GetPayReceipt;

export type Post = {
  type: "post";
  url: string;
  enctype?: "multipart/form-data";
  fields: Record<string, string>;
};
export type Redirect = { type: "redirect"; url: string };
export type QR = { type: "qr"; text: string; imageBase64?: string };

export interface ResultByProvider {
  connectips: { receipt: ConnectReceipt; action: Post };
  hamropay: { receipt: HamroReceipt; action: Post };
  npx: { receipt: NPXReceipt; action: Post };
  cybersource: { receipt: CyberReceipt; action: Post };
  getpay: { receipt: GetPayReceipt; action: GetPayAction };
  esewa: { receipt: EsewaReceipt; action: Post };
  khalti: { receipt: KhaltiReceipt; action: Redirect };
  fonepay: { receipt: FonepayReceipt; action: Redirect };
  nepalpay: { receipt: NepalpayReceipt; action: QR };
}
export type CheckoutResult = ResultByProvider[Provider] | FonepayQRResult;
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

export interface ConnectIPSConfig {
  merchantId: number;
  appId: string;
  appName: string;
  password: string;
  privateKeyPem: string;
}
export interface HamroPayConfig {
  merchantId: string;
  clientId: string;
  apiKey: string;
  clientSecret: string;
  gatewayUrl?: string;
}
export interface NPXConfig {
  merchantId: string;
  merchantName: string;
  username: string;
  password: string;
  secretKey: string;
}
export interface CyberSourceConfig {
  profileId: string;
  accessKey: string;
  secretKey: string;
}
export interface Billing {
  firstName: string;
  lastName: string;
  email: string;
  address: string;
  city: string;
}
export interface GetPayConfig {
  papInfo: string;
  oprKey: string;
  websiteDomain: string;
  businessName: string;
  imageUrl: string;
}
export type ConnectReceipt = Attempt & {
  provider: "connectips";
  merchantId: number;
  appId: string;
};
export type HamroReceipt = Attempt & {
  provider: "hamropay";
  merchantId: string;
  sessionId: string;
};
export type NPXReceipt = Attempt & {
  provider: "npx";
  merchantId: string;
  processId: string;
};
export type CyberReceipt = Attempt & {
  provider: "cybersource";
  profileId: string;
};
export type GetPayReceipt = Attempt & { provider: "getpay"; papInfo: string };
export type GetPayAction = {
  type: "getpay";
  options: GetPayConfig & {
    insKey: string;
    clientRequestId: string;
    price: number;
    currency: "NPR";
    baseUrl: string;
    callbackUrl: { successUrl: string; failUrl: string };
  };
};
