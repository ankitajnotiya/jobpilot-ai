<?php

declare(strict_types=1);

namespace App\Controllers;

use App\ApiController;

final class JobPreferencesController extends ApiController
{
    public function get(): void
    {
        $this->json([
            'user_id' => $this->currentUserId(),
            'target_role' => 'Full Stack Engineer',
            'work_mode' => 'remote',
            'experience_min_years' => 1,
            'experience_max_years' => 5,
            'minimum_salary_lpa' => 12,
            'minimum_match_score' => 80,
            'preferred_locations' => ['Bengaluru', 'Remote'],
            'preferred_sources' => ['LinkedIn', 'Naukri'],
        ]);
    }

    public function update(): void
    {
        $payload = $this->requestBody();
        $this->json([
            'message' => 'Preferences updated successfully',
            'preferences' => $payload,
        ]);
    }
}
