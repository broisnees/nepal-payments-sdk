import { checkoutRoute } from "#lib/server/payment-routes";

export const POST = ({ request }) => checkoutRoute(request);
