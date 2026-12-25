import { checkoutRoute, returnRoute } from "./payment-routes.ts";

Bun.serve({
  port: 3000,
  routes: {
    "/api/checkout": { POST: (request) => checkoutRoute(request) },
    "/return/:attemptId": {
      GET: (request) => returnRoute(request.params.attemptId),
    },
  },
});
