<?php

declare(strict_types=1);

namespace App\Services;

final class ResumeMatcher
{
    private JdParser $jdParser;

    public function __construct()
    {
        $this->jdParser = new JdParser();
    }

    public function matchResume(string $jobDescription, array $resumes): ?int
    {
        if (empty($resumes)) {
            return null;
        }

        $jdKeywords = $this->jdParser->extractKeywords($jobDescription);
        if (empty($jdKeywords)) {
            return null;
        }

        $bestResumeId = null;
        $bestMatchScore = 0;

        foreach ($resumes as $resume) {
            $resumeKeywords = $this->parseKeywords($resume['target_keywords'] ?? '');
            if (empty($resumeKeywords)) {
                continue;
            }

            $matchScore = $this->calculateMatchScore($jdKeywords, $resumeKeywords);

            if ($matchScore > $bestMatchScore) {
                $bestMatchScore = $matchScore;
                $bestResumeId = (int) $resume['id'];
            }
        }

        return $bestResumeId;
    }

    private function parseKeywords(string $keywordsString): array
    {
        if (empty($keywordsString)) {
            return [];
        }

        $keywords = explode(',', $keywordsString);
        $keywords = array_map('trim', $keywords);
        $keywords = array_map('strtolower', $keywords);
        $keywords = array_filter($keywords, fn($k) => !empty($k));

        return array_values($keywords);
    }

    private function calculateMatchScore(array $jdKeywords, array $resumeKeywords): float
    {
        $intersection = array_intersect($jdKeywords, $resumeKeywords);
        $matchedCount = count($intersection);

        if ($matchedCount === 0) {
            return 0.0;
        }

        return ($matchedCount / count($jdKeywords)) * 100;
    }
}
