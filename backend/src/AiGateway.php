<?php

declare(strict_types=1);

namespace App;

final class AiGateway
{
    public function generateResumeTailor(string $jobTitle, string $company): array
    {
        return [
            'job_title' => $jobTitle,
            'company' => $company,
            'summary' => 'Tailored summary emphasizes product impact, measurable outcomes, and role-specific technical depth.',
            'keywords' => ['product', 'delivery', 'ownership', 'performance', 'stakeholder management'],
        ];
    }

    public function generateAnswer(string $question): string
    {
        if ($question === '') {
            return 'Please provide more context so I can draft a strong answer.';
        }

        return 'A strong answer should highlight the impact, the approach, and the measurable results from the experience you are describing.';
    }
}
