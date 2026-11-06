<?php

declare(strict_types=1);

namespace App\Services;

final class PiiMasker
{
    public static function maskEmail(string $value): string
    {
        $parts = explode('@', strtolower(trim($value)), 2);
        if (count($parts) !== 2) {
            return '***';
        }

        $local = $parts[0];
        $domain = $parts[1];
        return (strlen($local) <= 2 ? substr($local, 0, 1) : substr($local, 0, 2)) . '***@' . $domain;
    }

    public static function maskPhone(string $value): string
    {
        $digits = preg_replace('/\D+/', '', $value) ?? '';
        if (strlen($digits) < 4) {
            return '***';
        }

        return '***' . substr($digits, -4);
    }
}
