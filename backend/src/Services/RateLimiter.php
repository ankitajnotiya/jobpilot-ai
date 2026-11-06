<?php

declare(strict_types=1);

namespace App\Services;

use App\DatabaseConnection;
use PDO;
use PDOException;

final class RateLimiter
{
    private PDO $db;

    public function __construct()
    {
        $this->db = DatabaseConnection::create();
    }

    /**
     * Check if an action is allowed based on rate limit
     *
     * @param string $identifier Unique identifier (e.g., IP:email)
     * @param string $action Action name (e.g., 'login')
     * @param int $maxAttempts Maximum attempts allowed
     * @param int $windowSeconds Time window in seconds
     * @return array ['allowed' => bool, 'remaining' => int, 'reset_at' => string|null]
     */
    public function attempt(string $identifier, string $action, int $maxAttempts, int $windowSeconds): array
    {
        $now = date('Y-m-d H:i:s');
        $windowStart = date('Y-m-d H:i:s', time() - $windowSeconds);

        try {
            // Clean up old entries
            $stmt = $this->db->prepare(
                "DELETE FROM rate_limits WHERE window_start < ?"
            );
            $stmt->execute([$windowStart]);

            // Get current attempts
            $stmt = $this->db->prepare(
                "SELECT attempts, window_start FROM rate_limits 
                 WHERE identifier = ? AND action = ? AND window_start >= ?"
            );
            $stmt->execute([$identifier, $action, $windowStart]);
            $record = $stmt->fetch();

            if ($record === false) {
                // First attempt in window
                $stmt = $this->db->prepare(
                    "INSERT INTO rate_limits (identifier, action, attempts, window_start) 
                     VALUES (?, ?, 1, ?)"
                );
                $stmt->execute([$identifier, $action, $now]);

                return [
                    'allowed' => true,
                    'remaining' => $maxAttempts - 1,
                    'reset_at' => date('Y-m-d H:i:s', time() + $windowSeconds),
                ];
            }

            $attempts = (int) $record['attempts'];
            $remaining = $maxAttempts - $attempts;

            if ($attempts >= $maxAttempts) {
                $resetAt = date('Y-m-d H:i:s', strtotime($record['window_start']) + $windowSeconds);
                return [
                    'allowed' => false,
                    'remaining' => 0,
                    'reset_at' => $resetAt,
                ];
            }

            // Increment attempts
            $stmt = $this->db->prepare(
                "UPDATE rate_limits SET attempts = attempts + 1 WHERE identifier = ? AND action = ?"
            );
            $stmt->execute([$identifier, $action]);

            return [
                'allowed' => true,
                'remaining' => $remaining - 1,
                'reset_at' => date('Y-m-d H:i:s', strtotime($record['window_start']) + $windowSeconds),
            ];
        } catch (PDOException $e) {
            // If rate limiting fails, allow the request (fail open)
            return [
                'allowed' => true,
                'remaining' => $maxAttempts,
                'reset_at' => null,
            ];
        }
    }

    /**
     * Reset rate limit for an identifier and action
     */
    public function reset(string $identifier, string $action): void
    {
        try {
            $stmt = $this->db->prepare(
                "DELETE FROM rate_limits WHERE identifier = ? AND action = ?"
            );
            $stmt->execute([$identifier, $action]);
        } catch (PDOException) {
            // Ignore errors
        }
    }
}
