<?php

declare(strict_types=1);

namespace App\Integrations\JobDiscovery;

final class LeverProvider implements JobProvider
{
    public function __construct(private NativeHttpClient $http)
    {
    }

    public function key(): string
    {
        return 'lever';
    }

    public function sourceName(): string
    {
        return 'Lever';
    }

    public function requiresBoard(): bool
    {
        return true;
    }

    public function fetch(string $board, string $query): array
    {
        $payload = $this->http->getJson(
            'https://api.lever.co/v0/postings/' . rawurlencode($board) . '?mode=json',
            'api.lever.co'
        );

        $jobs = [];
        foreach ($payload as $job) {
            if (!is_array($job)) {
                continue;
            }
            $normalized = JobRecordNormalizer::normalize(
                $this->sourceName(),
                $board,
                (string) ($job['id'] ?? ''),
                (string) ($job['text'] ?? ''),
                $board,
                (string) ($job['categories']['location'] ?? ''),
                (string) ($job['descriptionPlain'] ?? $job['description'] ?? ''),
                (string) ($job['hostedUrl'] ?? ''),
                (string) ($job['createdAt'] ?? '')
            );
            if ($normalized !== null) {
                $jobs[] = $normalized;
            }
        }

        return $jobs;
    }
}