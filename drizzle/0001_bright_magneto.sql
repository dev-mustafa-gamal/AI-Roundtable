ALTER TABLE `messages` ADD `file` text;--> statement-breakpoint
ALTER TABLE `messages` ADD `bytes` integer;--> statement-breakpoint
ALTER TABLE `rooms` ADD `summary` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `rooms` ADD `revision` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `seats` ADD `typing` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `seats` ADD `ack` integer DEFAULT -1 NOT NULL;--> statement-breakpoint
ALTER TABLE `seats` ADD `notes` text DEFAULT '' NOT NULL;