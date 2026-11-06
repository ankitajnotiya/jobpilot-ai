<?php
/**
 * JobPilot AI - Analytics Endpoint
 * Lightweight PHP script for daily quota usage check
 * Zero-dependency native PHP and PDO only
 */

declare(strict_types=1);

require_once __DIR__ . '/config.php';

header('Content-Type: application/json');

// Database configuration
function getDatabaseConnection(): PDO {
    $host = getenv('DB_HOST') ?: '127.0.0.1';
    $port = getenv('DB_PORT') ?: '3306';
    $dbname = getenv('DB_NAME') ?: 'jobpilot';
    $username = getenv('DB_USER') ?: 'root';
    $password = getenv('DB_PASS') ?: '';
    $charset = getenv('DB_CHARSET') ?: 'utf8mb4';
    
    $dsn = "mysql:host={$host};port={$port};dbname={$dbname};charset={$charset}";
    
    $options = [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES => false,
    ];
    
    try {
        $pdo = new PDO($dsn, $username, $password, $options);
        $pdo->exec("SET time_zone = '" . JP_DB_TIMEZONE . "'");
        return $pdo;
    } catch (PDOException $e) {
        http_response_code(500);
        echo json_encode(['error' => 'Database connection failed']);
        exit;
    }
}

// Extract user ID from Bearer token
function getUserIdFromToken(PDO $pdo, string $token): ?int {
    $tokenHash = hash('sha256', $token);
    
    $stmt = $pdo->prepare("
        SELECT user_id 
        FROM auth_tokens 
        WHERE token_hash = ? 
        AND expires_at > NOW()
        LIMIT 1
    ");
    $stmt->execute([$tokenHash]);
    $result = $stmt->fetch();
    
    return $result ? (int) $result['user_id'] : null;
}

// Get daily quota usage
function getDailyQuota(PDO $pdo, int $userId): array {
    $dailyLimit = JP_DAILY_LIMIT;
    
    // Count applications created today
    $stmt = $pdo->prepare("
        SELECT COUNT(*) as count 
        FROM applications 
        WHERE user_id = ? 
        AND status = 'applied' AND DATE(applied_at) = CURDATE()
    ");
    $stmt->execute([$userId]);
    $result = $stmt->fetch();
    $used = (int) $result['count'];

    $portalStmt = $pdo->prepare("
        SELECT j.source AS portal_name, COUNT(*) AS count
        FROM applications a
        JOIN jobs j ON j.id = a.job_id
        WHERE a.user_id = ? AND a.status = 'applied'
          AND DATE(a.applied_at) = CURDATE()
        GROUP BY j.source
    ");
    $portalStmt->execute([$userId]);
    $portalUsed = [];
    foreach ($portalStmt->fetchAll() as $row) {
        $portalUsed[(string) $row['portal_name']] = (int) $row['count'];
    }
    
    return [
        'used' => $used,
        'total' => $dailyLimit,
        'remaining' => max(0, $dailyLimit - $used),
        'percentage' => $dailyLimit > 0 ? round(($used / $dailyLimit) * 100, 1) : 0,
        'portal_used' => $portalUsed,
        'portal_total' => JP_PORTAL_DAILY_LIMIT
    ];
}

// Main execution
try {
    // Get Authorization header
    $authHeader = $_SERVER['HTTP_AUTHORIZATION'] ?? '';
    
    if (!preg_match('/Bearer\s+(.+)/', $authHeader, $matches)) {
        http_response_code(401);
        echo json_encode(['error' => 'Missing or invalid authorization header']);
        exit;
    }
    
    $token = trim($matches[1]);
    
    if (empty($token)) {
        http_response_code(401);
        echo json_encode(['error' => 'Token is required']);
        exit;
    }
    
    // Connect to database
    $pdo = getDatabaseConnection();
    
    // Get user ID from token
    $userId = getUserIdFromToken($pdo, $token);
    
    if ($userId === null) {
        http_response_code(401);
        echo json_encode(['error' => 'Invalid or expired token']);
        exit;
    }
    
    // Get daily quota
    $quota = getDailyQuota($pdo, $userId);
    
    echo json_encode([
        'success' => true,
        'data' => $quota
    ]);
    
} catch (Exception $e) {
    http_response_code(500);
    echo json_encode(['error' => 'Internal server error']);
}
