CREATE TABLE IF NOT EXISTS `trip_memories` (
  `id` text PRIMARY KEY NOT NULL,
  `object_key` text NOT NULL,
  `caption` text DEFAULT '' NOT NULL,
  `uploader` text NOT NULL,
  `delete_token` text DEFAULT '' NOT NULL,
  `created_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `trip_memory_likes` (
  `memory_id` text NOT NULL,
  `user_email` text NOT NULL,
  `created_at` text NOT NULL,
  PRIMARY KEY (`memory_id`, `user_email`)
);
