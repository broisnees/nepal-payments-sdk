import { execFileSync } from "node:child_process";
import {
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
const install = "npm install https://sdk.discerns.app/" + archive;
rmSync("dist", { force: true, recursive: true });
mkdirSync("dist");
execFileSync(
  "npm",
  ["pack", "--silent", "--pack-destination", resolve("dist")],
  { cwd: "..", stdio: "inherit" },
);
for (const file of ["site.css", "site.js", "mark.svg"])
  copyFileSync(file, "dist/" + file);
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

const { receipt, action } = await payments.checkout({
  provider: "khalti",
  attemptId: crypto.randomUUID(),
  amountPaisa: 12550,
  description: "Ilam tea",
  returnUrl: "https://shop.example/return",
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
const sections = [
  [
    "",
    "Quickstart",
    `<p>Generate a signed eSewa form in Node.js 22.18 or later. This example runs locally without a merchant account or a payment request.</p>
<h2>1. Install the SDK</h2><p>Run this in your server project. The package includes TypeScript declarations and has no runtime dependencies.</p>
${await code(install, "Terminal", "bash")}
<a href="/${archive}">Download v${version} directly ↓</a>
<h2>2. Create a checkout</h2><p>Save this example as <code>checkout.mjs</code>. The amount is in paisa, so 12550 represents NPR 125.50.</p>
${await code(example, "checkout.mjs")}
<h2>3. Run it</h2>${await code("node checkout.mjs", "Terminal", "bash")}
<p>Expected output is <code>esewa post 125.50</code>. You now have a signed form ready for the buyer and a receipt to store on your server.</p>`,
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
<h2>Production</h2><p>Set mode to <code>production</code> and replace <code>esewa: true</code> with your merchant’s product code and signing secret. Keep both on the server. See the <a href="https://developer.esewa.com.np/pages/Epay">eSewa documentation ↗</a>.</p>`,
  ],
  [
    "khalti",
    "Khalti",
    `<p>Use a <a href="https://docs.khalti.com/khalti-epayment/">Khalti sandbox account ↗</a>. Set KHALTI_SECRET_KEY in your server environment. Supply the raw key without the authorization prefix.</p>
${await code(khalti, "checkout.ts")}
<h2>Save before redirecting</h2><p>Replace the example URLs with your own HTTPS URLs. Set the return path to identify the attempt. Khalti requires a description and a minimum of 1000 paisa. This call creates a session with Khalti.</p>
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
    "verify",
    "Verify a payment",
    `<p>A browser redirect only tells you the buyer returned. Call the gateway from your server with the receipt saved when checkout started.</p>
${await code(verify, "return.ts")}
<p>The database methods above are placeholders for your app. Match the attempt to your order and load the receipt from trusted storage. Ignore the browser’s claims about the amount or status.</p>
<h2>Fulfil once</h2><p>Record the transaction ID and enqueue fulfilment in one database transaction. Use a unique business order key to prevent a repeated callback or two attempts paying the same order twice.</p>
<h2>When a buyer closes the tab</h2><p>Recheck saved pending receipts on a bounded schedule. If a checkout request times out, investigate the existing attempt before initiating another one.</p>`,
  ],
  [
    "api",
    "API reference",
    `<h2>createPayments(options)</h2><p>Choose <code>sandbox</code> or <code>production</code> explicitly. Configure one or both gateways. An optional fetch function allows testing without network calls.</p>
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
<h2>checkout(input)</h2><p>Provide a gateway, a unique attempt ID containing letters, digits or hyphens, a positive integer amount in paisa and an absolute HTTPS return URL. Khalti also needs a description. eSewa accepts a separate failure URL.</p>
<p>The promise resolves to <code>{ receipt, action }</code>. Persist the receipt server-side. The browser action is either <code>post</code> with URL and form fields or <code>redirect</code> with a URL.</p>
<h2>verify(receipt)</h2><p>Returns a status after a direct gateway lookup. Only a paid result includes a transaction ID.</p>
<dl><dt>paid</dt><dd>Record the transaction and fulfil once.</dd><dt>pending</dt><dd>Check again later.</dd><dt>cancelled · expired</dt><dd>Close the unpaid attempt.</dd><dt>refunded</dt><dd>Reconcile against the original payment.</dd><dt>review</dt><dd>Investigate before taking action.</dd></dl>
<h2>PaymentError</h2><p>Inspect <code>error.code</code> in your server handler. The code <code>input</code> indicates invalid configuration or arguments, <code>gateway</code> indicates an unavailable or unexpected response, and <code>mismatch</code> indicates conflicting payment evidence. Never fulfil on an error.</p>`,
  ],
];
const url = (slug) => "/docs/" + (slug ? slug + "/" : "");
function page(path, title, body) {
  const dir = "dist" + path;
  mkdirSync(dir, { recursive: true });
  writeFileSync(
    dir + "index.html",
    `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${title} · Nepal Payments</title><meta name="description" content="Integrate eSewa and Khalti with your Node.js server. A TypeScript SDK for direct checkout and verification in Nepal."><link rel="icon" href="/mark.svg"><link rel="stylesheet" href="/site.css"><script src="/site.js" defer></script></head><body>
 <div class="wrap top"><a href="/docs/">SDK v${version} ›</a><a href="${repo}">☆ Star on GitHub</a><button id="theme" aria-label="Toggle color theme">◐</button></div>
 <header><nav class="wrap"><a class="brand" href="/"><img src="/mark.svg" width="28" height="28" alt="">Nepal Payments</a><a class="wide" href="/docs/">Docs</a><a class="wide" href="/docs/esewa/">eSewa</a><a class="wide" href="/docs/khalti/">Khalti</a><a class="wide" href="/docs/api/">API</a><a class="pill" href="/docs/">Get started</a></nav></header>
 <main class="wrap">${body}</main><footer class="wrap"><span>Nepal Payments · MIT</span><a href="/docs/api/">API reference</a><a href="${repo}">GitHub ↗</a></footer></body></html>`,
  );
}
for (const [i, [slug, title, body]] of sections.entries()) {
  const next = sections[(i + 1) % sections.length];
  page(
    url(slug),
    title,
    `<div class="docs"><aside aria-label="Documentation">${sections.map(([s, t]) => `<a href="${url(s)}" ${slug === s ? 'aria-current="page"' : ""}>${t}</a>`).join("")}</aside><article><h1>${title}</h1>${body}<a class="next" href="${url(next[0])}">${next[1]} →</a></article></div>`,
  );
}
const demos = await Promise.all(
  [example, khalti, verify].map(
    async (
      source,
      i,
    ) => `<div class="panel" id="panel${i}" ${i ? "hidden" : ""}>
${await code(source, i === 2 ? "return.ts" : "checkout.ts")}
<div class="preview"><div class="ticket"><small>ILAM TEA HOUSE</small><strong>NPR 125.50</strong><div>Ilam tea <span>× 1</span></div><div>Order <span>#1042</span></div><b>${["Pay with eSewa", "Pay with Khalti", "✓ Payment verified"][i]}</b><small>Example only · No charge</small></div></div></div>`,
  ),
);
page(
  "/",
  "TypeScript SDK",
  `<section class="hero"><h1>One TypeScript SDK for payments in Nepal.</h1><p>Accept eSewa and Khalti payments directly from your server using your own merchant account.</p><div><a class="pill" href="/docs/">Get started →</a><a href="/docs/api/">Read the API docs ›</a></div><small>Open source. Zero runtime dependencies.</small></section>
<section aria-label="Code examples">${demos.join("")}<div class="tabs">${["eSewa", "Khalti", "Verification"].map((t, i) => `<button aria-pressed="${i === 0}" aria-controls="panel${i}">${t}</button>`).join("")}</div></section>
<section class="below"><h2>From checkout to confirmation</h2><p>Save the receipt on your server. Send the payment action to the browser. When the buyer returns, verify the receipt directly with the gateway.</p><a href="/docs/verify/">See how verification works →</a></section>`,
);
writeFileSync(
  "dist/404.html",
  '<!doctype html><title>Page not found</title><a href="/docs/">Return to the SDK quickstart</a>',
);
