<?php

declare(strict_types=1);

namespace App\Integrations\JobDiscovery;

final class AshbyProvider implements JobProvider
{
    public function __construct(private NativeHttpClient $http)
    {
    }

    public function key(): string
    {
        return 'ashby';
    }

    public function sourceName(): string
    {
        return 'Ashby';
    }

    public function requiresBoard(): bool
    {
        return true;
    }

    public function fetch(string $board, string $query): array
    {
        $payload = $this->http->getJson(
            'https://api.ashbyhq.com/posting-api/job-board/' . rawurlencode($board),
            'api.ashbyhq.com'
        );

        $jobs = [];
        foreach (($payload['jobs'] ?? []) as $job) {
            if (!is_array($job)) {
                continue;
            }
            $normalized = JobRecordNormalizer::normalize(
                $this->sourceName(),
                $board,
                (string) ($job['id'] ?? ''),
                (string) ($job['title'] ?? ''),
                $board,
                (string) ($job['location'] ?? ''),
                (string) ($job['descriptionPlain'] ?? $job['descriptionHtml'] ?? ''),
                (string) ($job['jobUrl'] ?? ''),
                (string) ($job['publishedAt'] ?? '')
            );
            if ($normalized !== null) {
                $jobs[] = $normalized;
            }
        }

        return $jobs;
    }
}