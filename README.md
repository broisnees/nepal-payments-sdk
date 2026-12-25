# Nepal Payments SDK

Integrate eight Nepali payment options from any JavaScript or TypeScript server using your own merchant account. Two methods cover the basic flow. `checkout()` prepares the buyer's next step. `verify()` checks the payment directly with the gateway.

This is an early TypeScript implementation with zero runtime dependencies. Local tests use simulated gateway responses. Live payments have not been validated.

## Install

[Quickstart](https://sdk.discerns.app/docs/) · [eSewa](https://sdk.discerns.app/docs/esewa/) · [Khalti](https://sdk.discerns.app/docs/khalti/) · [Verification](https://sdk.discerns.app/docs/verify/) · [API reference](https://sdk.discerns.app/docs/api/)

```sh
npm install nepal-payments-sdk
```

## Try it locally

It runs on Node.js 22.18 or later, Bun, Deno and [Cloudflare Workers](https://sdk.discerns.app/docs/workers/). See [Any framework](https://sdk.discerns.app/docs/frameworks/) for Next.js, Hono, Express, SvelteKit, Nuxt, Astro and others. To build and test the package from source, run the following commands.

```sh
git clone https://github.com/broisnees/nepal-payments-sdk.git
cd nepal-payments-sdk
npm ci
npm run test:package
```

This compiles and runs [the checkout example](examples/checkout.ts) in a temporary app. Expect `esewa post 125.50`. No payment request is sent.

To use the SDK in your own project, run `npm pack` in this directory. From your app, run `npm install /path/to/nepal-payments-sdk-0.8.2.tgz`.

## Create a checkout

```ts
import { createPayments } from "nepal-payments-sdk";

const payments = createPayments({ mode: "sandbox", esewa: true });
const { receipt, action } = await payments.checkout({
  provider: "esewa",
  attemptId: crypto.randomUUID(),
  amountPaisa: 12550, // NPR 125.50
  returnUrl: "https://shop.example/return",
});
```

In a real app, authenticate the buyer and calculate the total from your database. Save a fresh attempt id against the order before checkout. Use a trusted return URL containing the attempt id.

**Save the receipt on your server** before handing the action to the browser. For eSewa, submit a POST form to `action.url` with every entry of `action.fields` as an escaped hidden input. Keep signed values unchanged.

## Switch providers

Configure the accounts you use once. Pass the gateway name to the same checkout call. For an ID that fits all eight providers, use `crypto.randomUUID().replaceAll("-", "").slice(0, 20)`.

| Provider | Browser action | Checkout requests from your server |
| --- | --- | --- |
| [eSewa](https://sdk.discerns.app/docs/esewa/) | POST the signed form | 0 |
| [Khalti](https://sdk.discerns.app/docs/khalti/) | Redirect | 1 |
| [Fonepay](https://sdk.discerns.app/docs/fonepay/) | Redirect, Dynamic QR or Static QR | 0 or 1 |
| [NEPALPAY QR](https://sdk.discerns.app/docs/nepalpay/) | Dynamic or Static QR | 1 |
| [connectIPS](https://sdk.discerns.app/docs/connectips/) | POST the signed form | 0 |
| [CyberSource](https://sdk.discerns.app/docs/cybersource/) | Secure Acceptance sale with Nepal billing | 0 |
| [NPX](https://sdk.discerns.app/docs/npx/) | Multipart form | 1 |
| [Hamro Pay](https://sdk.discerns.app/docs/hamropay/) | Session form | 1 |

Khalti by IME uses the Khalti integration. CyberSource requires billing at checkout and signed response fields in `verify(receipt, fields)`.

Use `allowedReturnOrigins` to restrict callbacks to your server's HTTPS origins. Read the [production checklist](https://sdk.discerns.app/docs/security/) and [agent documentation](https://sdk.discerns.app/llms.txt). Your app stores the receipt. There is no SDK account, proxy or hosted payment service.

### QR payments

Use your configured server client. For [Fonepay Dynamic QR](https://sdk.discerns.app/docs/fonepay/), reserve a fresh attempt ID and save the receipt before displaying the code. For NEPALPAY Dynamic QR, use `provider: "nepalpay"` and omit `flow`.

```ts
const { receipt, action } = await payments.checkout({
  provider: "fonepay",
  flow: "dynamic-qr",
  attemptId: crypto.randomUUID().replaceAll("-", "").slice(0, 20),
  amountPaisa: 12550,
});
```

Encode `action.text` as a QR. Call `payments.verify(receipt)` on the server. If Fonepay omits the requested amount, the SDK needs transaction lookup access to confirm the amount and trace.

For [Fonepay Static QR](https://sdk.discerns.app/docs/fonepay/#fonepay-static-qr), request the reusable merchant code once from your server. This download is experimental. Confirm the endpoint and PRN requirements with your bank and test the merchant identity before displaying the code.

```ts
const counterQR = await payments.staticQR({
  provider: "fonepay",
  prn: "COUNTER-01",
});
```

Encode `counterQR.action.text` unchanged. Check each settled credit against the bank report and record its unique transaction ID. The request reference cannot verify individual orders.

For [NEPALPAY Static QR](https://sdk.discerns.app/docs/nepalpay/), generate once per counter and reuse the QR. The buyer enters the amount. Reconcile each bank credit manually before fulfilling an order.

```ts
const counter = await payments.staticQR({
  provider: "nepalpay",
  billNumber: "STORE-01",
});
// Render counter.action.text and store counter.validationTraceId.
```

## Use Khalti

```ts
const payments = createPayments({
  mode: "sandbox",
  khalti: {
    secretKey: process.env.KHALTI_SECRET_KEY!,
    websiteUrl: "https://shop.example",
  },
});

const { receipt, action } = await payments.checkout({
  provider: "khalti",
  description: "Tea order",
  attemptId: crypto.randomUUID(),
  amountPaisa: 12550,
  returnUrl: "https://shop.example/return",
});
```

The receipt includes the Khalti pidx. Save it, then redirect the buyer to `action.url`. Configure both gateways on the same client if your shop offers both.

## Verify on return

Load the receipt from your database using the attempt id. Never accept a receipt from the browser. The SDK uses the gateway status API independently of callback parameters.

```ts
const result = await payments.verify(receipt);

if (result.status === "paid") {
  console.log(result.transactionId);
}
```

Only fulfil a paid order. Record its transaction id and enqueue fulfilment in a single database transaction, with a unique key on the order. Recheck pending attempts if the buyer closes the tab. Investigate review results and mismatches. Treat a checkout timeout as unresolved and avoid automatic retries.

For production, set `mode: "production"` and supply merchant credentials for each gateway. Replace `esewa: true` with `esewa: { productCode, secretKey }`. Keep credentials on the server. Consult the [eSewa](https://sdk.discerns.app/docs/esewa/) and [Khalti](https://docs.khalti.com/khalti-epayment/) integration guides before going live.

## Agent skills

Choose the [SDK skill](skills/nepal-payments-sdk/SKILL.md) or the [direct integration skill](skills/nepal-payments-direct/SKILL.md) for sites using provider APIs without the package.

## Development

Run `npm run typecheck`, `npm test` and `npm run test:package` before submitting changes.

## Website

After installing the SDK development dependencies, run `npm ci --prefix website` and `npm run build --prefix website`. This creates the static documentation and a packaged SDK in `website/dist`. Maintainers with Cloudflare access can deploy with `npm run deploy --prefix website` using Wrangler.

[MIT license](LICENSE)
