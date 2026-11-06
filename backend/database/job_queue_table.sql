-- JobPilot AI - Job Queue Table SQL Script
-- Creates the job_queue table for automated job application queue

CREATE TABLE IF NOT EXISTS `job_queue` (
    `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
    `job_title` VARCHAR(255) NOT NULL,
    `company` VARCHAR(255) NOT NULL,
    `portal_name` ENUM('LinkedIn', 'Naukri', 'Indeed', 'Internshala', 'Glassdoor') NOT NULL DEFAULT 'LinkedIn',
    `job_url` TEXT NOT NULL,
    `job_url_hash` CHAR(64) NULL,
    `status` ENUM('pending', 'applying', 'applied', 'failed', 'skipped') NOT NULL DEFAULT 'pending',
    `retry_count` INT UNSIGNED NOT NULL DEFAULT 0,
    `fail_reason` VARCHAR(255) NULL,
    `claimed_at` TIMESTAMP NULL DEFAULT NULL,
    `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`id`),
    UNIQUE KEY `uq_job_url_hash` (`job_url_hash`),
    INDEX `idx_status` (`status`),
    INDEX `idx_portal_name` (`portal_name`),
    INDEX `idx_created_at` (`created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
