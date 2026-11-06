<?php

declare(strict_types=1);

namespace App\Controllers;

use App\ApiController;

final class NotificationController extends ApiController
{
    public function index(): void
    {
        $this->json([
            'notifications' => [
                ['id' => 1, 'title' => 'New match found', 'message' => 'Zomato React Developer matches your profile at 92%.', 'read' => false],
                ['id' => 2, 'title' => 'Portal requires re-auth', 'message' => 'Indeed login token expired. Update your connection.', 'read' => false],
                ['id' => 3, 'title' => 'Interview scheduled', 'message' => 'Your interview with Paytm is scheduled for Friday at 4:00 PM.', 'read' => true],
            ],
        ]);
    }

    public function preferences(): void
    {
        $this->json([
            'email_job_updates' => true,
            'interview_alerts' => true,
            'weekly_summary' => false,
        ]);
    }
}
