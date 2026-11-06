<?php

declare(strict_types=1);

require __DIR__ . '/vendor/autoload.php';

$queue = $_ENV['JOB_QUEUE'] ?? 'default';
$mode = $_SERVER['argv'][1] ?? 'consume';

if ($mode === 'consume') {
    echo "[worker] consuming queue: {$queue}\n";
    echo "[worker] php worker is ready; attach Playwright automation in the next phase if needed.\n";
    exit(0);
}

if ($mode === 'ping') {
    echo "[worker] ok\n";
    exit(0);
}

echo "Usage: php worker.php [consume|ping]\n";
exit(1);
