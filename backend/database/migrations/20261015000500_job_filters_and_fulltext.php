<?php

declare(strict_types=1);

use Phinx\Migration\AbstractMigration;

final class JobFiltersAndFulltext extends AbstractMigration
{
    public function up(): void
    {
        // Add FULLTEXT index on role_title and company_name for search
        $this->execute(<<<'SQL'
ALTER TABLE jobs ADD FULLTEXT INDEX ft_jobs_search (role_title, company_name)
SQL);

        // Add sources JSON column if it doesn't exist
        $this->execute(<<<'SQL'
ALTER TABLE jobs ADD COLUMN IF NOT EXISTS sources JSON NULL AFTER source
SQL);

        // Add match_score column for AI scoring
        $this->execute(<<<'SQL'
ALTER TABLE jobs ADD COLUMN IF NOT EXISTS match_score DECIMAL(5,2) NULL DEFAULT NULL AFTER user_id
SQL);

        // Add index on match_score for sorting
        $this->execute(<<<'SQL'
ALTER TABLE jobs ADD INDEX IF NOT EXISTS idx_jobs_match_score (match_score)
SQL);

        // Add index on salary for filtering
        $this->execute(<<<'SQL'
ALTER TABLE jobs ADD INDEX IF NOT EXISTS idx_jobs_salary (salary_min_lpa, salary_max_lpa)
SQL);

        // Add index on location for filtering
        $this->execute(<<<'SQL'
ALTER TABLE jobs ADD INDEX IF NOT EXISTS idx_jobs_location (location)
SQL);
    }

    public function down(): void
    {
        $this->execute('ALTER TABLE jobs DROP INDEX IF EXISTS ft_jobs_search');
        $this->execute('ALTER TABLE jobs DROP COLUMN IF EXISTS sources');
        $this->execute('ALTER TABLE jobs DROP COLUMN IF EXISTS match_score');
        $this->execute('ALTER TABLE jobs DROP INDEX IF EXISTS idx_jobs_match_score');
        $this->execute('ALTER TABLE jobs DROP INDEX IF EXISTS idx_jobs_salary');
        $this->execute('ALTER TABLE jobs DROP INDEX IF EXISTS idx_jobs_location');
    }
}
