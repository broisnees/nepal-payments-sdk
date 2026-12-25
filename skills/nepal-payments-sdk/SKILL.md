---
name: nepal-payments-sdk
description: Add eSewa, Khalti by IME, Fonepay, NEPALPAY QR, connectIPS, NPX, Hamro Pay or CyberSource to any JavaScript or TypeScript server using Nepal Payments SDK. Use for TypeScript checkout, verification and reconciliation with this package.
---

Use the application's existing framework, server and database. The SDK runs on Node.js, Bun, Deno and Cloudflare Workers. Follow the [framework examples](https://sdk.discerns.app/docs/frameworks/) for the route code. Install the [versioned package](https://sdk.discerns.app/docs/) using the project's package manager. Check the installed declarations before editing an existing integration.

1. Create one server-only client with createPayments. Choose sandbox for development. Configure only enabled accounts using the merchant's own secrets. See the [gateway guides](https://sdk.discerns.app/docs/checkout/). Only eSewa accepts the sandbox shortcut esewa: true.
2. Authenticate the order owner, compute integer paisa from stored prices and reserve a unique attempt. Use a 20-character random hex ID and configure allowedReturnOrigins. Use a trusted HTTPS return origin with the attempt ID in the path for browser flows.
3. Call payments.checkout({ provider, amountPaisa, attemptId, returnUrl }). Persist receipt against the attempt before returning action. Render post with escaped hidden inputs, redirect with the gateway URL, or qr with the image or encoded text.
4. On return or bounded polling, load the stored receipt and call payments.verify(receipt). Only paid permits fulfilment. Enforce unique provider transaction IDs and atomically enqueue fulfilment once per order. Reconcile duplicate payments, review and mismatch results. Preserve pending attempts across timeouts.
5. On a gateway error, log error.cause on the server and never send it to the buyer. Mock the configured fetch for tests. Cover forged return parameters, repeated verification, expired attempts and an amount mismatch. Report separately which merchant sandbox calls actually ran. Never initiate a real charge for a test.

On Cloudflare Workers set nodejs_compat with a compatibility date of 2024-09-23 or later, and use SDK 0.8.1 or later. Earlier versions fail every gateway request there.

Read the [gateway Markdown](https://sdk.discerns.app/llms.txt) for the selected product. NPX requires action.enctype. CyberSource requires billing and signed POST fields as the second verify argument.

For Fonepay Dynamic QR use checkout with provider "fonepay" and flow "dynamic-qr". For NEPALPAY Dynamic QR use provider "nepalpay". Omit returnUrl for both, save the receipt and encode action.text unchanged. For a reusable NEPALPAY counter code, call payments.staticQR({ provider: "nepalpay", billNumber }) once without an amount. Store validationTraceId separately. Reconcile each settled bank credit by amount and unique transaction ID. Never pass a static QR to verify.

Fonepay Static QR is experimental. Confirm merchant access before using payments.staticQR({ provider: "fonepay", prn }) on the server. Encode action.text unchanged. Reconcile each settled credit separately. Never treat a download PRN as payment proof.
