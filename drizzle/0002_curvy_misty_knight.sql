CREATE TABLE `staff_days` (
	`id` int AUTO_INCREMENT NOT NULL,
	`date` varchar(10) NOT NULL,
	`dayShift` int NOT NULL DEFAULT 0,
	`nightShift` int NOT NULL DEFAULT 0,
	`overtimeHours` double NOT NULL DEFAULT 0,
	`absences` int NOT NULL DEFAULT 0,
	`note` text,
	`updatedBy` varchar(80),
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `staff_days_id` PRIMARY KEY(`id`),
	CONSTRAINT `staff_days_date_uq` UNIQUE(`date`)
);
