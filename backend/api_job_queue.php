<?php
/**
 * JobPilot AI - Job Queue API
 * GET  : claim ONE pending job (atomically marks it "applying") for the extension.
 * POST : add jobs collected from a portal search page to the queue (duplicates skipped).
 * Zero-dependency native PHP and PDO only.
 */

declare(strict_types=1);

require_once __DIR__ . '/config.php';

header('Content-Type: application/json');
header('X-Content-Type-Options: nosniff');

function getDatabaseConnection(): PDO {
    $host = getenv('DB_HOST') ?: '127.0.0.1';
    $port = getenv('DB_PORT') ?: '3306';
    $dbname = getenv('DB_NAME') ?: 'jobpilot';
    $username = getenv('DB_USER') ?: 'root';
    $password = getenv('DB_PASS') ?: '';
    $charset = getenv('DB_CHARSET') ?: 'utf8mb4';

    $dsn = "mysql:host={$host};port={$port};dbname={$dbname};charset={$charset}";

    $options = [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES => false,
    ];

    try {
        $pdo = new PDO($dsn, $username, $password, $options);
        $pdo->exec("SET time_zone = '" . JP_DB_TIMEZONE . "'");
        return $pdo;
    } catch (PDOException $e) {
        http_response_code(500);
        echo json_encode(['error' => 'Database connection failed']);
        exit;
    }
}

function getUserIdFromToken(PDO $pdo, string $token): ?int {
    $stmt = $pdo->prepare('SELECT user_id FROM auth_tokens WHERE token_hash = ? AND expires_at > NOW() LIMIT 1');
    $stmt->execute([hash('sha256', $token)]);
    $result = $stmt->fetch();
    return $result ? (int) $result['user_id'] : null;
}

/** Applications actually applied today (IST). Saved/synced rows do not count. */
function checkDailyQuota(PDO $pdo, int $userId, ?string $portalName = null): array {
    $stmt = $pdo->prepare("
        SELECT COUNT(*) AS count FROM applications
        WHERE user_id = ? AND status = 'applied' AND DATE(applied_at) = CURDATE()
    ");
    $stmt->execute([$userId]);
    $used = (int) $stmt->fetch()['count'];

    $quota = [
        'used' => $used,
        'total' => JP_DAILY_LIMIT,
        'remaining' => max(0, JP_DAILY_LIMIT - $used),
        'can_apply' => $used < JP_DAILY_LIMIT,
    ];

    if ($portalName !== null) {
        $portalStmt = $pdo->prepare("
            SELECT COUNT(*) AS count
            FROM applications a
            JOIN jobs j ON j.id = a.job_id
            WHERE a.user_id = ? AND a.status = 'applied'
              AND DATE(a.applied_at) = CURDATE() AND j.source = ?
        ");
        $portalStmt->execute([$userId, $portalName]);
        $portalUsed = (int) $portalStmt->fetch()['count'];
        $quota['portal_used'] = $portalUsed;
        $quota['portal_total'] = JP_PORTAL_DAILY_LIMIT;
        $quota['portal_remaining'] = max(0, JP_PORTAL_DAILY_LIMIT - $portalUsed);
        $quota['can_apply_portal'] = $portalUsed < JP_PORTAL_DAILY_LIMIT;
    }

    return $quota;
}

function getPendingCountsByPortal(PDO $pdo): array {
    $stmt = $pdo->query("
        SELECT portal_name, COUNT(*) AS total
        FROM job_queue
        WHERE status = 'pending'
        GROUP BY portal_name
    ");
    $counts = [];
    foreach ($stmt->fetchAll() as $row) {
        $counts[(string) $row['portal_name']] = (int) $row['total'];
    }
    return $counts;
}

function getQueueSummaryByPortal(PDO $pdo): array {
    $stmt = $pdo->query("
        SELECT portal_name,
            SUM(status = 'pending') AS pending,
            SUM(status = 'applying') AS applying,
            SUM(status = 'applied') AS applied,
        SUM(status = 'skipped') AS skipped,
        SUM(status = 'failed' AND fail_reason LIKE 'needs_review%') AS needs_review
        FROM job_queue
        GROUP BY portal_name
    ");
    $summary = [];
    foreach ($stmt->fetchAll() as $row) {
        $summary[(string) $row['portal_name']] = [
            'pending' => (int) $row['pending'],
            'applying' => (int) $row['applying'],
            'applied' => (int) $row['applied'],
            'skipped' => (int) $row['skipped'],
            'needs_review' => (int) $row['needs_review'],
        ];
    }
    return $summary;
}

/** Jobs stuck in "applying" (browser closed, crash) go back to pending. */
function releaseStaleJobs(PDO $pdo): void {
    $stmt = $pdo->prepare("
        UPDATE job_queue SET status = 'pending', claimed_at = NULL
        WHERE status = 'applying' AND claimed_at IS NOT NULL
          AND claimed_at < (NOW() - INTERVAL " . (int) JP_STALE_APPLYING_MINUTES . " MINUTE)
    ");
    $stmt->execute();
}

/** Remove pending jobs from previous days to keep the queue clean. */
function cleanupOldPendingJobs(PDO $pdo): void {
    $stmt = $pdo->prepare("
        DELETE FROM job_queue
        WHERE status = 'pending' AND DATE(created_at) < CURDATE()
    ");
    $stmt->execute();
}

/** Atomically claim the oldest pending job. Returns null when nothing is available. */
function claimNextJob(PDO $pdo, ?string $portalName): ?array {
    for ($attempt = 0; $attempt < 3; $attempt++) {
        $sql = "SELECT id FROM job_queue WHERE status = 'pending'";
        $params = [];
        if ($portalName !== null) {
            $sql .= ' AND portal_name = ?';
            $params[] = $portalName;
        }
        $sql .= ' ORDER BY created_at ASC, id ASC LIMIT 1';

        $stmt = $pdo->prepare($sql);
        $stmt->execute($params);
        $row = $stmt->fetch();
        if (!$row) {
            return null;
        }

        // The AND status = 'pending' makes the claim atomic: only one caller can win.
        $claim = $pdo->prepare("UPDATE job_queue SET status = 'applying', claimed_at = NOW() WHERE id = ? AND status = 'pending'");
        $claim->execute([(int) $row['id']]);
        if ($claim->rowCount() === 1) {
            $get = $pdo->prepare('SELECT id, job_title, company, portal_name, job_url, status, retry_count, created_at, updated_at FROM job_queue WHERE id = ?');
            $get->execute([(int) $row['id']]);
            return $get->fetch() ?: null;
        }
    }
    return null;
}

function cleanText(mixed $value, int $max): string {
    $text = is_string($value) ? trim(preg_replace('/\s+/u', ' ', $value) ?? '') : '';
    return jp_substr($text, $max);
}

function jobPassesFilters(PDO $pdo, int $userId, string $company, ?string $location, ?float $salary): bool {
    $stmt = $pdo->prepare("
        SELECT minimum_salary_lpa, blacklisted_companies, preferred_locations
        FROM automation_rules
        WHERE user_id = ?
    ");
    $stmt->execute([$userId]);
    $filters = $stmt->fetch();

    if (!$filters) {
        return true; // No filters set
    }

    // Check blacklist
    if ($filters['blacklisted_companies']) {
        $blacklist = array_map('trim', explode(',', $filters['blacklisted_companies']));
        foreach ($blacklist as $blacklisted) {
            if (stripos($company, $blacklisted) !== false) {
                return false;
            }
        }
    }

    // Check minimum salary
    if ($filters['minimum_salary_lpa'] && $salary !== null && $salary < $filters['minimum_salary_lpa']) {
        return false;
    }

    // Check preferred locations
    if ($filters['preferred_locations'] && $location) {
        $preferred = array_map('trim', explode(',', $filters['preferred_locations']));
        $locationMatch = false;
        foreach ($preferred as $pref) {
            if (stripos($location, $pref) !== false) {
                $locationMatch = true;
                break;
            }
        }
        if (!$locationMatch) {
            return false;
        }
    }

    return true;
}

function findOrCreateJob(PDO $pdo, int $userId, string $title, string $company, string $portal, string $url): int {
    $check = $pdo->prepare('SELECT id FROM jobs WHERE user_id = ? AND company = ? AND role_title = ? LIMIT 1');
    $check->execute([$userId, $company, $title]);
    $existing = $check->fetch();
    if ($existing) {
        return (int) $existing['id'];
    }

    $insert = $pdo->prepare("
        INSERT INTO jobs (user_id, role_title, company_name, source, job_url, match_score)
        VALUES (?, ?, ?, ?, ?, NULL)
    ");
    $insert->execute([$userId, $title, $company, $portal, $url]);
    return (int) $pdo->lastInsertId();
}

function recordOutdatedJobAsSkipped(PDO $pdo, int $userId, string $title, string $company, string $portal, string $url, string $reason): void {
    $jobId = findOrCreateJob($pdo, $userId, $title, $company, $portal, $url);
    $stmt = $pdo->prepare("
        INSERT INTO applications (user_id, job_id, status)
        VALUES (?, ?, 'skipped')
        ON DUPLICATE KEY UPDATE status = IF(status = 'applied', status, 'skipped')
    ");
    $stmt->execute([$userId, $jobId]);

    $application = $pdo->prepare('SELECT id, status FROM applications WHERE user_id = ? AND job_id = ? LIMIT 1');
    $application->execute([$userId, $jobId]);
    $row = $application->fetch();
    if ($row && $row['status'] === 'skipped') {
        $event = $pdo->prepare("
            INSERT INTO application_events (application_id, event_type, note, created_at)
            VALUES (?, 'skipped', ?, NOW())
        ");
        $event->execute([(int) $row['id'], $reason]);
    }
}

/** Insert collected jobs. Skips duplicates from the same portal. */
function addJobsToQueue(PDO $pdo, int $userId, array $jobs, int $maxAgeDays): array {
    $inserted = 0;
    $skipped = 0;
    $invalid = 0;
    $alreadyQueued = 0;
    $alreadyApplied = 0;
    $filtered = 0;
    $outdated = 0;

    $dupCheck = $pdo->prepare("
        SELECT id, status, job_url FROM job_queue
        WHERE portal_name = ? AND company = ? AND job_title = ?
          AND status IN ('pending', 'applying', 'applied', 'skipped') LIMIT 1
    ");
    $hashCheck = $pdo->prepare('SELECT id FROM job_queue WHERE job_url_hash = ? AND id <> ? LIMIT 1');
    $repairIndeedUrl = $pdo->prepare("
        UPDATE job_queue SET job_url = ?, job_url_hash = ?
        WHERE id = ? AND status = 'pending'
    ");
    $insert = $pdo->prepare("
        INSERT IGNORE INTO job_queue (job_title, company, portal_name, job_url, job_url_hash, status, fail_reason)
        VALUES (?, ?, ?, ?, ?, ?, ?)
    ");

    foreach (array_slice($jobs, 0, JP_MAX_BATCH) as $job) {
        if (!is_array($job)) {
            $invalid++;
            continue;
        }
        $title = cleanText($job['job_title'] ?? '', 255);
        $company = cleanText($job['company'] ?? '', 255);
        $portal = (string) ($job['portal_name'] ?? '');
        $url = is_string($job['job_url'] ?? null) ? trim($job['job_url']) : '';
        $location = cleanText($job['location'] ?? '', 255);
        $salary = isset($job['salary_lpa']) ? (float) $job['salary_lpa'] : null;
        $jobAgeDays = isset($job['job_age_days']) && is_numeric($job['job_age_days'])
            ? max(0, (float) $job['job_age_days'])
            : null;

        if ($title === '' || $company === '' || $url === '' || strlen($url) > 2000
            || !isset(JP_PORTAL_HOSTS[$portal]) || !jp_url_allowed($url, $portal)) {
            $invalid++;
            continue;
        }

        $normalized = jp_normalize_url($url, $portal);
        if ($portal === 'Indeed') {
            $normalizedParts = parse_url($normalized);
            parse_str($normalizedParts['query'] ?? '', $normalizedQuery);
            if (($normalizedParts['path'] ?? '') !== '/viewjob' || empty($normalizedQuery['jk'])) {
                $invalid++;
                continue;
            }
        }

        // Apply job filters
        if (!jobPassesFilters($pdo, $userId, $company, $location ?: null, $salary)) {
            $filtered++;
            $skipped++;
            continue;
        }

        $dupCheck->execute([$portal, $company, $title]);
        $duplicate = $dupCheck->fetch();
        if ($duplicate) {
            if ($portal === 'Indeed' && $duplicate['status'] === 'pending'
                && str_contains((string) $duplicate['job_url'], '/rc/clk')) {
                $newHash = hash('sha256', $normalized);
                $hashCheck->execute([$newHash, (int) $duplicate['id']]);
                if (!$hashCheck->fetch()) {
                    $repairIndeedUrl->execute([$normalized, $newHash, (int) $duplicate['id']]);
                }
            }
            if ($duplicate['status'] === 'applied') {
                $alreadyApplied++;
            } else {
                $alreadyQueued++;
            }
            $skipped++;
            continue;
        }

        $isOutdated = $jobAgeDays !== null && $jobAgeDays > $maxAgeDays;
        $ageLabel = $jobAgeDays === null ? '' : rtrim(rtrim(number_format($jobAgeDays, 2, '.', ''), '0'), '.');
        $failReason = $isOutdated ? "Skipped: Job too old (Posted {$ageLabel} days ago)" : null;
        $insert->execute([
            $title,
            $company,
            $portal,
            $normalized,
            hash('sha256', $normalized),
            $isOutdated ? 'skipped' : 'pending',
            $failReason,
        ]);
        if ($insert->rowCount() === 1) {
            if ($isOutdated) {
                recordOutdatedJobAsSkipped($pdo, $userId, $title, $company, $portal, $normalized, $failReason);
                $outdated++;
                $skipped++;
            } else {
                $inserted++;
            }
        } else {
            $skipped++;
        }
    }

    return [
        'inserted' => $inserted,
        'already_queued' => $alreadyQueued,
        'already_applied' => $alreadyApplied,
        'filtered' => $filtered,
        'outdated' => $outdated,
        'skipped' => $skipped,
        'invalid' => $invalid,
    ];
}

try {
    $authHeader = $_SERVER['HTTP_AUTHORIZATION'] ?? '';
    if (!preg_match('/Bearer\s+(.+)/', $authHeader, $matches) || trim($matches[1]) === '') {
        http_response_code(401);
        echo json_encode(['error' => 'Missing or invalid authorization header']);
        exit;
    }

    $pdo = getDatabaseConnection();
    $userId = getUserIdFromToken($pdo, trim($matches[1]));
    if ($userId === null) {
        http_response_code(401);
        echo json_encode(['error' => 'Invalid or expired token']);
        exit;
    }

    if ($_SERVER['REQUEST_METHOD'] === 'DELETE') {
        releaseStaleJobs($pdo);
        cleanupOldPendingJobs($pdo);
        $portal = isset($_GET['portal_name']) ? (string) $_GET['portal_name'] : '';
        if ($portal === '' || !isset(JP_PORTAL_HOSTS[$portal])) {
            http_response_code(400);
            echo json_encode(['error' => 'A valid portal_name is required']);
            exit;
        }

        $delete = $pdo->prepare("DELETE FROM job_queue WHERE portal_name = ? AND status = 'pending'");
        $delete->execute([$portal]);
        echo json_encode([
            'success' => true,
            'data' => ['portal_name' => $portal, 'removed' => $delete->rowCount()],
        ]);
        exit;
    }

    if ($_SERVER['REQUEST_METHOD'] === 'GET') {
        releaseStaleJobs($pdo);
        cleanupOldPendingJobs($pdo);
        if (($_GET['summary'] ?? '') === '1') {
            echo json_encode(['success' => true, 'data' => ['queue_by_portal' => getQueueSummaryByPortal($pdo)]]);
            exit;
        }

        $portal = isset($_GET['portal_name']) ? (string) $_GET['portal_name'] : null;
        if ($portal !== null && !isset(JP_PORTAL_HOSTS[$portal])) {
            http_response_code(400);
            echo json_encode(['error' => 'Invalid portal_name']);
            exit;
        }

        $quota = checkDailyQuota($pdo, $userId, $portal);

        // Daily limit reached: hand out nothing.
        if (!$quota['can_apply']) {
            echo json_encode(['success' => true, 'data' => ['jobs' => [], 'total' => 0, 'daily_quota' => $quota, 'reason' => 'daily_limit_reached']]);
            exit;
        }
        if ($portal !== null && !$quota['can_apply_portal']) {
            echo json_encode(['success' => true, 'data' => ['jobs' => [], 'total' => 0, 'daily_quota' => $quota, 'reason' => 'portal_limit_reached']]);
            exit;
        }

        // One job at a time: if something is already being applied, wait.
        $busy = (int) $pdo->query("SELECT COUNT(*) FROM job_queue WHERE status = 'applying'")->fetchColumn();
        if ($busy > 0) {
            echo json_encode(['success' => true, 'data' => [
                'jobs' => [],
                'total' => 0,
                'daily_quota' => $quota,
                'pending_by_portal' => getPendingCountsByPortal($pdo),
                'reason' => 'busy',
            ]]);
            exit;
        }

        $job = claimNextJob($pdo, $portal);
        echo json_encode(['success' => true, 'data' => [
            'jobs' => $job ? [$job] : [],
            'total' => $job ? 1 : 0,
            'daily_quota' => $quota,
            'pending_by_portal' => getPendingCountsByPortal($pdo),
        ]]);
        exit;
    }

    if ($_SERVER['REQUEST_METHOD'] === 'POST') {
        releaseStaleJobs($pdo);
        cleanupOldPendingJobs($pdo);
        $input = json_decode((string) file_get_contents('php://input'), true);
        if (!is_array($input) || !isset($input['jobs']) || !is_array($input['jobs'])) {
            http_response_code(400);
            echo json_encode(['error' => 'Expected JSON: {"jobs": [{job_title, company, portal_name, job_url}]}']);
            exit;
        }
        $requestedMaxAge = filter_var($input['max_job_age_days'] ?? JP_MAX_JOB_AGE_DAYS, FILTER_VALIDATE_INT);
        $maxAgeDays = $requestedMaxAge === false ? JP_MAX_JOB_AGE_DAYS : max(1, min(365, $requestedMaxAge));
        echo json_encode(['success' => true, 'data' => addJobsToQueue($pdo, $userId, $input['jobs'], $maxAgeDays)]);
        exit;
    }

    http_response_code(405);
    echo json_encode(['error' => 'Method not allowed']);
} catch (Throwable $e) {
    error_log('[job_queue] ' . $e->getMessage());
    http_response_code(500);
    echo json_encode(['error' => 'Internal server error']);
}
