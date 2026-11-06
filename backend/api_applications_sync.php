<?php
/**
 * JobPilot AI - Application Sync Endpoint
 * Accepts scraped job data from Chrome Extension and syncs with database
 * POST /api/applications/sync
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

// Sync job data from extension
function syncJobData(PDO $pdo, int $userId, array $jobData): array {
    try {
        $pdo->beginTransaction();
        
        $platform = $jobData['platform'] ?? 'unknown';
        $sourceJobId = $jobData['source_job_id'] ?? null;
        $company = $jobData['company'] ?? '';
        $role = $jobData['role'] ?? '';
        $location = $jobData['location'] ?? '';
        $description = $jobData['description'] ?? '';
        $salary = $jobData['salary'] ?? '';
        $experience = $jobData['experience'] ?? '';
        $url = $jobData['url'] ?? '';
        
        // Enforce the aggregate daily limit (JP_DAILY_LIMIT, max 80)
        $dailyLimit = JP_DAILY_LIMIT;
        $stmt = $pdo->prepare("
            SELECT COUNT(*) as count 
            FROM applications 
            WHERE user_id = ? 
            AND status = 'applied' AND DATE(applied_at) = CURDATE()
        ");
        $stmt->execute([$userId]);
        $result = $stmt->fetch();
        $todayCount = (int) $result['count'];
        
        if ($todayCount >= $dailyLimit) {
            $pdo->rollBack();
            return [
                'success' => false,
                'message' => "Daily limit reached ({$todayCount}/{$dailyLimit})",
                'status' => 'limit_exceeded'
            ];
        }
        
        // Check if job already exists for this user
        $stmt = $pdo->prepare("
            SELECT j.id 
            FROM jobs j
            JOIN applications a ON j.id = a.job_id
            WHERE a.user_id = ? 
            AND j.source = ? 
            AND j.source_job_id = ?
            LIMIT 1
        ");
        $stmt->execute([$userId, $platform, $sourceJobId]);
        $existingJob = $stmt->fetch();
        
        if ($existingJob) {
            // Job already applied
            $pdo->rollBack();
            return [
                'success' => true,
                'message' => 'Job already synced',
                'job_id' => $existingJob['id'],
                'status' => 'already_exists'
            ];
        }
        
        // Check if job exists in jobs table (from any user)
        $stmt = $pdo->prepare("
            SELECT id 
            FROM jobs 
            WHERE source = ? 
            AND source_job_id = ?
            LIMIT 1
        ");
        $stmt->execute([$platform, $sourceJobId]);
        $jobRecord = $stmt->fetch();
        
        if (!$jobRecord) {
            // Create new job record
            $stmt = $pdo->prepare("
                INSERT INTO jobs (user_id, source, source_job_id, company_name, role_title, location, description, salary_min_lpa, experience_min_years, apply_url)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ");
            $stmt->execute([
                $userId,
                $platform,
                $sourceJobId,
                $company,
                $role,
                $location,
                $description,
                parseSalary($salary),
                parseExperience($experience),
                $url
            ]);
            $jobId = $pdo->lastInsertId();
        } else {
            $jobId = $jobRecord['id'];
        }
        
        // Create application record
        $stmt = $pdo->prepare("
            INSERT INTO applications (user_id, job_id, status, queued_at)
            VALUES (?, ?, 'saved', NOW())
        ");
        $stmt->execute([$userId, $jobId]);
        $applicationId = $pdo->lastInsertId();
        
        // Log application event
        $stmt = $pdo->prepare("
            INSERT INTO application_events (application_id, event_type, note, created_at)
            VALUES (?, 'synced_from_extension', ?, NOW())
        ");
        $stmt->execute([$applicationId, "Synced from {$platform} via extension"]);
        
        $pdo->commit();
        
        return [
            'success' => true,
            'message' => 'Job synced successfully',
            'job_id' => $jobId,
            'application_id' => $applicationId,
            'status' => 'saved'
        ];
        
    } catch (Exception $e) {
        $pdo->rollBack();
        throw $e;
    }
}

// Parse salary string to numeric value
function parseSalary(?string $salary): ?float {
    if (!$salary) return null;
    
    // Extract numeric values (e.g., "5-10 LPA" -> 7.5)
    preg_match_all('/(\d+(?:\.\d+)?)/', $salary, $matches);
    if (empty($matches[1])) return null;
    
    $values = array_map('floatval', $matches[1]);
    return count($values) > 1 ? array_sum($values) / count($values) : $values[0];
}

// Parse experience string to numeric value
function parseExperience(?string $experience): ?float {
    if (!$experience) return null;
    
    // Extract numeric values (e.g., "2-3 years" -> 2.5)
    preg_match_all('/(\d+(?:\.\d+)?)/', $experience, $matches);
    if (empty($matches[1])) return null;
    
    $values = array_map('floatval', $matches[1]);
    return count($values) > 1 ? array_sum($values) / count($values) : $values[0];
}

// Main execution
try {
    // Only allow POST requests
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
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
    
    // Get POST data
    $input = json_decode(file_get_contents('php://input'), true);
    
    if (!$input) {
        http_response_code(400);
        echo json_encode(['error' => 'Invalid JSON input']);
        exit;
    }
    
    // Validate required fields
    if (empty($input['platform'])) {
        http_response_code(400);
        echo json_encode(['error' => 'Platform is required']);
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
    
    // Sync job data
    $result = syncJobData($pdo, $userId, $input);
    
    echo json_encode([
        'success' => true,
        'message' => $result['message'],
        'data' => $result
    ]);
    
} catch (Exception $e) {
    http_response_code(500);
    echo json_encode(['error' => 'Internal server error', 'details' => $e->getMessage()]);
}
