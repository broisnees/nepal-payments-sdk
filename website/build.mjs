import { landscape } from "./ridge.mjs";
import TurndownService from "turndown";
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
const install = "npm install " + name;
rmSync("dist", { force: true, recursive: true });
mkdirSync("dist");
writeFileSync("dist/ridge.svg", landscape());
writeFileSync(
  "dist/_headers",
  "/docs/*.md\n  Content-Type: text/plain; charset=utf-8\n",
);
copyFileSync(
  "releases/nepal-payments-sdk-0.3.0.tgz",
  "dist/nepal-payments-sdk-0.3.0.tgz",
);
copyFileSync(
  "releases/nepal-payments-sdk-0.2.0.tgz",
  "dist/nepal-payments-sdk-0.2.0.tgz",
);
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
const managers = ["npm", "pnpm", "bun"];
const commands = managers.map((m) =>
  m === "npm" ? install : install.replace("npm install", m + " add"),
);
const installBlock = `<div class="managers">${managers.map((m, i) => `<button aria-pressed="${i === 0}" aria-controls="cmd-${m}">${m}</button>`).join("")}</div>
${commands.map((cmd, i) => `<div id="cmd-${managers[i]}" class="code command" ${i ? "hidden" : ""}><code>${cmd}</code><button data-copy aria-label="Copy install command">Copy</button></div>`).join("")}`;
const sections = [
  [
    "",
    "Nepal Payments SDK",
    `
<p>Accept payments with eSewa, Khalti, Fonepay and NEPALPAY QR using one TypeScript SDK.</p>
<p>Your server calls <code>checkout()</code> to prepare a payment and <code>verify()</code> to confirm it. Each request goes directly to the gateway using your merchant account.</p>
<p>The SDK runs on Node.js 22.18 or later and has no runtime dependencies. Your app keeps the credentials, payment records and order history.</p>
<p>Try the eSewa sandbox example below. It signs a form locally, so you can run it without a merchant account or a real payment.</p>
<h2>Add it to your app</h2><p>Run this in the folder that contains your backend.</p>
${installBlock}
<p>The package includes TypeScript declarations. You can also <a href="/${archive}">download version ${version}</a> to install offline.</p>
<h2>Create a checkout</h2><p>Save this as <code>checkout.mjs</code>. Amounts use integer paisa. NPR 125.50 is 12550 paisa.</p>
${await code(example, "checkout.mjs")}
<h2>Run it</h2>${await code("node checkout.mjs", "Terminal", "bash")}
<p>You should see <code>esewa post 125.50</code>. Store the receipt on your server and send the action to the browser.</p>
<h2>Where to go next</h2><p><a href="/docs/checkout/">Choose a gateway</a> or learn how to <a href="/docs/verify/">verify a payment</a> before fulfilling the order.</p>
<h2>Use a coding agent</h2><p>Choose the <a href="${repo}/tree/main/skills/nepal-payments-sdk">SDK skill</a> for this package or the <a href="${repo}/tree/main/skills/nepal-payments-direct">direct integration skill</a> to use the provider APIs yourself.</p>`,
  ],
  [
    "checkout",
    "Checkout",
    `<p>Change one provider name to use another gateway. The order and verification code stay the same.</p>
<h2>Choose a provider</h2><p>Configure the merchant accounts you have. Choose <code>esewa</code>, <code>khalti</code>, <code>fonepay</code> or <code>nepalpay</code> on your server.</p>
${await code(
  `import { randomBytes } from "node:crypto";

const attemptId = randomBytes(12).toString("hex");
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
<p>Here <code>payments</code> is your configured client and <code>db</code> is your database. Use a new attempt ID each time. A 24-character hex string fits all four gateways.</p>
<h2>Handle the action</h2><dl><dt>post · eSewa</dt><dd>Submit the signed fields as a form.</dd><dt>redirect · Khalti and Fonepay</dt><dd>Navigate the buyer to the returned URL.</dd><dt>qr · NEPALPAY</dt><dd>Show the QR image or encode the supplied text.</dd></dl>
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
<h2>Production</h2><p>Set mode to <code>production</code> and replace <code>esewa: true</code> with your merchant’s product code and signing secret. Keep both on the server. See the <a href="https://developer.esewa.com.np/pages/Epay">eSewa documentation ↗</a>.</p>`,
  ],
  [
    "khalti",
    "Khalti",
    `<p>Use a <a href="https://docs.khalti.com/khalti-epayment/">Khalti sandbox account ↗</a>. Set KHALTI_SECRET_KEY in your server environment. Supply the raw key without the authorization prefix.</p>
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
    `<p>Prepare a signed web redirect locally and check its status with Fonepay’s merchant API.</p>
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
<p>Use the merchant panel login issued by your bank. If your bank assigns a specific test endpoint, set <code>sandboxVerificationUrl</code> in trusted server configuration. Never read it from a request.</p>
<h2>Redirect the buyer</h2><p>Use the <a href="/docs/checkout/">checkout example</a> with <code>provider: "fonepay"</code>. Keep the attempt ID between 3 and 25 characters and the HTTPS return URL within 150 characters.</p>
<h2>Verify the reference</h2><p>Call <code>payments.verify(receipt)</code> on return. The SDK checks the merchant, reference and requested amount. Confirm the verification endpoint with your bank before going live.</p>`,
  ],
  [
    "nepalpay",
    "NEPALPAY QR",
    `<p>Create a dynamic QR code for one order through your bank’s NCHL merchant account.</p>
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
<h2>Display a QR code</h2><p>Choose <code>nepalpay</code> in <a href="/docs/checkout/">checkout</a>. A return URL is optional. Keep the attempt ID and description within 25 characters. Save the receipt, including the validation trace ID. Render <code>action.text</code> with a QR library or display <code>action.imageBase64</code> as a PNG when available.</p>
<h2>Check the report</h2><p>Call <code>verify(receipt)</code> from your backend on a bounded schedule. Only one matching successful debit and confirmed credit can return paid. Deferred credits, refunds and multiple debits require review.</p>`,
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
    `<p>Configure your server once, start a checkout and verify its saved receipt.</p><h2>createPayments(options)</h2><p>Choose <code>sandbox</code> or <code>production</code> explicitly. Configure one or more gateways. An optional fetch function allows testing without network calls.</p>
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
<p>The promise resolves to <code>{ receipt, action }</code>. Persist the receipt server-side. The browser action is either <code>post</code> with URL and form fields, <code>redirect</code> with a URL or <code>qr</code> with QR data.</p>
<h2>verify(receipt)</h2><p>Returns a status after a direct gateway lookup. Only a paid result includes a transaction ID.</p>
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
    `<!doctype html><html lang="en" ${path.startsWith("/docs/") ? 'data-theme="dark" class="documentation"' : 'data-theme="dark" class="home"'}><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${title} · Nepal Payments</title><meta name="description" content="Integrate eSewa, Khalti, Fonepay and NEPALPAY QR with your Node.js server. A TypeScript SDK for direct checkout and verification in Nepal."><link rel="icon" href="/mark.svg"><link rel="stylesheet" href="/site.css"><script src="/site.js" defer></script></head><body>
 ${
   path === "/"
     ? `<header><nav class="wrap"><a class="brand" href="/"><img src="/mark.svg" width="30" height="30" alt="">Nepal Payments</a><a href="/docs/">Docs</a><a class="wide" href="/docs/api/">API reference</a><a class="wide" href="${repo}">GitHub ↗</a><button id="theme" aria-label="Toggle color theme">☼</button></nav></header>`
     : ` <div class="wrap top"><a href="/docs/">SDK v${version} ›</a><a href="${repo}">☆ Star on GitHub</a><button id="theme" aria-label="Toggle color theme">☼</button></div>
 <header><nav class="wrap"><a class="brand" href="/"><img src="/mark.svg" width="28" height="28" alt="">Nepal Payments</a><a class="wide" href="/docs/">Docs</a><a class="wide" href="/docs/checkout/">Checkout</a><a class="wide" href="/docs/verify/">Verification</a><a class="wide" href="/docs/api/">API</a>${path.startsWith("/docs/") ? `<a class="pill" href="/${archive}" download>↓  Download</a>` : '<a class="pill" href="/docs/">Get started</a>'}</nav></header>
`
 }
 <main class="wrap">${body}</main><footer class="wrap"><span>Nepal Payments · MIT</span><a href="/docs/api/">API reference</a><a href="${repo}">GitHub ↗</a></footer></body></html>`,
  );
}
const markdown = new TurndownService({
  headingStyle: "atx",
  codeBlockStyle: "fenced",
});
markdown.remove(["button", "script"]);
markdown.addRule("commands", {
  filter: (n) => n.classList.contains("command"),
  replacement: (_, n) =>
    "\n\n    " + n.querySelector("code").textContent + "\n\n",
});
const groups = {
  Start: ["", "checkout"],
  Gateways: ["esewa", "khalti", "fonepay", "nepalpay"],
  Reference: ["verify", "api"],
};
for (const [i, [slug, title, body]] of sections.entries()) {
  const next = sections[(i + 1) % sections.length];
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
        `<section><strong>${label}</strong>${links.map((s) => `<a href="${url(s)}" ${slug === s ? 'aria-current="page"' : ""}>${s ? sections.find((item) => item[0] === s)[1] : "Getting started"}</a>`).join("")}</section>`,
    )
    .join("");
  const toc = `<strong>On this page</strong>${headings.join("")}<a class="markdown" href="${md}">View as Markdown</a>`;
  page(
    url(slug),
    title,
    `<div class="docs">
 <details class="mobile"><summary>Documentation</summary>${nav}${toc}</details>
 <aside class="sidebar" aria-label="Documentation">${nav}</aside>
 <article><h1>${title}</h1>${article}<a class="next" href="${url(next[0])}">${next[1]} →</a></article>
 <aside class="toc" aria-label="On this page">${toc}</aside></div>`,
  );
  writeFileSync(
    "dist" + md,
    markdown.turndown("<h1>" + title + "</h1>" + body) + "\n",
  );
}
const gateways = [
  ["esewa", "eSewa", "POST form"],
  ["khalti", "Khalti", "redirect"],
  ["fonepay", "Fonepay", "redirect"],
  ["nepalpay", "NEPALPAY QR", "QR code"],
];
const demos = await Promise.all(
  gateways.map(async ([id, label, action], i) => {
    const sample = `import { randomBytes } from "node:crypto";

const { receipt, action } = await payments.checkout({
  provider: "${id}",
  attemptId: randomBytes(12).toString("hex"),
  amountPaisa: 12550, // NPR 125.50${id === "nepalpay" ? "" : '\n  returnUrl: "https://shop.example/return",'}
});`;
    return `<div class="panel" id="panel${i}" ${i ? "hidden" : ""}>
${await code(sample, "checkout.ts")}
<div class="result"><span>Returns a ${action}</span><a href="/docs/${id}/">${label} setup ↗</a></div></div>`;
  }),
);
page(
  "/",
  "TypeScript SDK",
  `<section class="intro">
<div class="pitch">
<a class="release" href="https://www.npmjs.com/package/nepal-payments-sdk"><i></i> TypeScript SDK &nbsp;·&nbsp; v${version}</a>
<h1>Accept payments<br>in Nepal<span>.</span></h1>
<p>Connect eSewa, Khalti, Fonepay and NEPALPAY QR with one SDK. Payments go directly through your merchant accounts.</p>
<div class="actions"><a class="pill" href="/docs/">Get started &nbsp;→</a>
<div class="code install"><code>${install}</code><button data-copy aria-label="Copy npm install command">Copy</button></div></div>
</div>
<section class="editor" aria-label="Checkout examples">
<div class="tabs">${gateways.map(([, label], i) => `<button aria-pressed="${i === 0}" aria-controls="panel${i}">${label}</button>`).join("")}</div>
${demos.join("")}</section></section>
<div class="landscape" aria-hidden="true"></div>
<section class="steps">${[
    ["Configure", "Add your merchant credentials on your server.", ""],
    [
      "Checkout",
      "Send the form, redirect or QR code to your buyer.",
      "checkout/",
    ],
    [
      "Verify",
      "Check the saved receipt before fulfilling the order.",
      "verify/",
    ],
  ]
    .map(
      ([title, detail, slug], i) =>
        `<a href="/docs/${slug}"><small>0${i + 1}</small><h2>${title} ↗</h2><p>${detail}</p></a>`,
    )
    .join("")}</section>`,
);
writeFileSync(
  "dist/404.html",
  '<!doctype html><title>Page not found</title><a href="/docs/">Return to the SDK quickstart</a>',
);
