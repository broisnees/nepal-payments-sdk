import type { Attempt, Verification } from "./types.ts";
export class PaymentError extends Error {
  readonly code: "input" | "gateway" | "mismatch";
  constructor(code: PaymentError["code"], message: string, options?: ErrorOptions) {
    super(message, options);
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
      // Workers rejects "error" by default. "manual" never follows a redirect either.
      redirect: "manual",
      signal: AbortSignal.timeout(15000),
    });
    const { status } = response;
    // Causes may reach logs, so they never quote the body or redirect target.
    const reject = (reason: string): never => {
      throw Error(`${reason} (HTTP ${status})`);
    };
    if (
      response.type === "opaqueredirect" ||
      (status >= 300 && status < 400)
    )
      reject("Gateway sent a redirect");
    // Khalti reports a closed payment as a 400, so only that needs its body.
    // Hamro Pay cuts error bodies short, which would hide the status.
    if (!response.ok && !(allowClosed && status === 400)) {
      response.body?.cancel().catch(() => {});
      reject("Gateway refused the request");
    }
    const reader = response.body?.getReader();
    if (!reader) return reject("Gateway sent an empty response");
    const chunks: Uint8Array[] = [];
    let size = 0;
    for (;;) {
      const chunk = await reader.read();
      if (chunk.done) break;
      size += chunk.value.byteLength;
      if (size > 1048576) {
        await reader.cancel();
        reject("Gateway response exceeds 1 MiB");
      }
      chunks.push(chunk.value);
    }
    let data: unknown;
    try {
      data = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    } catch {
      reject("Gateway response is not JSON");
    }
    if (!isRecord(data)) return reject("Gateway response is not a JSON object");
    const closed =
      allowClosed &&
      status === 400 &&
      (data.status === "Expired" || data.status === "User canceled");
    if (!response.ok && !closed) reject("Gateway refused the request");
    return data;
  } catch (cause) {
    throw new PaymentError(
      "gateway",
      "Could not confirm the gateway response",
      { cause },
    );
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
