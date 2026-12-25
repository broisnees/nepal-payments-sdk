---
name: nepal-payments-sdk
description: Add eSewa, Khalti, Fonepay web or NEPALPAY QR to a Node.js website using Nepal Payments SDK. Use for TypeScript checkout, verification and reconciliation with this package.
---

Use the application's existing server and database. Install the [versioned package](https://sdk.discerns.app/docs/) using the project's package manager. Check the installed declarations before editing an existing integration.

1. Create one server-only client with createPayments. Choose sandbox for development. Configure only enabled accounts using the merchant's own secrets. See the [gateway guides](https://sdk.discerns.app/docs/checkout/). Only eSewa accepts the sandbox shortcut esewa: true.
2. Authenticate the order owner, compute integer paisa from stored prices and reserve a unique attempt. A 24-character random hex ID fits all four gateways. Use a trusted HTTPS return origin with the attempt ID in the path for browser flows.
3. Call payments.checkout({ provider, amountPaisa, attemptId, returnUrl }). Persist receipt against the attempt before returning action. Render post with escaped hidden inputs, redirect with the gateway URL, or qr with the image or encoded text.
4. On return or bounded polling, load the stored receipt and call payments.verify(receipt). Only paid permits fulfilment. Enforce unique provider transaction IDs and atomically enqueue fulfilment once per order. Reconcile duplicate payments, review and mismatch results. Preserve pending attempts across timeouts.
5. Mock the configured fetch for tests. Cover forged return parameters, repeated verification, expired attempts and an amount mismatch. Report separately which merchant sandbox calls actually ran. Never initiate a real charge for a test.
