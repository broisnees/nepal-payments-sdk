import Fastify from "fastify";
import { returnStatus, startCheckout } from "./payments.ts";
import { requireUser } from "./auth.ts"; // your session check

const app = Fastify({ bodyLimit: 10_240 });

app.post<{ Body: { orderId?: unknown; provider?: unknown } | null }>(
  "/api/checkout",
  async (request, reply) => {
    const user = await requireUser(request);
    const { orderId, provider } = request.body ?? {};
    if (typeof orderId !== "string") return reply.code(400).send();
    const action = await startCheckout(user.id, orderId, provider);
    return action ? reply.send(action) : reply.code(404).send();
  },
);

app.get<{ Params: { attemptId: string } }>(
  "/return/:attemptId",
  async (request, reply) => {
    const status = await returnStatus(request.params.attemptId);
    if (!status) return reply.code(404).send();
    return reply.redirect("/order?payment=" + status, 303);
  },
);

await app.listen({ port: 3000 });
