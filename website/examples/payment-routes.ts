import { returnStatus, startCheckout } from "./payments.ts";
import { requireUser } from "./auth.ts"; // your session check

export async function checkoutRoute(request: Request) {
  const user = await requireUser(request);
  const { orderId, provider } = (await request.json().catch(() => null)) ?? {};
  if (typeof orderId !== "string") return new Response(null, { status: 400 });
  const action = await startCheckout(user.id, orderId, provider);
  if (!action) return new Response(null, { status: 404 });
  return Response.json(action);
}

export async function returnRoute(attemptId = "") {
  const status = await returnStatus(attemptId);
  if (!status) return new Response(null, { status: 404 });
  return new Response(null, {
    status: 303,
    headers: { Location: "/order?payment=" + status },
  });
}
