import { gateways } from "./guides.mjs";

const paths = {
  clipboard:
    "M9 5H6a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-3M9 3h6v4H9z",
  warning:
    "M10.5 4a1.7 1.7 0 0 1 3 0l9 15A1.5 1.5 0 0 1 21 21H3a1.5 1.5 0 0 1-1.5-2ZM12 9v5m0 3v.2",
  sun: "M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0ZM12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1",

  down: "m6 9 6 6 6-6",
  panel: "M3 3h18v18H3zM10 3v18",
  copy: "M9 9h12v12H9zM15 6V3H3v12h3",
  verify: "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM7 12l3 3 7-7",
  spark: "M10 3q1 9 9 10-8 1-9 9-1-8-9-9 8-1 9-10ZM19 2v6m-3-3h6",
  file: "M5 2h9l5 5v15H5zM14 2v6h5M9 12h6M9 16h4",
  arrow: "M5 12h14m-6-6 6 6-6 6",
  book: "M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5Q17 3 12 6v14",
  search: "M18 10a8 8 0 1 1-16 0 8 8 0 1 1 16 0Zm-2 6 6 6",
  theme: "M21 13a9 9 0 1 1-10-10 7 7 0 0 0 10 10Z",
  menu: "M3 6h18M3 12h18M3 18h18",
  browser: "M2 4h20v16H2zM2 9h20M6 6.5h.1M9 6.5h.1",
  server: "M3 3h18v7H3zM3 14h18v7H3zM7 6h.1M7 17h.1",
  check: "m8 12 3 3 6-7M12 2 3 6v6q0 6 9 10 9-4 9-10V6Z",
  card: "M2 5h20v14H2zM2 10h20M6 15h4",
  code: "m7 7-5 5 5 5m10-10 5 5-5 5M14 4l-4 16",
  star: "m12 2 3 6.5 7 1-5 5 1 7-6-3.5-6 3.5 1-7-5-5 7-1Z",
  list: "M8 6h13M8 12h13M8 18h13M3 6h.1M3 12h.1M3 18h.1",
};
export const icon = (name) =>
  `<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[name]}"/></svg>`;

export function header(brand, repo, docs) {
  const links = `<a href="/docs/">docs</a><a href="/docs/checkout/">checkout</a><a href="/#gateways">gateways</a><a href="/docs/api/">api</a>`;
  return `<header><nav class="wrap">${brand}<div class="links">${links}</div>
 <button data-search aria-label="Search documentation">${icon("search")}</button>${docs ? "" : `<button id="theme" aria-label="Toggle color theme">${icon("theme")}</button>`}
 <a class="github" href="${repo}" aria-label="Star on GitHub">${icon("star")}<span>Star on GitHub</span></a>
 <details class="menu"><summary aria-label="Navigation">${icon("menu")}</summary><div>${links}<a href="/docs/agents/">agents</a></div></details>
 </nav></header>
 <dialog aria-label="Search documentation"><div>${icon("search")}<input type="search" aria-label="Search docs" placeholder="Search docs…" autofocus><button aria-label="Close search">Esc</button></div><section aria-live="polite"></section></dialog>`;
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
export async function home(code, installBlock) {
  const panels = await Promise.all(
    steps.map(
      async (
        [symbol, label, title, detail, guide, file, sample],
        i,
      ) => `<div class="step" id="step-${i}" ${i ? "hidden" : ""}>
 <div class="explain"><i>${icon(symbol)}</i><h3>${title}</h3><p>${detail}</p><a href="/docs/${guide}/">Read the guide ${icon("arrow")}</a></div>
 <div class="sample">${await code(sample, file)}</div></div>`,
    ),
  );
  return `<section class="hero"><div class="badges"><span>Open source</span><span>TypeScript</span></div>
 <h1>One SDK for payments<br>in Nepal.</h1>
 <p>Accept payments through eSewa, Khalti and seven more gateways. Connect directly from your server using your own merchant accounts.</p>
 <div class="actions"><a class="primary" href="/docs/">Get started ${icon("arrow")}</a><a href="#gateways">${icon("book")} Explore gateways</a></div></section>
 <section class="block"><div class="heading"><h2>How a payment works</h2><p>Follow an eSewa payment from the buyer’s browser to your server and back to the gateway for verification.</p></div>
 <div class="walk"><div class="switches">${steps.map(([symbol, label], i) => `<button aria-controls="step-${i}" aria-pressed="${!i}">${icon(symbol)}${label}</button>`).join("")}</div>${panels.join("")}</div></section>
 <section class="block" id="gateways"><div class="heading"><h2>Choose your payment gateway</h2><p>Find the credentials, checkout steps and verification rules for each provider.</p></div>
 <div class="providers">${gateways.map(([id, name, detail]) => `<a href="/docs/${id}/"><strong>${name} ${icon("arrow")}</strong><span>${detail}</span></a>`).join("")}</div></section>
 <section class="block setup"><h2>Install the SDK</h2>${installBlock}<div class="actions"><a class="primary" href="/docs/">Quickstart ${icon("arrow")}</a><a href="/docs/agents/">Docs for agents</a></div></section>`;
}
