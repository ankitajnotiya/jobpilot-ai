<?php

declare(strict_types=1);

namespace App;

use App\Http\Middleware\AuthMiddleware;

abstract class ApiController
{
    protected function json(array $payload, int $status = 200): void
    {
        http_response_code($status);
        echo json_encode($payload, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES);
    }

    protected function requestBody(): array
    {
        $raw = file_get_contents('php://input');

        if ($raw === false || trim($raw) === '') {
            return [];
        }

        $data = json_decode($raw, true);

        return is_array($data) ? $data : [];
    }

    protected function currentUserId(): int
    {
        return (new AuthMiddleware())->requireUserId();
    }
}
