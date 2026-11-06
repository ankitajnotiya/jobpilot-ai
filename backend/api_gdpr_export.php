<?php
/**
 * JobPilot AI - GDPR Data Export Endpoint
 * Native PHP script for exporting all user data
 * GET /api/gdpr/export
 * Zero-dependency native PHP and PDO only
 */

declare(strict_types=1);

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
        return new PDO($dsn, $username, $password, $options);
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

// Export all user data
function exportUserData(PDO $pdo, int $userId): array {
    $data = [
        'user_id' => $userId,
        'export_timestamp' => date('Y-m-d H:i:s'),
        'tables' => []
    ];
    
    // Users table
    $stmt = $pdo->prepare("SELECT id, name, email, status, created_at, updated_at FROM users WHERE id = ?");
    $stmt->execute([$userId]);
    $data['tables']['users'] = $stmt->fetch();
    
    // User profiles
    $stmt = $pdo->prepare("SELECT * FROM user_profiles WHERE user_id = ?");
    $stmt->execute([$userId]);
    $data['tables']['user_profiles'] = $stmt->fetch();
    
    // User skills
    $stmt = $pdo->prepare("SELECT * FROM user_skills WHERE user_id = ?");
    $stmt->execute([$userId]);
    $data['tables']['user_skills'] = $stmt->fetchAll();
    
    // Answer bank
    $stmt = $pdo->prepare("SELECT * FROM answer_bank WHERE user_id = ?");
    $stmt->execute([$userId]);
    $data['tables']['answer_bank'] = $stmt->fetchAll();
    
    // Job preferences
    $stmt = $pdo->prepare("SELECT * FROM job_preferences WHERE user_id = ?");
    $stmt->execute([$userId]);
    $data['tables']['job_preferences'] = $stmt->fetch();
    
    // Automation rules
    $stmt = $pdo->prepare("SELECT * FROM automation_rules WHERE user_id = ?");
    $stmt->execute([$userId]);
    $data['tables']['automation_rules'] = $stmt->fetch();
    
    // Automation rule terms
    $stmt = $pdo->prepare("
        SELECT art.* 
        FROM automation_rule_terms art
        JOIN automation_rules ar ON art.rule_id = ar.id
        WHERE ar.user_id = ?
    ");
    $stmt->execute([$userId]);
    $data['tables']['automation_rule_terms'] = $stmt->fetchAll();
    
    // Notification preferences
    $stmt = $pdo->prepare("SELECT * FROM notification_preferences WHERE user_id = ?");
    $stmt->execute([$userId]);
    $data['tables']['notification_preferences'] = $stmt->fetch();
    
    // Portal connections
    $stmt = $pdo->prepare("SELECT id, portal_name, status, connected_at, updated_at FROM portal_connections WHERE user_id = ?");
    $stmt->execute([$userId]);
    $data['tables']['portal_connections'] = $stmt->fetchAll();
    
    // Jobs saved by user
    $stmt = $pdo->prepare("
        SELECT j.* 
        FROM jobs j
        JOIN saved_jobs sj ON j.id = sj.job_id
        WHERE sj.user_id = ?
    ");
    $stmt->execute([$userId]);
    $data['tables']['saved_jobs'] = $stmt->fetchAll();
    
    // Applications
    $stmt = $pdo->prepare("
        SELECT a.*, j.company_name, j.role_title, j.location 
        FROM applications a
        JOIN jobs j ON a.job_id = j.id
        WHERE a.user_id = ?
    ");
    $stmt->execute([$userId]);
    $data['tables']['applications'] = $stmt->fetchAll();
    
    // Application answers
    $stmt = $pdo->prepare("
        SELECT aa.* 
        FROM application_answers aa
        JOIN applications a ON aa.application_id = a.id
        WHERE a.user_id = ?
    ");
    $stmt->execute([$userId]);
    $data['tables']['application_answers'] = $stmt->fetchAll();
    
    // Application events
    $stmt = $pdo->prepare("
        SELECT ae.* 
        FROM application_events ae
        JOIN applications a ON ae.application_id = a.id
        WHERE a.user_id = ?
    ");
    $stmt->execute([$userId]);
    $data['tables']['application_events'] = $stmt->fetchAll();
    
    // Resumes
    $stmt = $pdo->prepare("SELECT id, original_filename, created_at FROM resumes WHERE user_id = ?");
    $stmt->execute([$userId]);
    $data['tables']['resumes'] = $stmt->fetchAll();
    
    // Login tokens
    $stmt = $pdo->prepare("SELECT id, email, created_at FROM login WHERE user_id = ?");
    $stmt->execute([$userId]);
    $data['tables']['login'] = $stmt->fetchAll();
    
    // Forgot password tokens
    $stmt = $pdo->prepare("SELECT id, token, expires_at, created_at FROM forgot_password WHERE user_id = ?");
    $stmt->execute([$userId]);
    $data['tables']['forgot_password'] = $stmt->fetchAll();
    
    return $data;
}

// Main execution
try {
    // Only allow GET requests
    if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
        http_response_code(405);
        echo json_encode(['error' => 'Method not allowed']);
        exit;
    }
    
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
    
    // Export user data
    $exportData = exportUserData($pdo, $userId);
    
    echo json_encode([
        'success' => true,
        'data' => $exportData
    ], JSON_PRETTY_PRINT);
    
} catch (Exception $e) {
    http_response_code(500);
    echo json_encode(['error' => 'Internal server error']);
}
