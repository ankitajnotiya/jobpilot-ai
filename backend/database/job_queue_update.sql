-- JobPilot AI - run ONCE on an existing database that already has the job_queue table.
-- (Fresh installs: job_queue_table.sql already contains these columns.)
-- mysql -u root -p jobpilot < backend/database/job_queue_update.sql

ALTER TABLE `job_queue`
    ADD COLUMN `job_url_hash` CHAR(64) NULL AFTER `job_url`,
    ADD COLUMN `fail_reason`  VARCHAR(255) NULL AFTER `retry_count`,
    ADD COLUMN `claimed_at`   TIMESTAMP NULL DEFAULT NULL AFTER `fail_reason`;

UPDATE `job_queue` SET `job_url_hash` = SHA2(`job_url`, 256) WHERE `job_url_hash` IS NULL;

ALTER TABLE `job_queue` ADD UNIQUE KEY `uq_job_url_hash` (`job_url_hash`);
