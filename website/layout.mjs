import { gateways } from "./guides.mjs";

import {
  ClipboardIcon,
  Alert01Icon,
  Sun03Icon,
  ArrowDown01Icon,
  SidebarLeft01Icon,
  Copy01Icon,
  AiMagicIcon,
  File02Icon,
  ArrowRight02Icon,
  Search01Icon,
  Moon02Icon,
  Menu01Icon,
  Github01Icon,
  LeftToRightListBulletIcon,
  Tick02Icon,
  Download04Icon,
  ArrowUpRight01Icon,
  Cancel01Icon,
  Loading03Icon,
} from "@hugeicons/core-free-icons";

const icons = {
  clipboard: ClipboardIcon,
  warning: Alert01Icon,
  sun: Sun03Icon,
  down: ArrowDown01Icon,
  panel: SidebarLeft01Icon,
  copy: Copy01Icon,
  spark: AiMagicIcon,
  file: File02Icon,
  arrow: ArrowRight02Icon,
  search: Search01Icon,
  theme: Moon02Icon,
  menu: Menu01Icon,
  github: Github01Icon,
  list: LeftToRightListBulletIcon,
  done: Tick02Icon,
  download: Download04Icon,
  external: ArrowUpRight01Icon,
  close: Cancel01Icon,
  loading: Loading03Icon,
};
export function icon(name) {
  const nodes = icons[name]
    .map(([element, { key, ...attributes }]) => {
      const attrs = Object.entries(attributes)
        .map(([attribute, value]) => {
          const svgName = attribute.replace(
            /[A-Z]/g,
            (letter) => "-" + letter.toLowerCase(),
          );
          return `${svgName}="${value}"`;
        })
        .join(" ");
      return `<${element} ${attrs}/>`;
    })
    .join("");
  return `<svg class="i-${name}" aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none">${nodes}</svg>`;
}
export function header(brand, repo, docs) {
  const links = `<a href="/docs/">docs</a><a href="/docs/checkout/">checkout</a><a href="/docs/providers/">providers</a><a href="/docs/api/">api</a>`;
  const navigation = docs
    ? links
    : `<a href="/docs/">Docs</a><a href="#gateways">Gateways</a><a href="/docs/api/">API</a>`;
  return `<header><nav class="wrap">${brand}<div class="links">${navigation}</div>
 <button data-search aria-label="Search documentation">${icon("search")}</button>${docs ? "" : `<button id="theme" aria-label="Toggle color theme">${icon("theme")}${icon("sun")}</button>`}
 <a class="github" href="${repo}" aria-label="GitHub">${icon("github")}<span>GitHub</span></a>
 <details class="menu"><summary aria-label="Navigation">${icon("menu")}${icon("close")}</summary><div>${navigation}<a href="/docs/agents/">agents</a></div></details>
 </nav></header>
 <dialog aria-label="Search documentation"><div>${icon("search")}<input type="search" aria-label="Search docs" placeholder="Search docs…" autofocus><button aria-label="Close search">${icon("close")}</button></div><section aria-live="polite"></section></dialog>
 <template id="done">${icon("done")}</template><template id="loading">${icon("loading")}</template>
 <div role="status" hidden></div>`;
}
const steps = [
  [
    "browser",
    "Browser",
    "Send the order ID",
    "Start checkout from the buyer’s cart. Your server calculates the total from the saved order and returns a payment action. This example submits an eSewa form.",
    "checkout",
    "pay.ts",
    `async function pay(orderId: string) {
  const response = await fetch("/api/checkout", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ orderId }),
  });
  if (!response.ok) throw new Error("Checkout failed");

  const action = await response.json();
  if (action.type !== "post") throw new Error("Expected form");
  const form = document.createElement("form");
  form.method = "POST";
  form.action = action.url;
  for (const [name, value] of Object.entries(action.fields)) {
    const input = document.createElement("input");
    input.type = "hidden";
    input.name = name;
    input.value = String(value);
    form.append(input);
  }
  document.body.append(form);
  form.submit();
}`,
  ],
  [
    "server",
    "Server",
    "Create a checkout",
    "Use the SDK on your server. In this eSewa sandbox example, your app checks ownership, reserves an attempt and saves the receipt before returning the form.",
    "esewa",
    "checkout.ts",
    `import { createPayments } from "nepal-payments-sdk";

const payments = createPayments({
  mode: "sandbox",
  esewa: true,
  allowedReturnOrigins: ["https://shop.example"],
});

// Replace the order helpers with your app's database calls.
export async function POST(request: Request) {
  const { orderId } = await request.json();
  const order = await requireOwnedOrder(request, orderId);
  const attemptId = await reserveAttempt(order);
  const { receipt, action } = await payments.checkout({
    provider: "esewa",
    attemptId,
    amountPaisa: order.amountPaisa,
    returnUrl: "https://shop.example/return/" + attemptId,
  });
  await saveReceipt(receipt);
  return Response.json(action);
}`,
  ],
  [
    "check",
    "Verification",
    "Confirm the payment",
    "A return URL tells you the buyer came back. Verify the stored eSewa receipt directly with the gateway. Your database should enforce one fulfilment per order.",
    "verify",
    "verify.ts",
    `// Use the same server-side client as checkout.
// Replace the database helpers with your own.
async function confirmPayment(attemptId: string) {
  const receipt = await loadReceipt(attemptId);
  const result = await payments.verify(receipt);

  if (result.status === "paid") {
    await fulfilOrderOnce(attemptId, result.transactionId);
  }

  return result.status;
}`,
  ],
];
export async function walkthrough(code) {
  const examples = await Promise.all(
    steps.map(
      async ([, label, title, detail, guide, file, sample]) =>
        `<h2>${label}</h2><p>${detail}</p>${await code(sample, file)}<p><a href="/docs/${guide}/">${title} →</a></p>`,
    ),
  );
  return `<p>Follow an eSewa sandbox checkout from the browser to your server and back. See <a href="/docs/database/">Database setup</a> for working database helpers.</p>${examples.join("")}`;
}

export function home(installBlock, gatewayIcons, version) {
  const logo = id => `<img width="26" height="26" src="${gatewayIcons[id]}" alt="">`;
  const pill = (id,name) => `<a href="/docs/${id}/">${logo(id)}${name}</a>`;
  return `<section class="start-here">
    <canvas id="cubes" aria-hidden="true"></canvas>
    <div class="intro">
      <a class="release" href="/docs/quick-start/#install"><i></i>v${version} on npm ${icon("arrow")}</a>
      <h1>Nepal Payments <em>SDK</em></h1>
      <p>Accept payments with <span>${pill("esewa","eSewa")},</span> <span>${pill("khalti","Khalti")},</span> ${pill("fonepay","Fonepay")}<br> and <a href="#gateways">five more gateways</a> directly from your TypeScript server.</p>
      <div class="actions"><a class="quick" href="/docs/quick-start/">Get started ${icon("arrow")}</a>
      <div class="terminal">${installBlock}</div></div>
    </div>
  </section>
  <section id="gateways" aria-labelledby="gateways-title">
    <h2 id="gateways-title">Gateway guides</h2><a class="compare" href="/docs/providers/">Compare all ${icon("arrow")}</a>
    <div class="directory">${gateways.map(([id, name, detail]) => `<a href="/docs/${id}/">${logo(id)}<div><strong>${name}</strong><span>${detail.split(" · ")[1]}</span></div>${icon("arrow")}</a>`).join("")}</div>
  </section>`;
}
