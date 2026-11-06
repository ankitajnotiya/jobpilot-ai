# SafetyGuard & ReviewQueue Modules

Zero-dependency PHP modules for JobPilot AI using native PDO only.

## Requirements

- PHP 7.4+ with PDO MySQL extension
- MySQL/MariaDB database
- No Composer or external libraries required

## Installation

1. **Create the audit_logs table** (if not already present):
   ```bash
   mysql -u root -p jobpilot < audit_logs_table.sql
   ```

2. **Configure environment variables** in your `.env` file:
   ```
   DB_HOST=127.0.0.1
   DB_PORT=3306
   DB_NAME=jobpilot
   DB_USER=root
   DB_PASS=
   DB_CHARSET=utf8mb4
   ```

## Modules

### SafetyGuard

Enforces daily application limits (15 applications per user per day).

**Features:**
- Counts applications created today for a specific user
- Returns HTTP 429 with retry-after header when limit reached
- Automatically inserts audit log entry on rate limit hit

**Usage:**
```php
require_once 'safetyguard_reviewqueue.php';

$pdo = getDatabaseConnection();
$safetyGuard = new SafetyGuard($pdo);

$userId = 1;
$check = $safetyGuard->checkDailyLimit($userId);

if (!$check['allowed']) {
    $safetyGuard->sendRateLimitResponse($check['message']);
}

// Proceed with application creation
```

**Response format:**
```php
[
    'allowed' => true/false,
    'count' => 12,
    'message' => 'Application allowed (12/15)'
]
```

### ReviewQueue

Manages application status workflow: `Preparing → Ready → Approved → Applied`

**Features:**
- Validates status transitions according to workflow
- Automatically logs status changes to `application_events` table
- Query applications by status for queue viewing

**Usage:**
```php
require_once 'safetyguard_reviewqueue.php';

$pdo = getDatabaseConnection();
$reviewQueue = new ReviewQueue($pdo);

// Update application status
$applicationId = 1;
$newStatus = 'Ready';
$result = $reviewQueue->updateApplicationStatus($applicationId, $newStatus);

// Get applications by status
$applications = $reviewQueue->getApplicationsByStatus('Preparing', $userId);
```

**Valid Statuses:**
- `Preparing` → `Ready`
- `Ready` → `Approved`
- `Approved` → `Applied`
- `Applied` (terminal state)

**Response format:**
```php
[
    'success' => true,
    'message' => 'Status updated successfully',
    'data' => [
        'id' => 1,
        'old_status' => 'Preparing',
        'new_status' => 'Ready'
    ]
]
```

## Testing

Run the built-in test script:
```bash
php example_usage.php --test
```

## API Integration Examples

See `example_usage.php` for complete API endpoint examples:

- **POST /api/applications** - Submit application with SafetyGuard check
- **PUT /api/applications/{id}/status** - Update status via ReviewQueue
- **GET /api/applications?status=Preparing** - Query by status

## Database Schema

### audit_logs table
```sql
CREATE TABLE audit_logs (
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
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
```

## Files

- `safetyguard_reviewqueue.php` - Main module code
- `audit_logs_table.sql` - SQL to create audit_logs table
- `example_usage.php` - API integration examples and test script
- `SAFETYGUARD_README.md` - This documentation

## Security Notes

- Uses prepared statements to prevent SQL injection
- Transaction support for atomic status updates
- Error logging for audit log failures (non-blocking)
- Foreign key constraints ensure data integrity
