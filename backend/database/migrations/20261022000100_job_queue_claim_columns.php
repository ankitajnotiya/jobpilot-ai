<?php

declare(strict_types=1);

use Phinx\Migration\AbstractMigration;

/**
 * Adds columns needed for safe claiming, de-duplication and failure reasons.
 * Only needed when job_queue was created by the older migration.
 * If you already ran backend/database/job_queue_update.sql, skip this migration.
 */
final class JobQueueClaimColumns extends AbstractMigration
{
    public function up(): void
    {
        $table = $this->table('job_queue');
        if (!$table->hasColumn('job_url_hash')) {
            $this->execute('ALTER TABLE job_queue ADD COLUMN job_url_hash CHAR(64) NULL AFTER job_url');
            $this->execute('UPDATE job_queue SET job_url_hash = SHA2(job_url, 256) WHERE job_url_hash IS NULL');
            $this->execute('ALTER TABLE job_queue ADD UNIQUE KEY uq_job_url_hash (job_url_hash)');
        }
        if (!$table->hasColumn('fail_reason')) {
            $this->execute('ALTER TABLE job_queue ADD COLUMN fail_reason VARCHAR(255) NULL AFTER retry_count');
        }
        if (!$table->hasColumn('claimed_at')) {
            $this->execute('ALTER TABLE job_queue ADD COLUMN claimed_at TIMESTAMP NULL DEFAULT NULL AFTER fail_reason');
        }
    }

    public function down(): void
    {
        $this->execute('ALTER TABLE job_queue DROP INDEX uq_job_url_hash');
        $this->execute('ALTER TABLE job_queue DROP COLUMN job_url_hash, DROP COLUMN fail_reason, DROP COLUMN claimed_at');
    }
}
