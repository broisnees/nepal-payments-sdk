import type { Attempt, Verification } from "./types.ts";
export class PaymentError extends Error {
  readonly code: "input" | "gateway" | "mismatch";
  constructor(code: PaymentError["code"], message: string) {
    super(message);
    this.name = "PaymentError";
    this.code = code;
  }
}

export function requireInput(ok: unknown, message: string): asserts ok {
  if (!ok) throw new PaymentError("input", message);
}

export function checkIdentity(id: Attempt) {
  requireInput(
    typeof id.attemptId === "string" &&
      id.attemptId.length <= 128 &&
      /^[A-Za-z0-9-]+$/.test(id.attemptId),
    "Invalid attemptId",
  );
  requireInput(
    Number.isSafeInteger(id.amountPaisa) && id.amountPaisa > 0,
    "Expected positive integer paisa",
  );
}

export function secureURL(value: string) {
  const url = typeof value === "string" && URL.parse(value);
  requireInput(
    url &&
      url.protocol === "https:" &&
      !url.username &&
      !url.password &&
      !url.hash &&
      !/[\\\s\x00-\x1f]/.test(value) &&
      /^https:\/\//.test(value),
    "Expected an absolute HTTPS URL",
  );
  return value;
}

export function match(ok: boolean) {
  if (!ok)
    throw new PaymentError(
      "mismatch",
      "Gateway response does not match the saved receipt",
    );
}

export function paid(id: unknown): Verification {
  match(
    (typeof id === "string" && id.trim().length > 0) ||
      (Number.isSafeInteger(id) && Number(id) > 0),
  );
  return { status: "paid", transactionId: String(id) };
}

export function rupees(paisa: number) {
  const digits = String(paisa).padStart(3, "0");
  return digits.slice(0, -2) + "." + digits.slice(-2);
}

export function matchesRupees(value: unknown, paisa: number) {
  if (typeof value !== "number" && typeof value !== "string") return false;
  const parts = /^(\d+)(?:\.(\d{1,2}))?$/.exec(String(value));
  return (
    !!parts && Number(parts[1] + (parts[2] ?? "").padEnd(2, "0")) === paisa
  );
}

export function basic(username: string, password: string) {
  return "Basic " + Buffer.from(username + ":" + password).toString("base64");
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

export async function request(
  send: typeof fetch,
  url: string,
  init: RequestInit = {},
  allowClosed = false,
) {
  try {
    const response = await send(url, {
      ...init,
      redirect: "error",
      signal: AbortSignal.timeout(15000),
    });
    const reader = response.body?.getReader();
    if (!reader) throw Error();
    const chunks: Uint8Array[] = [];
    let size = 0;
    for (;;) {
      const chunk = await reader.read();
      if (chunk.done) break;
      size += chunk.value.byteLength;
      if (size > 1048576) {
        await reader.cancel();
        throw Error();
      }
      chunks.push(chunk.value);
    }
    const data: unknown = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    if (!isRecord(data)) throw Error();
    const closed =
      allowClosed &&
      response.status === 400 &&
      (data.status === "Expired" || data.status === "User canceled");
    if (!response.ok && !closed) throw Error();
    return data;
  } catch {
    throw new PaymentError("gateway", "Could not confirm the gateway response");
  }
}

export function fieldsValid(...fields: unknown[]) {
  requireInput(
    fields.every(
      (v) => typeof v === "string" && v.trim() && !/[\x00-\x1f,]/.test(v),
    ),
    "Missing or invalid merchant or signed field",
  );
}
export function jsonPost(
  send: typeof fetch,
  url: string,
  headers: Record<string, string>,
  data: object,
) {
  return request(send, url, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: JSON.stringify(data),
  });
}
