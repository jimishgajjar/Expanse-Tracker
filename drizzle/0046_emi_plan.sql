-- What an instalment plan is for: the amount financed and its yearly interest. Both optional; existing schedules are unchanged.
ALTER TABLE "recurring" ADD COLUMN "principal" numeric(14, 2);
--> statement-breakpoint
ALTER TABLE "recurring" ADD COLUMN "interest_rate" numeric(6, 3);
--> statement-breakpoint
ALTER TABLE "recurring" ADD CONSTRAINT "recurring_plan" CHECK (("recurring"."principal" IS NULL OR "recurring"."principal" > 0) AND ("recurring"."interest_rate" IS NULL OR "recurring"."interest_rate" BETWEEN 0 AND 100));
