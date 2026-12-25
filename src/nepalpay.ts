import { createPrivateKey, sign } from "node:crypto";
import type {
  Attempt,
  NepalpayConfig,
  NepalpayStaticQRInput,
  StaticQRResult,
  NepalpayReceipt,
  Mode,
  ResultByProvider,
  Verification,
} from "./types.ts";
import {
  basic,
  isRecord,
  match,
  matchesRupees,
  paid,
  PaymentError,
  request,
  requireInput,
  rupees,
} from "./shared.ts";

export function nepalpay(
  config: NepalpayConfig,
  mode: Mode,
  send: typeof fetch,
) {
  const {
    acquirerId,
    merchantId,
    merchantName,
    merchantCategoryCode,
    merchantCity,
    merchantPostalCode,
    storeLabel,
    terminalLabel,
    username,
    password,
    privateKeyPem,
  } = config;
  const required = [
    acquirerId,
    merchantId,
    merchantName,
    merchantCity,
    merchantPostalCode,
    storeLabel,
    terminalLabel,
    username,
    password,
    privateKeyPem,
  ];
  requireInput(
    required.every((value) => value?.trim()) &&
      [acquirerId, merchantId, username].every((v) => !v.includes(",")) &&
      Number.isInteger(merchantCategoryCode),
    "Incomplete NEPALPAY merchant configuration",
  );
  const base =
    mode === "sandbox"
      ? "https://devopennpi.connectips.com"
      : "https://opennpi.connectips.com";
  const headers = {
    Authorization: basic(username, password),
    "Content-Type": "application/json",
  };
  const key = createPrivateKey(privateKeyPem);
  requireInput(
    key.asymmetricKeyType === "rsa" &&
      (key.asymmetricKeyDetails?.modulusLength ?? 0) >= 2048,
    "NEPALPAY needs an RSA key",
  );
  const post = (path: string, body: object) =>
    request(send, base + path, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
    });

  async function generate(
    billNumber: string,
    description: string,
    transactionAmount?: string,
  ): Promise<StaticQRResult> {
    requireInput(
      typeof billNumber === "string" &&
        /^[A-Za-z0-9-]{1,25}$/.test(billNumber) &&
        typeof description === "string" &&
        description.trim() &&
        description.length <= 25,
      "Invalid NEPALPAY bill number or description",
    );
    const dynamic = transactionAmount !== undefined;
    const transactionCurrency = 524;
    const payload = [
      acquirerId,
      merchantId,
      merchantCategoryCode,
      transactionCurrency,
      ...(dynamic ? [transactionAmount] : []),
      billNumber,
      username,
    ].join(",");
    const token = sign("sha256", Buffer.from(payload), key).toString("base64");
    const result = await post("/qr/generateQR", {
      pointOfInitialization: dynamic ? 12 : 11,
      acquirerId,
      merchantId,
      merchantName,
      merchantCategoryCode,
      merchantCity,
      merchantPostalCode,
      merchantCountry: "NP",
      merchantLanguage: "en",
      transactionCurrency,
      ...(dynamic ? { transactionAmount } : {}),
      valueOfConvenienceFeeFixed: "0.00",
      storeLabel,
      terminalLabel,
      billNumber,
      purposeOfTransaction: description,
      qrImage: true,
      token,
    });
    const { data } = result;
    if (
      result.responseCode !== "000" ||
      !isRecord(data) ||
      typeof data.validationTraceId !== "string" ||
      !data.validationTraceId.trim() ||
      typeof data.qrString !== "string" ||
      !data.qrString.trim()
    ) {
      throw new PaymentError("gateway", "NEPALPAY did not return a usable QR");
    }
    return {
      validationTraceId: data.validationTraceId,
      action: {
        type: "qr",
        text: data.qrString,
        imageBase64:
          typeof data.qrImage === "string" ? data.qrImage : undefined,
      },
    };
  }

  async function checkout(
    attempt: Attempt,
    description: string,
  ): Promise<ResultByProvider["nepalpay"]> {
    const { action, validationTraceId } = await generate(
      attempt.attemptId,
      description,
      rupees(attempt.amountPaisa),
    );
    return {
      action,
      receipt: {
        ...attempt,
        provider: "nepalpay",
        merchantId,
        acquirerId,
        validationTraceId,
      },
    };
  }
  function staticQR({ billNumber, description }: NepalpayStaticQRInput) {
    return generate(billNumber, description ?? billNumber);
  }
  async function verify(receipt: NepalpayReceipt): Promise<Verification> {
    const { validationTraceId } = receipt;
    match(
      receipt.merchantId === merchantId &&
        receipt.acquirerId === acquirerId &&
        !!validationTraceId?.trim(),
    );
    const report = await post("/nQR/v1/merchanttxnreport", {
      validationTraceId,
      merchantId,
      acquirerId,
    });
    if (report.responseCode === "E010") return { status: "pending" };
    const rows: unknown = report.responseBody;
    if (
      (report.responseCode !== "200" && report.responseCode !== 200) ||
      !Array.isArray(rows)
    )
      throw new PaymentError("gateway", "Invalid NEPALPAY report");
    if (!rows.length) return { status: "pending" };
    // A failed scan can precede a successful one. Multiple debits need reconciliation.
    let settled: Verification | undefined;
    for (const row of rows) {
      if (!isRecord(row) || row.tranType !== "PMT") return { status: "review" };
      if (row.debitStatus !== "000") continue;
      match(
        row.merchantBillNo === receipt.attemptId &&
          row.acquirerId === acquirerId &&
          (row.merchantId === undefined || row.merchantId === merchantId) &&
          (row.validationTraceId === undefined ||
            row.validationTraceId === validationTraceId) &&
          matchesRupees(row.amount, receipt.amountPaisa),
      );
      if (settled || row.creditStatus !== "000") return { status: "review" };
      settled = paid(row.nQrTxnId);
    }
    return settled ?? { status: "pending" };
  }
  return { checkout, staticQR, verify };
}
