<?php

declare(strict_types=1);

use Phinx\Migration\AbstractMigration;

final class AddMaxJobAgeSetting extends AbstractMigration
{
    public function up(): void
    {
        $this->table('automation_rules')
            ->addColumn('max_job_age_days', 'integer', [
                'signed' => false,
                'limit' => 2,
                'default' => 1,
                'after' => 'preferred_locations'
            ])
            ->update();
    }

    public function down(): void
    {
        $this->table('automation_rules')
            ->removeColumn('max_job_age_days')
            ->update();
    }
}
