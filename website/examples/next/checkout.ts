import { checkoutRoute } from "@/lib/payment-routes";

export function POST(request: Request) {
  return checkoutRoute(request);
}
