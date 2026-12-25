CREATE TABLE orders (
  id text PRIMARY KEY,
  user_id text NOT NULL,
  amount_paisa integer NOT NULL CHECK (amount_paisa > 0),
  status text NOT NULL DEFAULT 'open'
);

CREATE TABLE payment_attempts (
  id text PRIMARY KEY,
  order_id text NOT NULL REFERENCES orders (id),
  provider text NOT NULL,
  amount_paisa integer NOT NULL,
  receipt jsonb,
  status text NOT NULL DEFAULT 'open',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE payments (
  provider text NOT NULL,
  transaction_id text NOT NULL,
  attempt_id text NOT NULL REFERENCES payment_attempts (id),
  amount_paisa integer NOT NULL,
  needs_review boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (provider, transaction_id)
);

CREATE TABLE fulfilment_events (
  order_id text PRIMARY KEY REFERENCES orders (id),
  created_at timestamptz NOT NULL DEFAULT now()
);
