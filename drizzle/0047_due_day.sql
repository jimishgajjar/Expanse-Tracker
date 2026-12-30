-- The day a payment is really due, kept while a shorter month moves it (the 31st falls on 28 February). Empty the rest of the time.
ALTER TABLE "recurring" ADD COLUMN "due_day" smallint;
--> statement-breakpoint
ALTER TABLE "recurring" ADD CONSTRAINT "recurring_due_day" CHECK ("recurring"."due_day" IS NULL OR "recurring"."due_day" BETWEEN 29 AND 31);
