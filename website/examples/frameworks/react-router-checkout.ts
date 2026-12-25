import type { ActionFunctionArgs } from "react-router";
import { checkoutRoute } from "../payment-routes.server";

export const action = ({ request }: ActionFunctionArgs) =>
  checkoutRoute(request);
