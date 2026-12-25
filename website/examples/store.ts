import { randomBytes } from "node:crypto";
import pg from "pg";
import type { Provider, Receipt } from "nepal-payments-sdk";

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });

async function transaction<T>(run: (sql: pg.PoolClient) => Promise<T>) {
  const sql = await pool.connect();
  try {
    await sql.query("BEGIN");
    const result = await run(sql);
    await sql.query("COMMIT");
    return result;
  } catch (error) {
    await sql.query("ROLLBACK");
    throw error;
  } finally {
    sql.release();
  }
}

// Returns null when the order is missing, paid or owned by someone else.
export function reserveAttempt(
  userId: string,
  orderId: string,
  provider: Provider,
) {
  return transaction(async (sql) => {
    const { rows } = await sql.query(
      `SELECT amount_paisa FROM orders
       WHERE id = $1 AND user_id = $2 AND status = 'open' FOR UPDATE`,
      [orderId, userId],
    );
    if (!rows[0]) return null;
    const id = randomBytes(10).toString("hex");
    const amountPaisa: number = rows[0].amount_paisa;
    await sql.query(
      `INSERT INTO payment_attempts (id, order_id, provider, amount_paisa)
       VALUES ($1, $2, $3, $4)`,
      [id, orderId, provider, amountPaisa],
    );
    return { id, amountPaisa };
  });
}

export async function saveReceipt(receipt: Receipt) {
  await pool.query("UPDATE payment_attempts SET receipt = $2 WHERE id = $1", [
    receipt.attemptId,
    JSON.stringify(receipt),
  ]);
}

export async function findReceipt(attemptId: string): Promise<Receipt | null> {
  const { rows } = await pool.query(
    "SELECT receipt FROM payment_attempts WHERE id = $1",
    [attemptId],
  );
  return rows[0]?.receipt ?? null;
}

export async function closeAttempt(attemptId: string, status: string) {
  await pool.query(
    "UPDATE payment_attempts SET status = $2 WHERE id = $1 AND status = 'open'",
    [attemptId, status],
  );
}

// Safe to call any number of times for the same payment.
export function recordPayment(attemptId: string, transactionId: string) {
  return transaction(async (sql) => {
    const { rows } = await sql.query(
      `SELECT a.provider, a.amount_paisa, o.id AS order_id, o.status,
              o.amount_paisa AS order_total
       FROM payment_attempts a JOIN orders o ON o.id = a.order_id
       WHERE a.id = $1 FOR UPDATE OF o`,
      [attemptId],
    );
    const attempt = rows[0];
    if (!attempt) throw new Error("Unknown attempt " + attemptId);
    const payable =
      attempt.status === "open" && attempt.order_total === attempt.amount_paisa;

    const inserted = await sql.query(
      `INSERT INTO payments
         (provider, transaction_id, attempt_id, amount_paisa, needs_review)
       VALUES ($1, $2, $3, $4, $5) ON CONFLICT DO NOTHING`,
      [
        attempt.provider,
        transactionId,
        attemptId,
        attempt.amount_paisa,
        !payable,
      ],
    );
    if (inserted.rowCount === 0) return "already recorded";

    await sql.query(
      "UPDATE payment_attempts SET status = 'paid' WHERE id = $1",
      [attemptId],
    );
    if (!payable) return "needs review";

    await sql.query("UPDATE orders SET status = 'paid' WHERE id = $1", [
      attempt.order_id,
    ]);
    await sql.query("INSERT INTO fulfilment_events (order_id) VALUES ($1)", [
      attempt.order_id,
    ]);
    return "fulfilled";
  });
}

// CyberSource and GetPay need callback data, so a lookup cannot settle them.
export async function openAttempts(): Promise<string[]> {
  const { rows } = await pool.query(
    `SELECT id FROM payment_attempts
     WHERE status = 'open' AND receipt IS NOT NULL
       AND provider NOT IN ('cybersource', 'getpay')
       AND created_at BETWEEN now() - interval '24 hours'
                          AND now() - interval '2 minutes'
     ORDER BY created_at LIMIT 50`,
  );
  return rows.map((row) => row.id);
}
