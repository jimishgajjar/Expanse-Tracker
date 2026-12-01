-- Card bill reminders. Additive only: two optional columns on card_details.
-- last_reminder remembers the last reminder sent for a card, so each one goes out once.
ALTER TABLE "card_details" ADD COLUMN IF NOT EXISTS "last_reminder" text CHECK (char_length("last_reminder") <= 20);
--> statement-breakpoint
-- The due date printed on the bill, when it was typed in with the bill's total.
ALTER TABLE "card_details" ADD COLUMN IF NOT EXISTS "statement_due" date;
