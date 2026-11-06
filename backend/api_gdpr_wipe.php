<?php
/**
 * JobPilot AI - GDPR Data Wipe Endpoint
 * Native PHP script for complete user data deletion
 * DELETE /api/gdpr/wipe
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

// Delete all user data in transaction
function wipeUserData(PDO $pdo, int $userId): array {
    $deletedTables = [];
    
    try {
        $pdo->beginTransaction();
        
        // Delete in order respecting foreign keys (dependencies first)
        
        // Application answers (depends on applications)
        $stmt = $pdo->prepare("
            DELETE aa FROM application_answers aa
            JOIN applications a ON aa.application_id = a.id
            WHERE a.user_id = ?
        ");
        $stmt->execute([$userId]);
        $deletedTables['application_answers'] = $stmt->rowCount();
        
        // Application events (depends on applications)
        $stmt = $pdo->prepare("
            DELETE ae FROM application_events ae
            JOIN applications a ON ae.application_id = a.id
            WHERE a.user_id = ?
        ");
        $stmt->execute([$userId]);
        $deletedTables['application_events'] = $stmt->rowCount();
        
        // Applications
        $stmt = $pdo->prepare("DELETE FROM applications WHERE user_id = ?");
        $stmt->execute([$userId]);
        $deletedTables['applications'] = $stmt->rowCount();
        
        // Saved jobs
        $stmt = $pdo->prepare("DELETE FROM saved_jobs WHERE user_id = ?");
        $stmt->execute([$userId]);
        $deletedTables['saved_jobs'] = $stmt->rowCount();
        
        // User skills
        $stmt = $pdo->prepare("DELETE FROM user_skills WHERE user_id = ?");
        $stmt->execute([$userId]);
        $deletedTables['user_skills'] = $stmt->rowCount();
        
        // Answer bank
        $stmt = $pdo->prepare("DELETE FROM answer_bank WHERE user_id = ?");
        $stmt->execute([$userId]);
        $deletedTables['answer_bank'] = $stmt->rowCount();
        
        // Automation rule terms (depends on automation_rules)
        $stmt = $pdo->prepare("
            DELETE art FROM automation_rule_terms art
            JOIN automation_rules ar ON art.rule_id = ar.id
            WHERE ar.user_id = ?
        ");
        $stmt->execute([$userId]);
        $deletedTables['automation_rule_terms'] = $stmt->rowCount();
        
        // Automation rules
        $stmt = $pdo->prepare("DELETE FROM automation_rules WHERE user_id = ?");
        $stmt->execute([$userId]);
        $deletedTables['automation_rules'] = $stmt->rowCount();
        
        // Job preferences
        $stmt = $pdo->prepare("DELETE FROM job_preferences WHERE user_id = ?");
        $stmt->execute([$userId]);
        $deletedTables['job_preferences'] = $stmt->rowCount();
        
        // Notification preferences
        $stmt = $pdo->prepare("DELETE FROM notification_preferences WHERE user_id = ?");
        $stmt->execute([$userId]);
        $deletedTables['notification_preferences'] = $stmt->rowCount();
        
        // Portal connections
        $stmt = $pdo->prepare("DELETE FROM portal_connections WHERE user_id = ?");
        $stmt->execute([$userId]);
        $deletedTables['portal_connections'] = $stmt->rowCount();
        
        // User profiles
        $stmt = $pdo->prepare("DELETE FROM user_profiles WHERE user_id = ?");
        $stmt->execute([$userId]);
        $deletedTables['user_profiles'] = $stmt->rowCount();
        
        // Resumes
        $stmt = $pdo->prepare("DELETE FROM resumes WHERE user_id = ?");
        $stmt->execute([$userId]);
        $deletedTables['resumes'] = $stmt->rowCount();
        
        // Login tokens
        $stmt = $pdo->prepare("DELETE FROM login WHERE user_id = ?");
        $stmt->execute([$userId]);
        $deletedTables['login'] = $stmt->rowCount();
        
        // Forgot password tokens
        $stmt = $pdo->prepare("DELETE FROM forgot_password WHERE user_id = ?");
        $stmt->execute([$userId]);
        $deletedTables['forgot_password'] = $stmt->rowCount();
        
        // Auth tokens
        $stmt = $pdo->prepare("DELETE FROM auth_tokens WHERE user_id = ?");
        $stmt->execute([$userId]);
        $deletedTables['auth_tokens'] = $stmt->rowCount();
        
        // Finally, delete the user
        $stmt = $pdo->prepare("DELETE FROM users WHERE id = ?");
        $stmt->execute([$userId]);
        $deletedTables['users'] = $stmt->rowCount();
        
        $pdo->commit();
        
        return [
            'success' => true,
            'deleted_tables' => $deletedTables,
            'total_records' => array_sum($deletedTables)
        ];
        
    } catch (Exception $e) {
        $pdo->rollBack();
        throw $e;
    }
}

// Main execution
try {
    // Only allow DELETE requests
    if ($_SERVER['REQUEST_METHOD'] !== 'DELETE') {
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
    
    // Wipe user data
    $result = wipeUserData($pdo, $userId);
    
    echo json_encode([
        'success' => true,
        'message' => 'User data successfully deleted',
        'data' => $result
    ]);
    
} catch (Exception $e) {
    http_response_code(500);
    echo json_encode(['error' => 'Internal server error']);
}
