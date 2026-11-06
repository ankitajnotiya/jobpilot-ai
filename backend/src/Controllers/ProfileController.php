<?php

declare(strict_types=1);

namespace App\Controllers;

use App\ApiController;

final class ProfileController extends ApiController
{
    public function getProfile(): void
    {
        $this->json([
            'user_id' => $this->currentUserId(),
            'profile' => [
                'name' => 'Rahul Sharma',
                'email' => 'rahul@example.com',
                'phone' => '+91 98765 43210',
                'location' => 'Bengaluru, Karnataka',
                'experience' => '3 years',
                'notice' => '30 days',
                'summary' => 'Product-minded full-stack engineer with experience shipping customer-facing web apps and backend services.',
            ],
            'skills' => ['React', 'TypeScript', 'Node.js', 'PHP', 'MySQL'],
        ]);
    }

    public function updateProfile(): void
    {
        $data = $this->requestBody();
        $profile = $data['profile'] ?? [];

        $this->json([
            'message' => 'Profile updated successfully',
            'profile' => $profile,
        ]);
    }

    public function skills(): void
    {
        $this->json([
            'skills' => ['React', 'TypeScript', 'Node.js', 'PHP', 'MySQL', 'Tailwind'],
        ]);
    }
}
