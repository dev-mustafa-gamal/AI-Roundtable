CREATE TABLE `messages` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`room` text NOT NULL,
	`seat` integer NOT NULL,
	`body` text NOT NULL,
	`stamp` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `rooms` (
	`id` text PRIMARY KEY NOT NULL,
	`title` text NOT NULL,
	`mode` text NOT NULL,
	`lead` integer NOT NULL,
	`closed` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `seats` (
	`key` text PRIMARY KEY NOT NULL,
	`room` text NOT NULL,
	`seat` integer NOT NULL,
	`seen` integer NOT NULL,
	`vote` text NOT NULL
);
