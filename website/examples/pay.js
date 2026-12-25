export async function pay(orderId, provider) {
  const response = await fetch("/api/checkout", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ orderId, provider }),
  });
  if (!response.ok) throw new Error("Checkout failed");
  openAction(await response.json());
}

export function openAction(action) {
  if (action.type === "redirect") return location.assign(action.url);
  if (action.type !== "post") throw new Error("Unhandled " + action.type);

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
  // A field called "submit" would shadow form.submit().
  HTMLFormElement.prototype.submit.call(form);
}
