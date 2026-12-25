import { diagram } from "./diagram.mjs";
import { providers } from "./providers.mjs";
import { inline, list, table } from "./table.mjs";

const fnName = (id) => "start" + id[0].toUpperCase() + id.slice(1);

// Source files for a provider, also written to disk by test-examples.mjs.
export function files(id) {
  const p = providers[id];
  const billing = p.billing;
  const url =
    p.returnUrl === undefined
      ? '"https://shop.example/return/" + attempt.id'
      : p.returnUrl;
  const verify = {
    TXNID: ["attemptId: string", "receipt"],
    signedFields: [
      "attemptId: string,\n  signedFields: Record<string, string>,\n",
      "receipt, signedFields",
    ],
    token: ["attemptId: string, token: string", "receipt, { token }"],
  }[p.verifyArg] ?? ["attemptId: string", "receipt"];
  const args = verify[0].includes("\n") ? "\n  " + verify[0] : verify[0];
  const record =
    id === "getpay"
      ? `  if (result.status !== "pending") {
    // Never "paid" here. Confirm it in the merchant portal.
    await closeAttempt(attemptId, result.status);
  }`
      : `  if (result.status === "paid") {
    await recordPayment(attemptId, result.transactionId);
  } else if (result.status !== "pending") {
    await closeAttempt(attemptId, result.status);
  }`;
  return {
    "payments.ts": `import { createPayments } from "nepal-payments-sdk";

const env = process.env;

export const payments = createPayments({
  mode: "sandbox",${p.returnUrl === null ? "" : '\n  allowedReturnOrigins: ["https://shop.example"],'}
  ${id}: {
${p.config}
  },
});`,
    "checkout.ts": `import { payments } from "./payments.ts";
import { reserveAttempt, saveReceipt } from "./store.ts";${billing ? '\nimport type { Billing } from "nepal-payments-sdk";' : ""}

export async function ${fnName(id)}(${billing ? "\n  userId: string,\n  orderId: string,\n  billing: Billing,\n" : "userId: string, orderId: string"}) {
  const attempt = await reserveAttempt(userId, orderId, "${id}");
  if (!attempt) throw new Error("Order is not payable");

  const { receipt, action } = await payments.checkout({
    provider: "${id}",
    attemptId: attempt.id,
    amountPaisa: attempt.amountPaisa,${url === null ? "" : `\n    returnUrl: ${url},`}${billing ? "\n    billing, // firstName, lastName, email, address, city" : ""}
  });
  await saveReceipt(receipt);
  return action;
}`,
    "verify.ts": `import { payments } from "./payments.ts";
import { closeAttempt, findReceipt${id === "getpay" ? "" : ", recordPayment"} } from "./store.ts";

export async function settle(${args}) {
  const receipt = await findReceipt(attemptId);
  if (receipt?.provider !== "${id}") return null;

  const result = await payments.verify(${verify[1]});
${record}
  return result.status;
}`,
    ...Object.fromEntries((p.extra ?? []).map((e) => [e.file, e.code])),
  };
}

const browserCode = {
  post: `export function openCheckout(action) {
  const form = document.createElement("form");
  form.method = "POST";
  form.action = action.url;
  if (action.enctype) form.enctype = action.enctype;
  for (const [name, value] of Object.entries(action.fields)) {
    const input = document.createElement("input");
    Object.assign(input, { type: "hidden", name, value });
    form.append(input);
  }
  document.body.append(form);
  form.submit();
}`,
  redirect: `export function openCheckout(action) {
  location.assign(action.url);
}`,
  qr: `import QRCode from "qrcode";

export async function openCheckout(action, canvas) {
  await QRCode.toCanvas(canvas, action.text, { width: 280, margin: 4 });
}`,
};

export function logo(id, wordmarks) {
  const { name, logo: [light, dark, width, height, chip] } = providers[id];
  const img = (file, cls, alt) =>
    `<img class="${cls}" src="${wordmarks[file]}" width="${width}" height="${height}" alt="${alt}">`;
  return `<span class="wordmark${chip ? " chip" : ""}">${img(light, dark ? "on-light" : "", name)}${dark ? img(dark, "on-dark", "") : ""}</span>`;
}

export async function providerPages(code, wordmarks, icon) {
  const ids = Object.keys(providers);
  const warn = (title, text) =>
    `<div class="warning">${icon("warning")}<div><strong>${title}</strong><p>${inline(text)}</p></div></div>`;
  const pages = await Promise.all(
    ids.map(async (id) => {
      const p = providers[id];
      const src = files(id);
      const type = JSON.parse(p.action).type;
      let step = 0;
      const h = (text) => `<h2>${++step}. ${text}</h2>`;
      const extras = await Promise.all(
        (p.extra ?? []).map(
          async (e) =>
            `<h2>${e.title}</h2><p>${inline(e.intro)}</p>${await code(e.code, e.file)}<p>${inline(e.after)}</p>`,
        ),
      );
      const body = `<p>${inline(p.summary)}</p>
<div class="provider-logo">${logo(id, wordmarks)}</div>
${p.warning ? warn("Manual review required", p.warning) : ""}
<h2>How the payment works</h2>${diagram(id, p.name, p.diagram)}${list(p.flow, "ol")}
${h("Get your credentials")}<p>${inline(p.credentials)}</p>
${table(["Variable", "SDK option", "Value"], p.env.map(([a, b, c]) => ["`" + a + "`", "`" + b + "`", c]))}
${p.sandboxEnv ? await code(p.sandboxEnv, ".env", "bash") : ""}
<p>Keep these on your server and out of version control.</p>
${p.setup ? `<h3>${p.setup.title}</h3><p>${inline(p.setup.text)}</p>${await code(p.setup.code, "Terminal", "bash")}` : ""}
${h("Create the client")}<p>Run <code>npm install nepal-payments-sdk</code>, then save this as <code>payments.ts</code>. Replace <code>shop.example</code> with your own HTTPS domain${p.returnUrl === null ? " wherever it appears" : ""}.</p>
${await code(src["payments.ts"], "payments.ts")}<p>${inline(p.configNote)}</p>
${h("Start a payment")}${p.checkoutTitle ? `<h3>${p.checkoutTitle}</h3>` : ""}<p>Save this as <code>checkout.ts</code>. The <code>store.ts</code> file comes from <a href="/docs/database/">Database setup</a>. It checks who owns the order and reads the price from your database.</p>
${await code(src["checkout.ts"], "checkout.ts")}${list(p.checkoutNote)}
<p>The function returns this action:</p>${await code(p.action, "action", "json")}${p.actionNote ? `<p>${inline(p.actionNote)}</p>` : ""}
${h(type === "qr" ? "Show the QR" : "Open the checkout")}<p>${type === "qr" ? 'Install <code>qrcode</code> from npm and draw <code>action.text</code> without changing it. Show the total and your merchant name beside the code.' : inline(p.browser)}</p>
${await code(p.browserCode ?? browserCode[type], "browser.js", "js")}
${h(p.verifyTitle ?? "Verify on return")}<p>${inline(p.verifyText)}</p>
${await code(src["verify.ts"], "verify.ts")}
${id === "getpay" ? "" : warn("Fulfil only on paid", "A redirect does not prove payment. Deliver the order only after `recordPayment` stores a `paid` result. It ignores repeats, so refreshing the return page is safe.")}
<h3>Status mapping</h3>${table([p.name + " reports", "Meaning", "verify() returns"], p.statuses.map(([a, b, c]) => [a, b, "`" + c + "`"]))}
<p>Transaction ID: ${inline(p.transaction)}. If the amount or reference differs from the receipt, <code>verify()</code> throws <code>mismatch</code>. See <a href="/docs/errors/">errors and recovery</a>.</p>
${extras.join("\n")}
${h("Test in the sandbox")}${p.login ? `<p>${p.name} publishes these test details. They do not work in production.</p>${table(["Field", "Value"], p.login)}` : ""}${list(p.sandbox)}
<h2>Common problems</h2>${table(["Problem", "Fix"], p.problems)}
<h2>Go-live checklist</h2>${list([...p.goLive, "Work through the [production checklist](/docs/security/)."])}
<h2>Reference</h2><h3>Limits</h3>${table(["Value", "Rule"], p.limits)}
<h3>Endpoints</h3><p>Allow these hosts in your firewall. Add the checkout host to <code>form-action</code> if you use a Content Security Policy.</p>${table(["Use", "Sandbox", "Production"], p.endpoints.map(([a, b, c]) => [a, "`" + b + "`", c.includes(".") ? "`" + c + "`" : c]))}
<div class="cards"><a href="/docs/express/"><strong>Express server ${icon("arrow")}</strong><span>Complete routes, storage and browser code.</span></a><a href="/docs/nextjs/"><strong>Next.js project ${icon("arrow")}</strong><span>Route handlers and a pay button.</span></a><a href="/docs/callbacks/"><strong>Returns and callbacks ${icon("arrow")}</strong><span>What each gateway sends back.</span></a><a href="/docs/pending/"><strong>Pending payments ${icon("arrow")}</strong><span>Catch buyers who close the tab.</span></a></div>`;
      return [id, p.name, body];
    }),
  );
  const overview = `<p>Compare the nine gateways, then follow the guide for the one you need.</p>
<div class="logos">${ids.map((id) => `<a href="/docs/${id}/" aria-label="${providers[id].name}">${logo(id, wordmarks)}</a>`).join("")}</div>
<h2>Compare</h2><p>Every gateway uses the same <code>checkout()</code> and <code>verify()</code> calls. They differ in how the buyer pays and what proves the payment.</p>
${table(["Provider", "Type", "Buyer sees", "Signing", "Proof of payment"], ids.map((id) => {
    const p = providers[id];
    const type = { post: "Hosted page (form)", redirect: "Hosted page (link)", qr: "QR code", getpay: "Card form on your page" }[JSON.parse(p.action).type];
    return [`[${p.name}](/docs/${id}/)`, p.kind, id === "fonepay" ? type + " or QR" : type, p.signing, p.proof];
  }))}
<h2>Which to start with</h2>${list([
    "**eSewa** is the quickest to try. Its sandbox is public and needs no account.",
    "**Khalti** and **Hamro Pay** let you create a test merchant yourself.",
    "**Fonepay** and **NEPALPAY QR** suit counters and desktop pages where the buyer scans with a bank app.",
    "**NPX** covers many banks and wallets under one contract.",
    "**connectIPS** debits a bank account directly. Apply through your bank.",
    "**CyberSource** and **GetPay** take cards. Use the one your bank issues.",
  ]).replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")}
<h2>QR options</h2>${table(["", "Dynamic QR", "Static QR"], [
    ["Amount", "Fixed by your server", "Typed by the buyer"],
    ["Used for", "One order", "Any number of payments"],
    ["Confirmed by", "`verify()`", "Your merchant report"],
    ["Fonepay", "[Guide](/docs/fonepay/#fonepay-dynamic-qr)", "[Guide](/docs/fonepay/#fonepay-static-qr), experimental"],
    ["NEPALPAY", "[Guide](/docs/nepalpay/#nepalpay-dynamic-qr)", "[Guide](/docs/nepalpay/#nepalpay-static-qr)"],
  ])}
<h2>Test accounts</h2>${table(["Provider", "Where test credentials come from"], [
    ["eSewa", "Public. `esewa: true` uses them."],
    ["Khalti", "Self-service at `test-admin.khalti.com`"],
    ["Hamro Pay", "Self-service at `pay-sandbox.hamropatro.com`"],
    ["Fonepay, CyberSource, GetPay", "Your bank"],
    ["connectIPS, NEPALPAY QR", "NCHL, through your bank"],
    ["NPX", "Nepal Payment Solution, during onboarding"],
  ])}
<p>The SDK is tested against simulated gateway responses. Run a full payment with your own merchant account before going live.</p>`;
  return [["providers", "Providers", overview], ...pages];
}
