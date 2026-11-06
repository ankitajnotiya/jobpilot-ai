<?php
/**
 * JobPilot AI - Job Queue Complete API
 * POST {job_id, status: applied|failed, portal_name, reason?}
 *  - applied : accepted while under both aggregate and per-portal daily limits.
 *  - failed  : retried up to JP_MAX_RETRIES, then marked failed with fail_reason.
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

function getPortalStats(PDO $pdo, int $userId): array {
    $stmt = $pdo->prepare("
        SELECT j.source AS portal_name, COUNT(*) AS count
        FROM applications a JOIN jobs j ON a.job_id = j.id
        WHERE a.user_id = ? AND a.status = 'applied' AND DATE(a.applied_at) = CURDATE()
        GROUP BY j.source
    ");
    $stmt->execute([$userId]);
    $stats = [];
    while ($row = $stmt->fetch()) {
        $stats[$row['portal_name']] = (int) $row['count'];
    }
    return $stats;
}

function getJobQueueEntry(PDO $pdo, int $jobQueueId): ?array {
    $stmt = $pdo->prepare('SELECT * FROM job_queue WHERE id = ? LIMIT 1');
    $stmt->execute([$jobQueueId]);
    return $stmt->fetch() ?: null;
}

/** jobs.user_id is NOT NULL in the schema, so the job is always created for this user. */
function findOrCreateJob(PDO $pdo, int $userId, string $jobTitle, string $company, string $portalName, string $jobUrl): int {
    $sourceJobId = md5($jobUrl);

    $stmt = $pdo->prepare('SELECT id FROM jobs WHERE user_id = ? AND source = ? AND source_job_id = ? LIMIT 1');
    $stmt->execute([$userId, $portalName, $sourceJobId]);
    $existing = $stmt->fetch();
    if ($existing) {
        return (int) $existing['id'];
    }

    $stmt = $pdo->prepare('
        INSERT INTO jobs (user_id, source, source_job_id, role_title, company_name, apply_url)
        VALUES (?, ?, ?, ?, ?, ?)
    ');
    $stmt->execute([$userId, $portalName, $sourceJobId, jp_substr($jobTitle, 190), jp_substr($company, 190), jp_substr($jobUrl, 2048)]);
    return (int) $pdo->lastInsertId();
}

/** applications has UNIQUE(user_id, job_id): update a "saved" row if one exists. */
function saveApplied(PDO $pdo, int $userId, int $jobId): int {
    $stmt = $pdo->prepare("
        INSERT INTO applications (user_id, job_id, status, applied_at)
        VALUES (?, ?, 'applied', NOW())
        ON DUPLICATE KEY UPDATE status = 'applied', applied_at = NOW(), id = LAST_INSERT_ID(id)
    ");
    $stmt->execute([$userId, $jobId]);
    return (int) $pdo->lastInsertId();
}

function saveSkipped(PDO $pdo, int $userId, int $jobId): int {
    $stmt = $pdo->prepare("
        INSERT INTO applications (user_id, job_id, status)
        VALUES (?, ?, 'skipped')
        ON DUPLICATE KEY UPDATE status = IF(status = 'applied', status, 'skipped'), id = LAST_INSERT_ID(id)
    ");
    $stmt->execute([$userId, $jobId]);
    return (int) $pdo->lastInsertId();
}

function saveAtsAnalysis(PDO $pdo, int $applicationId, ?array $analysis): void {
    if ($analysis === null) {
        return;
    }

    $score = filter_var($analysis['match_score'] ?? null, FILTER_VALIDATE_FLOAT);
    $missingSkills = $analysis['missing_skills'] ?? null;
    $coverLetter = $analysis['cover_letter'] ?? null;
    if ($score === false || $score < 0 || $score > 100 || !is_array($missingSkills)
        || array_filter($missingSkills, static fn ($skill): bool => !is_string($skill)) !== []
        || ($coverLetter !== null && !is_string($coverLetter))) {
        throw new InvalidArgumentException('Invalid ATS analysis data');
    }

    $tailored = is_string($analysis['tailored_summary'] ?? null)
        && trim($analysis['tailored_summary']) !== '';
    $stmt = $pdo->prepare('
        UPDATE applications
        SET resume_match_score = ?, is_tailored = ?, missing_skills_json = ?, generated_cover_letter = ?
        WHERE id = ?
    ');
    $stmt->execute([
        $score,
        $tailored ? 1 : 0,
        json_encode(array_values($missingSkills), JSON_THROW_ON_ERROR),
        $coverLetter,
        $applicationId,
    ]);
}

try {
    $authHeader = $_SERVER['HTTP_AUTHORIZATION'] ?? '';
    if (!preg_match('/Bearer\s+(.+)/', $authHeader, $matches) || trim($matches[1]) === '') {
        http_response_code(401);
        echo json_encode(['error' => 'Missing or invalid authorization header']);
        exit;
    }

    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        http_response_code(405);
        echo json_encode(['error' => 'Method not allowed']);
        exit;
    }

    $input = json_decode((string) file_get_contents('php://input'), true);
    if (!is_array($input)) {
        http_response_code(400);
        echo json_encode(['error' => 'Invalid JSON input']);
        exit;
    }
    if (!isset($input['job_id'], $input['status'], $input['portal_name'])) {
        http_response_code(400);
        echo json_encode(['error' => 'Missing required fields: job_id, status, portal_name']);
        exit;
    }

    $jobQueueId = (int) $input['job_id'];
    $status = (string) $input['status'];
    $portalName = (string) $input['portal_name'];
    $reason = jp_substr(trim((string) ($input['reason'] ?? '')), 255);

    if (!in_array($status, ['applied', 'failed', 'skipped'], true)) {
        http_response_code(400);
        echo json_encode(['error' => 'Invalid status. Must be "applied", "skipped", or "failed"']);
        exit;
    }
    $atsAnalysis = isset($input['ats_analysis']) && is_array($input['ats_analysis'])
        ? $input['ats_analysis']
        : null;
    if (!isset(JP_PORTAL_HOSTS[$portalName])) {
        http_response_code(400);
        echo json_encode(['error' => 'Invalid portal_name']);
        exit;
    }

    $pdo = getDatabaseConnection();
    $userId = getUserIdFromToken($pdo, trim($matches[1]));
    if ($userId === null) {
        http_response_code(401);
        echo json_encode(['error' => 'Invalid or expired token']);
        exit;
    }

    $entry = getJobQueueEntry($pdo, $jobQueueId);
    if (!$entry) {
        http_response_code(404);
        echo json_encode(['error' => 'Job queue entry not found']);
        exit;
    }
    if ($entry['portal_name'] !== $portalName) {
        http_response_code(400);
        echo json_encode(['error' => 'portal_name does not match the queued job']);
        exit;
    }
    // A delayed report may arrive after the queue entry was released or already completed.
    $acceptable = $status === 'applied'
        ? in_array($entry['status'], ['applying', 'pending', 'applied'], true)
        : $entry['status'] === 'applying';
    if (!$acceptable) {
        http_response_code(409);
        echo json_encode(['error' => 'Job is not in applying state', 'current_status' => $entry['status']]);
        exit;
    }

    $applicationId = null;
    $finalStatus = $status;

    if ($status === 'applied') {
        $pdo->beginTransaction();
        try {
            if ($entry['status'] !== 'applied') {
                $userLock = $pdo->prepare('SELECT id FROM users WHERE id = ? FOR UPDATE');
                $userLock->execute([$userId]);
                $quota = checkDailyQuota($pdo, $userId, $portalName);
                $limitReason = !$quota['can_apply']
                    ? 'daily_limit_reached'
                    : (!$quota['can_apply_portal'] ? 'portal_limit_reached' : null);
                if ($limitReason !== null) {
                    $pdo->rollBack();
                    $release = $pdo->prepare("UPDATE job_queue SET status = 'pending', fail_reason = ?, claimed_at = NULL WHERE id = ? AND status = 'applying'");
                    $release->execute([$limitReason, $jobQueueId]);
                    http_response_code(429);
                    echo json_encode([
                        'success' => false,
                        'error' => $limitReason,
                        'data' => ['daily_quota' => $quota],
                    ]);
                    exit;
                }
            }

            $upd = $pdo->prepare("UPDATE job_queue SET status = 'applied', fail_reason = NULL, claimed_at = NULL WHERE id = ? AND status IN ('applying', 'pending', 'applied')");
            $upd->execute([$jobQueueId]);
            if ($upd->rowCount() !== 1) {
                $current = $pdo->prepare('SELECT status FROM job_queue WHERE id = ?');
                $current->execute([$jobQueueId]);
                if ($current->fetchColumn() !== 'applied') {
                    $pdo->rollBack();
                    http_response_code(409);
                    echo json_encode(['error' => 'Job state changed']);
                    exit;
                }
            }
            $jobId = findOrCreateJob($pdo, $userId, $entry['job_title'], $entry['company'], $portalName, $entry['job_url']);
            $applicationId = saveApplied($pdo, $userId, $jobId);
            saveAtsAnalysis($pdo, $applicationId, $atsAnalysis);
            $pdo->commit();
        } catch (Throwable $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            throw $e;
        }
    } elseif ($status === 'skipped') {
        if ($atsAnalysis === null
            || (float) ($atsAnalysis['match_score'] ?? 100) >= 30
            || ($atsAnalysis['recommendation'] ?? null) !== 'skip'
        ) {
            http_response_code(400);
            echo json_encode(['error' => 'A verified low-score ATS analysis is required to skip a job']);
            exit;
        }

        $pdo->beginTransaction();
        try {
            $updateQueue = $pdo->prepare("UPDATE job_queue SET status = 'skipped', retry_count = retry_count + 1, fail_reason = ?, claimed_at = NULL WHERE id = ? AND status = 'applying'");
            $updateQueue->execute([$reason !== '' ? $reason : 'Skipped - Low ATS Match', $jobQueueId]);
            if ($updateQueue->rowCount() !== 1) {
                $pdo->rollBack();
                http_response_code(409);
                echo json_encode(['error' => 'Job state changed']);
                exit;
            }

            $jobId = findOrCreateJob($pdo, $userId, $entry['job_title'], $entry['company'], $portalName, $entry['job_url']);
            $applicationId = saveSkipped($pdo, $userId, $jobId);
            saveAtsAnalysis($pdo, $applicationId, $atsAnalysis);
            $event = $pdo->prepare("
                INSERT INTO application_events (application_id, event_type, note, created_at)
                VALUES (?, 'skipped', ?, NOW())
            ");
            $event->execute([$applicationId, $reason !== '' ? $reason : 'Skipped - Low ATS Match']);
            $pdo->commit();
            $finalStatus = 'skipped';
        } catch (Throwable $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            throw $e;
        }
    } else {
        $reasonKey = $reason !== '' ? $reason : 'unknown_error';

        if (jp_reason_matches($reasonKey, JP_SESSION_REASONS)) {
            // Captcha / login problem is about the account, not the job: keep it pending, no retry used.
            $finalStatus = 'pending';
            $stmt = $pdo->prepare("UPDATE job_queue SET status = 'pending', claimed_at = NULL, fail_reason = ? WHERE id = ? AND status = 'applying'");
            $stmt->execute([$reasonKey, $jobQueueId]);
        } else {
            $retries = (int) $entry['retry_count'] + 1;
            $permanent = jp_reason_matches($reasonKey, JP_NO_RETRY_REASONS) || $retries > JP_MAX_RETRIES;
            $finalStatus = $permanent ? 'failed' : 'pending';
            $stmt = $pdo->prepare("UPDATE job_queue SET status = ?, retry_count = ?, fail_reason = ?, claimed_at = NULL WHERE id = ? AND status = 'applying'");
            $stmt->execute([$finalStatus, $retries, $reasonKey, $jobQueueId]);
        }
    }

    echo json_encode([
        'success' => true,
        'data' => [
            'job_queue_id' => $jobQueueId,
            'status' => $finalStatus,
            'application_id' => $applicationId,
            'portal_stats' => getPortalStats($pdo, $userId),
            'daily_quota' => checkDailyQuota($pdo, $userId, $portalName),
        ],
    ]);
} catch (Throwable $e) {
    error_log('[job_queue_complete] ' . $e->getMessage());
    http_response_code(500);
    echo json_encode(['error' => 'Internal server error']);
}
