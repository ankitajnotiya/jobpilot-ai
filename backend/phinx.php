<?php

declare(strict_types=1);

require __DIR__ . '/vendor/autoload.php';

$env = static function (string $key, string $default): string {
    $value = getenv($key);
    return $value === false ? (string) ($_ENV[$key] ?? $default) : $value;
};

$database = [
    'adapter' => 'mysql',
    'host' => $env('DB_HOST', '127.0.0.1'),
    'name' => $env('DB_NAME', 'jobpilot'),
    'user' => $env('DB_USER', 'root'),
    'pass' => $env('DB_PASS', ''),
    'port' => (int) $env('DB_PORT', '3306'),
    'charset' => $env('DB_CHARSET', 'utf8mb4'),
];

return [
    'paths' => [
        'migrations' => __DIR__ . '/database/migrations',
        'seeds' => __DIR__ . '/database/seeds',
    ],
    'environments' => [
        'default_migration_table' => 'phinxlog',
        'default_environment' => 'development',
        'development' => $database,
        'testing' => $database,
        'production' => $database,
    ],
];