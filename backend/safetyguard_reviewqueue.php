<?php
/**
 * JobPilot AI - SafetyGuard & ReviewQueue Modules
 * Zero-dependency PHP script using native PDO only
 * 
 * Requirements:
 * - PHP 7.4+ with PDO MySQL extension
 * - MySQL/MariaDB database
 * - audit_logs table (create script included)
 */

require_once __DIR__ . '/config.php';

class SafetyGuard {
    private $pdo;
    private $dailyLimit = JP_DAILY_LIMIT;
    
    public function __construct(PDO $pdo) {
        $this->pdo = $pdo;
    }
    
    /**
     * Check if user has reached daily application limit
     * Returns: ['allowed' => bool, 'count' => int, 'message' => string]
     */
    public function checkDailyLimit(int $userId): array {
        // Count applications created today for this user
        $stmt = $this->pdo->prepare("
            SELECT COUNT(*) as count 
            FROM applications 
            WHERE user_id = ? 
            AND status = 'applied' AND DATE(applied_at) = CURDATE()
        ");
        $stmt->execute([$userId]);
        $result = $stmt->fetch(PDO::FETCH_ASSOC);
        $count = (int) $result['count'];
        
        if ($count >= $this->dailyLimit) {
            // Insert audit log for rate limit hit
            $this->insertAuditLog($userId, 'rate_limit_exceeded', 
                "User reached daily limit of {$this->dailyLimit} applications");
            
            return [
                'allowed' => false,
                'count' => $count,
                'message' => "Daily application limit reached ({$count}/{$this->dailyLimit})"
            ];
        }
        
        return [
            'allowed' => true,
            'count' => $count,
            'message' => "Application allowed ({$count}/{$this->dailyLimit})"
        ];
    }
    
    /**
     * Insert audit log entry
     */
    private function insertAuditLog(int $userId, string $eventType, string $note): bool {
        try {
            $stmt = $this->pdo->prepare("
                INSERT INTO audit_logs (user_id, event_type, note, created_at)
                VALUES (?, ?, ?, NOW())
            ");
            return $stmt->execute([$userId, $eventType, $note]);
        } catch (PDOException $e) {
            // Log error but don't fail the operation
            error_log("Audit log insert failed: " . $e->getMessage());
            return false;
        }
    }
    
    /**
     * HTTP 429 response helper
     */
    public function sendRateLimitResponse(string $message): void {
        http_response_code(429);
        header('Content-Type: application/json');
        echo json_encode([
            'error' => 'rate_limit_exceeded',
            'message' => $message,
            'retry_after' => $this->getSecondsUntilMidnight()
        ]);
        exit;
    }
    
    /**
     * Calculate seconds until midnight for retry-after header
     */
    private function getSecondsUntilMidnight(): int {
        $midnight = strtotime('tomorrow 00:00:00');
        $now = time();
        return max(0, $midnight - $now);
    }
}

class ReviewQueue {
    private $pdo;
    
    // Valid status transitions
    private const STATUS_FLOW = [
        'Preparing' => ['Ready'],
        'Ready' => ['Approved'],
        'Approved' => ['Applied'],
        'Applied' => [] // Terminal state
    ];
    
    private const VALID_STATUSES = ['Preparing', 'Ready', 'Approved', 'Applied'];
    
    public function __construct(PDO $pdo) {
        $this->pdo = $pdo;
    }
    
    /**
     * Update application status with workflow validation
     * Returns: ['success' => bool, 'message' => string, 'data' => array|null]
     */
    public function updateApplicationStatus(int $applicationId, string $newStatus): array {
        // Validate status
        if (!in_array($newStatus, self::VALID_STATUSES)) {
            return [
                'success' => false,
                'message' => "Invalid status: {$newStatus}. Valid statuses: " . implode(', ', self::VALID_STATUSES),
                'data' => null
            ];
        }
        
        // Get current status
        $stmt = $this->pdo->prepare("SELECT status, user_id FROM applications WHERE id = ?");
        $stmt->execute([$applicationId]);
        $application = $stmt->fetch(PDO::FETCH_ASSOC);
        
        if (!$application) {
            return [
                'success' => false,
                'message' => "Application not found",
                'data' => null
            ];
        }
        
        $currentStatus = $application['status'];
        
        // If status is already the target, return success
        if ($currentStatus === $newStatus) {
            return [
                'success' => true,
                'message' => "Status already set to {$newStatus}",
                'data' => ['id' => $applicationId, 'status' => $newStatus]
            ];
        }
        
        // Validate transition
        if (!$this->isValidTransition($currentStatus, $newStatus)) {
            return [
                'success' => false,
                'message' => "Invalid status transition from {$currentStatus} to {$newStatus}",
                'data' => null
            ];
        }
        
        // Update status
        try {
            $this->pdo->beginTransaction();
            
            $updateStmt = $this->pdo->prepare("
                UPDATE applications 
                SET status = ?, updated_at = NOW() 
                WHERE id = ?
            ");
            $updateStmt->execute([$newStatus, $applicationId]);
            
            // Insert event log
            $eventStmt = $this->pdo->prepare("
                INSERT INTO application_events (application_id, event_type, note, created_at)
                VALUES (?, 'status_change', ?, NOW())
            ");
            $eventStmt->execute([$applicationId, "Status changed from {$currentStatus} to {$newStatus}"]);
            
            $this->pdo->commit();
            
            return [
                'success' => true,
                'message' => "Status updated successfully",
                'data' => [
                    'id' => $applicationId,
                    'old_status' => $currentStatus,
                    'new_status' => $newStatus
                ]
            ];
            
        } catch (PDOException $e) {
            $this->pdo->rollBack();
            return [
                'success' => false,
                'message' => "Database error: " . $e->getMessage(),
                'data' => null
            ];
        }
    }
    
    /**
     * Check if status transition is valid
     */
    private function isValidTransition(string $from, string $to): bool {
        // Allow initial status set if current status is not in flow
        if (!isset(self::STATUS_FLOW[$from])) {
            return true;
        }
        
        return in_array($to, self::STATUS_FLOW[$from]);
    }
    
    /**
     * Get applications by status (for queue viewing)
     */
    public function getApplicationsByStatus(string $status, int $userId = null): array {
        if (!in_array($status, self::VALID_STATUSES)) {
            return [];
        }
        
        $sql = "
            SELECT a.id, a.user_id, a.status, a.match_score, a.created_at,
                   j.company_name, j.role_title, j.location
            FROM applications a
            JOIN jobs j ON a.job_id = j.id
            WHERE a.status = ?
        ";
        $params = [$status];
        
        if ($userId !== null) {
            $sql .= " AND a.user_id = ?";
            $params[] = $userId;
        }
        
        $sql .= " ORDER BY a.created_at ASC";
        
        $stmt = $this->pdo->prepare($sql);
        $stmt->execute($params);
        
        return $stmt->fetchAll(PDO::FETCH_ASSOC);
    }
}

/**
 * Database connection helper
 */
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
        die("Database connection failed: " . $e->getMessage());
    }
}

/**
 * Create audit_logs table if it doesn't exist
 */
function ensureAuditLogsTable(PDO $pdo): void {
    $sql = "
        CREATE TABLE IF NOT EXISTS audit_logs (
            id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
            user_id BIGINT UNSIGNED NOT NULL,
            event_type VARCHAR(64) NOT NULL,
            note TEXT NULL,
            ip_address VARCHAR(45) NULL,
            user_agent VARCHAR(255) NULL,
            created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            KEY idx_audit_logs_user (user_id),
            KEY idx_audit_logs_event_type (event_type),
            KEY idx_audit_logs_created_at (created_at),
            CONSTRAINT fk_audit_logs_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    ";
    $pdo->exec($sql);
}

// ============================================
// USAGE EXAMPLES
// ============================================

// Initialize database connection
$pdo = getDatabaseConnection();

// Ensure audit_logs table exists
ensureAuditLogsTable($pdo);

// Initialize modules
$safetyGuard = new SafetyGuard($pdo);
$reviewQueue = new ReviewQueue($pdo);

// Example 1: SafetyGuard - Check before application
/*
$userId = 1;
$check = $safetyGuard->checkDailyLimit($userId);

if (!$check['allowed']) {
    $safetyGuard->sendRateLimitResponse($check['message']);
}

// Proceed with application creation
echo "Application allowed: " . $check['message'] . "\n";
*/

// Example 2: ReviewQueue - Update application status
/*
$applicationId = 1;
$newStatus = 'Ready';

$result = $reviewQueue->updateApplicationStatus($applicationId, $newStatus);

header('Content-Type: application/json');
echo json_encode($result);
*/

// Example 3: Get applications by status
/*
$userId = 1;
$applications = $reviewQueue->getApplicationsByStatus('Preparing', $userId);
echo json_encode($applications);
*/
