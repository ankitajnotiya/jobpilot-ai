<?php

declare(strict_types=1);

namespace App;

use PDO;

final class DatabaseConnection
{
    public static function create(): PDO
    {
        $host = self::env('DB_HOST', '127.0.0.1');
        $port = self::env('DB_PORT', '3306');
        $name = self::env('DB_NAME', 'jobpilot');
        $charset = self::env('DB_CHARSET', 'utf8mb4');
        $dsn = "mysql:host={$host};port={$port};dbname={$name};charset={$charset}";

        return new PDO($dsn, self::env('DB_USER', 'root'), self::env('DB_PASS', ''), [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES => false,
        ]);
    }

    private static function env(string $key, string $default): string
    {
        $value = getenv($key);
        return $value === false ? (string) ($_ENV[$key] ?? $default) : $value;
    }
}