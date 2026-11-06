<?php
/**
 * JobPilot AI - Needs Review & Blacklist Migration
 * Adds needs_review table for unanswered questions
 * Adds blacklist fields to automation_rules
 */

declare(strict_types=1);

use Phinx\Migration\AbstractMigration;

final class AddNeedsReviewAndBlacklist extends AbstractMigration
{
    public function change(): void
    {
        // needs_review table
        $table = $this->table('needs_review', [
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
            ->addColumn('user_id', 'integer', [
                'signed' => false,
                'limit' => 11,
                'null' => false
            ])
            ->addColumn('job_queue_id', 'integer', [
                'signed' => false,
                'limit' => 11,
                'null' => true
            ])
            ->addColumn('question', 'text', [
                'null' => false
            ])
            ->addColumn('portal_name', 'string', [
                'limit' => 100,
                'null' => false
            ])
            ->addColumn('status', 'enum', [
                'values' => ['pending', 'answered'],
                'null' => false,
                'default' => 'pending'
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
            ->addIndex(['user_id'])
            ->addIndex(['status'])
            ->addIndex(['created_at'])
            ->addForeignKey('user_id', 'users', 'id', ['delete' => 'CASCADE'])
            ->create();

        // Add blacklist columns to automation_rules
        $this->table('automation_rules')
            ->addColumn('blacklisted_companies', 'text', [
                'null' => true,
                'after' => 'run_end_time'
            ])
            ->addColumn('minimum_salary_lpa', 'decimal', [
                'null' => true,
                'precision' => 10,
                'scale' => 2,
                'after' => 'daily_cap'
            ])
            ->addColumn('preferred_locations', 'text', [
                'null' => true,
                'after' => 'blacklisted_companies'
            ])
            ->update();
    }
}
