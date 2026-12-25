import { readFileSync } from "node:fs";
import { table } from "./table.mjs";

const file = (name) => readFileSync("examples/" + name, "utf8").trim();

export async function handbook(code) {
  const show = (name, lang = "ts") => code(file(name), name, lang);
  return [
    [
      "database",
      "Database setup",
      `<p>Four PostgreSQL tables and one store module that keep a payment from being fulfilled twice.</p>
<p>The <a href="/docs/express/">Express</a> and <a href="/docs/nextjs/">Next.js</a> guides build on these files. I ran them against PostgreSQL with 12 simultaneous returns for one payment. The result was one payment row and one fulfilment event.</p>
<h2>Create the tables</h2><p>Save this as <code>schema.sql</code> and run it with <code>psql "$DATABASE_URL" -f schema.sql</code>. Amounts are whole paisa. An <code>integer</code> column holds up to about NPR 21 million, so use <code>bigint</code> for larger orders.</p>
${await show("schema.sql", "sql")}
${table(["Table", "One row for", "What it prevents"], [
  ["orders", "Each basket", "Paying a total that came from the browser"],
  ["payment_attempts", "Each time the buyer presses Pay", "Losing the receipt when the tab closes"],
  ["payments", "Each transaction ID reported by a gateway", "Counting one transaction twice"],
  ["fulfilment_events", "Each order ready to ship", "Delivering an order twice"],
])}
<p>Replace <code>orders</code> with your existing table if you have one. The store needs an ID, an owner, a total and a status. Use separate databases for sandbox and production.</p>
<h2>Add the store</h2><p>Install the driver, then save the module as <code>store.ts</code>.</p>
${await code("npm install nepal-payments-sdk pg\nnpm install --save-dev @types/pg", "Terminal", "bash")}
${await show("store.ts")}
<h2>How a repeated payment is handled</h2>
${table(["Situation", "recordPayment returns", "Order"], [
  ["First verified payment", "`fulfilled`", "Marked paid with one fulfilment event"],
  ["Same transaction ID again", "`already recorded`", "Unchanged"],
  ["Second payment for a paid order", "`needs review`", "Unchanged. The extra credit is saved for a refund."],
  ["Order total changed after checkout", "`needs review`", "Unchanged. Compare the totals by hand."],
])}
<p>A buyer can open several attempts for one order, for example eSewa first and Khalti after a failure. Both can be paid. Query <code>payments</code> for rows where <code>needs_review</code> is true and refund the extra one through the gateway's merchant panel.</p>
<h2>Deliver the order</h2><p>Have a worker read <code>fulfilment_events</code> and send the email, licence or parcel. Keep slow work out of the payment transaction, because it holds a lock on the order.</p>`,
    ],
    [
      "express",
      "Express",
      `<p>A complete Express 5 server for eSewa and Khalti, with checkout, return handling and storage.</p>
<h2>Install</h2><p>Use Node.js 22.18 or later. It runs these TypeScript files directly.</p>
${await code("npm install nepal-payments-sdk express pg\nnpm install --save-dev @types/express @types/pg", "Terminal", "bash")}
<p>Follow <a href="/docs/database/">Database setup</a> to create the tables and <code>store.ts</code>. Set <code>"type": "module"</code> in <code>package.json</code>, then add these variables.</p>
${await code("DATABASE_URL=postgres://localhost/shop\nAPP_ORIGIN=https://shop.example\nKHALTI_SECRET_KEY=", ".env", "bash")}
<h2>Create the payment module</h2><p>Save this as <code>payments.ts</code>. It is the only file that talks to the SDK. The server picks the provider from a fixed list and reads the price from the order.</p>
${await show("payments.ts")}
<h2>Add the routes</h2><p>Save this as <code>server.ts</code>. Supply <code>requireUser</code> in <code>auth.ts</code> from your own login system. It must return the signed-in user or reject the request.</p>
${await show("server.ts")}
<h2>Start payment from the page</h2><p>Save this as <code>public/pay.js</code>. It handles both form and redirect gateways. For QR gateways see <a href="/docs/checkout/#show-a-qr-code">Show a QR code</a>.</p>
${await show("pay.js", "js")}
${await code(`<button id="pay">Pay with eSewa</button>
<script type="module">
  import { pay } from "/pay.js";
  document.querySelector("#pay").onclick = () => pay("order-1", "esewa");
</script>`, "order.html", "html")}
<h2>Run it</h2>
${await code("node --env-file=.env server.ts", "Terminal", "bash")}
<p>The SDK accepts HTTPS return URLs only. During development, point an HTTPS tunnel at port 3000 and use its address as <code>APP_ORIGIN</code>.</p>
<h2>Content Security Policy</h2><p>If your site sends a <code>form-action</code> directive, add the gateway's form host or the browser will block the form. Each gateway guide lists its hosts.</p>
<h2>Next steps</h2><p>Schedule the <a href="/docs/pending/">pending payment check</a>, then work through <a href="/docs/testing/">Sandbox testing</a>.</p>`,
    ],
    [
      "nextjs",
      "Next.js",
      `<p>Accept eSewa and Khalti in a Next.js App Router project using route handlers and one client component.</p>
<h2>Add the server files</h2>
${await code("npm install nepal-payments-sdk pg\nnpm install --save-dev @types/pg", "Terminal", "bash")}
<p>Create the tables from <a href="/docs/database/">Database setup</a>. Put <code>store.ts</code> from that page and <code>payments.ts</code> from the <a href="/docs/express/#create-the-payment-module">Express guide</a> in your <code>lib</code> folder. Change the import in <code>payments.ts</code> from <code>./store.ts</code> to <code>./store</code>.</p>
<p>Set <code>DATABASE_URL</code>, <code>APP_ORIGIN</code> and <code>KHALTI_SECRET_KEY</code> in <code>.env.local</code>. Leave off the <code>NEXT_PUBLIC_</code> prefix, which would put the values in browser code.</p>
<h2>Create the checkout route</h2><p>Save this as <code>app/api/checkout/route.ts</code>. Supply <code>requireUser</code> from your own login system.</p>
${await code(file("next/checkout.ts"), "app/api/checkout/route.ts")}
<h2>Create the return route</h2><p>Save this as <code>app/return/[attemptId]/route.ts</code>. Use a route handler here, because rendering a page should not change an order.</p>
${await code(file("next/return.ts"), "app/return/[attemptId]/route.ts")}
<h2>Add a button</h2><p>Copy <a href="/docs/express/#start-payment-from-the-page">pay.js</a> to <code>lib/pay.js</code>. Then save this component.</p>
${await code(file("next/pay-button.tsx"), "components/pay-button.tsx", "tsx")}
<h2>Runtime</h2><p>Keep these routes on the Node.js runtime, which is the default. The SDK uses <code>node:crypto</code>, so do not set <code>runtime = "edge"</code>. Import <code>lib/payments</code> from server files only.</p>
<h2>Before deploying</h2><p>Set <code>APP_ORIGIN</code> to the deployed HTTPS address. Preview deployments have a different address, so a buyer who starts there returns to production unless you change it. Schedule the <a href="/docs/pending/">pending payment check</a> outside the request.</p>`,
    ],
    [
      "workers",
      "Cloudflare Workers",
      `<p>All eight gateways run on Cloudflare Workers with SDK 0.8.1 or later.</p>
<h2>Turn on Node.js support</h2><p>The SDK uses <code>node:crypto</code> and <code>Buffer</code>, so set <code>nodejs_compat</code> with a compatibility date of 2024-09-23 or later. No other flag is needed.</p>
${await code(`{
  "name": "shop",
  "main": "src/index.ts",
  "compatibility_date": "2026-12-01",
  "compatibility_flags": ["nodejs_compat"]
}`, "wrangler.json", "json")}
<h2>Add your credentials</h2><p>Store each credential as a Worker secret.</p>
${await code("npx wrangler secret put KHALTI_SECRET_KEY", "Terminal", "bash")}
<h2>Create the client</h2><p>Workers passes secrets in <code>env</code>, so create the client inside the request.</p>
${await code(file("workers.ts"), "src/payments.ts")}
<p>Call <code>checkout()</code> and <code>verify()</code> as in the other guides. Save the receipt before returning the action, following <a href="/docs/attempts/">Orders and receipts</a>.</p>
<h2>If every gateway request fails</h2><p>SDK 0.8.0 and earlier used a fetch option that Workers rejects, so each request ended in <code>Could not confirm the gateway response</code>. Update the package. If you cannot update yet, add the <code>fetch_redirect_error</code> compatibility flag.</p>`,
    ],
    [
      "callbacks",
      "Returns and callbacks",
      `<p>What each gateway sends when the buyer comes back, and which part of it to use.</p>
<p>Use the return only to find the stored attempt. Then let <code>verify()</code> decide the status. Anyone can type a return URL with <code>status=Completed</code> in it.</p>
<h2>What arrives</h2>
${table(["Gateway", "Buyer returns with", "Find the attempt by", "Second argument to verify"], [
  ["eSewa", "GET with `data`", "Your URL path", "None"],
  ["Khalti", "GET with `pidx`, `status`", "Your URL path", "None"],
  ["Fonepay redirect", "GET with `PRN` and others", "Your URL path", "None"],
  ["Fonepay and NEPALPAY QR", "Nothing. The buyer stays on your page.", "The attempt on screen", "None"],
  ["connectIPS", "GET with `TXNID`", "`TXNID`", "None"],
  ["NPX", "GET with `MerchantTxnId`", "Your URL path", "None"],
  ["Hamro Pay", "Redirect to your return URL", "Your URL path", "None"],
  ["CyberSource", "POST with signed fields", "`req_reference_number`", "All POST fields"],
])}
<h2>Use the path</h2><p>Put the attempt ID in the path, as in <code>/return/ATTEMPT_ID</code>. Gateways append their own query string, and a query string already present in an eSewa URL can break the result.</p>
<h2>connectIPS return</h2><p>connectIPS always redirects to the URLs registered with your bank, so there is no attempt ID in the path. Add this route to the <a href="/docs/express/">Express server</a>.</p>
${await code(`app.get("/return", async (req, res) => {
  const { TXNID } = req.query;
  if (typeof TXNID !== "string") return void res.sendStatus(400);
  const status = await settle(TXNID);
  if (!status) return void res.sendStatus(404);
  res.redirect(303, "/order.html?payment=" + status);
});`, "server.ts")}
<h2>CyberSource notification</h2><p>CyberSource signs its response, and the signature covers the raw field values. Mount this router before any other body parser. Set its address as the Merchant POST URL in your profile.</p>
${await show("cybersource-callback.ts")}
<p>CyberSource also POSTs the same fields to your return URL through the buyer's browser. Handle that route the same way and finish with a 303 redirect to the order page. Exempt both routes from CSRF tokens, since the signature authenticates them. A cookie with <code>SameSite=Lax</code> is not sent on this cross-site POST, so do not require a login there.</p>
<h2>Notifications</h2><p>Some gateways can also call your server directly. For NPX and Hamro Pay, take the attempt ID from the notification and run the same <code>settle()</code> function. The notification only tells you to look. Return a success code after the result is stored.</p>`,
    ],
    [
      "pending",
      "Pending payments",
      `<p>Buyers pay and close the tab. Check open attempts on a schedule so those orders still go through.</p>
<h2>Add the job</h2><p>Save this as <code>recheck.ts</code> next to the files from the <a href="/docs/express/">Express guide</a>. It reads up to 50 attempts that are between two minutes and 24 hours old.</p>
${await show("recheck.ts")}
<h2>Schedule it</h2><p>Run it every five minutes with cron or your host's scheduler.</p>
${await code("*/5 * * * * cd /srv/shop && node --env-file=.env recheck.ts", "crontab", "bash")}
<p>It is safe for the job and the buyer's return to run at the same moment. The order lock in <a href="/docs/database/">recordPayment</a> lets only one of them fulfil the order.</p>
<h2>What this job cannot check</h2>
${table(["Case", "Why", "What to do"], [
  ["CyberSource", "The SDK verifies signed response fields and has no lookup", "Set the Merchant POST URL. Use Business Center for missing ones."],
  ["Static QR", "There is no receipt for a single order", "Match credits in the merchant report"],
  ["Attempts with no receipt", "Checkout failed or timed out before the receipt was saved", "Search the attempt ID in the merchant portal"],
])}
<h2>After 24 hours</h2><p>The job stops at 24 hours. List older open attempts and compare them with the gateway's settlement report before closing them.</p>
${await code(`SELECT id, order_id, provider, amount_paisa, created_at
FROM payment_attempts
WHERE status = 'open' AND created_at < now() - interval '24 hours';`, "report.sql", "sql")}
<h2>QR screens</h2><p>A QR buyer has no return URL. While the code is on screen, have the page ask your server for the status every few seconds, and have the server call <code>settle()</code>. Stop when the status changes or after your time limit. The scheduled job picks up anything left.</p>`,
    ],
  ];
}
