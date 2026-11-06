<?php

declare(strict_types=1);

namespace App\Controllers;

use App\ApiController;

final class AutomationRulesController extends ApiController
{
    public function get(): void
    {
        $this->json([
            'user_id' => $this->currentUserId(),
            'automation_level' => 'assist',
            'daily_cap' => 25,
            'minimum_salary_lpa' => 12,
            'minimum_match_score' => 80,
            'delay_min_seconds' => 45,
            'delay_max_seconds' => 120,
            'stop_on_captcha' => true,
            'run_start_time' => '09:00:00',
            'run_end_time' => '18:00:00',
        ]);
    }

    public function update(): void
    {
        $payload = $this->requestBody();
        $this->json([
            'message' => 'Automation settings updated',
            'rules' => $payload,
        ]);
    }
}
