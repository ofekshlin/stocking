ALTER TABLE `locations` ADD `is_freezer` integer DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `products` ADD `open_location_id` text REFERENCES locations(id);--> statement-breakpoint
ALTER TABLE `products` ADD `expiry_kind` text DEFAULT 'best_before' NOT NULL;--> statement-breakpoint
ALTER TABLE `products` ADD `default_store_id` text REFERENCES stores(id);--> statement-breakpoint
ALTER TABLE `products` ADD `do_not_freeze` integer DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `products` ADD `days_after_freezing` integer;--> statement-breakpoint
ALTER TABLE `products` ADD `days_after_thawing` integer;--> statement-breakpoint
ALTER TABLE `stock_batches` ADD `frozen_at` integer;--> statement-breakpoint
ALTER TABLE `stock_batches` ADD `thawed_at` integer;--> statement-breakpoint
ALTER TABLE `stock_batches` ADD `expiry_kind` text DEFAULT 'best_before' NOT NULL;--> statement-breakpoint
ALTER TABLE `stock_movements` ADD `payload` text;