import express from "express";
import { PaymentError } from "nepal-payments-sdk";
import { settle, startCheckout } from "./payments.ts";
import { requireUser } from "./auth.ts"; // your session check

const app = express();
app.use(express.static("public"));

app.post("/api/checkout", express.json({ limit: "10kb" }), async (req, res) => {
  const user = await requireUser(req);
  const { orderId, provider } = req.body ?? {};
  if (typeof orderId !== "string") return void res.sendStatus(400);
  const action = await startCheckout(user.id, orderId, provider);
  if (!action) return void res.sendStatus(404);
  res.json(action);
});

app.get("/return/:attemptId", async (req, res) => {
  try {
    const status = await settle(req.params.attemptId);
    if (!status) return void res.sendStatus(404);
    res.redirect(303, "/order.html?payment=" + status);
  } catch (error) {
    if (!(error instanceof PaymentError)) throw error;
    console.error("Unresolved payment", req.params.attemptId, error.code);
    res.redirect(303, "/order.html?payment=pending");
  }
});

app.listen(Number(process.env.PORT ?? 3000));
