<?php

declare(strict_types=1);

namespace App\Integrations\JobDiscovery;

interface JobProvider
{
    public function key(): string;

    public function sourceName(): string;

    public function requiresBoard(): bool;

    public function fetch(string $board, string $query): array;
}