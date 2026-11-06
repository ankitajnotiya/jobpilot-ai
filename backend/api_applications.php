<?php
/**
 * JobPilot AI - Applications API Endpoint
 * GET: Return all saved jobs for the authenticated user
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

// Get all applications for user
function getApplications(PDO $pdo, int $userId, ?string $status = null): array {
    $sql = "
        SELECT 
            a.id as application_id,
            a.status,
            a.match_score,
            a.applied_at,
            a.queued_at,
            a.created_at,
            j.id as job_id,
            j.source,
            j.source_job_id,
            j.company_name,
            j.role_title,
            j.location,
            j.description,
            j.salary_min_lpa,
            j.experience_min_years,
            j.apply_url
        FROM applications a
        JOIN jobs j ON a.job_id = j.id
        WHERE a.user_id = ?
    ";
    
    $params = [$userId];
    
    if ($status !== null) {
        $sql .= " AND a.status = ?";
        $params[] = $status;
    }
    
    $sql .= " ORDER BY a.created_at DESC";
    
    $stmt = $pdo->prepare($sql);
    $stmt->execute($params);
    
    return $stmt->fetchAll();
}

// Get review queue count
function getReviewQueueCount(PDO $pdo, int $userId): array {
    $stmt = $pdo->prepare("
        SELECT 
            COUNT(CASE WHEN status = 'saved' THEN 1 END) as saved,
            COUNT(CASE WHEN status = 'Preparing' THEN 1 END) as preparing,
            COUNT(CASE WHEN status = 'Ready' THEN 1 END) as ready,
            COUNT(CASE WHEN status = 'Approved' THEN 1 END) as approved,
            COUNT(CASE WHEN status = 'Applied' THEN 1 END) as applied
        FROM applications
        WHERE user_id = ?
    ");
    $stmt->execute([$userId]);
    
    return $stmt->fetch();
}

// Get daily quota
function getDailyQuota(PDO $pdo, int $userId): array {
    $dailyLimit = JP_DAILY_LIMIT;
    
    // Try to get user-specific limit from automation_rules
    $stmt = $pdo->prepare("
        SELECT daily_cap 
        FROM automation_rules 
        WHERE user_id = ?
        LIMIT 1
    ");
    $stmt->execute([$userId]);
    $result = $stmt->fetch();
    
    if ($result && $result['daily_cap']) {
        $dailyLimit = (int) $result['daily_cap'];
    }
    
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
    
    return [
        'used' => $used,
        'total' => $dailyLimit,
        'remaining' => max(0, $dailyLimit - $used),
        'percentage' => $dailyLimit > 0 ? round(($used / $dailyLimit) * 100, 1) : 0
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
    
    // Handle GET request
    if ($_SERVER['REQUEST_METHOD'] === 'GET') {
        $status = $_GET['status'] ?? null;
        $applications = getApplications($pdo, $userId, $status);
        $queueCounts = getReviewQueueCount($pdo, $userId);
        $dailyQuota = getDailyQuota($pdo, $userId);
        
        echo json_encode([
            'success' => true,
            'data' => [
                'applications' => $applications,
                'queue_counts' => $queueCounts,
                'daily_quota' => $dailyQuota,
                'total' => count($applications)
            ]
        ]);
        exit;
    }
    
    // Handle POST request (forward to sync endpoint)
    if ($_SERVER['REQUEST_METHOD'] === 'POST') {
        // Include and forward to sync endpoint
        $input = json_decode(file_get_contents('php://input'), true);
        
        if (!$input) {
            http_response_code(400);
            echo json_encode(['error' => 'Invalid JSON input']);
            exit;
        }
        
        // Include sync endpoint logic
        require_once 'api_applications_sync.php';
        exit;
    }
    
    http_response_code(405);
    echo json_encode(['error' => 'Method not allowed']);
    
} catch (Exception $e) {
    http_response_code(500);
    echo json_encode(['error' => 'Internal server error', 'details' => $e->getMessage()]);
}
