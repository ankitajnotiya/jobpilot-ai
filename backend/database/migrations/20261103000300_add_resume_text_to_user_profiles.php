<?php

declare(strict_types=1);

use Phinx\Migration\AbstractMigration;

final class AddResumeTextToUserProfiles extends AbstractMigration
{
    public function up(): void
    {
        $this->execute('ALTER TABLE user_profiles ADD COLUMN resume_text MEDIUMTEXT NULL AFTER professional_summary');
    }

    public function down(): void
    {
        $this->execute('ALTER TABLE user_profiles DROP COLUMN resume_text');
    }
}
