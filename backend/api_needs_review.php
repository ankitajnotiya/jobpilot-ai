<?php
/**
 * JobPilot AI - Needs Review API
 * GET  : list pending questions for user
 * POST : save answer and re-queue job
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
            SELECT id, job_queue_id, question, portal_name, status, created_at
            FROM needs_review
            WHERE user_id = ? AND status = 'pending'
            ORDER BY created_at DESC
        ");
        $stmt->execute([$userId]);
        $items = $stmt->fetchAll();

        echo json_encode(['success' => true, 'data' => $items]);
        exit;
    }

    if ($_SERVER['REQUEST_METHOD'] === 'POST') {
        $input = json_decode((string) file_get_contents('php://input'), true);
        if (!is_array($input) || !isset($input['id']) || !isset($input['answer'])) {
            http_response_code(400);
            echo json_encode(['error' => 'Expected JSON: {"id": number, "answer": string}']);
            exit;
        }

        $id = (int) $input['id'];
        $answer = trim($input['answer']);

        if ($answer === '') {
            http_response_code(400);
            echo json_encode(['error' => 'Answer cannot be empty']);
            exit;
        }

        $pdo->beginTransaction();

        try {
            // Get the review item
            $stmt = $pdo->prepare("SELECT question, user_id, job_queue_id FROM needs_review WHERE id = ? AND user_id = ? AND status = 'pending'");
            $stmt->execute([$id, $userId]);
            $review = $stmt->fetch();

            if (!$review) {
                $pdo->rollBack();
                http_response_code(404);
                echo json_encode(['error' => 'Review item not found']);
                exit;
            }

            // Save to answer_bank
            $stmt = $pdo->prepare("
                INSERT INTO answer_bank (user_id, question, answer, answer_type)
                VALUES (?, ?, ?, 'fact')
                ON DUPLICATE KEY UPDATE answer = VALUES(answer), updated_at = NOW()
            ");
            $stmt->execute([$userId, $review['question'], $answer]);

            // Mark needs_review as answered
            $stmt = $pdo->prepare("UPDATE needs_review SET status = 'answered', updated_at = NOW() WHERE id = ?");
            $stmt->execute([$id]);

            // Re-queue the job if job_queue_id exists
            if ($review['job_queue_id']) {
                $stmt = $pdo->prepare("UPDATE job_queue SET status = 'pending', retry_count = 0 WHERE id = ?");
                $stmt->execute([$review['job_queue_id']]);
            }

            $pdo->commit();

            echo json_encode(['success' => true, 'data' => ['message' => 'Answer saved and job re-queued']]);
            exit;
        } catch (Exception $e) {
            $pdo->rollBack();
            throw $e;
        }
    }

    http_response_code(405);
    echo json_encode(['error' => 'Method not allowed']);
} catch (Throwable $e) {
    error_log('[needs_review] ' . $e->getMessage());
    http_response_code(500);
    echo json_encode(['error' => 'Internal server error']);
}
