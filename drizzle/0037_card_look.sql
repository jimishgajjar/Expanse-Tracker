-- How a card looks: bank, network and the name on it. Additive only: three optional columns
-- on card_details. No account, transaction or transfer changes.
ALTER TABLE "card_details" ADD COLUMN IF NOT EXISTS "bank" text CHECK (char_length("bank") <= 40);
--> statement-breakpoint
ALTER TABLE "card_details" ADD COLUMN IF NOT EXISTS "network" text CHECK ("network" IN ('visa', 'mastercard', 'amex'));
--> statement-breakpoint
ALTER TABLE "card_details" ADD COLUMN IF NOT EXISTS "holder" text CHECK (char_length("holder") <= 40);
