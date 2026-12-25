import { returnRoute } from "@/lib/payment-routes";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ attemptId: string }> },
) {
  return returnRoute((await params).attemptId);
}
