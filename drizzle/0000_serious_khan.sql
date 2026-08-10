CREATE TABLE `user_states` (
	`user_id` text PRIMARY KEY NOT NULL,
	`email` text NOT NULL,
	`state_json` text NOT NULL,
	`revision` integer DEFAULT 1 NOT NULL,
	`updated_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL
);
