<?php

declare(strict_types=1);

namespace App;

final class WebhookEngine
{
    public function handle(array $payload): array
    {
        if (($payload['event'] ?? '') === '') {
            return ['status' => 'rejected', 'reason' => 'Missing event name'];
        }

        return [
            'status' => 'accepted',
            'event' => $payload['event'],
            'received_at' => date(DATE_ATOM),
        ];
    }
}
