<?php

declare(strict_types=1);

use Phinx\Migration\AbstractMigration;

final class AddAuthTokensAndUserScoping extends AbstractMigration
{
    public function up(): void
    {
        // Create auth_tokens table
        $this->execute(<<<'SQL'
CREATE TABLE auth_tokens (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    user_id BIGINT UNSIGNED NOT NULL,
    token_hash VARCHAR(64) NOT NULL UNIQUE,
    expires_at DATETIME NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    last_used_at DATETIME NULL,
    KEY idx_auth_tokens_user (user_id),
    KEY idx_auth_tokens_expires (expires_at),
        CONSTRAINT fk_auth_tokens_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
SQL);

        // Add status column to users table
        $this->execute(<<<'SQL'
ALTER TABLE users ADD COLUMN status ENUM('active', 'suspended', 'deleted') NOT NULL DEFAULT 'active' AFTER email_verified_at
SQL);

        // Add user_id to jobs table (nullable first)
        $this->execute(<<<'SQL'
ALTER TABLE jobs ADD COLUMN user_id BIGINT UNSIGNED NULL AFTER id
SQL);

        // Backfill user_id to the first user
        $this->execute(<<<'SQL'
UPDATE jobs SET user_id = (SELECT id FROM users ORDER BY id LIMIT 1) WHERE user_id IS NULL
SQL);

        // Make user_id NOT NULL after backfill
        $this->execute(<<<'SQL'
ALTER TABLE jobs MODIFY COLUMN user_id BIGINT UNSIGNED NOT NULL
SQL);

        // Add index on user_id
        $this->execute(<<<'SQL'
ALTER TABLE jobs ADD KEY idx_jobs_user (user_id)
SQL);

        // Add foreign key constraint
        $this->execute(<<<'SQL'
ALTER TABLE jobs ADD CONSTRAINT fk_jobs_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
SQL);

        // Create rate_limits table
        $this->execute(<<<'SQL'
CREATE TABLE rate_limits (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    identifier VARCHAR(255) NOT NULL,
    action VARCHAR(100) NOT NULL,
    attempts SMALLINT UNSIGNED NOT NULL DEFAULT 1,
    window_start DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_rate_limits_identifier_action (identifier, action),
    KEY idx_rate_limits_window (window_start)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
SQL);

        // Create audit_events table
        $this->execute(<<<'SQL'
CREATE TABLE audit_events (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    user_id BIGINT UNSIGNED NULL,
    event_type VARCHAR(100) NOT NULL,
    ip_address VARCHAR(45) NULL,
    user_agent VARCHAR(500) NULL,
    context JSON NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    KEY idx_audit_events_user (user_id),
    KEY idx_audit_events_type (event_type),
    KEY idx_audit_events_created (created_at),
        CONSTRAINT fk_audit_events_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
SQL);
    }

    public function down(): void
    {
        $this->execute('DROP TABLE IF EXISTS audit_events');
        $this->execute('DROP TABLE IF EXISTS rate_limits');
        $this->execute('ALTER TABLE jobs DROP FOREIGN KEY fk_jobs_user');
        $this->execute('ALTER TABLE jobs DROP KEY idx_jobs_user');
        $this->execute('ALTER TABLE jobs DROP COLUMN user_id');
        $this->execute('ALTER TABLE users DROP COLUMN status');
        $this->execute('DROP TABLE IF EXISTS auth_tokens');
    }
}
