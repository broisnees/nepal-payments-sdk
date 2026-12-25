import { createHash } from "node:crypto";
import { gateways, guides } from "./guides.mjs";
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
const cssVersion = createHash("sha256").update(readFileSync("site.css")).digest("hex").slice(0,12);
copyFileSync("peaks.svg", "dist/peaks.svg");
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
copyFileSync(
  "releases/nepal-payments-sdk-0.4.0.tgz",
  "dist/nepal-payments-sdk-0.4.0.tgz",
);
execFileSync(
  "npm",
  ["pack", "--silent", "--pack-destination", resolve("dist")],
  { cwd: "..", stdio: "inherit" },
);
for (const file of ["site.css", "site.js"])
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
<p>Integrate nine payment gateways using one TypeScript SDK.</p>
<p>Your server calls <code>checkout()</code> to prepare a payment and <code>verify()</code> to confirm it. You use your merchant account directly. GetPay requires manual review. CyberSource uses signed notifications.</p>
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
<p>Here <code>payments</code> is your configured client and <code>db</code> is your database. Use a new attempt ID each time. A 20-character hex ID fits all nine flows.</p>
<h2>Handle the action</h2><dl><dt>post · eSewa, connectIPS, NPX, Hamro Pay and CyberSource</dt><dd>Set form.method to POST, form.action to action.url and form.enctype to action.enctype when supplied. Create hidden inputs with DOM properties for every field. Submit without changing values.</dd><dt>getpay · GetPay</dt><dd>Pass action.options to the bank browser library. See the <a href="/docs/getpay/">GetPay guide</a>.</dd><dt>redirect · Khalti and Fonepay</dt><dd>Navigate the buyer to the returned URL.</dd><dt>qr · NEPALPAY</dt><dd>Show the QR image or encode the supplied text.</dd></dl>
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
    `<p>Khalti and Khalti by IME share this checkout. Use a <a href="https://docs.khalti.com/khalti-epayment/">Khalti sandbox account ↗</a>. Set KHALTI_SECRET_KEY in your server environment. Supply the raw key without the authorization prefix.</p>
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
<p>Use the merchant panel login issued by your bank. If your bank assigns a test path on dev-merchantapi.fonepay.com, set <code>sandboxVerificationUrl</code> in trusted server configuration. Never read it from a request.</p>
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
    `<p>Use the Markdown guides as context for your coding agent. Each guide is also available from the page sidebar.</p>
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
    `<!doctype html><html lang="en" ${path.startsWith("/docs/") ? 'data-theme="dark" class="documentation"' : 'data-theme="light" class="home"'}><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${title} · Nepal Payments</title><meta name="description" content="Integrate nine payment gateways with your Node.js server. A TypeScript SDK for direct checkout and verification in Nepal."><link rel="icon" href="${icons.black}" type="image/svg+xml"><link rel="icon" href="${icons.white}" type="image/svg+xml" media="(prefers-color-scheme: dark)"><link rel="stylesheet" href="/site.css?v=${cssVersion}"><script src="/site.js" defer></script></head><body>
 ${
   path === "/"
     ? `<header><nav class="wrap">${brand}<a href="/docs/">Docs</a><a class="wide" href="/docs/api/">API reference</a><a class="wide" href="${repo}">GitHub ↗</a><button id="theme" aria-label="Toggle color theme">☼</button></nav></header>`
     : ` <div class="wrap top"><a href="/docs/">SDK v${version} ›</a><a href="${repo}">☆ Star on GitHub</a><button id="theme" aria-label="Toggle color theme">☼</button></div>
 <header><nav class="wrap">${brand}<a class="wide" href="/docs/">Docs</a><a class="wide" href="/docs/checkout/">Checkout</a><a class="wide" href="/docs/verify/">Verification</a><a class="wide" href="/docs/api/">API</a>${path.startsWith("/docs/") ? `<a class="pill" href="/${archive}" download>↓  Download</a>` : '<a class="pill" href="/docs/">Get started</a>'}</nav></header>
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
  Gateways: gateways.map((g) => g[0]),
  Reference: ["verify", "api", "security", "agents"],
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
page(
  "/",
  "TypeScript SDK",
  `<section class="welcome"><div>
<a class="version" href="https://www.npmjs.com/package/nepal-payments-sdk">TYPESCRIPT SDK &nbsp; / &nbsp; V${version} ↗</a>
<h1>Payments in Nepal<span>.</span></h1>
<p>Connect your website to nine payment gateways using your own merchant accounts.</p>
<div class="start"><a class="pill" href="/docs/">Get started &nbsp; →</a><div class="install code"><code>${install}</code><button aria-label="Copy npm install command" data-copy>Copy</button></div></div>
</div><div class="stamp" aria-hidden="true"><div><strong>नेपाल</strong><span>✳</span><b>NEPAL &nbsp; / &nbsp; NPR</b></div></div></section>
<section class="directory"><div class="heading"><h2>Choose a gateway</h2><a href="/docs/agents/">Docs for agents ↗</a></div>
<div class="providers">${gateways.map(([id, name, kind, color, letter]) => `<a href="/docs/${id}/"><i style="--ink:${color}">${letter}</i><div><strong>${name}</strong><small>${kind}</small></div><span>→</span></a>`).join("")}</div></section>
<div class="links"><a href="/docs/checkout/">Checkout guide →</a><a href="/docs/verify/">Verify a payment →</a><a href="/docs/security/">Production checklist →</a></div>`,
);
writeFileSync(
  "dist/404.html",
  '<!doctype html><title>Page not found</title><a href="/docs/">Return to the SDK quickstart</a>',
);
