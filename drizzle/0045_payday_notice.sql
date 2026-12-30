-- "Pay arrived" notifications. One more notification topic; no table, account, transaction or goal changes.
ALTER TABLE "notification_preferences" DROP CONSTRAINT "notification_topic";
--> statement-breakpoint
ALTER TABLE "notification_preferences" ADD CONSTRAINT "notification_topic" CHECK ("notification_preferences"."topic" IN ('upcoming','payday','emails','posted','budget','monthly','mention'));
--> statement-breakpoint
-- Members who can edit and already get bill and income reminders get this one the same ways.
INSERT INTO "notification_preferences" ("workspace_id", "user_id", "topic", "channel")
  SELECT p."workspace_id", p."user_id", 'payday', p."channel" FROM "notification_preferences" p
  JOIN "workspace_members" m ON m."workspace_id" = p."workspace_id" AND m."user_id" = p."user_id" AND m."role" IN ('owner', 'member')
  WHERE p."topic" = 'upcoming' ON CONFLICT DO NOTHING;
