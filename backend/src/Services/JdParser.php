<?php

declare(strict_types=1);

namespace App\Services;

final class JdParser
{
    private const KEYWORD_ALIASES = [
        'nodejs' => ['nodejs', 'node.js', 'node js'],
        'nextjs' => ['nextjs', 'next.js', 'next js'],
        'react' => ['react', 'reactjs'],
        'postgresql' => ['postgresql', 'postgres'],
        'gcp' => ['gcp', 'google cloud'],
        'ai' => ['ai', 'artificial intelligence'],
        'c#' => ['c#', 'c sharp'],
        'c++' => ['c++', 'cpp'],
        'ci/cd' => ['ci/cd', 'ci cd', 'continuous integration', 'continuous delivery'],
    ];

    private const TECH_KEYWORDS = [
        'programming' => [
            'java', 'python', 'javascript', 'typescript', 'c#', 'c++', 'golang', 'rust', 'php', 'ruby', 'swift', 'kotlin', 'scala', 'perl', 'matlab', 'bash', 'shell'
        ],
        'frameworks' => [
            'react', 'angular', 'vue', 'nodejs', 'express', 'django', 'flask', 'spring', 'spring boot', 'laravel', 'rails', 'asp.net', 'nestjs', 'nextjs', 'nuxt', 'svelte'
        ],
        'databases' => [
            'mysql', 'postgresql', 'mongodb', 'redis', 'elasticsearch', 'sqlite', 'oracle', 'sql server', 'cassandra', 'dynamodb', 'firebase', 'supabase'
        ],
        'cloud' => [
            'aws', 'azure', 'gcp', 'docker', 'kubernetes', 'terraform', 'ansible', 'jenkins', 'ci/cd', 'devops', 'ecs', 'eks', 'lambda'
        ],
        'tools' => [
            'git', 'github', 'gitlab', 'jira', 'confluence', 'slack', 'webpack', 'vite', 'babel', 'sass', 'less', 'graphql', 'rest api', 'grpc', 'soap', 'oauth', 'jwt'
        ],
        'mobile' => [
            'android', 'ios', 'react native', 'flutter', 'swift', 'kotlin', 'xamarin', 'ionic', 'cordova'
        ],
        'data' => [
            'machine learning', 'deep learning', 'ai', 'data science', 'analytics', 'pandas', 'numpy', 'scikit-learn', 'tensorflow', 'pytorch', 'spark', 'hadoop', 'tableau', 'power bi'
        ],
        'testing' => [
            'jest', 'mocha', 'jasmine', 'selenium', 'cypress', 'pytest', 'junit', 'testng', 'tdd', 'bdd', 'unit testing', 'integration testing', 'e2e testing'
        ],
        'concepts' => [
            'oop', 'object oriented', 'functional programming', 'microservices', 'restful', 'mvc', 'mvvm', 'design patterns', 'agile', 'scrum', 'kanban', 'tdd', 'clean code', 'solid'
        ]
    ];

    public function extractKeywords(string $jobDescription): array
    {
        $keywords = [];
        $lowerDescription = strtolower($jobDescription);

        foreach (self::TECH_KEYWORDS as $category => $terms) {
            foreach ($terms as $term) {
                $aliases = self::KEYWORD_ALIASES[$term] ?? [$term];
                foreach ($aliases as $alias) {
                    $pattern = '/(?<![a-z0-9])' . preg_quote($alias, '/') . '(?![a-z0-9])/i';
                    if (preg_match($pattern, $lowerDescription) === 1) {
                        $keywords[] = $term;
                        break;
                    }
                }
            }
        }

        return array_values(array_unique($keywords));
    }

    public function extractRequiredSkills(string $jobDescription): array
    {
        $requiredSections = [];
        $inRequiredSection = false;
        $headingPattern = '/^\s*([A-Za-z][A-Za-z &\/-]{1,50})\s*:\s*(.*)$/';
        $requiredHeadingPattern = '/^(?:requirements?|qualifications?|required skills?|skills?|what you need|what you(?:\'|’)ll need|must[- ]have|technical skills|technologies|tech stack)$/i';

        foreach (preg_split('/\R/u', $jobDescription) ?: [] as $line) {
            $trimmedLine = trim($line);
            if (preg_match($requiredHeadingPattern, $trimmedLine) === 1) {
                $inRequiredSection = true;
                continue;
            }
            if (preg_match('/^(?:about(?: the role)?|responsibilities|what you(?:\'|’)ll do|preferred qualifications|preferred skills|nice to have|benefits|company overview|job description)$/i', $trimmedLine) === 1) {
                $inRequiredSection = false;
                continue;
            }

            if (preg_match($headingPattern, trim($line), $matches) === 1) {
                $inRequiredSection = preg_match($requiredHeadingPattern, trim($matches[1])) === 1;
                if ($inRequiredSection && trim($matches[2]) !== '') {
                    $requiredSections[] = trim($matches[2]);
                }
                continue;
            }

            if ($inRequiredSection) {
                $requiredSections[] = trim($line);
            }
        }

        if ($requiredSections === []) {
            return $this->extractKeywords($jobDescription);
        }

        $keywords = $this->extractKeywords(implode("\n", $requiredSections));
        return $keywords !== [] ? $keywords : $this->extractKeywords($jobDescription);
    }
}
