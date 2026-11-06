<?php

declare(strict_types=1);

namespace App\Integrations\JobDiscovery;

use RuntimeException;

final class NativeHttpClient
{
    private const MAX_RESPONSE_BYTES = 2097152;

    public function getJson(string $url, string $allowedHost): array
    {
        $parts = parse_url($url);
        if (
            !is_array($parts)
            || ($parts['scheme'] ?? '') !== 'https'
            || strtolower((string) ($parts['host'] ?? '')) !== $allowedHost
        ) {
            throw new RuntimeException('Invalid job-feed URL');
        }

        if (!function_exists('curl_init')) {
            throw new RuntimeException('PHP cURL extension is unavailable');
        }

        $curl = curl_init($url);
        if ($curl === false) {
            throw new RuntimeException('Could not initialize job-feed request');
        }

        $body = '';
        curl_setopt_array($curl, [
            CURLOPT_CONNECTTIMEOUT => 4,
            CURLOPT_TIMEOUT => 12,
            CURLOPT_FOLLOWLOCATION => false,
            CURLOPT_SSL_VERIFYPEER => true,
            CURLOPT_SSL_VERIFYHOST => 2,
            CURLOPT_HTTPHEADER => ['Accept: application/json'],
            CURLOPT_USERAGENT => 'JobPilotAI/1.0 job-discovery',
            CURLOPT_WRITEFUNCTION => static function ($handle, string $chunk) use (&$body): int {
                if (strlen($body) + strlen($chunk) > self::MAX_RESPONSE_BYTES) {
                    return 0;
                }

                $body .= $chunk;
                return strlen($chunk);
            },
        ]);

        $result = curl_exec($curl);
        $status = (int) curl_getinfo($curl, CURLINFO_HTTP_CODE);
        curl_close($curl);

        if ($result === false || $status < 200 || $status >= 300) {
            throw new RuntimeException('Job-feed request failed');
        }

        try {
            $payload = json_decode($body, true, 64, JSON_THROW_ON_ERROR);
        } catch (\JsonException) {
            throw new RuntimeException('Job-feed response was not valid JSON');
        }

        if (!is_array($payload)) {
            throw new RuntimeException('Job-feed response had an unexpected shape');
        }

        return $payload;
    }
}