<?php

declare(strict_types=1);

namespace App\Integrations\JobDiscovery;

final class GreenhouseProvider implements JobProvider
{
    public function __construct(private NativeHttpClient $http)
    {
    }

    public function key(): string
    {
        return 'greenhouse';
    }

    public function sourceName(): string
    {
        return 'Greenhouse';
    }

    public function requiresBoard(): bool
    {
        return true;
    }

    public function fetch(string $board, string $query): array
    {
        $payload = $this->http->getJson(
            'https://boards-api.greenhouse.io/v1/boards/' . rawurlencode($board) . '/jobs?content=true',
            'boards-api.greenhouse.io'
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
                (string) ($job['location']['name'] ?? ''),
                (string) ($job['content'] ?? ''),
                (string) ($job['absolute_url'] ?? ''),
                (string) ($job['updated_at'] ?? $job['created_at'] ?? '')
            );
            if ($normalized !== null) {
                $jobs[] = $normalized;
            }
        }

        return $jobs;
    }
}