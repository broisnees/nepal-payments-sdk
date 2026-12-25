import {readFileSync} from "node:fs";

export async function operations(code){
return [
["attempts","Orders and receipts",`<p>Keep the order, each checkout attempt and the final payment separate. A buyer may try two gateways for one basket, and both payments can arrive.</p>
<h2>Before checkout</h2><p>Authenticate the buyer and read the total from your server. Reserve a unique attempt against the order before contacting a gateway. Disable the button while checkout is loading. If a buyer still opens two attempts, record both payments and fulfil once.</p>
<h2>What to save</h2><dl><dt>Order</dt><dd>Owner, order ID, currency, expected total in integer paisa and current fulfilment state.</dd><dt>Attempt</dt><dd>Unique attempt ID, order ID, gateway, merchant account, mode, expected amount, timestamps and the complete receipt returned by checkout. Keep the receipt server-side. Store credentials separately.</dd><dt>Payment</dt><dd>Verified transaction ID and its associated attempt. Scope uniqueness by environment, merchant account and gateway. Keep a second distinct credit for review even if the order has shipped.</dd></dl>
<h2>Tables and code</h2><p><a href="/docs/database/">Database setup</a> has a PostgreSQL schema and a store module that follow these rules.</p>
<h2>When the buyer returns</h2><ol><li>Look up the stored attempt using the route reference. Restrict order details to the buyer. Use the merchant client and mode that created the receipt.</li><li>Call <a href="/docs/verify/">verify</a> outside a database transaction. Only a paid result can trigger automatic fulfilment.</li><li>In one transaction lock the order and recheck the amount. Record the credit. An identical replay is safe to acknowledge. Flag a different payment against a paid order for review.</li><li>For the first valid payment, mark the order paid and enqueue delivery in the same commit. Use the order ID as the delivery worker’s idempotency key.</li></ol>
<h2>When no buyer returns</h2><p>For gateways with server lookup, <a href="/docs/pending/">check saved receipts on a schedule</a>. CyberSource requires signed response fields. Use the merchant report if evidence is missing. A static QR has no per-order receipt.</p>`],
["testing","Sandbox testing",`<p>Run the SDK locally with a simulated eSewa response, then test the real handoff using your merchant sandbox.</p>
<h2>Run an offline test</h2><p>Install <code>nepal-payments-sdk</code>. Save the following as <code>sandbox-test.mjs</code>. The injected fetch function supplies every response locally. Keep it confined to tests.</p>
${await code(readFileSync("sandbox-test.mjs","utf8").trim(),"sandbox-test.mjs","js")}
${await code("node sandbox-test.mjs","Terminal","bash")}
<p>With Bun, use <code>bun sandbox-test.mjs</code>. With Deno, use <code>deno run -A sandbox-test.mjs</code>. Expect <code>Passed: pending, paid, wrong amount</code>. This checks local behaviour. It cannot validate gateway credentials, callback routing or settlement.</p>
<h2>Test with a merchant sandbox</h2><p>Remove the mock fetch. Keep sandbox mode. Use the <a href="/docs/esewa/">eSewa guide</a> or your bank-issued test credentials and an HTTPS callback that reaches your server. Record the attempt ID, observed status and fulfilment count for each case.</p>
<dl><dt>Complete a purchase</dt><dd>Check the displayed amount, match the provider record and confirm exactly one delivery.</dd><dt>Cancel or close the tab</dt><dd>Keep delivery blocked until server verification succeeds. Check that a later confirmed credit is still recorded.</dd><dt>Repeat the callback</dt><dd>Run two handlers concurrently against one saved attempt. Check for a single credit and delivery.</dd><dt>Simulate a timeout</dt><dd>Make a test fetch reject. Expect a gateway error and an unresolved attempt. Recover by checking the existing transaction.</dd></dl>
<h2>Release criteria</h2><p>Keep test and production accounts separate. Confirm the bank has enabled each product, including QR access. Review the <a href="/docs/security/">production checklist</a> before enabling live payments.</p>`],
["errors","Errors and recovery",`<p>Verification can return a status or throw a PaymentError. Keep an unresolved order open until you have reliable payment evidence.</p>
<h2>Handle exceptions</h2><p>This helper accepts a configured client and a saved receipt for a server lookup, such as eSewa or Khalti. It returns an application decision. Only the verified paid branch carries a transaction ID.</p>
${await code(`import { PaymentError } from "nepal-payments-sdk";

async function checkPayment(payments, receipt) {
  try {
    return await payments.verify(receipt);
  } catch (error) {
    if (!(error instanceof PaymentError)) throw error;
    if (error.code === "gateway") return { status: "unresolved" };
    return { status: "review", reason: error.code };
  }
}`,"check-payment.mjs","js")}
<h2>input</h2><p>Check the provider configuration, origin allowlist, mode and amount. Use integer paisa. For NPR 125.50 pass 12550. Fix invalid input before retrying.</p>
<h2>gateway</h2><p>The SDK could not establish a usable response. A network timeout, invalid JSON or rejected request may cause this. Each HTTP request has a 15-second timeout and a 1 MiB response limit. A timeout can occur after the provider received the request.</p><p>Retry a status lookup with bounded backoff within your merchant rate limit. After a checkout timeout, search for the original reference in the merchant portal before starting another payment.</p>
<h2>Find the cause</h2><p>When a request fails, <code>error.cause</code> holds the reason. It is either the runtime's own network or timeout error, or a short description with the HTTP status. The SDK's descriptions never quote the response body or a redirect address. Log the cause on your server and show the buyer your own message.</p>
${await code(`if (error instanceof PaymentError && error.code === "gateway") {
  console.error(error.message, error.cause);
  // Could not confirm the gateway response
  // Error: Gateway refused the request (HTTP 401)
}`,"check-payment.mjs","js")}
<dl><dt>Gateway refused the request</dt><dd>Check the credentials for HTTP 401 or 403. Retry a status lookup later for HTTP 5xx.</dd><dt>Gateway sent a redirect</dt><dd>The SDK never follows redirects. The gateway may have moved or may be under maintenance.</dd><dt>Gateway response is not JSON</dt><dd>Often a maintenance or firewall page.</dd><dt>TimeoutError</dt><dd>No complete answer within 15 seconds. The gateway may still have received the request.</dd></dl><p><code>error.cause</code> needs SDK 0.8.1 or later.</p>
<h2>mismatch</h2><p>Stop automatic processing. Compare the saved reference, merchant account, mode and amount with the merchant report. Keep the original receipt unchanged. Escalate discrepancies with the attempt ID and time, keeping secrets and raw callback bodies out of logs.</p>
<h2>Pending or review</h2><p>Pending can resolve on a later lookup. Review needs human attention. If the buyer reports a debit, match a settled credit by reference and amount before releasing goods. Record any extra payment separately. See <a href="/docs/attempts/">orders and receipts</a>.</p>`]
];
}
