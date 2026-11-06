<?php
/**
 * JobPilot AI - Job Filters API
 * GET  : get user's job filters (blacklist, salary, locations)
 * POST : update user's job filters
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

    if ($_SERVER['REQUEST_METHOD'] === 'GET') {
        $stmt = $pdo->prepare("
            SELECT minimum_salary_lpa, blacklisted_companies, preferred_locations, max_job_age_days
            FROM automation_rules
            WHERE user_id = ?
        ");
        $stmt->execute([$userId]);
        $filters = $stmt->fetch();

        if (!$filters) {
            // Create default automation_rules for user
            $stmt = $pdo->prepare("
                INSERT INTO automation_rules (user_id, automation_level, daily_cap, minimum_match_score)
                VALUES (?, 'assist', 20, 80)
            ");
            $stmt->execute([$userId]);
            $filters = [
                'minimum_salary_lpa' => null,
                'blacklisted_companies' => null,
                'preferred_locations' => null,
                'max_job_age_days' => JP_MAX_JOB_AGE_DAYS
            ];
        }

        $filters['max_job_age_days'] = (int) ($filters['max_job_age_days'] ?? JP_MAX_JOB_AGE_DAYS);
        echo json_encode(['success' => true, 'data' => $filters]);
        exit;
    }

    if ($_SERVER['REQUEST_METHOD'] === 'POST') {
        $input = json_decode((string) file_get_contents('php://input'), true);
        if (!is_array($input)) {
            http_response_code(400);
            echo json_encode(['error' => 'Expected JSON body']);
            exit;
        }

        if (array_key_exists('max_job_age_days', $input)
            && count(array_diff(array_keys($input), ['max_job_age_days'])) === 0) {
            $maxAgeDays = filter_var($input['max_job_age_days'], FILTER_VALIDATE_INT);
            if ($maxAgeDays === false || $maxAgeDays < 1 || $maxAgeDays > 365) {
                http_response_code(422);
                echo json_encode(['error' => 'max_job_age_days must be between 1 and 365']);
                exit;
            }
            $stmt = $pdo->prepare("
                INSERT INTO automation_rules (user_id, automation_level, daily_cap, minimum_match_score, max_job_age_days)
                VALUES (?, 'assist', 20, 80, ?)
                ON DUPLICATE KEY UPDATE max_job_age_days = VALUES(max_job_age_days)
            ");
            $stmt->execute([$userId, $maxAgeDays]);
            echo json_encode(['success' => true, 'data' => ['max_job_age_days' => $maxAgeDays]]);
            exit;
        }

        $minSalary = isset($input['minimum_salary_lpa']) ? (float) $input['minimum_salary_lpa'] : null;
        $blacklist = isset($input['blacklisted_companies']) ? trim($input['blacklisted_companies']) : null;
        $locations = isset($input['preferred_locations']) ? trim($input['preferred_locations']) : null;

        $stmt = $pdo->prepare("
            UPDATE automation_rules
            SET minimum_salary_lpa = ?,
                blacklisted_companies = ?,
                preferred_locations = ?,
                updated_at = NOW()
            WHERE user_id = ?
        ");
        $stmt->execute([$minSalary, $blacklist, $locations, $userId]);

        if ($stmt->rowCount() === 0) {
            // Create if not exists
            $stmt = $pdo->prepare("
                INSERT INTO automation_rules (user_id, automation_level, daily_cap, minimum_match_score, minimum_salary_lpa, blacklisted_companies, preferred_locations)
                VALUES (?, 'assist', 20, 80, ?, ?, ?)
            ");
            $stmt->execute([$userId, $minSalary, $blacklist, $locations]);
        }

        echo json_encode(['success' => true, 'data' => ['message' => 'Filters updated']]);
        exit;
    }

    http_response_code(405);
    echo json_encode(['error' => 'Method not allowed']);
} catch (Throwable $e) {
    error_log('[job_filters] ' . $e->getMessage());
    http_response_code(500);
    echo json_encode(['error' => 'Internal server error']);
}
