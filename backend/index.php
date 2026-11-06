<?php
/**
 * Simple router for PHP development server
 * Routes requests to public/index.php for proper routing
 */

$uri = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);

// Serve api_*.php files directly from backend root
if (preg_match('#^/api_[a-z_]+\.php$#', $uri) && is_file(__DIR__ . $uri)) {
    require __DIR__ . $uri;
    exit;
}

// Route everything else to public/index.php
$_SERVER['SCRIPT_NAME'] = '/public/index.php';
require __DIR__ . '/public/index.php';
