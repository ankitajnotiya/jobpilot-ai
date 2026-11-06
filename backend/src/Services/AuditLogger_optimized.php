<?php

declare(strict_types=1);

namespace App\Services;

use PDO;
use PDOException;

/**
 * Optimized AuditLogger - accepts existing DB connection instead of creating new one
 */
final class AuditLoggerOptimized
{
    private ?PDO $db;

    public function __construct(?PDO $db = null)
    {
        $this->db = $db;
    }

    public function log(string $event, array $context = []): array
    {
        $logEntry = [
            'event' => $event,
            'timestamp' => date(DATE_ATOM),
            'context' => $context,
        ];

        if ($this->db !== null) {
            try {
                $stmt = $this->db->prepare(
                    'INSERT INTO audit_events (user_id, event_type, ip_address, user_agent, context) VALUES (?, ?, ?, ?, ?)'
                );
                $stmt->execute([
                    $context['user_id'] ?? null,
                    $event,
                    $context['ip_address'] ?? $_SERVER['REMOTE_ADDR'] ?? null,
                    $_SERVER['HTTP_USER_AGENT'] ?? null,
                    json_encode($context),
                ]);
            } catch (PDOException) {
                error_log('Audit log failed: ' . json_encode($logEntry));
            }
        }

        return $logEntry;
    }
}
