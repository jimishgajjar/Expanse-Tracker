-- Household trust features. Additive only: new tables, and new nullable columns on sessions.
-- No existing row, column or constraint changes.

-- Who put money towards a shared goal, so each person's share can be shown.
CREATE TABLE IF NOT EXISTS "goal_contributions" (
  "id" text PRIMARY KEY,
  "workspace_id" text NOT NULL REFERENCES "workspaces"("id") ON DELETE CASCADE,
  "goal_id" text NOT NULL REFERENCES "goals"("id") ON DELETE CASCADE,
  "user_id" text REFERENCES "users"("id") ON DELETE SET NULL,
  "amount" numeric(14, 2) NOT NULL CHECK ("amount" <> 0),
  "created_at" timestamp NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "goal_contributions_goal_idx" ON "goal_contributions" ("workspace_id", "goal_id");
--> statement-breakpoint
-- The monthly money date: notes and what the household agreed, one page per month.
CREATE TABLE IF NOT EXISTS "money_dates" (
  "workspace_id" text NOT NULL REFERENCES "workspaces"("id") ON DELETE CASCADE,
  "month" text NOT NULL CHECK ("month" ~ '^[0-9]{4}-[0-9]{2}$'),
  "notes" text NOT NULL DEFAULT '' CHECK (length("notes") <= 4000),
  "agreed" jsonb NOT NULL DEFAULT '[]' CHECK (jsonb_typeof("agreed") = 'array'),
  "updated_by" text REFERENCES "users"("id") ON DELETE SET NULL,
  "updated_at" timestamp NOT NULL DEFAULT now(),
  CONSTRAINT "money_dates_pk" PRIMARY KEY ("workspace_id", "month")
);
--> statement-breakpoint
-- Two-step sign-in. The secret is stored encrypted; recovery codes are stored as hashes.
CREATE TABLE IF NOT EXISTS "user_mfa" (
  "user_id" text PRIMARY KEY REFERENCES "users"("id") ON DELETE CASCADE,
  "secret" text NOT NULL,
  "recovery_hashes" jsonb NOT NULL DEFAULT '[]' CHECK (jsonb_typeof("recovery_hashes") = 'array'),
  "enabled_at" timestamp,
  "last_step" bigint NOT NULL DEFAULT 0,
  "created_at" timestamp NOT NULL DEFAULT now()
);
--> statement-breakpoint
-- A password was right but the code is still owed. Short-lived and attempt-limited.
CREATE TABLE IF NOT EXISTS "login_challenges" (
  "id" text PRIMARY KEY,
  "user_id" text NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "next_path" text NOT NULL DEFAULT '/',
  "attempts" integer NOT NULL DEFAULT 0,
  "expires_at" timestamp NOT NULL
);
--> statement-breakpoint
-- Devices that have signed in, so a new one can be noticed.
CREATE TABLE IF NOT EXISTS "user_devices" (
  "user_id" text NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "device_id" text NOT NULL,
  "user_agent" text NOT NULL DEFAULT '',
  "first_seen" timestamp NOT NULL DEFAULT now(),
  "last_seen" timestamp NOT NULL DEFAULT now(),
  CONSTRAINT "user_devices_pk" PRIMARY KEY ("user_id", "device_id")
);
--> statement-breakpoint
ALTER TABLE "sessions" ADD COLUMN IF NOT EXISTS "device_id" text;
--> statement-breakpoint
ALTER TABLE "sessions" ADD COLUMN IF NOT EXISTS "user_agent" text;
--> statement-breakpoint
ALTER TABLE "sessions" ADD COLUMN IF NOT EXISTS "last_seen_at" timestamp;
