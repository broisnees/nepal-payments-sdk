import { returnRoute } from "../../utils/payment-routes";

export default defineEventHandler((event) =>
  returnRoute(getRouterParam(event, "attemptId")),
);
