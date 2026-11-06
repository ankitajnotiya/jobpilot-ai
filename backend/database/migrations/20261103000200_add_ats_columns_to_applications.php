<?php

declare(strict_types=1);

use Phinx\Migration\AbstractMigration;

final class AddAtsColumnsToApplications extends AbstractMigration
{
    public function up(): void
    {
        // Add ATS-related columns to applications table
        $this->execute(<<<'SQL'
ALTER TABLE applications
ADD COLUMN resume_match_score DECIMAL(5,2) NULL AFTER match_score,
ADD COLUMN is_tailored TINYINT(1) NOT NULL DEFAULT 0 AFTER resume_match_score,
ADD COLUMN missing_skills_json JSON NULL AFTER is_tailored,
ADD COLUMN generated_cover_letter TEXT NULL AFTER missing_skills_json
SQL);
    }

    public function down(): void
    {
        $this->execute(<<<'SQL'
ALTER TABLE applications
DROP COLUMN generated_cover_letter,
DROP COLUMN missing_skills_json,
DROP COLUMN is_tailored,
DROP COLUMN resume_match_score
SQL);
    }
}
