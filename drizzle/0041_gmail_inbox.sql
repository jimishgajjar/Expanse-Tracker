-- Card emails read from a member's own Gmail. Additive only: nothing here changes an account,
-- transaction or transfer. An entry is a suggestion until the member adds or ignores it.
CREATE TABLE IF NOT EXISTS "gmail_connections" (
  "workspace_id" text NOT NULL REFERENCES "workspaces"("id") ON DELETE CASCADE,
  "user_id" text NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "email" text NOT NULL,
  "token" text NOT NULL,
  "synced_at" timestamp,
  "last_error" text,
  "created_at" timestamp NOT NULL DEFAULT now(),
  CONSTRAINT "gmail_connections_pk" PRIMARY KEY ("workspace_id", "user_id")
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "email_entries" (
  "id" text PRIMARY KEY,
  "workspace_id" text NOT NULL REFERENCES "workspaces"("id") ON DELETE CASCADE,
  "user_id" text NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "message_id" text NOT NULL,
  "received_at" timestamp NOT NULL,
  "sender" text NOT NULL DEFAULT '',
  "subject" text NOT NULL DEFAULT '',
  "kind" text NOT NULL CHECK ("kind" IN ('purchase', 'refund', 'payment', 'statement')),
  "amount" numeric(14, 2) CHECK ("amount" IS NULL OR "amount" > 0),
  "merchant" text NOT NULL DEFAULT '',
  "last4" text,
  "account_id" text REFERENCES "accounts"("id") ON DELETE SET NULL,
  "on_date" date NOT NULL,
  "due" date,
  "minimum" numeric(14, 2),
  "status" text NOT NULL DEFAULT 'pending' CHECK ("status" IN ('pending', 'added', 'ignored')),
  "decided_at" timestamp,
  "created_at" timestamp NOT NULL DEFAULT now(),
  CONSTRAINT "email_entries_message" UNIQUE ("workspace_id", "user_id", "message_id")
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "email_entries_pending_idx" ON "email_entries" ("workspace_id", "user_id", "status");
