<?php
/**
 * JobPilot AI - Central backend config (single source of truth).
 * Every endpoint that needs the daily limit, retry rules or time zone loads this file.
 */

declare(strict_types=1);

// Minimal .env loader (no library needed). Real environment variables always win.
if (!defined('JP_ENV_LOADED')) {
    define('JP_ENV_LOADED', true);
    $jpEnvFile = __DIR__ . '/.env';
    if (is_file($jpEnvFile) && is_readable($jpEnvFile)) {
        foreach (file($jpEnvFile, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES) ?: [] as $jpLine) {
            $jpLine = trim($jpLine);
            if ($jpLine === '' || $jpLine[0] === '#' || strpos($jpLine, '=') === false) {
                continue;
            }
            [$jpKey, $jpValue] = explode('=', $jpLine, 2);
            $jpKey = trim($jpKey);
            $jpValue = trim($jpValue);
            if (strlen($jpValue) >= 2 && ($jpValue[0] === '"' || $jpValue[0] === "'") && substr($jpValue, -1) === $jpValue[0]) {
                $jpValue = substr($jpValue, 1, -1);
            }
            if ($jpKey !== '' && getenv($jpKey) === false) {
                putenv($jpKey . '=' . $jpValue);
                $_ENV[$jpKey] = $jpValue;
            }
        }
    }
}

if (!defined('JP_CONFIG_LOADED')) {
    define('JP_CONFIG_LOADED', true);

    // Auto-apply is capped at 20 successful applications per portal, 80 total across four portals.
    // MAX_DAILY_APPLICATIONS may lower the aggregate limit for testing, but cannot raise it above 80.
    $jpEnvLimit = (int) (getenv('MAX_DAILY_APPLICATIONS') ?: 80);
    define('JP_DAILY_LIMIT', max(1, min(80, $jpEnvLimit)));
    define('JP_PORTAL_DAILY_LIMIT', 20);

    // A failed job is retried this many times before it is marked failed for good.
    define('JP_MAX_RETRIES', 2);

    // A job stuck in "applying" longer than this goes back to "pending".
    define('JP_STALE_APPLYING_MINUTES', 10);

    // Day boundaries (daily limit reset) follow IST.
    define('JP_DB_TIMEZONE', '+05:30');

    // Max jobs accepted in one POST to the queue.
    define('JP_MAX_BATCH', 50);
    define('JP_MAX_JOB_AGE_DAYS', 1);

    // Only these hosts are accepted as job URLs, per portal.
    define('JP_PORTAL_HOSTS', [
        'Naukri'    => ['naukri.com'],
        'LinkedIn'  => ['linkedin.com'],
        'Indeed'    => ['indeed.com'],
        'Internshala' => ['internshala.com'],
        'Glassdoor' => ['glassdoor.com'],
    ]);

    // Failure reasons that must never be retried automatically.
    define('JP_NO_RETRY_REASONS', ['needs_review', 'external_apply', 'portal_not_supported', 'already_applied']);

    // Failure reasons that are about the account/session, not the job. Job goes back to pending.
    define('JP_SESSION_REASONS', ['captcha', 'login_required']);
}

if (!function_exists('jp_substr')) {
    /** Safe substring: works even when the mbstring extension is not installed. */
    function jp_substr(string $text, int $max): string
    {
        return function_exists('mb_substr') ? mb_substr($text, 0, $max) : substr($text, 0, $max);
    }
}

if (!function_exists('jp_url_allowed')) {
    /** True only for https URLs whose host belongs to the given portal. */
    function jp_url_allowed(string $url, string $portal): bool
    {
        $parts = parse_url($url);
        if ($parts === false || ($parts['scheme'] ?? '') !== 'https' || empty($parts['host'])) {
            return false;
        }
        $host = strtolower($parts['host']);
        foreach (JP_PORTAL_HOSTS[$portal] ?? [] as $allowed) {
            if ($host === $allowed || str_ends_with($host, '.' . $allowed)) {
                return true;
            }
        }
        return false;
    }

    /** Normalised URL used for duplicate detection; Indeed requires its job key query parameter. */
    function jp_normalize_url(string $url, string $portal = ''): string
    {
        $parts = parse_url($url);
        $base = strtolower(($parts['scheme'] ?? 'https') . '://' . ($parts['host'] ?? ''));
        if ($portal === 'Indeed' && !empty($parts['query'])) {
            parse_str($parts['query'], $query);
            if (isset($query['jk']) && is_string($query['jk']) && $query['jk'] !== '') {
                return $base . '/viewjob?jk=' . rawurlencode($query['jk']);
            }
        }
        return $base . ($parts['path'] ?? '');
    }

    /** Reason starts with one of the given prefixes. */
    function jp_reason_matches(string $reason, array $prefixes): bool
    {
        foreach ($prefixes as $prefix) {
            if (str_starts_with($reason, $prefix)) {
                return true;
            }
        }
        return false;
    }
}

if (!function_exists('jp_parse_salary_range_lpa')) {
    /**
     * Convert an explicitly stated annual or monthly INR salary to LPA.
     * Salary text without a recognized period or LPA unit is left unknown.
     *
     * @return array{min: float, max: float}|null
     */
    function jp_parse_salary_range_lpa(mixed $value): ?array
    {
        if (!is_string($value) || trim($value) === '') {
            return null;
        }

        $text = strtolower(str_replace(["\u{00A0}", '–', '—'], [' ', '-', '-'], trim($value)));
        if (preg_match('/\b(?:not disclosed|undisclosed|competitive|negotiable)\b/', $text) === 1) {
            return null;
        }

        $isMonthly = preg_match('/(?:per\s+month|monthly|\/\s*mo(?:nth)?\b|a\s+month)/', $text) === 1;
        $isLpa = preg_match('/\b(?:lpa|lakhs?|lacs?)\b/', $text) === 1;
        $isAnnual = preg_match('/(?:per\s+year|annual|annum|\/\s*yr\b|a\s+year|p\.?\s*a\.?)/', $text) === 1;
        $hasCurrency = preg_match('/(?:₹|\brs\.?\b|\binr\b)/', $text) === 1;

        if (!$isMonthly && !$isLpa && (!$isAnnual || !$hasCurrency)) {
            return null;
        }

        $amounts = [];
        if (preg_match('/(\d+(?:\.\d+)?)\s*-\s*(\d+(?:\.\d+)?)\s*k\b/i', $text, $range) === 1) {
            $amounts = [(float) $range[1] * 1000, (float) $range[2] * 1000];
        } else {
            preg_match_all('/(?<![a-z])\d+(?:,\d{2,3})*(?:\.\d+)?\s*[k]?/i', $text, $matches);
            foreach ($matches[0] ?? [] as $match) {
                $amount = (float) str_replace(',', '', preg_replace('/\s*k$/i', '', $match) ?? $match);
                if (preg_match('/k$/i', trim($match)) === 1) {
                    $amount *= 1000;
                }
                if ($amount > 0) {
                    $amounts[] = $amount;
                }
            }
        }

        if ($amounts === []) {
            return null;
        }

        if ($isLpa && !$isMonthly) {
            $scale = 1.0;
        } elseif ($isMonthly) {
            $scale = $isLpa ? 12.0 : 12.0 / 100000.0;
        } else {
            $scale = $isLpa ? 1.0 : 1.0 / 100000.0;
        }

        $min = min($amounts) * $scale;
        $max = max($amounts) * $scale;
        if ($min > 1000 || $max > 1000) {
            return null;
        }

        return ['min' => round($min, 2), 'max' => round($max, 2)];
    }
}