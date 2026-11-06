-- Apply once to an existing database before using age-based queue skips.
ALTER TABLE `job_queue`
    MODIFY `portal_name` ENUM('LinkedIn', 'Naukri', 'Indeed', 'Internshala', 'Glassdoor') NOT NULL DEFAULT 'LinkedIn',
    MODIFY `status` ENUM('pending', 'applying', 'applied', 'failed', 'skipped') NOT NULL DEFAULT 'pending';

ALTER TABLE `automation_rules`
    ADD COLUMN `max_job_age_days` SMALLINT UNSIGNED NOT NULL DEFAULT 1 AFTER `preferred_locations`;
