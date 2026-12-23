CREATE TABLE `alert_states` (
	`household_id` text NOT NULL,
	`user_id` text NOT NULL,
	`alert_key` text NOT NULL,
	`status` text NOT NULL,
	`snoozed_until` integer,
	`updated_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	PRIMARY KEY(`household_id`, `user_id`, `alert_key`),
	FOREIGN KEY (`household_id`) REFERENCES `households`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `notification_settings` (
	`user_id` text PRIMARY KEY NOT NULL,
	`push_enabled` integer DEFAULT false NOT NULL,
	`expiry_alerts` integer DEFAULT true NOT NULL,
	`low_stock_alerts` integer DEFAULT true NOT NULL,
	`household_alerts` integer DEFAULT true NOT NULL,
	`weekly_shopping` integer DEFAULT true NOT NULL,
	`weekly_shopping_day` integer DEFAULT 4 NOT NULL,
	`monthly_stock` integer DEFAULT true NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `reminder_log` (
	`user_id` text NOT NULL,
	`kind` text NOT NULL,
	`day_key` text NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	PRIMARY KEY(`user_id`, `kind`, `day_key`),
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
