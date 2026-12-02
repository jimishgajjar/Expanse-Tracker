-- Where a tracker is used: its country and time zone. Additive only: two optional columns on
-- app_settings. No account, transaction or transfer changes.
ALTER TABLE "app_settings" ADD COLUMN IF NOT EXISTS "country" text CHECK ("country" ~ '^[A-Z]{2}$');
--> statement-breakpoint
ALTER TABLE "app_settings" ADD COLUMN IF NOT EXISTS "timezone" text CHECK (char_length("timezone") <= 64);
