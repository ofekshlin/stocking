CREATE TABLE `custom_field_values` (
	`field_id` text NOT NULL,
	`entity_id` text NOT NULL,
	`value` text,
	PRIMARY KEY(`field_id`, `entity_id`),
	FOREIGN KEY (`field_id`) REFERENCES `custom_fields`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `custom_fields` (
	`id` text PRIMARY KEY NOT NULL,
	`household_id` text NOT NULL,
	`entity` text NOT NULL,
	`name` text NOT NULL,
	`field_type` text DEFAULT 'text' NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`household_id`) REFERENCES `households`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `custom_fields_household_entity_name_uq` ON `custom_fields` (`household_id`,`entity`,`name`);--> statement-breakpoint
CREATE TABLE `custom_list_items` (
	`id` text PRIMARY KEY NOT NULL,
	`list_id` text NOT NULL,
	`text` text NOT NULL,
	`done` integer DEFAULT false NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`list_id`) REFERENCES `custom_lists`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `custom_list_items_list_idx` ON `custom_list_items` (`list_id`);--> statement-breakpoint
CREATE TABLE `custom_lists` (
	`id` text PRIMARY KEY NOT NULL,
	`household_id` text NOT NULL,
	`name` text NOT NULL,
	`description` text,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`household_id`) REFERENCES `households`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `custom_lists_household_idx` ON `custom_lists` (`household_id`);--> statement-breakpoint
CREATE TABLE `equipment_details` (
	`equipment_id` text PRIMARY KEY NOT NULL,
	`instructions` text,
	`emoji` text,
	FOREIGN KEY (`equipment_id`) REFERENCES `equipment`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `household_food_preferences` (
	`household_id` text PRIMARY KEY NOT NULL,
	`kosher_only` integer DEFAULT false NOT NULL,
	`vegetarian` integer DEFAULT false NOT NULL,
	`vegan` integer DEFAULT false NOT NULL,
	`avoid_allergens` text,
	`updated_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`household_id`) REFERENCES `households`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `receipt_items` (
	`id` text PRIMARY KEY NOT NULL,
	`receipt_id` text NOT NULL,
	`position` integer DEFAULT 0 NOT NULL,
	`raw_name` text NOT NULL,
	`barcode` text,
	`quantity` real DEFAULT 1 NOT NULL,
	`price` real,
	`product_id` text,
	`kind` text DEFAULT 'food' NOT NULL,
	`included` integer DEFAULT true NOT NULL,
	`best_before` text,
	`location_id` text,
	FOREIGN KEY (`receipt_id`) REFERENCES `receipts`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`location_id`) REFERENCES `locations`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `receipt_items_receipt_idx` ON `receipt_items` (`receipt_id`);--> statement-breakpoint
CREATE TABLE `receipts` (
	`id` text PRIMARY KEY NOT NULL,
	`household_id` text NOT NULL,
	`source` text NOT NULL,
	`file_name` text,
	`source_url` text,
	`store_name` text,
	`purchased_on` text,
	`total` real,
	`extraction` text DEFAULT 'plain-text' NOT NULL,
	`status` text DEFAULT 'review' NOT NULL,
	`raw_text` text,
	`created_by` text,
	`confirmed_at` integer,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`household_id`) REFERENCES `households`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`created_by`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `receipts_household_idx` ON `receipts` (`household_id`,`created_at`);--> statement-breakpoint
CREATE TABLE `recipe_details` (
	`recipe_id` text PRIMARY KEY NOT NULL,
	`emoji` text,
	`kashrut` text DEFAULT 'unknown' NOT NULL,
	`vegetarian` integer DEFAULT false NOT NULL,
	`vegan` integer DEFAULT false NOT NULL,
	`allergens` text,
	FOREIGN KEY (`recipe_id`) REFERENCES `recipes`(`id`) ON UPDATE no action ON DELETE cascade
);
