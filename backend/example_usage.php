<?php
/**
 * Example API usage for SafetyGuard & ReviewQueue modules
 * 
 * This demonstrates how to integrate the modules into your existing API endpoints
 */

require_once 'safetyguard_reviewqueue.php';

// Set up error reporting for development
error_reporting(E_ALL);
ini_set('display_errors', 1);

// Get database connection
$pdo = getDatabaseConnection();

// Ensure audit_logs table exists
ensureAuditLogsTable($pdo);

// Initialize modules
$safetyGuard = new SafetyGuard($pdo);
$reviewQueue = new ReviewQueue($pdo);

// Set JSON response header
header('Content-Type: application/json');

// ============================================
// API ROUTE EXAMPLES
// ============================================

// Example 1: Submit Application with SafetyGuard
// POST /api/applications
if ($_SERVER['REQUEST_METHOD'] === 'POST' && $_SERVER['REQUEST_URI'] === '/api/applications') {
    // Assume you get user_id from authentication
    $userId = 1; // Replace with actual auth logic
    
    // Check daily limit
    $check = $safetyGuard->checkDailyLimit($userId);
    
    if (!$check['allowed']) {
        $safetyGuard->sendRateLimitResponse($check['message']);
    }
    
    // Proceed with application creation
    // ... your existing application creation logic here ...
    
    echo json_encode([
        'success' => true,
        'message' => 'Application created successfully',
        'limit_check' => $check
    ]);
    exit;
}

// Example 2: Update Application Status via ReviewQueue
// PUT /api/applications/{id}/status
if ($_SERVER['REQUEST_METHOD'] === 'PUT' && preg_match('#^/api/applications/(\d+)/status$#', $_SERVER['REQUEST_URI'], $matches)) {
    $applicationId = (int) $matches[1];
    
    // Get new status from request body
    $input = json_decode(file_get_contents('php://input'), true);
    $newStatus = $input['status'] ?? null;
    
    if (!$newStatus) {
        http_response_code(400);
        echo json_encode(['error' => 'status is required']);
        exit;
    }
    
    $result = $reviewQueue->updateApplicationStatus($applicationId, $newStatus);
    
    if (!$result['success']) {
        http_response_code(400);
    }
    
    echo json_encode($result);
    exit;
}

// Example 3: Get Applications by Status
// GET /api/applications?status=Preparing&user_id=1
if ($_SERVER['REQUEST_METHOD'] === 'GET' && $_SERVER['REQUEST_URI'] === '/api/applications') {
    $status = $_GET['status'] ?? 'Preparing';
    $userId = isset($_GET['user_id']) ? (int) $_GET['user_id'] : null;
    
    $applications = $reviewQueue->getApplicationsByStatus($status, $userId);
    
    echo json_encode([
        'success' => true,
        'data' => $applications
    ]);
    exit;
}

// Example 4: Standalone CLI test script
// Run from command line: php example_usage.php --test
if (php_sapi_name() === 'cli' && isset($argv[1]) && $argv[1] === '--test') {
    echo "=== SafetyGuard & ReviewQueue Test ===\n\n";
    
    // Test SafetyGuard
    echo "1. Testing SafetyGuard for user ID 1:\n";
    $check = $safetyGuard->checkDailyLimit(1);
    echo "   - Allowed: " . ($check['allowed'] ? 'Yes' : 'No') . "\n";
    echo "   - Count: {$check['count']}/15\n";
    echo "   - Message: {$check['message']}\n\n";
    
    // Test ReviewQueue status update
    echo "2. Testing ReviewQueue status update:\n";
    // Find a valid application ID
    $stmt = $pdo->query("SELECT id, status FROM applications LIMIT 1");
    $app = $stmt->fetch(PDO::FETCH_ASSOC);
    
    if ($app) {
        echo "   - Application ID: {$app['id']}\n";
        echo "   - Current status: {$app['status']}\n";
        
        // Try to move to next status
        $nextStatus = 'Ready';
        $result = $reviewQueue->updateApplicationStatus($app['id'], $nextStatus);
        echo "   - Update to '{$nextStatus}': " . ($result['success'] ? 'Success' : 'Failed') . "\n";
        echo "   - Message: {$result['message']}\n";
    } else {
        echo "   - No applications found in database\n";
    }
    
    echo "\n3. Testing get applications by status:\n";
    $applications = $reviewQueue->getApplicationsByStatus('Preparing');
    echo "   - Found " . count($applications) . " applications in 'Preparing' status\n";
    
    exit;
}

// If no route matched
http_response_code(404);
echo json_encode(['error' => 'Endpoint not found']);
