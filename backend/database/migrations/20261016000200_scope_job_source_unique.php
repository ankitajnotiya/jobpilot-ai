<?php

declare(strict_types=1);

use Phinx\Migration\AbstractMigration;

final class ScopeJobSourceUnique extends AbstractMigration
{
    public function up(): void
    {
        $this->execute('ALTER TABLE jobs DROP INDEX uq_jobs_source_external_id');
        $this->execute('ALTER TABLE jobs ADD UNIQUE KEY uq_jobs_user_source_external_id (user_id, source, source_job_id)');
    }

    public function down(): void
    {
        $this->execute('ALTER TABLE jobs DROP INDEX uq_jobs_user_source_external_id');
        $this->execute('ALTER TABLE jobs ADD UNIQUE KEY uq_jobs_source_external_id (source, source_job_id)');
    }
}