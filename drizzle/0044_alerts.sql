-- Problem alerts and "bank emails waiting" notifications. Additive only: one new table, one new
-- nullable column and one more notification topic. No account, transaction or transfer changes.
CREATE TABLE IF NOT EXISTS "job_health" (
  "key" text PRIMARY KEY,
  "ok_at" timestamp,
  "failing_since" timestamp,
  "alerted_at" timestamp,
  "detail" text
);
--> statement-breakpoint
ALTER TABLE "gmail_connections" ADD COLUMN IF NOT EXISTS "alerted_at" timestamp;
--> statement-breakpoint
ALTER TABLE "notification_preferences" DROP CONSTRAINT "notification_topic";
--> statement-breakpoint
ALTER TABLE "notification_preferences" ADD CONSTRAINT "notification_topic" CHECK ("notification_preferences"."topic" IN ('upcoming','emails','posted','budget','monthly','mention'));
--> statement-breakpoint
-- Members who already connected Gmail get the new notice the same ways they chose for other notices.
INSERT INTO "notification_preferences" ("workspace_id", "user_id", "topic", "channel")
  SELECT DISTINCT p."workspace_id", p."user_id", 'emails', p."channel" FROM "notification_preferences" p
  JOIN "gmail_connections" g ON g."workspace_id" = p."workspace_id" AND g."user_id" = p."user_id"
  ON CONFLICT DO NOTHING;
