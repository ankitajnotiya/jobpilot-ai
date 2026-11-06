<?php

declare(strict_types=1);

namespace App\Services;

final class MatchScorer
{
    private JdParser $jdParser;

    public function __construct()
    {
        $this->jdParser = new JdParser();
    }

    public function score(
        array $userSkills,
        array $requiredSkills,
        ?float $userExperienceYears,
        ?float $requiredExperienceYears
    ): int {
        $userSkills = $this->normalizeSkills($userSkills);
        $requiredSkills = $this->normalizeSkills($requiredSkills);
        $hasSkills = $requiredSkills !== [];
        $hasExperience = $requiredExperienceYears !== null && $requiredExperienceYears > 0;

        if (!$hasSkills && !$hasExperience) {
            return 0;
        }

        $skillWeight = $hasSkills ? ($hasExperience ? 80 : 100) : 0;
        $experienceWeight = $hasExperience ? ($hasSkills ? 20 : 100) : 0;
        $score = 0.0;

        if ($hasSkills) {
            $matchedSkills = count(array_intersect($requiredSkills, $userSkills));
            $score += ($matchedSkills / count($requiredSkills)) * $skillWeight;
        }

        if ($hasExperience && $userExperienceYears !== null) {
            $score += min(1.0, max(0.0, $userExperienceYears / $requiredExperienceYears)) * $experienceWeight;
        }

        return (int) round(min(100, max(0, $score)));
    }

    public function scoreFromJd(
        array $userSkills,
        string $jobDescription,
        ?float $userExperienceYears,
        ?float $requiredExperienceYears
    ): int {
        $requiredSkills = $this->jdParser->extractRequiredSkills($jobDescription);
        return $this->score($userSkills, $requiredSkills, $userExperienceYears, $requiredExperienceYears);
    }

    private function normalizeSkills(array $skills): array
    {
        $normalized = array_map(
            static fn ($skill): string => strtolower(trim((string) $skill)),
            $skills
        );

        return array_values(array_unique(array_filter($normalized, static fn (string $skill): bool => $skill !== '')));
    }
}