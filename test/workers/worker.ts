import { createPayments, PaymentError, type Options } from "../../src/index.ts";

// Runs one SDK call inside workerd with the runtime's own fetch.
export default {
  async fetch(request: Request): Promise<Response> {
    const { options, method, args } = (await request.json()) as {
      options: Options;
      method: "checkout" | "verify" | "staticQR";
      args: unknown[];
    };
    try {
      const call = createPayments(options)[method] as (
        ...args: unknown[]
      ) => Promise<unknown>;
      return Response.json({ value: await call(...args) });
    } catch (error) {
      return Response.json({
        error: {
          code: error instanceof PaymentError ? error.code : "unexpected",
          message: String(error),
          cause: String((error as Error).cause),
        },
      });
    }
  },
};
