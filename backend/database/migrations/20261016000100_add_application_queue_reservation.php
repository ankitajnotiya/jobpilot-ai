<?php

declare(strict_types=1);

use Phinx\Migration\AbstractMigration;

final class AddApplicationQueueReservation extends AbstractMigration
{
    public function up(): void
    {
        $this->execute('ALTER TABLE applications ADD COLUMN queued_at DATETIME NULL AFTER applied_at');
        $this->execute("UPDATE applications SET queued_at = created_at WHERE status = 'waiting_approval' AND queued_at IS NULL");
        $this->execute('ALTER TABLE applications ADD KEY idx_applications_user_queued_at (user_id, queued_at)');
    }

    public function down(): void
    {
        $this->execute('ALTER TABLE applications DROP KEY idx_applications_user_queued_at');
        $this->execute('ALTER TABLE applications DROP COLUMN queued_at');
    }
}