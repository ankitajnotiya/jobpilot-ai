<?php

declare(strict_types=1);

use Phinx\Migration\AbstractMigration;

final class AddJobRecencyFilter extends AbstractMigration
{
    public function up(): void
    {
        $this->execute("
            ALTER TABLE job_queue
            MODIFY portal_name ENUM('LinkedIn', 'Naukri', 'Indeed', 'Internshala', 'Glassdoor') NOT NULL DEFAULT 'LinkedIn',
            MODIFY status ENUM('pending', 'applying', 'applied', 'failed', 'skipped') NOT NULL DEFAULT 'pending'
        ");
    }

    public function down(): void
    {
        $this->execute("UPDATE job_queue SET portal_name = 'Naukri' WHERE portal_name = 'Internshala'");
        $this->execute("UPDATE job_queue SET status = 'failed' WHERE status = 'skipped'");
        $this->execute("
            ALTER TABLE job_queue
            MODIFY portal_name ENUM('LinkedIn', 'Naukri', 'Indeed', 'Glassdoor') NOT NULL DEFAULT 'LinkedIn',
            MODIFY status ENUM('pending', 'applying', 'applied', 'failed') NOT NULL DEFAULT 'pending'
        ");
    }
}
