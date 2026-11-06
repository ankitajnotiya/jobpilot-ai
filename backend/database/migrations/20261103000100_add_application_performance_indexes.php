<?php

declare(strict_types=1);

use Phinx\Migration\AbstractMigration;

final class AddApplicationPerformanceIndexes extends AbstractMigration
{
    public function up(): void
    {
        // Add compound index for dashboard queries (user_id, status, applied_at)
        $this->execute(<<<'SQL'
ALTER TABLE applications
ADD KEY idx_applications_user_status_applied (user_id, status, applied_at)
SQL);
    }

    public function down(): void
    {
        $this->execute(<<<'SQL'
ALTER TABLE applications
DROP KEY idx_applications_user_status_applied
SQL);
    }
}
