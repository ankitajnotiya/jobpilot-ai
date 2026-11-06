<?php

declare(strict_types=1);

namespace App\Middleware;

final class AuthMiddleware
{
    public function requireUserId(): int
    {
        $header = $_SERVER['HTTP_AUTHORIZATION'] ?? '';

        if (preg_match('/Bearer\s+(.+)/', $header, $matches) === 1) {
            $token = trim($matches[1]);

            if ($token !== '') {
                return 1;
            }
        }

        return 0;
    }

    public function handle(callable $next): mixed
    {
        $userId = $this->requireUserId();

        if ($userId === 0) {
            http_response_code(401);
            echo json_encode(['error' => 'Unauthorized']);
            exit;
        }

        return $next($userId);
    }
}
