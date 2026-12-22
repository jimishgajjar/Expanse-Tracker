-- One member can connect more than one Gmail to the same tracker. Existing connections and
-- entries are kept: the key gains the address, and each entry remembers which mailbox it came from.
ALTER TABLE "email_entries" ADD COLUMN IF NOT EXISTS "mailbox" text NOT NULL DEFAULT '';
--> statement-breakpoint
UPDATE "email_entries" e SET "mailbox" = g."email" FROM "gmail_connections" g
  WHERE e."mailbox" = '' AND g."workspace_id" = e."workspace_id" AND g."user_id" = e."user_id";
--> statement-breakpoint
ALTER TABLE "gmail_connections" DROP CONSTRAINT "gmail_connections_pk",
  ADD CONSTRAINT "gmail_connections_pk" PRIMARY KEY ("workspace_id", "user_id", "email");
