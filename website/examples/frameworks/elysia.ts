import { Elysia } from "elysia";
import { checkoutRoute, returnRoute } from "./payment-routes.ts";

new Elysia()
  .post("/api/checkout", ({ request }) => checkoutRoute(request), {
    parse: "none", // checkoutRoute reads the body
  })
  .get("/return/:attemptId", ({ params }) => returnRoute(params.attemptId))
  .listen(3000);
