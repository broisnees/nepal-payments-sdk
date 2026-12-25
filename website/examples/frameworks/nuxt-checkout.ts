import { checkoutRoute } from "../utils/payment-routes";

export default defineEventHandler((event) =>
  checkoutRoute(toWebRequest(event)),
);
