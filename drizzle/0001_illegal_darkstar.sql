CREATE TABLE `vdm_days` (
	`id` int AUTO_INCREMENT NOT NULL,
	`date` varchar(10) NOT NULL,
	`weekday` varchar(20) NOT NULL,
	`refTotal` double,
	`refLeste` double,
	`refOeste` double,
	`refManual` double,
	`refAvi` double,
	`refAtm` double,
	`refHourly` text,
	`descidaLitoral` double,
	`subidaCuritiba` double,
	`fluxoPr410` double,
	`fluxoPr412` double,
	`remanescente` double,
	`retornoDom` double,
	`note` text,
	`createdBy` varchar(80),
	`updatedBy` varchar(80),
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `vdm_days_id` PRIMARY KEY(`id`),
	CONSTRAINT `vdm_days_date_uq` UNIQUE(`date`)
);
--> statement-breakpoint
CREATE TABLE `vdm_hours` (
	`id` int AUTO_INCREMENT NOT NULL,
	`dayId` int NOT NULL,
	`hour` int NOT NULL,
	`category` varchar(10) NOT NULL,
	`forecast` double NOT NULL DEFAULT 0,
	`actual` double,
	`updatedBy` varchar(80),
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `vdm_hours_id` PRIMARY KEY(`id`),
	CONSTRAINT `vdm_hours_day_hour_cat_uq` UNIQUE(`dayId`,`hour`,`category`)
);
--> statement-breakpoint
CREATE TABLE `vdm_updates` (
	`id` int AUTO_INCREMENT NOT NULL,
	`dayId` int NOT NULL,
	`hour` int,
	`category` varchar(10),
	`field` varchar(20) NOT NULL,
	`value` double,
	`previous` double,
	`by` varchar(80),
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `vdm_updates_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE INDEX `vdm_hours_day_idx` ON `vdm_hours` (`dayId`);--> statement-breakpoint
CREATE INDEX `vdm_updates_day_idx` ON `vdm_updates` (`dayId`);