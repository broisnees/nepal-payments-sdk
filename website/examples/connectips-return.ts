import { returnRoute } from "./payment-routes.ts";

export function connectipsReturn(request: Request) {
  const { searchParams } = new URL(request.url);
  return returnRoute(searchParams.get("TXNID") ?? "");
}
