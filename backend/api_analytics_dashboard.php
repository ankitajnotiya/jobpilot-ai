<?php

declare(strict_types=1);

require_once __DIR__ . '/config.php';
require_once __DIR__ . '/src/DatabaseConnection.php';
require_once __DIR__ . '/src/Http/Middleware/AuthMiddleware.php';

use App\DatabaseConnection;
use App\Http\Middleware\AuthMiddleware;

header('Content-Type: application/json');

try {
    if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
        http_response_code(405);
        echo json_encode(['success' => false, 'error' => 'Method not allowed']);
        exit;
    }

    $db = DatabaseConnection::create();
    $db->exec("SET time_zone = '" . JP_DB_TIMEZONE . "'");
    $userId = (new AuthMiddleware())->requireUserId();
    if ($userId === 0) {
        http_response_code(401);
        echo json_encode(['success' => false, 'error' => 'Authentication required']);
        exit;
    }

    $funnelStmt = $db->prepare("
        SELECT
            COUNT(DISTINCT CASE WHEN a.status = 'applied' THEN a.id ELSE NULL END) AS total_applied,
            COUNT(DISTINCT CASE
                WHEN ae.event_type IN ('interview', 'interview_call') THEN a.id
                ELSE NULL
            END) AS interview_calls
        FROM applications a
        LEFT JOIN application_events ae ON ae.application_id = a.id
        WHERE a.user_id = ?
    ");
    $funnelStmt->execute([$userId]);
    $funnel = $funnelStmt->fetch(PDO::FETCH_ASSOC) ?: [];

    $viewsStmt = $db->prepare('SELECT COUNT(*) FROM recruiter_views WHERE user_id = ?');
    $viewsStmt->execute([$userId]);
    $profileViews = (int) $viewsStmt->fetchColumn();

    $keywordsStmt = $db->prepare("
        SELECT searched_keywords, COUNT(*) AS count
        FROM recruiter_views
        WHERE user_id = ? AND searched_keywords IS NOT NULL AND searched_keywords != ''
        GROUP BY searched_keywords
        ORDER BY count DESC
        LIMIT 10
    ");
    $keywordsStmt->execute([$userId]);

    $outdatedStmt = $db->prepare("
        SELECT COUNT(DISTINCT a.id)
        FROM applications a
        JOIN application_events ae ON ae.application_id = a.id
        WHERE a.user_id = ?
            AND a.status = 'skipped'
            AND ae.event_type = 'skipped'
            AND ae.note LIKE 'Skipped: Job too old%'
    ");
    $outdatedStmt->execute([$userId]);

    $weeklyStmt = $db->prepare("
        SELECT DATE(created_at) AS date, COUNT(*) AS count
        FROM applications
        WHERE user_id = ? AND created_at >= DATE_SUB(CURDATE(), INTERVAL 6 DAY)
        GROUP BY DATE(created_at)
        ORDER BY DATE(created_at)
    ");
    $weeklyStmt->execute([$userId]);

    $portalStmt = $db->prepare("
        SELECT j.source AS portal, COUNT(*) AS count
        FROM applications a
        JOIN jobs j ON j.id = a.job_id
        WHERE a.user_id = ?
        GROUP BY j.source
        ORDER BY count DESC
    ");
    $portalStmt->execute([$userId]);

    $statusStmt = $db->prepare("
        SELECT status, COUNT(*) AS count
        FROM applications
        WHERE user_id = ?
        GROUP BY status
        ORDER BY count DESC
    ");
    $statusStmt->execute([$userId]);

    $applicationsStmt = $db->prepare("
        SELECT
            a.id,
            a.status,
            a.applied_at,
            a.created_at,
            a.updated_at,
            j.source AS portal_name,
            j.company_name,
            j.role_title
        FROM applications a
        JOIN jobs j ON j.id = a.job_id
        WHERE a.user_id = ?
        ORDER BY COALESCE(a.applied_at, a.created_at) DESC, a.id DESC
        LIMIT 100
    ");
    $applicationsStmt->execute([$userId]);
    $applications = $applicationsStmt->fetchAll(PDO::FETCH_ASSOC);

    if ($applications !== []) {
        $applicationIds = array_map(static fn (array $application): int => (int) $application['id'], $applications);
        $placeholders = implode(',', array_fill(0, count($applicationIds), '?'));
        $eventsStmt = $db->prepare("
            SELECT id, application_id, event_type, note, created_at
            FROM application_events
            WHERE application_id IN ({$placeholders})
            ORDER BY created_at DESC, id DESC
        ");
        $eventsStmt->execute($applicationIds);

        $eventsByApplication = [];
        foreach ($eventsStmt->fetchAll(PDO::FETCH_ASSOC) as $event) {
            $applicationId = (int) $event['application_id'];
            if (count($eventsByApplication[$applicationId] ?? []) < 5) {
                $event['id'] = (int) $event['id'];
                $eventsByApplication[$applicationId][] = $event;
            }
        }

        foreach ($applications as &$application) {
            $application['id'] = (int) $application['id'];
            $application['events'] = $eventsByApplication[$application['id']] ?? [];
        }
        unset($application);
    }

    $keywords = array_map(
        static fn (array $row): array => [
            'searched_keywords' => $row['searched_keywords'],
            'count' => (int) $row['count'],
        ],
        $keywordsStmt->fetchAll(PDO::FETCH_ASSOC)
    );
    $weeklyActivity = array_map(
        static fn (array $row): array => ['date' => $row['date'], 'count' => (int) $row['count']],
        $weeklyStmt->fetchAll(PDO::FETCH_ASSOC)
    );
    $portalBreakdown = array_map(
        static fn (array $row): array => ['portal' => $row['portal'], 'count' => (int) $row['count']],
        $portalStmt->fetchAll(PDO::FETCH_ASSOC)
    );
    $statusBreakdown = array_map(
        static fn (array $row): array => ['status' => $row['status'], 'count' => (int) $row['count']],
        $statusStmt->fetchAll(PDO::FETCH_ASSOC)
    );

    echo json_encode([
        'success' => true,
        'data' => [
            'funnel' => [
                'total_applied' => (int) ($funnel['total_applied'] ?? 0),
                'profile_viewed' => $profileViews,
                'interview_calls' => (int) ($funnel['interview_calls'] ?? 0),
                'skipped_outdated' => (int) $outdatedStmt->fetchColumn(),
            ],
            'top_keywords' => $keywords,
            'weekly_activity' => $weeklyActivity,
            'portal_breakdown' => $portalBreakdown,
            'status_breakdown' => $statusBreakdown,
            'applications' => $applications,
        ],
    ]);
} catch (Throwable $e) {
    error_log('Analytics dashboard request failed: ' . $e->getMessage());
    http_response_code(500);
    echo json_encode(['success' => false, 'error' => 'Analytics data could not be loaded']);
}
