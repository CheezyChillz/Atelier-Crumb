-- Run this ONCE in phpMyAdmin on a database that was imported before 12 Dec 2026
-- (adds the table for "Forgot password" without wiping any data).

-- ---------------------------------------------------------------------
-- PASSWORD_RESET   (USER 1 --- 0..* PASSWORD_RESET)  - FR-02.8
-- Only a SHA-256 hash of the emailed token is stored; links expire after 30 minutes.
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS password_resets (
    reset_id       INT UNSIGNED NOT NULL AUTO_INCREMENT,
    user_id        INT UNSIGNED NOT NULL,
    token_hash     CHAR(64) NOT NULL,
    expires_at     DATETIME NOT NULL,
    used_at        DATETIME NULL,
    created_at     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (reset_id),
    UNIQUE KEY uq_password_resets_token (token_hash),
    KEY idx_password_resets_user (user_id),
    CONSTRAINT fk_password_resets_user
        FOREIGN KEY (user_id) REFERENCES users (user_id)
        ON UPDATE CASCADE ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
