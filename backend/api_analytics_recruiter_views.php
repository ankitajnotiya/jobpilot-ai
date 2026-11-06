<?php

declare(strict_types=1);

require_once __DIR__ . '/config.php';
require_once __DIR__ . '/src/DatabaseConnection.php';
require_once __DIR__ . '/src/Http/Middleware/AuthMiddleware.php';

use App\DatabaseConnection;
use App\Http\Middleware\AuthMiddleware;

header('Content-Type: application/json');

try {
    $db = DatabaseConnection::create();
    $db->exec("SET time_zone = '" . JP_DB_TIMEZONE . "'");
    $userId = (new AuthMiddleware())->requireUserId();
    if ($userId === 0) {
        http_response_code(401);
        echo json_encode(['success' => false, 'error' => 'Authentication required']);
        exit;
    }

    if ($_SERVER['REQUEST_METHOD'] === 'POST') {
        $input = json_decode(file_get_contents('php://input'), true);
        if (!is_array($input)
            || !is_string($input['portal_name'] ?? null)
            || trim($input['portal_name']) === ''
            || !is_string($input['viewed_at'] ?? null)
            || trim($input['viewed_at']) === ''
        ) {
            http_response_code(400);
            echo json_encode(['success' => false, 'error' => 'portal_name and viewed_at are required']);
            exit;
        }

        foreach (['company_name', 'recruiter_name', 'recruiter_title', 'searched_keywords', 'event_text', 'event_key'] as $field) {
            if (isset($input[$field]) && !is_string($input[$field])) {
                http_response_code(400);
                echo json_encode(['success' => false, 'error' => "{$field} must be a string"]);
                exit;
            }
        }

        $eventType = $input['event_type'] ?? 'profile_viewed';
        $allowedEventTypes = ['profile_viewed', 'resume_viewed', 'contact_viewed', 'resume_downloaded', 'profile_bookmarked', 'nvite_sent'];
        if (!is_string($eventType) || !in_array($eventType, $allowedEventTypes, true)) {
            http_response_code(400);
            echo json_encode(['success' => false, 'error' => 'Unsupported event_type']);
            exit;
        }

        $eventKey = isset($input['event_key']) ? trim($input['event_key']) : null;
        if ($eventKey !== null && ($eventKey === '' || strlen($eventKey) > 64 || !ctype_xdigit($eventKey))) {
            http_response_code(400);
            echo json_encode(['success' => false, 'error' => 'event_key must be a hexadecimal string of at most 64 characters']);
            exit;
        }

        try {
            $viewedAt = (new DateTimeImmutable(trim($input['viewed_at'])))
                ->setTimezone(new DateTimeZone(JP_DB_TIMEZONE))
                ->format('Y-m-d H:i:s');
        } catch (Throwable) {
            http_response_code(400);
            echo json_encode(['success' => false, 'error' => 'viewed_at must be a valid date and time']);
            exit;
        }

        $stmt = $db->prepare('
            INSERT INTO recruiter_views
                (user_id, portal_name, company_name, recruiter_name, recruiter_title, searched_keywords, event_type, event_text, event_key, viewed_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON DUPLICATE KEY UPDATE id = LAST_INSERT_ID(id)
        ');
        $stmt->execute([
            $userId,
            trim($input['portal_name']),
            $input['company_name'] ?? null,
            $input['recruiter_name'] ?? null,
            $input['recruiter_title'] ?? null,
            $input['searched_keywords'] ?? null,
            $eventType,
            $input['event_text'] ?? null,
            $eventKey,
            $viewedAt,
        ]);

        echo json_encode(['success' => true]);
        exit;
    }

    if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
        http_response_code(405);
        echo json_encode(['success' => false, 'error' => 'Method not allowed']);
        exit;
    }

    $page = max(1, (int) ($_GET['page'] ?? 1));
    $limit = max(1, min(100, (int) ($_GET['limit'] ?? 20)));
    $offset = ($page - 1) * $limit;

    $stmt = $db->prepare('
        SELECT id, portal_name, company_name, recruiter_name, recruiter_title, searched_keywords, event_type, event_text, viewed_at, created_at
        FROM recruiter_views
        WHERE user_id = ?
        ORDER BY viewed_at DESC, id DESC
        LIMIT ? OFFSET ?
    ');
    $stmt->bindValue(1, $userId, PDO::PARAM_INT);
    $stmt->bindValue(2, $limit, PDO::PARAM_INT);
    $stmt->bindValue(3, $offset, PDO::PARAM_INT);
    $stmt->execute();

    $countStmt = $db->prepare('SELECT COUNT(*) FROM recruiter_views WHERE user_id = ?');
    $countStmt->execute([$userId]);

    echo json_encode([
        'success' => true,
        'data' => $stmt->fetchAll(PDO::FETCH_ASSOC),
        'pagination' => [
            'page' => $page,
            'limit' => $limit,
            'total' => (int) $countStmt->fetchColumn(),
        ],
    ]);
} catch (Throwable $e) {
    error_log('Recruiter views request failed: ' . $e->getMessage());
    http_response_code(500);
    echo json_encode(['success' => false, 'error' => 'Recruiter view data could not be loaded']);
}
