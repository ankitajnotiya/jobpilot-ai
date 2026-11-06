<?php

declare(strict_types=1);

namespace App\Services;

use PDO;
use Throwable;

require_once dirname(__DIR__, 2) . '/config.php';

final class SafetyGuard
{
    private const MAX_DAILY_APPLICATIONS = JP_DAILY_LIMIT;

    public function reserveApplication(PDO $db, int $userId, int $jobId): array
    {
        $dailyLimit = self::MAX_DAILY_APPLICATIONS;
        $db->beginTransaction();

        try {
            $userStmt = $db->prepare('SELECT id FROM users WHERE id = ? FOR UPDATE');
            $userStmt->execute([$userId]);
            if ($userStmt->fetchColumn() === false) {
                $db->rollBack();
                return ['status' => 'user_not_found'];
            }

            $jobStmt = $db->prepare('SELECT id FROM jobs WHERE id = ? AND user_id = ?');
            $jobStmt->execute([$jobId, $userId]);
            if ($jobStmt->fetchColumn() === false) {
                $db->rollBack();
                return ['status' => 'job_not_found'];
            }

            $applicationStmt = $db->prepare(
                'SELECT id, status FROM applications WHERE user_id = ? AND job_id = ? FOR UPDATE'
            );
            $applicationStmt->execute([$userId, $jobId]);
            $application = $applicationStmt->fetch(PDO::FETCH_ASSOC);

            if ($application !== false && $application['status'] === 'waiting_approval') {
                $db->commit();
                return ['status' => 'already_queued'];
            }

            if ($application !== false && $application['status'] !== 'saved') {
                $db->commit();
                return ['status' => 'already_exists'];
            }

            $countStmt = $db->prepare(
                'SELECT COUNT(*) FROM applications
                 WHERE user_id = ? AND (
                    (applied_at >= CURRENT_DATE() AND applied_at < CURRENT_DATE() + INTERVAL 1 DAY)
                    OR (status = \'waiting_approval\' AND queued_at >= CURRENT_DATE() AND queued_at < CURRENT_DATE() + INTERVAL 1 DAY)
                 )'
            );
            $countStmt->execute([$userId]);

            if ((int) $countStmt->fetchColumn() >= $dailyLimit) {
                $resetStmt = $db->query(
                    "SELECT GREATEST(1, TIMESTAMPDIFF(SECOND, NOW(), TIMESTAMP(CURRENT_DATE() + INTERVAL 1 DAY))) AS retry_after_seconds,
                            DATE_FORMAT(CURRENT_DATE() + INTERVAL 1 DAY, '%Y-%m-%dT%H:%i:%s') AS reset_at"
                );
                $reset = $resetStmt->fetch(PDO::FETCH_ASSOC);
                $retryAfterSeconds = (int) ($reset['retry_after_seconds'] ?? 1);
                $db->rollBack();

                return [
                    'status' => 'limit_reached',
                    'retry_after_seconds' => $retryAfterSeconds,
                    'retry_after_hours' => round($retryAfterSeconds / 3600, 2),
                    'reset_at' => $reset['reset_at'] ?? null,
                ];
            }

            if ($application === false) {
                $insertStmt = $db->prepare(
                    "INSERT INTO applications (user_id, job_id, status, queued_at) VALUES (?, ?, 'waiting_approval', NOW())"
                );
                $insertStmt->execute([$userId, $jobId]);
            } else {
                $updateStmt = $db->prepare(
                    "UPDATE applications SET status = 'waiting_approval', queued_at = NOW() WHERE id = ? AND user_id = ?"
                );
                $updateStmt->execute([$application['id'], $userId]);
            }

            $db->commit();
            return ['status' => 'reserved'];
        } catch (Throwable $error) {
            if ($db->inTransaction()) {
                $db->rollBack();
            }
            throw $error;
        }
    }
}