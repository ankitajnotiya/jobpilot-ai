<?php

declare(strict_types=1);

use Phinx\Migration\AbstractMigration;

final class AddPortalActivityToRecruiterViews extends AbstractMigration
{
    public function change(): void
    {
        $this->table('recruiter_views')
            ->addColumn('event_type', 'string', [
                'limit' => 50,
                'default' => 'profile_viewed',
                'null' => false,
            ])
            ->addColumn('event_text', 'text', [
                'null' => true,
            ])
            ->addColumn('event_key', 'string', [
                'limit' => 64,
                'null' => true,
            ])
            ->addIndex(['user_id', 'event_key'], [
                'unique' => true,
                'name' => 'uq_recruiter_views_user_event',
            ])
            ->update();
    }
}
