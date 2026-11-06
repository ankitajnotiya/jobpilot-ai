<?php

declare(strict_types=1);

require __DIR__ . '/vendor/autoload.php';

$command = $_SERVER['argv'][1] ?? 'help';

switch ($command) {
    case 'health':
        echo "ok\n";
        exit(0);
    case 'jobs':
        echo "No queued background jobs.\n";
        exit(0);
    case 'help':
    default:
        echo "Available commands: health, jobs, help\n";
        exit(0);
}
