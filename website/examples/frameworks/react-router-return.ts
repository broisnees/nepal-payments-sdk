import type { LoaderFunctionArgs } from "react-router";
import { returnRoute } from "../payment-routes.server";

export const loader = ({ params }: LoaderFunctionArgs) =>
  returnRoute(params.attemptId);
