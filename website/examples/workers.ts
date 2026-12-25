import { createPayments } from "nepal-payments-sdk";

export interface Env {
  APP_ORIGIN: string;
  KHALTI_SECRET_KEY: string;
}

export function paymentsFor(env: Env) {
  return createPayments({
    mode: "sandbox",
    allowedReturnOrigins: [env.APP_ORIGIN],
    esewa: true,
    khalti: { secretKey: env.KHALTI_SECRET_KEY, websiteUrl: env.APP_ORIGIN },
  });
}
