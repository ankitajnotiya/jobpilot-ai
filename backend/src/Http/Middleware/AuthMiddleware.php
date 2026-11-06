<?php

declare(strict_types=1);

namespace App\Http\Middleware;

use App\DatabaseConnection;
use PDO;
use PDOException;

final class AuthMiddleware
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
     * Validate Bearer token and return user_id
     * Returns 0 if invalid or expired
     */
    public function requireUserId(): int
    {
        $authorization = $_SERVER['HTTP_AUTHORIZATION'] ?? '';
        if (preg_match('/Bearer\s+(.+)/', $authorization, $matches) !== 1) {
            return 0;
        }

        $token = trim($matches[1]);
        if ($token === '') {
            return 0;
        }

        if ($this->db === null) {
            return 0;
        }

        try {
            $tokenHash = hash('sha256', $token);
            $now = date('Y-m-d H:i:s');

            $stmt = $this->db->prepare(
                "SELECT user_id FROM auth_tokens 
                 WHERE token_hash = ? AND expires_at > ?"
            );
            $stmt->execute([$tokenHash, $now]);
            $result = $stmt->fetch();

            if ($result === false) {
                return 0;
            }

            return (int) $result['user_id'];
        } catch (PDOException) {
            return 0;
        }
    }

    /**
     * Check if token is valid without rejecting
     */
    public function isAuthenticated(): bool
    {
        return $this->requireUserId() !== 0;
    }
}
