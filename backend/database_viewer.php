<?php
/**
 * JobPilot AI - Database Viewer
 * Simple standalone file to view database data without authentication
 * For development and debugging purposes only
 */

declare(strict_types=1);

require_once __DIR__ . '/config.php';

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
        die('<div style="color: red; padding: 20px;">Database connection failed: ' . htmlspecialchars($e->getMessage()) . '</div>');
    }
}

// Get all applications with job details
function getApplications(PDO $pdo): array {
    $stmt = $pdo->prepare("
        SELECT
            a.id as application_id,
            a.user_id,
            a.status,
            a.match_score,
            a.applied_at,
            a.queued_at,
            a.created_at,
            a.updated_at,
            j.id as job_id,
            j.source,
            j.source_job_id,
            j.company_name,
            j.role_title,
            j.location,
            j.description,
            j.salary_min_lpa,
            j.salary_max_lpa,
            j.experience_min_years,
            j.experience_max_years,
            j.apply_url,
            j.posted_at
        FROM applications a
        JOIN jobs j ON a.job_id = j.id
        ORDER BY a.created_at DESC
        LIMIT 100
    ");
    $stmt->execute();
    return $stmt->fetchAll();
}

// Get all users
function getUsers(PDO $pdo): array {
    $stmt = $pdo->query("SELECT id, name, email, status, created_at FROM users ORDER BY id");
    return $stmt->fetchAll();
}

// Get queue status summary
function getQueueSummary(PDO $pdo): array {
    $stmt = $pdo->query("
        SELECT
            COUNT(CASE WHEN status = 'saved' THEN 1 END) as saved,
            COUNT(CASE WHEN status = 'pending' THEN 1 END) as pending,
            COUNT(CASE WHEN status = 'applied' THEN 1 END) as applied,
            COUNT(CASE WHEN status = 'failed' THEN 1 END) as failed,
            COUNT(CASE WHEN status = 'skipped' THEN 1 END) as skipped
        FROM applications
    ");
    return $stmt->fetch();
}

// Get daily applications count
function getDailyApplications(PDO $pdo): array {
    $stmt = $pdo->query("
        SELECT
            DATE(applied_at) as date,
            COUNT(*) as count
        FROM applications
        WHERE applied_at IS NOT NULL
        GROUP BY DATE(applied_at)
        ORDER BY date DESC
        LIMIT 7
    ");
    return $stmt->fetchAll();
}

$pdo = getDatabaseConnection();
$applications = getApplications($pdo);
$users = getUsers($pdo);
$queueSummary = getQueueSummary($pdo);
$dailyApplications = getDailyApplications($pdo);
?>
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>JobPilot AI - Database Viewer</title>
    <style>
        * {
            margin: 0;
            padding: 0;
            box-sizing: border-box;
        }
        body {
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Oxygen, Ubuntu, Cantarell, sans-serif;
            background: #f5f5f5;
            padding: 20px;
        }
        .container {
            max-width: 1400px;
            margin: 0 auto;
        }
        h1 {
            color: #172238;
            margin-bottom: 20px;
        }
        .summary-cards {
            display: grid;
            grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
            gap: 15px;
            margin-bottom: 30px;
        }
        .card {
            background: white;
            padding: 20px;
            border-radius: 8px;
            box-shadow: 0 1px 3px rgba(0,0,0,0.1);
        }
        .card h3 {
            color: #718096;
            font-size: 14px;
            margin-bottom: 10px;
        }
        .card .number {
            font-size: 32px;
            font-weight: bold;
            color: #172238;
        }
        .section {
            background: white;
            padding: 20px;
            border-radius: 8px;
            box-shadow: 0 1px 3px rgba(0,0,0,0.1);
            margin-bottom: 20px;
        }
        .section h2 {
            color: #172238;
            margin-bottom: 15px;
            font-size: 18px;
        }
        table {
            width: 100%;
            border-collapse: collapse;
            font-size: 13px;
        }
        th, td {
            padding: 10px;
            text-align: left;
            border-bottom: 1px solid #e5e7eb;
        }
        th {
            background: #f8fafc;
            font-weight: 600;
            color: #4b5563;
            position: sticky;
            top: 0;
        }
        tr:hover {
            background: #f9fafb;
        }
        .status-badge {
            display: inline-block;
            padding: 4px 8px;
            border-radius: 12px;
            font-size: 11px;
            font-weight: 600;
        }
        .status-applied { background: #d1fae5; color: #065f46; }
        .status-saved { background: #dbeafe; color: #1e40af; }
        .status-pending { background: #fef3c7; color: #92400e; }
        .status-failed { background: #fee2e2; color: #991b1b; }
        .status-skipped { background: #f3f4f6; color: #4b5563; }
        .table-container {
            overflow-x: auto;
            max-height: 500px;
        }
        .refresh-btn {
            background: #4f46e5;
            color: white;
            border: none;
            padding: 10px 20px;
            border-radius: 6px;
            cursor: pointer;
            font-size: 14px;
            margin-bottom: 20px;
        }
        .refresh-btn:hover {
            background: #4338ca;
        }
        .warning {
            background: #fef3c7;
            border: 1px solid #f59e0b;
            color: #92400e;
            padding: 15px;
            border-radius: 8px;
            margin-bottom: 20px;
        }
    </style>
</head>
<body>
    <div class="container">
        <h1>🗄️ JobPilot AI - Database Viewer</h1>

        <div class="warning">
            ⚠️ <strong>Warning:</strong> This is a development tool. Do not use in production. It bypasses authentication.
        </div>

        <button class="refresh-btn" onclick="location.reload()">🔄 Refresh Data</button>

        <!-- Summary Cards -->
        <div class="summary-cards">
            <div class="card">
                <h3>Total Applications</h3>
                <div class="number"><?php echo count($applications); ?></div>
            </div>
            <div class="card">
                <h3>Saved</h3>
                <div class="number"><?php echo $queueSummary['saved'] ?? 0; ?></div>
            </div>
            <div class="card">
                <h3>Pending</h3>
                <div class="number"><?php echo $queueSummary['pending'] ?? 0; ?></div>
            </div>
            <div class="card">
                <h3>Applied</h3>
                <div class="number"><?php echo $queueSummary['applied'] ?? 0; ?></div>
            </div>
            <div class="card">
                <h3>Failed</h3>
                <div class="number"><?php echo $queueSummary['failed'] ?? 0; ?></div>
            </div>
            <div class="card">
                <h3>Skipped</h3>
                <div class="number"><?php echo $queueSummary['skipped'] ?? 0; ?></div>
            </div>
        </div>

        <!-- Applications Table -->
        <div class="section">
            <h2>📋 Applications (Last 100)</h2>
            <div class="table-container">
                <table>
                    <thead>
                        <tr>
                            <th>ID</th>
                            <th>User ID</th>
                            <th>Company</th>
                            <th>Role</th>
                            <th>Portal</th>
                            <th>Status</th>
                            <th>Match Score</th>
                            <th>Applied At</th>
                            <th>Created At</th>
                            <th>Job URL</th>
                        </tr>
                    </thead>
                    <tbody>
                        <?php foreach ($applications as $app): ?>
                        <tr>
                            <td><?php echo htmlspecialchars((string)$app['application_id']); ?></td>
                            <td><?php echo htmlspecialchars((string)$app['user_id']); ?></td>
                            <td><?php echo htmlspecialchars($app['company_name']); ?></td>
                            <td><?php echo htmlspecialchars($app['role_title']); ?></td>
                            <td><?php echo htmlspecialchars($app['source']); ?></td>
                            <td>
                                <span class="status-badge status-<?php echo strtolower($app['status']); ?>">
                                    <?php echo htmlspecialchars(ucfirst($app['status'])); ?>
                                </span>
                            </td>
                            <td><?php echo $app['match_score'] ? htmlspecialchars((string)$app['match_score']) : '-'; ?></td>
                            <td><?php echo $app['applied_at'] ? htmlspecialchars($app['applied_at']) : '-'; ?></td>
                            <td><?php echo htmlspecialchars($app['created_at']); ?></td>
                            <td>
                                <?php if ($app['apply_url']): ?>
                                <a href="<?php echo htmlspecialchars($app['apply_url']); ?>" target="_blank" style="color: #4f46e5;">View</a>
                                <?php else: ?>
                                -
                                <?php endif; ?>
                            </td>
                        </tr>
                        <?php endforeach; ?>
                    </tbody>
                </table>
            </div>
        </div>

        <!-- Users Table -->
        <div class="section">
            <h2>👥 Users</h2>
            <div class="table-container">
                <table>
                    <thead>
                        <tr>
                            <th>ID</th>
                            <th>Name</th>
                            <th>Email</th>
                            <th>Status</th>
                            <th>Created At</th>
                        </tr>
                    </thead>
                    <tbody>
                        <?php foreach ($users as $user): ?>
                        <tr>
                            <td><?php echo htmlspecialchars((string)$user['id']); ?></td>
                            <td><?php echo htmlspecialchars($user['name']); ?></td>
                            <td><?php echo htmlspecialchars($user['email']); ?></td>
                            <td>
                                <span class="status-badge" style="background: <?php echo $user['status'] === 'active' ? '#d1fae5' : '#fee2e2'; ?>; color: <?php echo $user['status'] === 'active' ? '#065f46' : '#991b1b'; ?>;">
                                    <?php echo htmlspecialchars(ucfirst($user['status'])); ?>
                                </span>
                            </td>
                            <td><?php echo htmlspecialchars($user['created_at']); ?></td>
                        </tr>
                        <?php endforeach; ?>
                    </tbody>
                </table>
            </div>
        </div>

        <!-- Daily Applications -->
        <div class="section">
            <h2>📊 Daily Applications (Last 7 Days)</h2>
            <div class="table-container">
                <table>
                    <thead>
                        <tr>
                            <th>Date</th>
                            <th>Applications</th>
                        </tr>
                    </thead>
                    <tbody>
                        <?php foreach ($dailyApplications as $daily): ?>
                        <tr>
                            <td><?php echo htmlspecialchars($daily['date']); ?></td>
                            <td><?php echo htmlspecialchars((string)$daily['count']); ?></td>
                        </tr>
                        <?php endforeach; ?>
                    </tbody>
                </table>
            </div>
        </div>
    </div>
</body>
</html>
