<?php

declare(strict_types=1);

namespace App\Controllers;

use App\ApiController;

final class ApplicationController extends ApiController
{
    public function index(): void
    {
        $this->json([
            'applications' => [
                ['id' => 1, 'role' => 'React Developer', 'company' => 'Zomato', 'source' => 'LinkedIn', 'status' => 'in_review', 'stage' => 'Screening'],
                ['id' => 2, 'role' => 'Product Designer', 'company' => 'Notion', 'source' => 'Greenhouse', 'status' => 'interview', 'stage' => 'Round 2'],
                ['id' => 3, 'role' => 'Backend Engineer', 'company' => 'Stripe', 'source' => 'Lever', 'status' => 'saved', 'stage' => 'Saved'],
            ],
        ]);
    }

    public function updateStatus(int $applicationId): void
    {
        $payload = $this->requestBody();
        $status = (string) ($payload['status'] ?? 'saved');

        $this->json([
            'message' => 'Application status updated',
            'application_id' => $applicationId,
            'status' => $status,
        ]);
    }
}
