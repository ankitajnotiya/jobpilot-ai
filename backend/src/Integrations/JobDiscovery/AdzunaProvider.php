<?php

declare(strict_types=1);

namespace App\Integrations\JobDiscovery;

use RuntimeException;

final class AdzunaProvider implements JobProvider
{
    public function __construct(private NativeHttpClient $http)
    {
    }

    public function key(): string
    {
        return 'adzuna';
    }

    public function sourceName(): string
    {
        return 'Adzuna';
    }

    public function requiresBoard(): bool
    {
        return false;
    }

    public function fetch(string $board, string $query): array
    {
        $appId = getenv('ADZUNA_APP_ID') ?: ($_ENV['ADZUNA_APP_ID'] ?? '');
        $appKey = getenv('ADZUNA_APP_KEY') ?: ($_ENV['ADZUNA_APP_KEY'] ?? '');
        if ($appId === '' || $appKey === '' || trim($query) === '') {
            throw new RuntimeException('Adzuna credentials and a search query are required');
        }

        $country = strtolower($board !== '' ? $board : (getenv('ADZUNA_COUNTRY') ?: 'gb'));
        if (preg_match('/^[a-z]{2}$/', $country) !== 1) {
            throw new RuntimeException('Invalid Adzuna country');
        }

        $queryString = http_build_query([
            'app_id' => $appId,
            'app_key' => $appKey,
            'what' => $query,
            'results_per_page' => 50,
            'content-type' => 'application/json',
        ]);
        $payload = $this->http->getJson(
            "https://api.adzuna.com/v1/api/jobs/{$country}/search/1?{$queryString}",
            'api.adzuna.com'
        );

        $jobs = [];
        foreach (($payload['results'] ?? []) as $job) {
            if (!is_array($job)) {
                continue;
            }
            $salaryIsPublished = array_key_exists('salary_is_predicted', $job)
                && ($job['salary_is_predicted'] === false || $job['salary_is_predicted'] === 0);
            $salaryMinLpa = $country === 'in' && $salaryIsPublished && is_numeric($job['salary_min'] ?? null)
                ? (float) $job['salary_min'] / 100000
                : null;
            $salaryMaxLpa = $country === 'in' && $salaryIsPublished && is_numeric($job['salary_max'] ?? null)
                ? (float) $job['salary_max'] / 100000
                : null;
            $normalized = JobRecordNormalizer::normalize(
                $this->sourceName(),
                $country,
                (string) ($job['id'] ?? ''),
                (string) ($job['title'] ?? ''),
                (string) ($job['company']['display_name'] ?? ''),
                (string) ($job['location']['display_name'] ?? ''),
                (string) ($job['description'] ?? ''),
                (string) ($job['redirect_url'] ?? ''),
                (string) ($job['created'] ?? ''),
                $salaryMinLpa,
                $salaryMaxLpa
            );
            if ($normalized !== null) {
                $jobs[] = $normalized;
            }
        }

        return $jobs;
    }
}