import { returnRoute } from "#lib/server/payment-routes";

export const GET = ({ params }) => returnRoute(params.attemptId);
