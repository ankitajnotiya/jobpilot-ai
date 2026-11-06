<?php
/**
 * JobPilot AI - Add Resume Title and Target Keywords Migration
 * Adds resume_title and target_keywords fields to resumes table
 */

declare(strict_types=1);

use Phinx\Migration\AbstractMigration;

final class AddResumeKeywords extends AbstractMigration
{
    public function change(): void
    {
        $this->table('resumes')
            ->addColumn('resume_title', 'string', [
                'limit' => 255,
                'null' => false,
                'after' => 'user_id',
                'default' => 'Untitled Resume'
            ])
            ->addColumn('target_keywords', 'text', [
                'null' => true,
                'after' => 'storage_path'
            ])
            ->update();
    }
}
