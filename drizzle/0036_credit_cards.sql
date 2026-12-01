-- Credit card details. Additive only: one new table. A card is still an ordinary account;
-- no existing account, transaction or transfer changes.
CREATE TABLE IF NOT EXISTS "card_details" (
  "account_id" text PRIMARY KEY REFERENCES "accounts"("id") ON DELETE CASCADE,
  "workspace_id" text NOT NULL REFERENCES "workspaces"("id") ON DELETE CASCADE,
  "last4" text CHECK ("last4" ~ '^[0-9]{4}$'),
  "credit_limit" numeric(14, 2) CHECK ("credit_limit" > 0),
  "statement_day" integer CHECK ("statement_day" BETWEEN 1 AND 31),
  "due_day" integer CHECK ("due_day" BETWEEN 1 AND 31),
  "opened_on" date,
  "statement_date" date,
  "statement_amount" numeric(14, 2),
  "updated_at" timestamp NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "card_details_ws_idx" ON "card_details" ("workspace_id");
