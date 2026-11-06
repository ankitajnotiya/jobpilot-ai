<?php

declare(strict_types=1);

namespace App\Controllers;

use App\ApiController;
use App\DatabaseConnection;
use PDO;
use PDOException;

final class DashboardController extends ApiController
{
    private ?PDO $db;

    public function __construct()
    {
        try {
            $this->db = DatabaseConnection::create();
        } catch (PDOException) {
            $this->db = null;
        }
    }

    /**
     * GET /api/dashboard/stats - Real DB aggregations for logged-in user
     */
    public function stats(): void
    {
        $userId = $this->currentUserId();

        if ($userId === 0) {
            http_response_code(401);
            echo json_encode(['error' => 'Unauthorized']);
            return;
        }

        if ($this->db === null) {
            $this->json(['error' => 'Database unavailable'], 503);
            return;
        }

        try {
            $stmt = $this->db->prepare(
                "SELECT
                    (SELECT COUNT(*) FROM applications WHERE user_id = :applied_user_id AND status = 'applied' AND applied_at >= DATE_SUB(NOW(), INTERVAL 7 DAY)) AS applied_7d,
                    (SELECT COUNT(*) FROM applications WHERE user_id = :today_user_id AND status = 'applied' AND applied_at >= CURDATE() AND applied_at < DATE_ADD(CURDATE(), INTERVAL 1 DAY)) AS applied_today,
                    (SELECT COUNT(*) FROM applications WHERE user_id = :shortlisted_user_id AND status = 'shortlisted') AS shortlisted,
                    (SELECT COUNT(*) FROM applications WHERE user_id = :interview_user_id AND status = 'interview') AS interviews,
                    (SELECT COUNT(*) FROM applications WHERE user_id = :waiting_user_id AND status = 'waiting_approval') AS waiting_approval"
            );
            $stmt->execute([
                'applied_user_id' => $userId,
                'today_user_id' => $userId,
                'shortlisted_user_id' => $userId,
                'interview_user_id' => $userId,
                'waiting_user_id' => $userId,
            ]);
            $counts = $stmt->fetch();

            $this->json([
                'applied_7d' => (int) $counts['applied_7d'],
                'applied_today' => (int) $counts['applied_today'],
                'daily_limit' => JP_DAILY_LIMIT,
                'shortlisted' => (int) $counts['shortlisted'],
                'interviews' => (int) $counts['interviews'],
                'waiting_approval' => (int) $counts['waiting_approval'],
                'top_matches' => $this->topMatchesForUser($userId),
                'daily_applications' => $this->getDailyApplications($userId),
                'follow_up_suggestions' => $this->getFollowUpSuggestions($userId),
            ]);
        } catch (PDOException $e) {
            http_response_code(500);
            echo json_encode(['error' => 'Database error']);
        }
    }

    /**
     * GET /api/dashboard/matches - Top 5 matches for logged-in user
     */
    public function matches(): void
    {
        $userId = $this->currentUserId();

        if ($userId === 0) {
            http_response_code(401);
            echo json_encode(['error' => 'Unauthorized']);
            return;
        }

        if ($this->db === null) {
            $this->json(['error' => 'Database unavailable'], 503);
            return;
        }

        try {
            $this->json($this->topMatchesForUser($userId));
        } catch (PDOException $e) {
            http_response_code(500);
            echo json_encode(['error' => 'Database error']);
        }
    }

    /**
     * GET /api/dashboard/portals - Portal connection status
     */
    public function portals(): void
    {
        $userId = $this->currentUserId();

        if ($userId === 0) {
            http_response_code(401);
            echo json_encode(['error' => 'Unauthorized']);
            return;
        }

        if ($this->db === null) {
            $this->json(['error' => 'Database unavailable'], 503);
            return;
        }

        try {
            $stmt = $this->db->prepare(
                "SELECT portal_name as name, status FROM portal_connections 
                 WHERE user_id = ?"
            );
            $stmt->execute([$userId]);
            $portals = $stmt->fetchAll();

            $this->json($portals);
        } catch (PDOException $e) {
            http_response_code(500);
            echo json_encode(['error' => 'Database error']);
        }
    }

    /**
     * POST /api/dashboard/portals - Save a browser-detected portal session status
     */
    public function updatePortalConnection(): void
    {
        $userId = $this->currentUserId();

        if ($userId === 0) {
            http_response_code(401);
            echo json_encode(['error' => 'Unauthorized']);
            return;
        }

        if ($this->db === null) {
            $this->json(['error' => 'Database unavailable'], 503);
            return;
        }

        $payload = $this->requestBody();
        $portalName = strtolower(trim((string) ($payload['portal_name'] ?? '')));
        $status = $payload['status'] ?? '';

        if (preg_match('/^[a-z0-9-]{1,100}$/', $portalName) !== 1) {
            $this->json(['error' => 'Invalid portal name'], 422);
            return;
        }

        if (!in_array($status, ['connected', 'disconnected', 'reauth_required'], true)) {
            $this->json(['error' => 'Invalid portal status'], 422);
            return;
        }

        try {
            $stmt = $this->db->prepare(
                "INSERT INTO portal_connections (user_id, portal_name, status, connected_at)
                 VALUES (?, ?, ?, IF(? = 'connected', NOW(), NULL))
                 ON DUPLICATE KEY UPDATE
                    status = VALUES(status),
                    connected_at = IF(VALUES(status) = 'connected', COALESCE(connected_at, NOW()), NULL)"
            );
            $stmt->execute([$userId, $portalName, $status, $status]);
            $this->json(['name' => $portalName, 'status' => $status]);
        } catch (PDOException) {
            $this->json(['error' => 'Database error'], 500);
        }
    }

    private function topMatchesForUser(int $userId): array
    {
        try {
            $stmt = $this->db->prepare(
                "SELECT id, role_title AS role, company_name AS company, source, match_score AS `match`
                 FROM jobs
                 WHERE user_id = :user_id AND match_score IS NOT NULL
                 ORDER BY match_score DESC
                 LIMIT 5"
            );
            $stmt->execute(['user_id' => $userId]);
            return $stmt->fetchAll();
        } catch (PDOException $error) {
            if (($error->errorInfo[1] ?? null) === 1054 && str_contains($error->getMessage(), 'match_score')) {
                return [];
            }
            throw $error;
        }
    }

    private function getDailyApplications(int $userId): array
    {
        try {
            $stmt = $this->db->prepare(
                "SELECT
                    DATE(applied_at) as date,
                    COUNT(*) as count
                FROM applications
                WHERE user_id = :user_id
                AND status = 'applied'
                AND applied_at IS NOT NULL
                AND applied_at >= DATE_SUB(CURDATE(), INTERVAL 30 DAY)
                GROUP BY DATE(applied_at)
                ORDER BY date DESC"
            );
            $stmt->execute(['user_id' => $userId]);
            return $stmt->fetchAll();
        } catch (PDOException $error) {
            return [];
        }
    }

    private function getFollowUpSuggestions(int $userId): array
    {
        $stmt = $this->db->prepare(
            "SELECT
                a.id,
                j.role_title AS role,
                j.company_name AS company,
                j.source,
                DATEDIFF(CURDATE(), DATE(a.applied_at)) AS days_since_applied
            FROM applications a
            INNER JOIN jobs j ON j.id = a.job_id
            WHERE a.user_id = :user_id
              AND a.status = 'applied'
              AND a.applied_at IS NOT NULL
              AND a.applied_at <= DATE_SUB(NOW(), INTERVAL 7 DAY)
            ORDER BY a.applied_at ASC
            LIMIT 5"
        );
        $stmt->execute(['user_id' => $userId]);

        return $stmt->fetchAll();
    }
}
