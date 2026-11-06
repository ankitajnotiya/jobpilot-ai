<?php

declare(strict_types=1);

namespace App\Services;

use App\AdapterFactory;
use App\Integrations\JobDiscovery\JobProvider;
use InvalidArgumentException;
use PDO;
use Throwable;

final class JobDiscoveryService
{
    private const MAX_BOARDS_PER_PROVIDER = 3;
    private const MAX_TOTAL_BOARDS = 3;
    private const MAX_JOBS_PER_BOARD = 50;

    public function discover(PDO $db, int $userId, string $query, array $boards, array $requestedProviders, int $maxJobsPerBoard = self::MAX_JOBS_PER_BOARD): array
    {
        $maxJobsPerBoard = max(1, min(self::MAX_JOBS_PER_BOARD, $maxJobsPerBoard));
        $providers = [];
        foreach (AdapterFactory::providers() as $provider) {
            $providers[$provider->key()] = $provider;
        }

        $selected = array_values(array_unique(array_filter(array_map(
            static fn ($value): string => strtolower(trim((string) $value)),
            $requestedProviders
        ))));
        if ($selected === []) {
            $selected = array_values(array_intersect(array_keys($providers), array_keys($boards)));
        }
        if ($selected === [] || count($selected) > count($providers)) {
            throw new InvalidArgumentException('Select at least one supported job source');
        }

        foreach ($selected as $key) {
            if (!isset($providers[$key])) {
                throw new InvalidArgumentException('Unsupported job source');
            }
        }

        $totalBoards = 0;
        $results = [];
        $records = [];

        foreach ($selected as $key) {
            $provider = $providers[$key];
            $providerBoards = $this->boardsFor($provider, $boards[$key] ?? []);
            if ($provider->requiresBoard() && $providerBoards === []) {
                $results[] = ['source' => $key, 'status' => 'board_required', 'count' => 0];
                continue;
            }

            if ($key === 'adzuna' && !in_array('', $providerBoards, true)) {
                $providerBoards = [''];
            }

            if ($totalBoards + count($providerBoards) > self::MAX_TOTAL_BOARDS) {
                throw new InvalidArgumentException('A maximum of three job boards can be searched at once');
            }
            $totalBoards += count($providerBoards);

            $providerCount = 0;
            $failed = false;
            foreach ($providerBoards as $board) {
                try {
                    $feedJobs = array_slice($provider->fetch($board, $query), 0, $maxJobsPerBoard);
                    foreach ($feedJobs as $job) {
                        if (!is_array($job) || !$this->matchesQuery($job, $query)) {
                            continue;
                        }
                        $recordKey = $job['source'] . ':' . $job['source_job_id'];
                        $records[$recordKey] = $job;
                        $providerCount++;
                    }
                } catch (Throwable) {
                    $failed = true;
                }
            }

            $results[] = [
                'source' => $key,
                'status' => $failed ? 'partially_unavailable' : 'complete',
                'count' => $providerCount,
            ];
        }

        $db->beginTransaction();
        try {
            $stmt = $db->prepare(
                'INSERT INTO jobs (user_id, source, source_job_id, role_title, company_name, location, description, apply_url, posted_at, salary_min_lpa, salary_max_lpa)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                 ON DUPLICATE KEY UPDATE
                    role_title = VALUES(role_title),
                    company_name = VALUES(company_name),
                    location = VALUES(location),
                    description = VALUES(description),
                    apply_url = VALUES(apply_url),
                    posted_at = VALUES(posted_at),
                    salary_min_lpa = COALESCE(VALUES(salary_min_lpa), salary_min_lpa),
                    salary_max_lpa = COALESCE(VALUES(salary_max_lpa), salary_max_lpa)'
            );

            foreach ($records as $job) {
                $stmt->execute([
                    $userId,
                    $job['source'],
                    $job['source_job_id'],
                    $job['role_title'],
                    $job['company_name'],
                    $job['location'],
                    $job['description'],
                    $job['apply_url'],
                    $job['posted_at'],
                    $job['salary_min_lpa'],
                    $job['salary_max_lpa'],
                ]);
            }

            $db->commit();
        } catch (Throwable $error) {
            if ($db->inTransaction()) {
                $db->rollBack();
            }
            throw $error;
        }

        return ['discovered' => count($records), 'providers' => $results];
    }

    private function boardsFor(JobProvider $provider, mixed $boards): array
    {
        if (!is_array($boards)) {
            throw new InvalidArgumentException('Job boards must be provided as a list');
        }

        $boards = array_values(array_unique(array_filter(array_map(
            static fn ($board): string => trim((string) $board),
            $boards
        ))));
        if (count($boards) > self::MAX_BOARDS_PER_PROVIDER) {
            throw new InvalidArgumentException('A maximum of three boards per source can be searched');
        }

        foreach ($boards as $board) {
            if ($provider->key() === 'adzuna') {
                if ($board !== '' && preg_match('/^[a-z]{2}$/i', $board) !== 1) {
                    throw new InvalidArgumentException('Adzuna country must be a two-letter code');
                }
                continue;
            }

            if (preg_match('/^[a-z0-9][a-z0-9._-]{0,79}$/i', $board) !== 1) {
                throw new InvalidArgumentException('Invalid job board identifier');
            }
        }

        return $boards;
    }

    private function matchesQuery(array $job, string $query): bool
    {
        $query = trim($query);
        if ($query === '') {
            return true;
        }

        $haystack = strtolower(implode(' ', [
            (string) ($job['role_title'] ?? ''),
            (string) ($job['company_name'] ?? ''),
            (string) ($job['location'] ?? ''),
            (string) ($job['description'] ?? ''),
        ]));

        foreach (preg_split('/\s+/', strtolower($query)) ?: [] as $term) {
            if ($term !== '' && str_contains($haystack, $term)) {
                return true;
            }
        }

        return false;
    }
}