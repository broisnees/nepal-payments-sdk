import type { APIRoute } from "astro";
import { checkoutRoute } from "../../lib/payment-routes";

export const prerender = false;
export const POST: APIRoute = ({ request }) => checkoutRoute(request);
