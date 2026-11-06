<?php

declare(strict_types=1);

namespace App\Integrations\JobDiscovery;

use DateTimeImmutable;
use Throwable;

final class JobRecordNormalizer
{
    public static function normalize(
        string $source,
        string $board,
        string $id,
        string $title,
        string $company,
        string $location,
        string $description,
        string $applyUrl,
        string $postedAt = '',
        ?float $salaryMinLpa = null,
        ?float $salaryMaxLpa = null
    ): ?array {
        $id = trim($id);
        $title = self::limit(trim($title), 190);
        $company = self::limit(trim($company), 190);
        if ($id === '' || $title === '' || $company === '') {
            return null;
        }

        $sourceJobId = $board . ':' . $id;
        if (strlen($sourceJobId) > 190) {
            $sourceJobId = substr($board, 0, 90) . ':' . hash('sha256', $id);
        }

        $applyUrl = filter_var($applyUrl, FILTER_VALIDATE_URL) !== false
            && parse_url($applyUrl, PHP_URL_SCHEME) === 'https'
                ? self::limit($applyUrl, 2048)
                : '';

        return [
            'source' => $source,
            'source_job_id' => $sourceJobId,
            'role_title' => $title,
            'company_name' => $company,
            'location' => self::limit(trim($location), 190),
            'description' => self::limit(self::plainText($description), 20000),
            'apply_url' => $applyUrl,
            'posted_at' => self::dateTime($postedAt),
            'salary_min_lpa' => $salaryMinLpa,
            'salary_max_lpa' => $salaryMaxLpa,
        ];
    }

    private static function plainText(string $value): string
    {
        $decoded = html_entity_decode(strip_tags($value), ENT_QUOTES | ENT_HTML5, 'UTF-8');
        return trim((string) preg_replace('/\s+/u', ' ', $decoded));
    }

    private static function limit(string $value, int $length): string
    {
        return function_exists('mb_substr')
            ? mb_substr($value, 0, $length, 'UTF-8')
            : substr($value, 0, $length);
    }

    private static function dateTime(string $value): ?string
    {
        if ($value === '') {
            return null;
        }

        try {
            if (ctype_digit($value)) {
                $timestamp = (int) $value;
                if (strlen($value) > 10) {
                    $timestamp = (int) floor($timestamp / 1000);
                }
                return (new DateTimeImmutable('@' . $timestamp))->format('Y-m-d H:i:s');
            }

            return (new DateTimeImmutable($value))->format('Y-m-d H:i:s');
        } catch (Throwable) {
            return null;
        }
    }
}