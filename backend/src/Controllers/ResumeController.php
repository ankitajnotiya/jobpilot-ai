<?php

declare(strict_types=1);

namespace App\Controllers;

use App\AiGateway;
use App\ApiController;

final class ResumeController extends ApiController
{
    public function upload(): void
    {
        $data = $this->requestBody();
        $filename = (string) ($data['filename'] ?? 'resume.pdf');
        $jobTitle = (string) ($data['job_title'] ?? 'Frontend Developer');
        $company = (string) ($data['company'] ?? 'Zomato');

        $ai = new AiGateway();
        $tailor = $ai->generateResumeTailor($jobTitle, $company);

        $this->json([
            'message' => 'Resume uploaded successfully',
            'filename' => $filename,
            'tailored_for' => $jobTitle,
            'company' => $company,
            'ats_score' => 92,
            'tailor' => $tailor,
        ], 201);
    }
}
