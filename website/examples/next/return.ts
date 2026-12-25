import { redirect } from "next/navigation";
import { PaymentError } from "nepal-payments-sdk";
import { settle } from "@/lib/payments";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ attemptId: string }> },
) {
  const { attemptId } = await params;
  let status: string | null = "pending";
  try {
    status = await settle(attemptId);
  } catch (error) {
    if (!(error instanceof PaymentError)) throw error;
    console.error("Unresolved payment", attemptId, error.code);
  }
  if (!status) return new Response(null, { status: 404 });
  redirect("/order?payment=" + status);
}
