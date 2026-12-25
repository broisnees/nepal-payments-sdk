---
name: nepal-payments-direct
description: Integrate eSewa, Khalti, Fonepay, NEPALPAY QR, connectIPS, NPX, Hamro Pay, CyberSource or GetPay directly into a website without the Nepal Payments SDK. Use for native gateway requests, signing and server-side verification in any backend language.
---

Use the site's existing HTTP and cryptography libraries. Check the merchant's current contract for endpoints, authentication and signing examples. Keep credentials and keys in server configuration. Separate sandbox and live records.

Create an attempt for an authenticated order with the server-calculated total in integer paisa. Store the expected gateway, merchant, amount and unique reference before starting payment. Format NPR with exact decimal arithmetic. Allow only configured return origins.

- eSewa ePay v2 — HMAC-SHA256 the ordered total_amount, transaction_uuid and product_code name=value pairs joined by commas. Base64 the signature and submit the signed form. Query transaction status from the server with the original fields. Require COMPLETE, matching identity and amount, and a reference ID.
- [Khalti](https://docs.khalti.com/khalti-epayment/) — initiate with the private key and amount in paisa. Persist the returned pidx before redirecting to payment_url. Look up the saved pidx. Require Completed with matching pidx and total_amount, a transaction ID and no refund.
- Fonepay web — obtain the bank's web checkout and merchant verification specifications. Sign PID, MD, PRN, AMT, CRN, DT, R1, R2, RU in that order using the required HMAC-SHA512 format before URL encoding. Verify through the merchant API using the saved PRN. Check success, merchant, amount and trace ID. Sign the exact request bytes sent.
- NEPALPAY QR — sign the bank-specified dynamic QR payload with the registered private key. Save validationTraceId before displaying the QR. Query the merchant transaction report. Check the matching bill, merchant, amount and currency. Require one settled debit and credit. Reconcile multiple debits, deferred credits and reversals.

Treat browser data as untrusted. Recheck pending attempts with bounded backoff. Reconcile ambiguous initiations before retrying. Commit the provider transaction ID and fulfilment event once per order. Test against provider fixtures, mismatched totals, forged callbacks and concurrent returns before merchant sandbox testing.

- connectIPS — sign the bank's ordered fields using RSA-SHA256. Use integer paisa, a 20-character ID and the Nepal date. Verify through validatetxn with the registered app.
- NPX OnePG — sign the sorted field values, store ProcessId, submit a multipart form and match currency, process, reference and amount through CheckTransactionStatus.
- Hamro Pay — sign the session request and form separately. The transaction request uses paisa while completed lookup amounts use rupees.
- CyberSource Secure Acceptance — sign sale fields and validate the signed response field list, HMAC, profile, UUID, reference, amount, currency and decision. Reject duplicate fields.
- GetPay — use the bank browser bundle and check merchant-status on the server. Require independent merchant confirmation before fulfilment. The public operator key cannot establish ownership.

For Fonepay Dynamic QR, confirm the bank enables QR generation, QR status and transaction lookup. Sign the amount, PRN, merchant code and both remarks in order. Verify the merchant, PRN, trace and amount server-side, using transaction lookup when QR status lacks the amount. For NEPALPAY Static QR use initiation type 11, omitting the amount from the token and request. Reconcile each settled payment separately using the merchant report. A reusable QR trace cannot identify an individual order.

For Fonepay Static QR confirm the thirdPartyStaticQrDownload contract and reference format with the merchant bank first. Reuse the bank-issued QR and reconcile each credit separately. A download reference cannot identify individual payments.
