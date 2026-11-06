<?php

declare(strict_types=1);

require_once __DIR__ . '/config.php';
require_once __DIR__ . '/src/DatabaseConnection.php';
require_once __DIR__ . '/src/Http/Middleware/AuthMiddleware.php';

use App\DatabaseConnection;
use App\Http\Middleware\AuthMiddleware;

function parsePostedAt(mixed $ageDays, mixed $postedDateText): ?string
{
    $now = new DateTimeImmutable('now', new DateTimeZone(JP_DB_TIMEZONE));
    if (is_numeric($ageDays) && (float) $ageDays >= 0 && (float) $ageDays <= 3650) {
        $secondsAgo = (int) round((float) $ageDays * 86400);
        return $now->modify("-{$secondsAgo} seconds")->format('Y-m-d H:i:s');
    }

    if (!is_string($postedDateText) || trim($postedDateText) === '') {
        return null;
    }

    $text = trim($postedDateText);
    if (preg_match('/\b(just now|today|moments ago)\b/i', $text) === 1) {
        return $now->format('Y-m-d H:i:s');
    }
    if (preg_match('/\byesterday\b/i', $text) === 1) {
        return $now->modify('-1 day')->format('Y-m-d H:i:s');
    }
    if (preg_match('/(\d+(?:\.\d+)?)\s*\+?\s*(minutes?|mins?|hours?|hrs?|days?|weeks?|months?|years?)\s+ago/i', $text, $matches) === 1) {
        $value = (float) $matches[1];
        $unit = strtolower($matches[2]);
        $days = match (true) {
            str_starts_with($unit, 'min') => $value / 1440,
            str_starts_with($unit, 'h') => $value / 24,
            str_starts_with($unit, 'w') => $value * 7,
            str_starts_with($unit, 'm') => $value * 30,
            str_starts_with($unit, 'y') => $value * 365,
            default => $value,
        };
        $secondsAgo = (int) round($days * 86400);
        return $now->modify("-{$secondsAgo} seconds")->format('Y-m-d H:i:s');
    }

    $text = preg_replace('/^\s*posted\s*:?\s*/i', '', $text) ?? $text;
    try {
        return (new DateTimeImmutable($text, new DateTimeZone(JP_DB_TIMEZONE)))->format('Y-m-d H:i:s');
    } catch (Throwable) {
        return null;
    }
}

header('Content-Type: application/json');
header('X-Content-Type-Options: nosniff');

try {
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        http_response_code(405);
        echo json_encode(['success' => false, 'error' => 'Method not allowed']);
        exit;
    }

    $userId = (new AuthMiddleware())->requireUserId();
    if ($userId === 0) {
        http_response_code(401);
        echo json_encode(['success' => false, 'error' => 'Authentication required']);
        exit;
    }

    $input = json_decode(file_get_contents('php://input'), true);
    if (!is_array($input) || !is_array($input['jobs'] ?? null) || count($input['jobs']) > JP_MAX_BATCH) {
        http_response_code(400);
        echo json_encode(['success' => false, 'error' => 'A jobs list of up to ' . JP_MAX_BATCH . ' items is required']);
        exit;
    }

    $portalNames = [
        'Naukri' => 'Naukri',
        'Indeed' => 'Indeed',
        'LinkedIn' => 'LinkedIn',
        'Internshala' => 'Internshala',
    ];
    $db = DatabaseConnection::create();
    $db->exec("SET time_zone = '" . JP_DB_TIMEZONE . "'");
    $stmt = $db->prepare('
        INSERT INTO jobs (user_id, source, source_job_id, company_name, role_title, location, apply_url, posted_at, salary_min_lpa, salary_max_lpa)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON DUPLICATE KEY UPDATE
            company_name = VALUES(company_name),
            role_title = VALUES(role_title),
            location = VALUES(location),
            apply_url = VALUES(apply_url),
            posted_at = COALESCE(VALUES(posted_at), posted_at),
            salary_min_lpa = COALESCE(VALUES(salary_min_lpa), salary_min_lpa),
            salary_max_lpa = COALESCE(VALUES(salary_max_lpa), salary_max_lpa)
    ');
    $skillStmt = $db->prepare('INSERT IGNORE INTO job_skills (job_id, skill_name) VALUES (?, ?)');
    $findJob = $db->prepare('SELECT id FROM jobs WHERE user_id = ? AND source = ? AND source_job_id = ?');

    $db->beginTransaction();
    $synced = 0;
    $invalid = 0;
    foreach ($input['jobs'] as $job) {
        if (!is_array($job)) {
            $invalid++;
            continue;
        }

        $portalName = trim((string) ($job['portal_name'] ?? ''));
        $title = trim((string) ($job['job_title'] ?? ''));
        $company = trim((string) ($job['company'] ?? ''));
        $url = trim((string) ($job['job_url'] ?? ''));
        if (!isset($portalNames[$portalName]) || $title === '' || $company === '' || strlen($title) > 190 || strlen($company) > 190 || !jp_url_allowed($url, $portalName)) {
            $invalid++;
            continue;
        }

        $sourceJobId = hash('sha256', jp_normalize_url($url, $portalName));
        $location = trim((string) ($job['location'] ?? ''));
        $location = $location === '' ? null : jp_substr($location, 190);
        $postedAt = parsePostedAt($job['job_age_days'] ?? null, $job['posted_date_text'] ?? null);
        $salary = jp_parse_salary_range_lpa($job['salary_text'] ?? null);

        $stmt->execute([
            $userId,
            $portalNames[$portalName],
            $sourceJobId,
            jp_substr($company, 190),
            jp_substr($title, 190),
            $location,
            $url,
            $postedAt,
            $salary['min'] ?? null,
            $salary['max'] ?? null,
        ]);
        if (is_array($job['required_skills'] ?? null)) {
            $findJob->execute([$userId, $portalNames[$portalName], $sourceJobId]);
            $jobId = (int) $findJob->fetchColumn();
            if ($jobId <= 0) {
                throw new RuntimeException('Synced job record could not be found');
            }
            foreach (array_slice($job['required_skills'], 0, 30) as $skill) {
                if (!is_string($skill)) {
                    continue;
                }
                $skill = trim(preg_replace('/\s+/u', ' ', $skill) ?? '');
                if ($skill !== '' && strlen($skill) <= 100) {
                    $skillStmt->execute([$jobId, $skill]);
                }
            }
        }
        $synced++;
    }

    $db->commit();
    echo json_encode(['success' => true, 'data' => ['synced' => $synced, 'invalid' => $invalid]]);
} catch (Throwable $error) {
    if (isset($db) && $db->inTransaction()) {
        $db->rollBack();
    }
    error_log('Portal job sync failed: ' . $error->getMessage());
    http_response_code(500);
    echo json_encode(['success' => false, 'error' => 'Portal jobs could not be synced']);
}
