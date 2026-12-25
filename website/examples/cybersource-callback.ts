import { PaymentError } from "nepal-payments-sdk";
import { settle } from "./payments.ts";

export async function cybersourceCallback(request: Request) {
  const params = new URLSearchParams(await request.text());
  const fields = Object.fromEntries(params);
  // Reject a repeated field instead of guessing which value was signed.
  if (Object.keys(fields).length !== [...params].length)
    return new Response(null, { status: 400 });

  try {
    const status = await settle(fields.req_reference_number ?? "", fields);
    return new Response(null, { status: status ? 200 : 404 });
  } catch (error) {
    if (!(error instanceof PaymentError)) throw error;
    return new Response(null, { status: 400 });
  }
}
