<?php

declare(strict_types=1);

use Phinx\Migration\AbstractMigration;

final class CreateUserPreferences extends AbstractMigration
{
    public function up(): void
    {
        $this->execute(<<<'SQL'
CREATE TABLE job_preferences (
    user_id BIGINT UNSIGNED NOT NULL PRIMARY KEY,
    target_role VARCHAR(190) NULL,
    work_mode ENUM('remote', 'hybrid', 'onsite', 'any') NOT NULL DEFAULT 'any',
    experience_min_years DECIMAL(4,1) NULL,
    experience_max_years DECIMAL(4,1) NULL,
    minimum_salary_lpa DECIMAL(10,2) NULL,
    minimum_match_score TINYINT UNSIGNED NOT NULL DEFAULT 0,
    preferred_locations JSON NULL,
    preferred_sources JSON NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_job_preferences_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
SQL);

        $this->execute(<<<'SQL'
CREATE TABLE automation_rules (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    user_id BIGINT UNSIGNED NOT NULL UNIQUE,
    automation_level ENUM('discover', 'assist', 'auto_ats') NOT NULL DEFAULT 'assist',
    daily_cap SMALLINT UNSIGNED NOT NULL DEFAULT 25,
    minimum_salary_lpa DECIMAL(10,2) NULL,
    minimum_match_score TINYINT UNSIGNED NOT NULL DEFAULT 80,
    delay_min_seconds SMALLINT UNSIGNED NOT NULL DEFAULT 45,
    delay_max_seconds SMALLINT UNSIGNED NOT NULL DEFAULT 120,
    stop_on_captcha TINYINT(1) NOT NULL DEFAULT 1,
    run_start_time TIME NULL,
    run_end_time TIME NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_automation_rules_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
SQL);

        $this->execute(<<<'SQL'
CREATE TABLE automation_rule_terms (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    rule_id BIGINT UNSIGNED NOT NULL,
    term_type ENUM('title', 'location', 'excluded_company', 'excluded_keyword') NOT NULL,
    term_value VARCHAR(190) NOT NULL,
    UNIQUE KEY uq_automation_rule_term (rule_id, term_type, term_value),
    CONSTRAINT fk_automation_rule_terms_rule FOREIGN KEY (rule_id) REFERENCES automation_rules (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
SQL);

        $this->execute(<<<'SQL'
CREATE TABLE portal_connections (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    user_id BIGINT UNSIGNED NOT NULL,
    portal_name VARCHAR(100) NOT NULL,
    status ENUM('connected', 'reauth_required', 'disconnected') NOT NULL DEFAULT 'disconnected',
    credential_ciphertext TEXT NULL,
    metadata JSON NULL,
    connected_at DATETIME NULL,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uq_portal_connections_user_portal (user_id, portal_name),
    CONSTRAINT fk_portal_connections_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
SQL);

        $this->execute(<<<'SQL'
CREATE TABLE notification_preferences (
    user_id BIGINT UNSIGNED NOT NULL PRIMARY KEY,
    email_job_updates TINYINT(1) NOT NULL DEFAULT 1,
    interview_alerts TINYINT(1) NOT NULL DEFAULT 1,
    weekly_summary TINYINT(1) NOT NULL DEFAULT 0,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_notification_preferences_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
SQL);
    }

    public function down(): void
    {
        $this->execute('DROP TABLE IF EXISTS notification_preferences');
        $this->execute('DROP TABLE IF EXISTS portal_connections');
        $this->execute('DROP TABLE IF EXISTS automation_rule_terms');
        $this->execute('DROP TABLE IF EXISTS automation_rules');
        $this->execute('DROP TABLE IF EXISTS job_preferences');
    }
}