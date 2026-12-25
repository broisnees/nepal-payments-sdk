import { checkoutRoute, returnRoute } from "./payment-routes.ts";

const returnPath = new URLPattern({ pathname: "/return/:attemptId" });

Deno.serve({ port: 3000 }, (request) => {
  const { pathname } = new URL(request.url);
  if (request.method === "POST" && pathname === "/api/checkout")
    return checkoutRoute(request);
  const match = returnPath.exec(request.url);
  if (request.method === "GET" && match)
    return returnRoute(match.pathname.groups.attemptId);
  return new Response(null, { status: 404 });
});
