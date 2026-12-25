import type { APIRoute } from "astro";
import { returnRoute } from "../../lib/payment-routes";

export const prerender = false;
export const GET: APIRoute = ({ params }) => returnRoute(params.attemptId);
