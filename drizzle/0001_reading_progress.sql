CREATE TABLE `reading_batches` (
	`visit_key` text NOT NULL,
	`sequence` integer NOT NULL,
	`points` text NOT NULL,
	`duration_ms` integer NOT NULL,
	PRIMARY KEY(`visit_key`, `sequence`),
	FOREIGN KEY (`visit_key`) REFERENCES `visits`(`visit_key`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
ALTER TABLE `visits` ADD `visit_key` text;--> statement-breakpoint
CREATE UNIQUE INDEX `visits_key_idx` ON `visits` (`visit_key`);