<?php
/**
 * JobPilot AI - Applications History API Endpoint
 * GET: Return application history with search, filters, and pagination
 * GET /export-csv: Export application history as CSV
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

// Get applications with filters
function getApplicationsHistory(PDO $pdo, int $userId, array $filters): array {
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
            j.apply_url,
            (
                SELECT ae.note
                FROM application_events ae
                WHERE ae.application_id = a.id
                    AND ae.event_type = 'skipped'
                    AND ae.note LIKE 'Skipped: Job too old%'
                ORDER BY ae.created_at DESC
                LIMIT 1
            ) AS skip_reason
        FROM applications a
        JOIN jobs j ON a.job_id = j.id
        WHERE a.user_id = ?
    ";

    $params = [$userId];

    // Search filter
    if (!empty($filters['search'])) {
        $sql .= " AND (j.company_name LIKE ? OR j.role_title LIKE ? OR j.location LIKE ?)";
        $searchTerm = '%' . $filters['search'] . '%';
        $params[] = $searchTerm;
        $params[] = $searchTerm;
        $params[] = $searchTerm;
    }

    // Portal filter
    if (!empty($filters['portal'])) {
        $sql .= " AND j.source = ?";
        $params[] = $filters['portal'];
    }

    // Status filter
    if (!empty($filters['status'])) {
        $sql .= " AND a.status = ?";
        $params[] = $filters['status'];
    }

    // Date range filter
    if (!empty($filters['date_from'])) {
        $sql .= " AND DATE(a.created_at) >= ?";
        $params[] = $filters['date_from'];
    }

    if (!empty($filters['date_to'])) {
        $sql .= " AND DATE(a.created_at) <= ?";
        $params[] = $filters['date_to'];
    }

    // Pagination
    $page = max(1, (int) ($filters['page'] ?? 1));
    $perPage = max(1, min(100, (int) ($filters['per_page'] ?? 20)));
    $offset = ($page - 1) * $perPage;

    // Get total count
    $countSql = 'SELECT COUNT(*) as total FROM (' . $sql . ') AS filtered_applications';

    $countStmt = $pdo->prepare($countSql);
    $countStmt->execute($params);
    $total = (int) $countStmt->fetch()['total'];

    // Get paginated data
    $sql .= " ORDER BY a.created_at DESC LIMIT ? OFFSET ?";
    $params[] = $perPage;
    $params[] = $offset;

    $stmt = $pdo->prepare($sql);
    $stmt->execute($params);
    $data = $stmt->fetchAll();

    return [
        'data' => $data,
        'pagination' => [
            'page' => $page,
            'per_page' => $perPage,
            'total' => $total,
            'total_pages' => ceil($total / $perPage)
        ]
    ];
}

// Get queue status (pending, failed, skipped with reasons)
function getQueueStatus(PDO $pdo, int $userId): array {
    $stmt = $pdo->prepare("
        SELECT
            a.id as application_id,
            a.status,
            a.created_at,
            j.company_name,
            j.role_title,
            j.source,
            ae.event_type,
            ae.note as fail_reason
        FROM applications a
        JOIN jobs j ON a.job_id = j.id
        LEFT JOIN application_events ae ON a.id = ae.application_id
            AND ae.event_type IN ('failed', 'skipped', 'error')
        WHERE a.user_id = ?
        AND a.status IN ('saved', 'pending', 'failed', 'skipped')
        ORDER BY a.created_at DESC
    ");
    $stmt->execute([$userId]);
    $results = $stmt->fetchAll();

    $pending = [];
    $failed = [];
    $skipped = [];

    foreach ($results as $row) {
        $item = [
            'application_id' => $row['application_id'],
            'company_name' => $row['company_name'],
            'role_title' => $row['role_title'],
            'source' => $row['source'],
            'created_at' => $row['created_at'],
            'fail_reason' => $row['fail_reason'] ?? 'No reason provided'
        ];

        if ($row['status'] === 'saved' || $row['status'] === 'pending') {
            $pending[] = $item;
        } elseif ($row['status'] === 'failed') {
            $failed[] = $item;
        } elseif ($row['status'] === 'skipped') {
            $skipped[] = $item;
        }
    }

    return [
        'pending' => $pending,
        'failed' => $failed,
        'skipped' => $skipped
    ];
}

// Get daily quota
function getDailyQuota(PDO $pdo, int $userId): array {
    $dailyLimit = JP_DAILY_LIMIT;

    // Count applications created today
    $stmt = $pdo->prepare("
        SELECT COUNT(*) as count
        FROM applications
        WHERE user_id = ?
        AND status = 'applied'
        AND DATE(applied_at) = CURDATE()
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

// Export to CSV
function exportToCSV(PDO $pdo, int $userId, array $filters): void {
    $sql = "
        SELECT
            j.company_name,
            j.role_title,
            j.source,
            a.status,
            a.applied_at,
            a.created_at,
            j.apply_url
        FROM applications a
        JOIN jobs j ON a.job_id = j.id
        WHERE a.user_id = ?
    ";

    $params = [$userId];

    // Apply same filters
    if (!empty($filters['search'])) {
        $sql .= " AND (j.company_name LIKE ? OR j.role_title LIKE ? OR j.location LIKE ?)";
        $searchTerm = '%' . $filters['search'] . '%';
        $params[] = $searchTerm;
        $params[] = $searchTerm;
        $params[] = $searchTerm;
    }

    if (!empty($filters['portal'])) {
        $sql .= " AND j.source = ?";
        $params[] = $filters['portal'];
    }

    if (!empty($filters['status'])) {
        $sql .= " AND a.status = ?";
        $params[] = $filters['status'];
    }

    if (!empty($filters['date_from'])) {
        $sql .= " AND DATE(a.created_at) >= ?";
        $params[] = $filters['date_from'];
    }

    if (!empty($filters['date_to'])) {
        $sql .= " AND DATE(a.created_at) <= ?";
        $params[] = $filters['date_to'];
    }

    $sql .= " ORDER BY a.created_at DESC";

    $stmt = $pdo->prepare($sql);
    $stmt->execute($params);
    $data = $stmt->fetchAll();

    // Set CSV headers
    header('Content-Type: text/csv');
    header('Content-Disposition: attachment; filename="applications_history_' . date('Y-m-d') . '.csv"');
    header('Cache-Control: no-cache, must-revalidate');
    header('Expires: Sat, 26 Jul 1997 05:00:00 GMT');

    $output = fopen('php://output', 'w');

    // Write CSV header
    fputcsv($output, ['Company Name', 'Role/Profile', 'Portal', 'Status', 'Applied Date', 'Created Date', 'Job URL']);

    // Write CSV data
    foreach ($data as $row) {
        fputcsv($output, [
            $row['company_name'],
            $row['role_title'],
            $row['source'],
            $row['status'],
            $row['applied_at'] ?? 'N/A',
            $row['created_at'],
            $row['apply_url'] ?? 'N/A'
        ]);
    }

    fclose($output);
    exit;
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
        // Check if export-csv
        if (isset($_GET['export']) && $_GET['export'] === 'csv') {
            $filters = [
                'search' => $_GET['search'] ?? '',
                'portal' => $_GET['portal'] ?? '',
                'status' => $_GET['status'] ?? '',
                'date_from' => $_GET['date_from'] ?? '',
                'date_to' => $_GET['date_to'] ?? ''
            ];
            exportToCSV($pdo, $userId, $filters);
        }

        // Get filters from query params
        $filters = [
            'search' => $_GET['search'] ?? '',
            'portal' => $_GET['portal'] ?? '',
            'status' => $_GET['status'] ?? '',
            'date_from' => $_GET['date_from'] ?? '',
            'date_to' => $_GET['date_to'] ?? '',
            'page' => $_GET['page'] ?? 1,
            'per_page' => $_GET['per_page'] ?? 20
        ];

        $history = getApplicationsHistory($pdo, $userId, $filters);
        $queueStatus = getQueueStatus($pdo, $userId);
        $dailyQuota = getDailyQuota($pdo, $userId);

        echo json_encode([
            'success' => true,
            'data' => [
                'history' => $history,
                'queue_status' => $queueStatus,
                'daily_quota' => $dailyQuota
            ]
        ]);
        exit;
    }

    http_response_code(405);
    echo json_encode(['error' => 'Method not allowed']);

} catch (Exception $e) {
    http_response_code(500);
    echo json_encode(['error' => 'Internal server error', 'details' => $e->getMessage()]);
}
