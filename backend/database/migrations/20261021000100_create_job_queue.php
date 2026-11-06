<?php
/**
 * JobPilot AI - Job Queue Table Migration
 * Creates the job_queue table for automated job application queue
 * Zero-dependency native PHP and PDO only
 */

declare(strict_types=1);

use Phinx\Migration\AbstractMigration;

final class CreateJobQueue extends AbstractMigration
{
    public function change(): void
    {
        $table = $this->table('job_queue', [
            'id' => false,
            'primary_key' => ['id'],
            'engine' => 'InnoDB',
            'collation' => 'utf8mb4_unicode_ci',
            'encoding' => 'utf8mb4'
        ]);

        $table
            ->addColumn('id', 'integer', [
                'identity' => true,
                'signed' => false,
                'limit' => 11
            ])
            ->addColumn('job_title', 'string', [
                'limit' => 255,
                'null' => false
            ])
            ->addColumn('company', 'string', [
                'limit' => 255,
                'null' => false
            ])
            ->addColumn('portal_name', 'enum', [
                'values' => ['LinkedIn', 'Naukri', 'Indeed', 'Glassdoor'],
                'null' => false,
                'default' => 'LinkedIn'
            ])
            ->addColumn('job_url', 'text', [
                'null' => false
            ])
            ->addColumn('status', 'enum', [
                'values' => ['pending', 'applying', 'applied', 'failed'],
                'null' => false,
                'default' => 'pending'
            ])
            ->addColumn('retry_count', 'integer', [
                'signed' => false,
                'default' => 0,
                'limit' => 11
            ])
            ->addColumn('created_at', 'timestamp', [
                'default' => 'CURRENT_TIMESTAMP',
                'null' => false
            ])
            ->addColumn('updated_at', 'timestamp', [
                'default' => 'CURRENT_TIMESTAMP',
                'update' => 'CURRENT_TIMESTAMP',
                'null' => false
            ])
            ->addIndex(['status'])
            ->addIndex(['portal_name'])
            ->addIndex(['created_at'])
            ->create();
    }
}
