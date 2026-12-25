import { startCheckout } from "@/lib/payments";
import { requireUser } from "@/lib/auth"; // your session check

export async function POST(request: Request) {
  const user = await requireUser(request);
  const { orderId, provider } = await request.json();
  if (typeof orderId !== "string") return new Response(null, { status: 400 });
  const action = await startCheckout(user.id, orderId, provider);
  if (!action) return new Response(null, { status: 404 });
  return Response.json(action);
}
