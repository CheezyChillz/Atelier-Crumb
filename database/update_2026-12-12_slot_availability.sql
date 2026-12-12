-- Run this ONCE on an existing Atelier Crumb database.

CREATE TABLE IF NOT EXISTS pickup_slot_settings (
    start_time  TIME NOT NULL,
    availability ENUM('Available','Not available') NOT NULL DEFAULT 'Available',
    updated_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (start_time)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
