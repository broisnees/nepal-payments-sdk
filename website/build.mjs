import { header, home, icon, walkthrough } from "./layout.mjs";
import { createHash } from "node:crypto";
import { gateways, guides } from "./guides.mjs";
import TurndownService from "turndown";
import { execFileSync } from "node:child_process";
import {
  cpSync,
  existsSync,
  copyFileSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { resolve } from "node:path";
import { codeToHtml } from "shiki";

const { name, version } = JSON.parse(readFileSync("../package.json", "utf8"));
const repo = "https://github.com/broisnees/nepal-payments-sdk";
const archive = name + "-" + version + ".tgz";
const install = "npm install " + name;
rmSync("dist", { force: true, recursive: true });
mkdirSync("dist");
copyFileSync(
  "node_modules/@hugeicons/core-free-icons/LICENSE.md",
  "dist/hugeicons-license.txt",
);
cpSync("gateways", "dist/gateways", { recursive: true });

const icons = {};
for (const color of ["black", "white"]) {
  const path = "logos/nepal-payments-" + color;
  const svg = readFileSync(path + ".svg");
  const hash = createHash("sha256").update(svg).digest("hex").slice(0, 12);
  icons[color] = "/" + path + "-" + hash + ".svg";
  mkdirSync("dist/logos", { recursive: true });
  writeFileSync("dist" + icons[color], svg);
  copyFileSync(path + ".png", "dist/" + path + ".png");
}
copyFileSync("logos/nepal-payments-black.svg", "dist/mark.svg");
const brand = `<a class="brand" href="/"><img class="light-logo" src="${icons.black}" width="32" height="32" alt=""><img class="dark-logo" src="${icons.white}" width="32" height="32" alt="">Nepal Payments</a>`;
mkdirSync("dist/assets");
function asset(name, content) {
  const hash = createHash("sha256").update(content).digest("hex").slice(0, 12);
  const path = "/assets/" + hash + "-" + name;
  writeFileSync("dist" + path, content);
  return path;
}
const font = asset(
  "inter.woff2",
  readFileSync(
    "node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2",
  ),
);
const css = asset(
  "site.css",
  readFileSync("site.css", "utf8").replace("/inter.woff2", font),
);
const js = asset("site.js", readFileSync("site.js"));
const gatewayIcons = Object.fromEntries(
  gateways.map(([id]) => {
    const name = id + (id === "esewa" ? ".svg" : ".png");
    return [id, asset(name, readFileSync("gateways/" + name))];
  }),
);
writeFileSync(
  "dist/_headers",
  `/docs/*.md
  Content-Type: text/plain; charset=utf-8
/assets/*
  Cache-Control: public, max-age=31536000, immutable
/logos/*.svg
  Cache-Control: public, max-age=31536000, immutable
/search.json
  Cache-Control: public, max-age=300, stale-while-revalidate=86400
`,
);
// Keep published tarballs byte-identical when editing the README.
cpSync("releases", "dist", { recursive: true });
if (!existsSync("dist/" + archive)) {
  execFileSync(
    "npm",
    ["pack", "--silent", "--pack-destination", resolve("dist")],
    { cwd: "..", stdio: "inherit" },
  );
}
for (const file of ["site.css", "site.js"]) copyFileSync(file, "dist/" + file);
copyFileSync(
  "node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2",
  "dist/inter.woff2",
);
copyFileSync(
  "node_modules/@fontsource-variable/inter/LICENSE",
  "dist/inter-license.txt",
);

const example = readFileSync("../examples/checkout.ts", "utf8").trim();
const khalti = `import { createPayments } from "nepal-payments-sdk";

const payments = createPayments({
  mode: "sandbox",
  khalti: {
    secretKey: process.env.KHALTI_SECRET_KEY!,
    websiteUrl: "https://shop.example",
  },
});

const attemptId = crypto.randomUUID();
const { receipt, action } = await payments.checkout({
  provider: "khalti",
  attemptId,
  amountPaisa: 12550,
  description: "Ilam tea",
  returnUrl: "https://shop.example/return/" + attemptId,
});`;
const verify = `// Load the receipt saved at checkout.
const receipt = await db.findReceipt(attemptId);
const result = await payments.verify(receipt);

if (result.status === "paid") {
  await db.fulfilOnce(receipt.attemptId, result.transactionId);
}`;
async function code(source, file, lang = "ts") {
  const markup = await codeToHtml(source, {
    lang,
    theme: "github-dark-default",
  });
  return `<div class="code"><div class="file"><span>${file}</span><button data-copy>Copy</button></div>${markup}</div>`;
}
const managers = ["npm", "pnpm", "bun"];
const commands = managers.map((m) =>
  m === "npm" ? install : install.replace("npm install", m + " add"),
);
const installBlock = `<div class="managers">${managers.map((m, i) => `<button aria-pressed="${i === 0}" aria-controls="cmd-${m}">${m}</button>`).join("")}</div>
${commands.map((cmd, i) => `<div id="cmd-${managers[i]}" class="code command" ${i ? "hidden" : ""}><code>${cmd}</code><button data-copy aria-label="Copy install command">${icon("copy")}<span>Copy</span></button></div>`).join("")}`;
const sections = [
  [
    "",
    "Nepal Payments SDK",
    `
<p>Accept payments through nine gateways in Nepal using your own merchant accounts and one TypeScript SDK.</p>
<p>Start with the <a href="/docs/quick-start/">Quick Start</a> to create your first checkout in the eSewa sandbox. It runs locally without merchant credentials.</p>
<div class="terminal">${installBlock}</div>
<h2>How payments work</h2><p>Your server prepares a checkout and keeps the receipt. Your buyer completes the payment with the gateway. Your server then checks the receipt before fulfilling the order.</p>
<h2>Choose an integration</h2><p>Use the <a href="/docs/checkout/">checkout guide</a> to handle a redirect, form or QR code. Each gateway guide lists the credentials you need, what to send to the browser and how to verify the result.</p>
<h2>Prepare for production</h2><p>Test the full flow with your merchant account. Follow the <a href="/docs/security/">production checklist</a> to handle duplicate callbacks, failed attempts and payments that require review.</p>
<h2>Work with an agent</h2><p>Give your coding agent the <a href="/llms.txt">guide index</a> or the <a href="/docs/agents/">integration skills</a> for your project.</p>`,
  ],
  [
    "quick-start",
    "Quick Start",
    `<p>Install the SDK and prepare your first eSewa checkout in the sandbox.</p>
<p>This guide uses eSewa. You can run the example locally without a merchant account or a real payment.</p>
<p>All gateways use <code>checkout()</code> and <code>verify()</code>. CyberSource and GetPay need extra callback data. Follow the provider guide for credentials, browser actions and callback fields.</p>
<h2>Install</h2>
${await code(install, "Terminal", "bash")}
<h2>Set up your environment</h2>
<p>Use Node.js 22.18 or later. For the sandbox, skip the keys below. For production, set these variables in your server environment using the values from eSewa.</p>
${await code("ESEWA_PRODUCT_CODE=\nESEWA_SECRET_KEY=", ".env", "bash")}
<div class="warning">${icon("warning")}<div><strong>Warning</strong><p>Keep merchant credentials on your server. Never expose them in browser code, public environment variables or version control.</p></div></div>
<h2>Create a checkout</h2><p>Save this as <code>checkout.mjs</code>. It prepares a signed form for NPR 125.50 (12550 paisa).</p>
${await code(example, "checkout.mjs")}
<h2>Run it</h2>${await code("node checkout.mjs", "Terminal", "bash")}
<p>You should see <code>esewa post 125.50</code>. Store the receipt on your server and send the action to the browser.</p>
<h2>Connect your merchant account</h2><p>After completing your merchant sandbox tests, replace the example client with this server-side configuration. Replace the example origin with your registered domain.</p>
${await code(
  `const payments = createPayments({
  mode: "production",
  allowedReturnOrigins: ["https://shop.example"],
  esewa: {
    productCode: process.env.ESEWA_PRODUCT_CODE,
    secretKey: process.env.ESEWA_SECRET_KEY,
  },
});`,
  "payments.mjs",
  "js",
)}
<p>Call <code>checkout()</code> on your server and save the receipt before returning the action to the browser. Call <code>verify()</code> with the saved receipt before fulfilling the order. GetPay requires manual review. CyberSource uses signed notifications.</p><p><a href="/docs/checkout/">Choose a gateway</a> or learn how to <a href="/docs/verify/">verify a payment</a> before fulfilling the order.</p>
<p>The SDK includes TypeScript declarations and has no runtime dependencies. You can also <a href="/${archive}">download version ${version}</a> for offline installation.</p><h2>Use a coding agent</h2><p>Choose the <a href="${repo}/tree/main/skills/nepal-payments-sdk">SDK skill</a> for this package or the <a href="${repo}/tree/main/skills/nepal-payments-direct">direct integration skill</a> to use the provider APIs yourself.</p>`,
  ],
  [
    "checkout",
    "Checkout",
    `<p>Start with a server-side order and a configured client. Each gateway returns the next step for your buyer.</p>
<h2>Choose a provider</h2><p>Configure the merchant accounts you have. Use the provider key shown in the gateway guide. CyberSource also requires billing details.</p>
${await code(
  `import { randomBytes } from "node:crypto";

const attemptId = randomBytes(10).toString("hex");
// Save attemptId and the server-calculated total first.
const { receipt, action } = await payments.checkout({
  provider: "fonepay",
  attemptId,
  amountPaisa: 12550,
  description: "Ilam tea",
  returnUrl: "https://shop.example/return/" + attemptId,
});

await db.saveReceipt(receipt);
return Response.json(action);`,
  "route.ts",
)}
<p>Here <code>payments</code> is your configured client and <code>db</code> is your database. Use a new attempt ID each time. A 20-character hex ID fits all nine providers.</p>
<h2>Handle the action</h2><dl><dt>post · eSewa, connectIPS, NPX, Hamro Pay and CyberSource</dt><dd>Set form.method to POST, form.action to action.url and form.enctype to action.enctype when supplied. Create hidden inputs with DOM properties for every field. Submit without changing values.</dd><dt>getpay · GetPay</dt><dd>Pass action.options to the bank browser library. See the <a href="/docs/getpay/">GetPay guide</a>.</dd><dt>redirect · Khalti and Fonepay</dt><dd>Navigate the buyer to the returned URL.</dd><dt>qr · Fonepay and NEPALPAY</dt><dd>Choose <a href="/docs/fonepay/">Fonepay Dynamic QR</a> with <code>flow: "dynamic-qr"</code> or <a href="/docs/nepalpay/">NEPALPAY Dynamic QR</a> with its default checkout. Encode the returned text or show the supplied image. For a reusable counter code use <a href="/docs/fonepay/#fonepay-static-qr">Fonepay Static QR</a> (experimental) or <a href="/docs/nepalpay/">NEPALPAY Static QR</a> separately.</dd></dl>
<h2>Confirm payment</h2><p>Load the saved receipt and <a href="/docs/verify/">call verify</a>. Never accept a receipt sent by the browser.</p>`,
  ],
  [
    "esewa",
    "eSewa",
    `<p>eSewa ePay v2 accepts a signed form. Use the public sandbox account to try it locally.</p>
${await code(example, "checkout.ts")}
<h2>Send the form</h2><p>In your server route, load the buyer’s order and calculate the total. Save the attempt ID before checkout and store the returned receipt against it. Set the HTTPS return URL to your own route with that attempt ID.</p><p>Send only the action to the browser. This browser helper submits the signed fields without altering the amount or inserting raw HTML.</p>
${await code(
  `function submitPayment(action) {
  const form = document.createElement("form");
  form.method = "POST";
  form.action = action.url;
  for (const [name, value] of Object.entries(action.fields)) {
    const input = document.createElement("input");
    Object.assign(input, { type: "hidden", name, value });
    form.append(input);
  }
  document.body.append(form);
  form.submit();
}`,
  "browser.js",
  "js",
)}
<h2>On return</h2><p>The optional <code>failureUrl</code> defaults to the return URL. In either case <a href="/docs/verify/">verify the saved receipt</a> before updating the order.</p>
<h2>Production</h2><p>Set mode to <code>production</code> and replace <code>esewa: true</code> with your merchant’s product code and signing secret. Keep both on the server. Use the <a href="/docs/quick-start/#connect-your-merchant-account">production configuration example</a>.</p>`,
  ],
  [
    "khalti",
    "Khalti",
    `<p>Khalti and Khalti by IME share this checkout. Use a Khalti sandbox account. Set <code>KHALTI_SECRET_KEY</code> in your server environment. Supply the raw key without the authorization prefix. See the <a href="https://docs.khalti.com/khalti-epayment/">Khalti ePayment API reference ↗</a>.</p>
${await code(khalti, "checkout.ts")}
<h2>Save before redirecting</h2><p>Replace the example URLs with your own HTTPS URLs. Set the return path to identify the attempt. The description defaults to the attempt ID. Khalti requires a minimum of 1000 paisa. This call creates a session with Khalti.</p>
${await code(
  `// Inside your POST handler, using your own database.
await db.saveReceipt(receipt);
return Response.redirect(action.url, 303);`,
  "route.ts",
)}
<p>The receipt contains the pidx from Khalti. On return, load the stored receipt by attempt ID. Never substitute a pidx supplied by a browser.</p>
<h2>Production</h2><p>Use <code>mode: "production"</code> with the live merchant key and registered website URL. Keep separate records for sandbox and production.</p>`,
  ],
  [
    "fonepay",
    "Fonepay",
    `<p>Use a redirect for web checkout, Dynamic QR for a fixed order total, or Static QR for a reusable merchant code.</p>
<h2>Connect your merchant account</h2>
${await code(
  `import { createPayments } from "nepal-payments-sdk";

const payments = createPayments({
  mode: "sandbox",
  fonepay: {
    merchantCode: process.env.FONEPAY_CODE!,
    secretKey: process.env.FONEPAY_SECRET!,
    username: process.env.FONEPAY_USER!,
    password: process.env.FONEPAY_PASSWORD!,
  },
});`,
  "payments.ts",
)}
<p>Use the merchant panel login issued by your bank. If your bank assigns a test path on dev-merchantapi.fonepay.com, set <code>sandboxVerificationUrl</code> in trusted server configuration. Never read it from a request.</p>
<h2>Redirect the buyer</h2><p>Use the <a href="/docs/checkout/">checkout example</a> with <code>provider: "fonepay"</code>. Keep the attempt ID between 3 and 25 characters and the HTTPS return URL within 150 characters.</p>
<h2>Fonepay Static QR</h2>
<p><strong>Experimental in v0.7.0.</strong> Ask your bank to confirm access to <code>thirdPartyStaticQrDownload</code> and the reference format for your account. The SDK uses dev-merchantapi.fonepay.com in sandbox and merchantapi.fonepay.com in production. The download has been tested with simulated responses only.</p>
<p>Run this on your server when setting up a counter. Use an approved request reference (PRN) of 1–25 letters, digits or hyphens. The buyer enters the amount.</p>
${await code(
  `const { action } = await payments.staticQR({
  provider: "fonepay",
  prn: "COUNTER-01",
});`,
  "counter.ts",
)}
<p>Encode <code>action.text</code> unchanged with a QR library. Scan it and confirm the merchant identity before displaying or printing it. Store the code for reuse. Keep the merchant credentials and PRN under server control.</p>
<p>There is no order receipt. The PRN identifies the download request. To fulfil an order, check the settled credit in your merchant report, match its amount and transaction reference, and record the transaction ID only once. Leave ambiguous payments for review. Choose Dynamic QR if you need automatic order verification.</p>
<h2>Fonepay Dynamic QR</h2>
<p>Ask your bank to enable Dynamic QR and transaction verification for your merchant account. Keep the credentials on your server. Create a fresh reference for each purchase and calculate the price from the stored order. This example requests NPR 125.50.</p>
${await code(
  `import { randomBytes } from "node:crypto";

const { receipt, action } = await payments.checkout({
  provider: "fonepay",
  flow: "dynamic-qr",
  attemptId: randomBytes(10).toString("hex"),
  amountPaisa: 12550,
  description: "Tea",
});

await db.saveReceipt(receipt);
return Response.json(action);`,
  "route.ts",
)}
<p>Use your own database for <code>db</code>. Keep the reference and description within 25 characters each. Avoid commas in the description. Omit the return URL. Render <code>action.text</code> unchanged with a QR encoder. Only send the action to the screen.</p>
<h2>Check a QR payment</h2><p>Load the saved receipt on your server and call <a href="/docs/verify/">payments.verify(receipt)</a> at bounded intervals until the payment resolves or your checkout expires. If QR status omits the amount, the SDK requests transaction verification and checks that the trace IDs match. If lookup is unavailable, fails or returns a mismatch, keep the order open for reconciliation. A scan alone proves nothing about settlement.</p>
<h2>Verify a redirect</h2><p>Call <code>payments.verify(receipt)</code> on return. The SDK checks the merchant, reference and requested amount. Confirm the verification endpoint with your bank before going live.</p>`,
  ],
  [
    "nepalpay",
    "NEPALPAY QR",
    `<p>Choose Dynamic QR for a fixed order total or Static QR for a reusable counter code where the buyer enters the amount.</p>
<h2>Configure NPI</h2><p>This integration uses Basic authentication and an RSA private key in PEM format. Keep the private key on your server and use the merchant details registered by your bank.</p>
${await code(
  `import { createPayments } from "nepal-payments-sdk";
const env = process.env;
const payments = createPayments({
  mode: "sandbox",
  nepalpay: {
    merchantId: env.MERCHANT_ID!,
    acquirerId: env.ACQUIRER_ID!,
    merchantName: env.MERCHANT_NAME!,
    merchantCategoryCode: Number(env.MCC),
    merchantCity: env.CITY!,
    merchantPostalCode: env.POSTAL_CODE!,
    storeLabel: env.STORE!,
    terminalLabel: env.TERMINAL!,
    username: env.NPI_USER!,
    password: env.NPI_PASSWORD!,
    privateKeyPem: env.NPI_PRIVATE_KEY!,
  },
});`,
  "payments.ts",
)}
<h2>NEPALPAY Dynamic QR</h2>
${await code(
  `import { randomBytes } from "node:crypto";

const { receipt, action } = await payments.checkout({
  provider: "nepalpay",
  attemptId: randomBytes(10).toString("hex"),
  amountPaisa: 12550,
});`,
  "checkout.ts",
)}
<p>Choose <code>nepalpay</code> in <a href="/docs/checkout/">checkout</a>. A return URL is optional. Keep the attempt ID and description within 25 characters. Save the receipt, including the validation trace ID. Render <code>action.text</code> with a QR library or display <code>action.imageBase64</code> as a PNG when available.</p>
<h2>Check the report</h2><p>Call <code>verify(receipt)</code> from your backend on a bounded schedule. Only one matching successful debit and confirmed credit can return paid. Deferred credits, refunds and multiple debits require review.</p>
<h2>NEPALPAY Static QR</h2>
<p>Confirm your bank has enabled static generation. Run this once on the server for each counter. Use a stable bill number of 1–25 letters, digits or hyphens. Omit the amount. The SDK requests initiation type 11 and leaves the amount out of the signed token.</p>
${await code(
  `const { action, validationTraceId } = await payments.staticQR({
  provider: "nepalpay",
  billNumber: "STORE-01",
  description: "Main counter",
});`,
  "counter.ts",
)}
<p>Store the trace ID and QR together. Display or print the returned PNG if available, or encode <code>action.text</code> as QR. Test the displayed merchant name with your bank before printing multiple copies.</p>
<h2>Reconcile each static payment</h2><p>The same code can receive many payments. There is no order receipt to pass to <code>verify()</code>. Confirm each settled credit in your merchant report, match the amount and transaction reference to the order, and record each transaction ID only once. If two payments are ambiguous, keep them under review. Use Dynamic QR for automatic order verification.</p>`,
  ],
  ["walkthrough", "Checkout walkthrough", await walkthrough(code)],
  ...(await guides(code)),
  [
    "security",
    "Production checklist",
    `<p>Test with your own merchant account. The SDK test suite uses simulated responses. It cannot certify a bank configuration or guarantee settlement.</p>
<h2>Protect your routes</h2><p>Authenticate the buyer. Load prices from your database. Use an explicit provider allowlist, a fixed HTTPS origin and server-only credentials. Configure <code>allowedReturnOrigins</code> as an array of trusted origins. If omitted, the SDK checks URL syntax only. Never accept client-supplied credentials, endpoints or fetch implementations.</p>
<h2>Save the attempt</h2><p>Before calling checkout, reserve a unique attempt ID for the order. Save the provider, mode, account, expected currency and integer amount. Persist the returned receipt before exposing the action. Avoid logging forms, tokens, keys, personal information or full gateway responses.</p>
<h2>Handle callbacks</h2><p>Limit request sizes and rates, reject repeated fields and use the ID only to locate a stored attempt. Check its provider, mode and ownership. Pass callback fields only for CyberSource and GetPay. Never build a receipt from browser input. Keep cross-site callbacks separate from authenticated state-changing routes.</p>
<h2>Prevent duplicate fulfilment</h2><p>Lock the order in a transaction. Recheck the stored total and status. Record the verified payment under a unique account, provider and transaction ID. Insert one fulfilment event per order in the same transaction. Repeated events must produce no extra delivery. Flag a second distinct payment for reconciliation.</p>
<h2>Resolve exceptions</h2><p>Do not retry a timed-out checkout automatically. Query the existing attempt or contact the provider. A mismatch, unknown state, missing signature or review result must stop fulfilment. Web requests time out after 15 seconds and gateway responses over 1 MiB are rejected.</p>
<h2>Test before launch</h2><p>Run a sandbox purchase, cancellation, failed payment, duplicate callback and wrong-amount test. Confirm your bank’s production URLs and signing requirements. Rotate keys, separate sandbox and production records and reconcile settlements against your provider report.</p>`,
  ],
  [
    "agents",
    "For AI agents",
    `<p>Use the Markdown guides as context for your coding agent. Use Copy Markdown or the Open menu at the top of each guide.</p>
<h2>Choose a source</h2><p><a href="/llms.txt">Docs index</a> lists individual topics. <a href="/llms-full.txt">Complete Markdown docs</a> includes all examples. The <a href="${repo}/tree/main/skills/nepal-payments-sdk">SDK skill</a> uses this package. The <a href="${repo}/tree/main/skills/nepal-payments-direct">direct skill</a> works with provider APIs.</p>
<h2>Example instruction</h2><p>Integrate Khalti in my existing checkout. Use the installed SDK types and sandbox mode. Save attempts in the existing database. Use a trusted HTTPS return origin, verify the stored receipt and test duplicate callbacks. Mock requests and list the merchant settings needed to go live.</p>`,
  ],
  [
    "verify",
    "Verify a payment",
    `<p>A browser redirect only tells you the buyer returned. Use the receipt saved when checkout started. For CyberSource pass the signed POST fields as the second argument. GetPay requires a token and manual review.</p>
${await code(verify, "return.ts")}
<p>The database methods above are placeholders for your app. Match the attempt to your order and load the receipt from trusted storage. Ignore the browser’s claims about the amount or status.</p>
<h2>Fulfil once</h2><p>Record the transaction ID and enqueue fulfilment in one database transaction. Use a unique business order key to prevent a repeated callback or two attempts paying the same order twice.</p>
<h2>When a buyer closes the tab</h2><p>Recheck saved pending receipts on a bounded schedule. If a checkout request times out, investigate the existing attempt before initiating another one.</p>`,
  ],
  [
    "api",
    "API reference",
    `<p>Configure your server once, start a checkout and verify its saved receipt.</p><h2>createPayments(options)</h2><p>Choose <code>sandbox</code> or <code>production</code> explicitly. Configure one or more gateways. Use <code>allowedReturnOrigins</code> to restrict callbacks to your own HTTPS origins. An optional fetch function allows testing without network calls.</p>
${await code(
  `import { createPayments } from "nepal-payments-sdk";

const payments = createPayments({
  mode: "production",
  esewa: {
    productCode: process.env.ESEWA_PRODUCT_CODE!,
    secretKey: process.env.ESEWA_SECRET_KEY!,
  },
  khalti: {
    websiteUrl: "https://shop.example",
    secretKey: process.env.KHALTI_SECRET_KEY!,
  },
});`,
  "payments.ts",
)}
<h2>checkout(input)</h2><p>Provide a gateway, a unique attempt ID containing letters, digits or hyphens, a positive integer amount in paisa and an absolute HTTPS return URL for browser flows. The description defaults to the attempt ID. eSewa accepts a separate failure URL.</p>
<p>The promise resolves to <code>{ receipt, action }</code>. Persist the receipt server-side. The browser action is either <code>post</code> with URL and form fields, <code>redirect</code> with a URL, <code>qr</code> with QR data or <code>getpay</code> with public browser options.</p>
<p>For <a href="/docs/fonepay/">Fonepay Dynamic QR</a>, set <code>flow: "dynamic-qr"</code> and omit the return URL. NEPALPAY checkout always creates a dynamic code.</p>
<h2>staticQR(input)</h2><p>For <a href="/docs/fonepay/#fonepay-static-qr">Fonepay Static QR</a> (experimental), pass <code>provider: "fonepay"</code> and <code>prn</code> without an amount. The promise resolves to <code>{ action }</code>. Reconcile individual bank credits manually.</p><p>Pass <code>provider: "nepalpay"</code>, a <code>billNumber</code> and an optional description of up to 25 characters. Exclude <code>amountPaisa</code>. Returns a promise with <code>{ action, validationTraceId }</code>. Follow the <a href="/docs/nepalpay/">static reconciliation guide</a> for each credit.</p>
<h2>verify(receipt, callback?)</h2><p>Checks a signed POST for CyberSource and queries the gateway for other flows. GetPay needs <code>{ token }</code> and cannot automatically confirm merchant ownership. Only a paid result includes a transaction ID.</p>
<dl><dt>paid</dt><dd>Record the transaction and fulfil once.</dd><dt>pending</dt><dd>Check again later.</dd><dt>failed · cancelled · expired</dt><dd>Close the unpaid attempt.</dd><dt>refunded</dt><dd>Reconcile against the original payment.</dd><dt>review</dt><dd>Investigate before taking action.</dd></dl>
<h2>PaymentError</h2><p>Inspect <code>error.code</code> in your server handler. The code <code>input</code> indicates invalid configuration or arguments, <code>gateway</code> indicates an unavailable or unexpected response, and <code>mismatch</code> indicates conflicting payment evidence. Never fulfil on an error.</p>`,
  ],
];
const url = (slug) => "/docs/" + (slug ? slug + "/" : "");
function page(path, title, body) {
  const dir = "dist" + path;
  mkdirSync(dir, { recursive: true });
  writeFileSync(
    dir + "index.html",
    `<!doctype html><html lang="en" ${path.startsWith("/docs/") ? 'data-theme="dark" class="documentation"' : 'data-theme="dark" class="home"'}><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${title} · Nepal Payments</title><meta name="description" content="Integrate nine payment gateways with your Node.js server. A TypeScript SDK for direct checkout and verification in Nepal."><link rel="icon" href="${icons.black}" type="image/svg+xml"><link rel="icon" href="${icons.white}" type="image/svg+xml" media="(prefers-color-scheme: dark)"><link rel="preload" href="${font}" as="font" type="font/woff2" crossorigin><link rel="stylesheet" href="${css}"><script src="${js}" defer></script></head><body>
 ${header(brand, repo, path !== "/")}
 <main class="wrap">${body}</main><footer class="wrap"><span>Nepal Payments · v${version}</span><a href="/docs/api/">API reference</a><a href="/docs/agents/">Agents</a><a href="${repo}">GitHub ${icon("external")}</a></footer></body></html>`,
  );
}
const markdown = new TurndownService({
  headingStyle: "atx",
  codeBlockStyle: "fenced",
});
markdown.remove(["button", "script", "svg"]);
markdown.addRule("commands", {
  filter: (n) => n.classList.contains("command"),
  replacement: (_, n) =>
    "\n\n    " + n.querySelector("code").textContent + "\n\n",
});
const groups = {
  "Getting Started": ["", "quick-start", "security"],
  "Core Concepts": ["checkout", "walkthrough", "verify"],
  Gateways: gateways.map((g) => g[0]),
  Reference: ["api", "agents"],
};
const order = Object.values(groups).flat();
sections.sort((a, b) => order.indexOf(a[0]) - order.indexOf(b[0]));
const titles = new Map(
  sections.map(([slug, title]) => [slug, slug ? title : "Overview"]),
);
function adjacent(slug, label) {
  if (slug === undefined) return "";
  return `<a class="${label.toLowerCase()}" href="${url(slug)}"><small>${icon("arrow")}${label}</small>${titles.get(slug)}</a>`;
}
for (const [i, [slug, title, body]] of sections.entries()) {
  const md = url(slug) + "index.md";
  const headings = [];
  const article = body.replace(/<h2>(.*?)<\/h2>/g, (_, text) => {
    const id = text
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/-$/, "");
    headings.push(`<a href="#${id}">${text}</a>`);
    return `<h2 id="${id}">${text}</h2>`;
  });
  const nav = Object.entries(groups)
    .map(
      ([label, links]) =>
        `<section><strong>${label}</strong>${links.map((s) => `<a href="${url(s)}" ${slug === s ? 'aria-current="page"' : ""}>${titles.get(s)}</a>`).join("")}</section>`,
    )
    .join("");
  const toc = `<strong>${icon("list")} On this page</strong>${headings.join("")}<div class="resources"><a href="${md}">${icon("file")}View Markdown</a><a href="/llms.txt">${icon("spark")}Agent index</a></div>`;
  const tools = `<div class="page-tools"><button data-page="${md}">${icon("copy")}<span>Copy Markdown</span></button><details class="open-page"><summary>Open ${icon("down")}</summary><div><a href="${md}">Markdown</a><a href="/llms-full.txt">All guides</a><a href="${repo}">GitHub ${icon("external")}</a></div></details></div>`;
  const content = article
    .replace("</p>", "</p>" + tools)
    .replaceAll(
      "<button data-copy>Copy</button>",
      `<button data-copy aria-label="Copy code">${icon("clipboard")}</button>`,
    );
  page(
    url(slug),
    title,
    `<div class="docs">
 <details class="mobile"><summary>${icon("menu")} Documentation ${icon("down")}</summary><div>${nav}${toc}</div></details>
 <aside id="docs-nav" class="sidebar" aria-label="Documentation"><div class="side-head">${brand}<button data-collapse aria-label="Collapse sidebar" aria-controls="docs-nav">${icon("panel")}</button></div>
 <button data-search>${icon("search")} Search <kbd>⌘</kbd><kbd>K</kbd></button>${nav}
 <div class="side-foot"><a aria-label="GitHub" href="${repo}">${icon("github")}</a><a href="/${archive}" download aria-label="Download SDK version ${version}">v${version} ${icon("download")}</a><button aria-label="Use light documentation theme" data-mode="light">${icon("sun")}</button><button aria-label="Use black documentation theme" data-mode="dark">${icon("theme")}</button></div></aside>
 <button data-expand aria-label="Expand sidebar" aria-controls="docs-nav">${icon("panel")}</button>
 <article><h1>${title}</h1>${content}
 <div class="pager">${adjacent(order[i - 1], "Previous")}${adjacent(order[i + 1], "Next")}</div></article>
 <aside class="toc" aria-label="On this page">${toc}</aside></div>`,
  );
  writeFileSync(
    "dist" + md,
    markdown.turndown("<h1>" + title + "</h1>" + body) + "\n",
  );
}
const site = "https://sdk.discerns.app";
writeFileSync(
  "dist/llms.txt",
  "# Nepal Payments SDK v" +
    version +
    "\n\n> Server-side Node.js checkout in integer NPR paisa. Read security and the chosen gateway before implementing. GetPay requires manual review.\n\n## Guides\n" +
    sections
      .map(([slug, title]) => `- [${title}](${site}${url(slug)}index.md)`)
      .join("\n") +
    "\n",
);
writeFileSync(
  "dist/llms-full.txt",
  sections
    .map(([slug]) =>
      readFileSync("dist" + url(slug) + "index.md", "utf8").replaceAll(
        "](/",
        "](" + site + "/",
      ),
    )
    .join("\n---\n\n"),
);
writeFileSync(
  "dist/search.json",
  JSON.stringify(
    sections.map(([slug, title]) => ({
      title,
      href: url(slug),
      text: readFileSync("dist" + url(slug) + "index.md", "utf8").replace(
        /\s+/g,
        " ",
      ),
    })),
  ),
);
page("/", "TypeScript SDK", home(installBlock, gatewayIcons));
writeFileSync(
  "dist/404.html",
  '<!doctype html><title>Page not found</title><a href="/docs/">Return to the SDK quickstart</a>',
);
