export const gateways = [
  ["esewa", "eSewa", "Wallet · Signed form", "#439c33", "e"],
  ["khalti", "Khalti by IME", "Wallet · Redirect", "#713bb0", "K"],
  ["fonepay", "Fonepay", "Web checkout · Redirect", "#cf2031", "f"],
  ["connectips", "connectIPS", "Bank transfer · Signed form", "#245595", "c"],
  ["cybersource", "CyberSource", "Cards · Hosted checkout", "#303f87", "C"],
  ["npx", "NPX", "OnePG · Bank and wallet picker", "#126d82", "N"],
  ["nepalpay", "NEPALPAY QR", "Bank apps · Dynamic QR", "#0075b5", "QR"],
  ["hamropay", "Hamro Pay", "Wallet · Session form", "#d72935", "ह"],
  ["getpay", "GetPay", "Cards · Manual review", "#493bb7", "g"],
];
const extra = [
  [
    "connectips",
    "Register your return routes with NCHL through your bank. Use a numeric merchant ID, the app credentials and the RSA signing key in PEM format (2048 bits or stronger). Your bank controls the return URLs. The common returnUrl input does not override them.",
    "merchantId: Number(env.IPS_ID), appId: env.IPS_APP!,\n    appName: env.IPS_NAME!, password: env.IPS_PASSWORD!,\n    privateKeyPem: env.IPS_PEM!",
    "Use at most 20 characters for the attempt and 50 for the description. Avoid commas and equals signs in signed text. The SDK signs the Nepal date and amount in paisa. Submit every field to the returned login page unchanged.",
    "Look up the saved attempt using TXNID. The SDK calls validatetxn and compares the merchant, app, reference and exact paisa amount. The transaction ID returned by this integration is the merchant attempt ID. Investigate persistent ERROR results with your bank.",
    "https://doc.connectips.com/docs/connectIPS-Gateway/merchant-interface",
  ],
  [
    "hamropay",
    "Request a merchant ID, client ID, API key and client secret. Production also needs gatewayUrl, the complete bank-issued HTTPS form action ending in /api/checkout. The SDK supplies the sandbox URL.",
    "merchantId: env.HAMRO_MERCHANT!, clientId: env.HAMRO_CLIENT!,\n    apiKey: env.HAMRO_KEY!, clientSecret: env.HAMRO_SECRET!",
    "Keep the ID within 25 characters. Checkout creates a session and signs the form token on your server. Store the session ID inside the receipt. Post the fields promptly. When the session expires, check its status before creating another attempt.",
    "Use MerchantTxnId to locate the receipt. The signed lookup compares the COMPLETED amount in rupees with the saved paisa value. If trackingId is empty, the SDK uses your attempt ID. Treat a webhook as a signal to look up the transaction.",
    "https://hamropay.com.np/checkout/developer/reference/",
  ],
  [
    "npx",
    "Ask Nepal Payment Solution for your OnePG agreement and merchant credentials. Confirm the API and gateway hosts with your onboarding sheet. Register a notification route separately from your browser return route.",
    "merchantId: env.NPX_ID!, merchantName: env.NPX_NAME!,\n    username: env.NPX_USER!, password: env.NPX_PASSWORD!,\n    secretKey: env.NPX_SECRET!",
    "The SDK signs GetProcessId and stores ProcessId on the receipt. Submit the returned form with action.enctype set to multipart/form-data. Preserve the formatted amount and all field names. The buyer picks an enabled bank or wallet.",
    "Both return and notification parameters are untrusted. Use MerchantTxnId to find the attempt. CheckTransactionStatus must report Success with matching process, ID, NPR currency and amount. After a durable final update acknowledge with received or already received according to the merchant agreement. Retry unresolved lookups separately.",
    "https://nepalpayment.com/",
  ],
  [
    "cybersource",
    "This integration targets Secure Acceptance Hosted Checkout for existing NPR sale profiles with Nepal billing addresses. Confirm availability with your acquirer. Unified Checkout and REST credentials use different protocols. Set up a Merchant POST URL for notifications.",
    "profileId: env.CYBS_PROFILE!, accessKey: env.CYBS_ACCESS!,\n    secretKey: env.CYBS_SECRET!",
    "Send the signed fields to the hosted page. Collect the billing details shown in the example on your site. Keep card numbers and security codes on the hosted page. Do not log this form. Use an attempt ID up to 50 characters. Signed billing values must be comma-free.",
    "Pass the original URL-encoded POST fields as a string record. Reject duplicate keys before conversion. The SDK checks the signed field list, HMAC, profile, sale, reference, UUID, currency, requested and authorized amounts and transaction ID. A missing or invalid signature stops verification. Reconcile REVIEW in Business Center.",
    "https://developer.cybersource.com/",
  ],
  [
    "getpay",
    "Use the operator-hosted browser product. Register your website origin and obtain the bank-approved bundle URL, papInfo and public operator key. The SDK supports JSON return tokens. Keep any private bank credentials off the page.",
    'papInfo: env.GETPAY_PAP!, oprKey: env.GETPAY_PUBLIC_KEY!,\n    websiteDomain: "https://shop.example",\n    businessName: "Tea shop", imageUrl: "https://shop.example/shop.png"',
    "Load the approved bundle on the checkout and payment pages. Pass action.options to the browser library, add onSuccess to navigate to the payment page and onError to show a retry message. Call new GetPay(options).initialize(). Provide a div with id checkout on the payment page. The return origin must match websiteDomain.",
    "Read token from the return query or fragment and POST it securely to your backend. The SDK checks the token format, calls merchant-status and matches the client ID, NPR and amount. The public operator key cannot prove merchant ownership. Even SUCCESS returns review. Confirm the transaction in your merchant portal before fulfilling. This path never returns paid.",
    "https://getpay.global/web-integration/",
  ],
];
export async function guides(code) {
  return Promise.all(
    extra.map(async ([id, setup, config, checkout, verification, link]) => {
      const [, name, kind] = gateways.find((g) => g[0] === id);
      const billing =
        id === "cybersource"
          ? `
  billing: {
    firstName: "Sita", lastName: "Shah",
    city: "Patan", address: "Market Road",
    email: "buyer@example.com",
  },`
          : "";
      const callback =
        id === "cybersource"
          ? ", signedPostFields"
          : id === "getpay"
            ? ", { token }"
            : "";
      return [
        id,
        name,
        `<p>${kind}. Use <code>${id}</code> in your server configuration and checkout request.</p>
<h2>Before you start</h2><p>${setup} <a href="${link}">Provider site ↗</a></p>
<h2>Configure the client</h2><p>Load the environment values on your server. Replace shop.example with your registered HTTPS origin.</p>
${await code(
  `import { createPayments } from "nepal-payments-sdk";
import { randomBytes } from "node:crypto";

const env = process.env;
const payments = createPayments({
  mode: "sandbox",
  allowedReturnOrigins: ["https://shop.example"],
  ${id}: {
    ${config}
  },
});`,
  "payments.ts",
)}
<h2>Start checkout</h2><p>Reserve this ID against the authenticated order before checkout. Replace the sample total with your stored price in paisa.</p>
${await code(
  `const attemptId = randomBytes(10).toString("hex");
const { receipt, action } = await payments.checkout({
  provider: "${id}",
  attemptId,
  amountPaisa: 12550,
  returnUrl: "https://shop.example/return/" + attemptId,${billing}
});`,
  "checkout.ts",
)}
<p>Save receipt on your server. Send only action to the browser. ${checkout}</p>
<h2>Confirm the payment</h2><p>${verification}</p>
${await code(
  `// Load savedReceipt from your database.
const result = await payments.verify(savedReceipt${callback});`,
  "verify.ts",
)}
<p>Follow the <a href="/docs/security/">production checklist</a>. Run a complete merchant sandbox test before switching environments.</p>`,
      ];
    }),
  );
}
