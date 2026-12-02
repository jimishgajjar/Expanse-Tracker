-- More card networks, and optional figures for a card: the bill's minimum payment, the yearly
-- interest rate and the cashback rate. Additive only; no account, transaction or transfer changes.
ALTER TABLE "card_details" DROP CONSTRAINT IF EXISTS "card_details_network_check";
--> statement-breakpoint
ALTER TABLE "card_details" ADD CONSTRAINT "card_details_network_check" CHECK ("network" IN ('visa', 'mastercard', 'amex', 'rupay', 'discover', 'jcb', 'unionpay', 'diners'));
--> statement-breakpoint
ALTER TABLE "card_details" ADD COLUMN IF NOT EXISTS "statement_minimum" numeric(14, 2) CHECK ("statement_minimum" >= 0);
--> statement-breakpoint
ALTER TABLE "card_details" ADD COLUMN IF NOT EXISTS "apr" numeric(5, 2) CHECK ("apr" >= 0 AND "apr" <= 100);
--> statement-breakpoint
ALTER TABLE "card_details" ADD COLUMN IF NOT EXISTS "cashback_rate" numeric(5, 2) CHECK ("cashback_rate" >= 0 AND "cashback_rate" <= 100);
