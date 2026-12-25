import { Hono } from "hono";
import { checkoutRoute, returnRoute } from "./payment-routes.ts";

const app = new Hono();

app.post("/api/checkout", (c) => checkoutRoute(c.req.raw));
app.get("/return/:attemptId", (c) => returnRoute(c.req.param("attemptId")));

export default app;
