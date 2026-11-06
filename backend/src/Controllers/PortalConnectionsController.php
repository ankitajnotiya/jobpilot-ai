<?php

declare(strict_types=1);

namespace App\Controllers;

use App\ApiController;

final class PortalConnectionsController extends ApiController
{
    public function index(): void
    {
        $this->json([
            'connections' => [
                ['name' => 'LinkedIn', 'status' => 'connected', 'credential_ciphertext' => '****'],
                ['name' => 'Naukri', 'status' => 'connected', 'credential_ciphertext' => '****'],
                ['name' => 'Indeed', 'status' => 'reauth_required', 'credential_ciphertext' => '****'],
            ],
        ]);
    }

    public function update(string $portal): void
    {
        $payload = $this->requestBody();
        $this->json([
            'message' => 'Portal connection updated',
            'portal' => $portal,
            'status' => $payload['status'] ?? 'connected',
        ]);
    }
}
