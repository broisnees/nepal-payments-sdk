import express from "express";
import { returnStatus, startCheckout } from "./payments.ts";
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
  const status = await returnStatus(req.params.attemptId);
  if (!status) return void res.sendStatus(404);
  res.redirect(303, "/order.html?payment=" + status);
});

app.listen(Number(process.env.PORT ?? 3000));
