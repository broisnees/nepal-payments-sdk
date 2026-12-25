import { icon } from "./layout.mjs";
import { providers } from "./providers.mjs";

// Isometric board. A cell sits at (col, row); (2, 2) is nearest the viewer.
const cells = [
  ["cybersource", 0, 0],
  ["npx", 0, 1],
  ["nepalpay", 1, 0],
  ["hamropay", 0, 2],
  ["sdk", 1, 1],
  ["connectips", 2, 0],
  ["esewa", 1, 2],
  ["fonepay", 2, 1],
  ["khalti", 2, 2],
];
// The gap between blocks (PITCH - 104) must exceed BASE or labels get covered.
const PITCH = 135;
const BASE = 26;
const COS = 0.866;
const at = (c, r) => [(c - r) * PITCH * COS, ((c + r) * PITCH) / 2];

function block([id, col, row], gatewayIcons, mark) {
  const [x, y] = at(col, row);
  const sdk = id === "sdk";
  const name = sdk ? "SDK" : providers[id].name;
  const h = sdk ? 30 : BASE;
  const top = "0,0 90,52 0,104 -90,52";
  const body = `<ellipse class="shade" cx="0" cy="${52 + BASE + 16}" rx="84" ry="44"/><g class="lift"><g transform="translate(0 ${BASE - h})"><polygon class="left" points="-90,52 0,104 0,${104 + h} -90,${52 + h}"/><polygon class="right" points="90,52 0,104 0,${104 + h} 90,${52 + h}"/><polygon class="top" points="${top}"/><polygon class="edge" points="${top}"/><image href="${sdk ? mark : gatewayIcons[id]}" x="26" y="26" width="52" height="52" transform="matrix(${COS} .5 -${COS} .5 0 0)"/><text transform="matrix(${COS} .5 0 1 -90 52)" x="52" y="17.5">${name}</text></g></g>`;
  const style = `style="--i:${col + row}" transform="translate(${x.toFixed(1)} ${y})"`;
  return sdk
    ? `<g class="cell sdk" ${style}>${body}</g>`
    : `<a class="cell" href="/docs/${id}/" aria-label="${name} guide" ${style}>${body}</a>`;
}

function board(gatewayIcons, mark) {
  const lines = [];
  for (let i = -2; i <= 5; i++) {
    const [a, b] = [at(i, -2), at(i, 5)];
    const [c, d] = [at(-2, i), at(5, i)];
    for (const [p, q] of [[a, b], [c, d]])
      lines.push(`M${p[0].toFixed(1)} ${p[1] + 25}L${q[0].toFixed(1)} ${q[1] + 25}`);
  }
  return `<svg class="board" viewBox="-345 -36 690 470" role="group" aria-label="Supported gateways"><defs><radialGradient id="fade"><stop offset=".45" stop-color="#fff"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient><mask id="floor"><rect x="-345" y="-36" width="690" height="470" fill="url(#fade)"/></mask></defs><path class="grid" mask="url(#floor)" d="${lines.join("")}"/>${cells.map((c) => block(c, gatewayIcons, mark)).join("")}</svg>`;
}

const next = {
  post: "submit action.fields as a form",
  redirect: "open action.url",
  qr: "draw action.text as a QR code",
};
function sample(id) {
  const { action, returnUrl } = providers[id];
  const url =
    returnUrl === null
      ? ""
      : `\n  returnUrl: ${returnUrl ?? '"https://shop.example/return/" + attemptId'},`;
  const card = id === "cybersource";
  return `const { receipt, action } = await payments.checkout({
  provider: "${id}",
  attemptId,
  amountPaisa: 12550, // NPR 125.50${url}${card ? "\n  billing," : ""}
});
await saveReceipt(receipt);
// In the browser: ${next[JSON.parse(action).type]}

// ${card ? "When CyberSource posts the signed result" : id === "nepalpay" ? "While the QR is on screen" : "When the buyer returns"}
const result = await payments.verify(receipt${card ? ", signedFields" : ""});
if (result.status === "paid") {
  await recordPayment(attemptId, result.transactionId);
}`;
}

export async function home({ code, install, gatewayIcons, mark }) {
  const ids = ["esewa", "khalti", "fonepay", "connectips", "nepalpay", "hamropay", "npx", "cybersource"];
  const panels = await Promise.all(
    ids.map(
      async (id, i) =>
        `<div role="tabpanel" id="panel-${id}" aria-labelledby="tab-${id}" ${i ? "hidden" : ""}>${await code(sample(id), "checkout.ts")}<a class="more" href="/docs/${id}/">Read the ${providers[id].name} guide ${icon("arrow")}</a></div>`,
    ),
  );
  const links = [
    ["quick-start", "Quick start", "Run a sandbox checkout without an account."],
    ["frameworks", "Any framework", "Hono, Express, SvelteKit, Nuxt, Astro and more."],
    ["nextjs", "Next.js", "Route handlers and a pay button."],
    ["agents", "Coding agents", "Markdown docs and skills for your agent."],
  ];
  return `<section class="hero">
    <div class="intro">
      <h1>Eight Nepali<br> gateways, one SDK</h1>
      <p>Take eSewa, Khalti, Fonepay and bank payments from your own server, straight into your own merchant accounts.</p>
      <a class="quick" href="/docs/quick-start/">Get started ${icon("arrow")}</a>
      <div class="terminal">${install}</div>
    </div>
    ${board(gatewayIcons, mark)}
  </section>
  <section id="gateways" class="picker" aria-labelledby="gateways-title">
    <div class="section-head"><div><h2 id="gateways-title">The same two calls for each one</h2><p>Start a checkout, then verify it on your server. Pick a gateway to see its code.</p></div><a class="more" href="/docs/providers/">Compare gateways ${icon("arrow")}</a></div>
    <div class="picker-body"><div role="tablist" aria-label="Gateway" aria-orientation="vertical">${ids.map((id, i) => `<button role="tab" id="tab-${id}" aria-controls="panel-${id}" aria-selected="${!i}" ${i ? 'tabindex="-1"' : ""}><img src="${gatewayIcons[id]}" width="24" height="24" alt="">${providers[id].name}<span>${providers[id].kind}</span></button>`).join("")}</div>
    <div class="panels">${panels.join("")}</div></div>
  </section>
  <section class="paths" aria-label="Guides">${links.map(([slug, title, text]) => `<a href="/docs/${slug}/"><strong>${title} ${icon("arrow")}</strong><span>${text}</span></a>`).join("")}</section>`;
}
