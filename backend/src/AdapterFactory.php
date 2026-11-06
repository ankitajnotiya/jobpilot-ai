<?php

declare(strict_types=1);

namespace App;

use App\Integrations\JobDiscovery\AdzunaProvider;
use App\Integrations\JobDiscovery\AshbyProvider;
use App\Integrations\JobDiscovery\GreenhouseProvider;
use App\Integrations\JobDiscovery\JobProvider;
use App\Integrations\JobDiscovery\LeverProvider;
use App\Integrations\JobDiscovery\NativeHttpClient;

final class AdapterFactory
{
    /** @return list<JobProvider> */
    public static function providers(): array
    {
        $http = new NativeHttpClient();

        return [
            new GreenhouseProvider($http),
            new LeverProvider($http),
            new AshbyProvider($http),
            new AdzunaProvider($http),
        ];
    }

    public static function listSupported(): array
    {
        return array_map(static fn (JobProvider $provider): string => $provider->key(), self::providers());
    }

    public static function create(string $source): ?JobProvider
    {
        $normalized = strtolower(trim($source));

        foreach (self::providers() as $provider) {
            if ($provider->key() === $normalized) {
                return $provider;
            }
        }

        return null;
    }
}
