<?php
/**
 * JobPilot AI - Recruiter Views Migration
 * Adds recruiter_views table for tracking recruiter profile views from Naukri and LinkedIn
 */

declare(strict_types=1);

use Phinx\Migration\AbstractMigration;

final class CreateRecruiterViews extends AbstractMigration
{
    public function change(): void
    {
        $table = $this->table('recruiter_views', [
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
            ->addColumn('portal_name', 'string', [
                'limit' => 50,
                'null' => false
            ])
            ->addColumn('company_name', 'string', [
                'limit' => 190,
                'null' => true
            ])
            ->addColumn('recruiter_name', 'string', [
                'limit' => 190,
                'null' => true
            ])
            ->addColumn('recruiter_title', 'string', [
                'limit' => 190,
                'null' => true
            ])
            ->addColumn('searched_keywords', 'text', [
                'null' => true
            ])
            ->addColumn('viewed_at', 'datetime', [
                'null' => false
            ])
            ->addColumn('created_at', 'timestamp', [
                'default' => 'CURRENT_TIMESTAMP',
                'null' => false
            ])
            ->addIndex(['user_id'])
            ->addIndex(['portal_name'])
            ->addIndex(['viewed_at'])
            ->addForeignKey('user_id', 'users', 'id', ['delete' => 'CASCADE'])
            ->create();
    }
}
