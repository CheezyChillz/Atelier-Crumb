
ALTER TABLE orders
    MODIFY slot_id INT UNSIGNED NULL,
    ADD COLUMN order_type ENUM('Dine-in','Take-out') NOT NULL DEFAULT 'Take-out'
        AFTER slot_id;
