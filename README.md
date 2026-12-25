# Nepal Payments SDK

Accept eSewa and Khalti payments from your Node.js server using your own merchant account. Two methods cover the basic flow. `checkout()` prepares the buyer's next step. `verify()` checks the payment directly with the gateway.

This is an early TypeScript implementation with zero runtime dependencies. Local tests use simulated gateway responses. Live payments have not been validated.

## Try it locally

Use Node.js 22.18 or later. Build the package from source while the registry release is pending.

```sh
git clone https://github.com/broisnees/nepal-payments-sdk.git
cd nepal-payments-sdk
npm ci
npm run test:package
```

This compiles and runs [the checkout example](examples/checkout.ts) in a temporary app. Expect `esewa post 125.50`. No payment request is sent.

To use the SDK in your own project, run `npm pack` in this directory. From your app, run `npm install /path/to/nepal-payments-sdk-0.2.0.tgz`.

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

For production, set `mode: "production"` and supply merchant credentials for each gateway. Replace `esewa: true` with `esewa: { productCode, secretKey }`. Keep credentials on the server. Consult the [eSewa](https://developer.esewa.com.np/pages/Epay) and [Khalti](https://docs.khalti.com/khalti-epayment/) integration guides before going live.

## Development

Run `npm run typecheck`, `npm test` and `npm run test:package` before submitting changes.

[MIT license](LICENSE)
