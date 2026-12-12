-- =====================================================================
-- Atelier Crumb Web Application - Database Schema
-- Based on SRS Section 4.4 (ERD, Figure 4.8) and 4.5 (Data Dictionary)
--
-- How to use:
--   InfinityFree : select your if0_xxxxxxxx_... database in phpMyAdmin,
--                  then Import this file.
--   XAMPP (local): create a database (e.g. atelier_crumb) in phpMyAdmin,
--                  select it, then Import this file.
-- No CREATE DATABASE line on purpose: InfinityFree does not allow it.
--
-- Table naming: ORDER is a reserved word in SQL, so the tables are
-- named in plural (users, orders, ...) to avoid errors.
-- =====================================================================

SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;

DROP TABLE IF EXISTS password_resets;
DROP TABLE IF EXISTS email_notifications;
DROP TABLE IF EXISTS payments;
DROP TABLE IF EXISTS order_items;
DROP TABLE IF EXISTS orders;
DROP TABLE IF EXISTS pickup_slot_settings;
DROP TABLE IF EXISTS pickup_slots;
DROP TABLE IF EXISTS menu_items;
DROP TABLE IF EXISTS categories;
DROP TABLE IF EXISTS users;

SET FOREIGN_KEY_CHECKS = 1;

-- ---------------------------------------------------------------------
-- USER  (customers, cafe staff/bakers, administrator/owner)
-- ---------------------------------------------------------------------
CREATE TABLE users (
    user_id        INT UNSIGNED NOT NULL AUTO_INCREMENT,
    full_name      VARCHAR(100) NOT NULL,
    email          VARCHAR(150) NOT NULL,
    phone          VARCHAR(20)  NOT NULL,
    password_hash  VARCHAR(255) NOT NULL,              -- bcrypt via password_hash() (NFR-06)
    role           ENUM('customer','staff','admin') NOT NULL DEFAULT 'customer',
    status         ENUM('active','inactive')        NOT NULL DEFAULT 'active',  -- FR-04.6
    created_at     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (user_id),
    UNIQUE KEY uq_users_email (email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- CATEGORY
-- ---------------------------------------------------------------------
CREATE TABLE categories (
    category_id    INT UNSIGNED NOT NULL AUTO_INCREMENT,
    category_name  VARCHAR(50)  NOT NULL,
    PRIMARY KEY (category_id),
    UNIQUE KEY uq_categories_name (category_name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- MENU_ITEM   (CATEGORY 1 --- 0..* MENU_ITEM)
-- ---------------------------------------------------------------------
CREATE TABLE menu_items (
    item_id        INT UNSIGNED NOT NULL AUTO_INCREMENT,
    category_id    INT UNSIGNED NOT NULL,
    item_name      VARCHAR(100) NOT NULL,
    description    TEXT NULL,
    price          DECIMAL(8,2) NOT NULL,
    image_url      VARCHAR(255) NULL,
    stock_qty      INT UNSIGNED NOT NULL DEFAULT 0,    -- UNSIGNED: can never go below 0 (NFR-18)
    is_available   TINYINT(1)   NOT NULL DEFAULT 1,    -- 0 = hidden/archived (FR-04.5)
    PRIMARY KEY (item_id),
    KEY idx_menu_items_category (category_id),
    CONSTRAINT fk_menu_items_category
        FOREIGN KEY (category_id) REFERENCES categories (category_id)
        ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- PICKUP_SLOT
-- ---------------------------------------------------------------------
CREATE TABLE pickup_slots (
    slot_id        INT UNSIGNED NOT NULL AUTO_INCREMENT,
    slot_date      DATE NOT NULL,
    start_time     TIME NOT NULL,
    end_time       TIME NOT NULL,
    max_orders     INT UNSIGNED NOT NULL DEFAULT 10,   -- FR-03.3
    PRIMARY KEY (slot_id),
    UNIQUE KEY uq_pickup_slots (slot_date, start_time)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Admin-controlled availability applies to the same time slot on every date.
CREATE TABLE pickup_slot_settings (
    start_time  TIME NOT NULL,
    availability ENUM('Available','Not available') NOT NULL DEFAULT 'Available',
    updated_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (start_time)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- ORDER   (USER 1 --- 0..* ORDER, PICKUP_SLOT 1 --- 0..* TAKE-OUT ORDER)
-- ---------------------------------------------------------------------
CREATE TABLE orders (
    order_id       INT UNSIGNED NOT NULL AUTO_INCREMENT,
    order_no       VARCHAR(20)  NOT NULL,              -- e.g. AC-20261211-0001
    user_id        INT UNSIGNED NOT NULL,
    slot_id        INT UNSIGNED NULL,
    order_type     ENUM('Dine-in','Take-out') NOT NULL DEFAULT 'Take-out',
    order_notes    VARCHAR(500) NULL,                  -- FR-03.1
    total_amount   DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    order_status   ENUM('Received','Preparing','Ready for Pick-up','Collected','Cancelled')
                   NOT NULL DEFAULT 'Received',        -- FR-04.3
    created_at     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (order_id),
    UNIQUE KEY uq_orders_order_no (order_no),
    KEY idx_orders_user (user_id),
    KEY idx_orders_slot (slot_id),
    KEY idx_orders_status (order_status),
    CONSTRAINT fk_orders_user
        FOREIGN KEY (user_id) REFERENCES users (user_id)
        ON UPDATE CASCADE ON DELETE RESTRICT,
    CONSTRAINT fk_orders_slot
        FOREIGN KEY (slot_id) REFERENCES pickup_slots (slot_id)
        ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- ORDER_ITEM   (ORDER 1 --- 1..* ORDER_ITEM, MENU_ITEM 1 --- 0..* ORDER_ITEM)
-- ---------------------------------------------------------------------
CREATE TABLE order_items (
    order_item_id  INT UNSIGNED NOT NULL AUTO_INCREMENT,
    order_id       INT UNSIGNED NOT NULL,
    item_id        INT UNSIGNED NOT NULL,
    quantity       INT UNSIGNED NOT NULL,
    unit_price     DECIMAL(8,2) NOT NULL,              -- price at time of order
    PRIMARY KEY (order_item_id),
    KEY idx_order_items_order (order_id),
    KEY idx_order_items_item (item_id),
    CONSTRAINT fk_order_items_order
        FOREIGN KEY (order_id) REFERENCES orders (order_id)
        ON UPDATE CASCADE ON DELETE CASCADE,
    CONSTRAINT fk_order_items_item
        FOREIGN KEY (item_id) REFERENCES menu_items (item_id)
        ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- PAYMENT   (ORDER 1 --- 0..1 PAYMENT)  -- dummy payments only
-- ---------------------------------------------------------------------
CREATE TABLE payments (
    payment_id      INT UNSIGNED NOT NULL AUTO_INCREMENT,
    order_id        INT UNSIGNED NOT NULL,
    payment_method  VARCHAR(30)  NOT NULL,             -- e.g. 'Card', 'Online Banking', 'E-Wallet'
    amount          DECIMAL(10,2) NOT NULL,
    payment_status  ENUM('Pending','Paid','Failed','Refunded') NOT NULL DEFAULT 'Pending',
    transaction_ref VARCHAR(50)  NULL,
    paid_at         DATETIME NULL,
    PRIMARY KEY (payment_id),
    UNIQUE KEY uq_payments_order (order_id),
    CONSTRAINT fk_payments_order
        FOREIGN KEY (order_id) REFERENCES orders (order_id)
        ON UPDATE CASCADE ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- EMAIL_NOTIFICATION   (ORDER 1 --- 0..* EMAIL_NOTIFICATION)
-- ---------------------------------------------------------------------
CREATE TABLE email_notifications (
    notification_id   INT UNSIGNED NOT NULL AUTO_INCREMENT,
    order_id          INT UNSIGNED NOT NULL,
    notification_type ENUM('Order Confirmation','Ready for Pick-up') NOT NULL,  -- FR-03.9, FR-03.10
    sent_at           DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    send_status       ENUM('sent','failed') NOT NULL,  -- NFR-19
    PRIMARY KEY (notification_id),
    KEY idx_email_notifications_order (order_id),
    CONSTRAINT fk_email_notifications_order
        FOREIGN KEY (order_id) REFERENCES orders (order_id)
        ON UPDATE CASCADE ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


-- ---------------------------------------------------------------------
-- PASSWORD_RESET   (USER 1 --- 0..* PASSWORD_RESET)  - FR-02.8
-- Only a SHA-256 hash of the emailed token is stored; links expire after 30 minutes.
-- ---------------------------------------------------------------------
CREATE TABLE password_resets (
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


-- =====================================================================
-- SAMPLE DATA (for testing - change/remove before final demo if needed)
-- =====================================================================

-- Test accounts - same emails/passwords as the front-end demo (auth.js):
--   admin@ateliercrumb.test    / Admin1!
--   staff@ateliercrumb.test    / Staff1!
--   customer@ateliercrumb.test / Test12!
INSERT INTO users (full_name, email, phone, password_hash, role) VALUES
('Admin Owner',   'admin@ateliercrumb.test',    '012-0000000', '$2y$10$Mic9nuQ66IbycAvxyfORZOqkjfOv120XP09a9Nq6u8b2lKzjJfYAW', 'admin'),
('Staff Baker',   'staff@ateliercrumb.test',    '012-0000001', '$2y$10$qwKGvdXmGv1Nrysj35J2w.xT330c3HMcGZqzKqujjR2WnO6O3U2sG', 'staff'),
('Test Customer', 'customer@ateliercrumb.test', '019-8765432', '$2y$10$xwzKFkZq9ZhXWPbM5vN56uQNCqpwLhQxkAuL7paw27QUDXbHZC8xq', 'customer');

-- Same category names as the front end (browse.js / admin-data.js)
INSERT INTO categories (category_id, category_name) VALUES
(1, 'Pastries'), (2, 'Beverages'), (3, 'Seasonal');

-- Same 15 items, prices, stock and images as browse.js MENU_ITEMS
INSERT INTO menu_items (item_id, category_id, item_name, description, price, image_url, stock_qty, is_available) VALUES
(1,  1, 'Classic Butter Croissant',      'Flaky, laminated cultured-butter layers baked golden every morning.', 4.50, 'assets/images/classic_butter_croissant.jpg', 14, 1),
(2,  1, 'Pain au Chocolat',              'Crisp pastry folded around two batons of dark couverture chocolate.', 5.20, 'assets/images/pain_au_chocolat.jpg', 4, 1),
(3,  2, 'House Iced Latte',              'Double espresso poured over cold milk and ice.', 5.50, 'assets/images/house_iced_latte.jpg', 20, 1),
(4,  2, 'Ceremonial Matcha Latte',       'Whisked green tea over chilled oat or dairy milk.', 6.20, 'assets/images/ceremonial_matcha_latte.jpg', 3, 1),
(5,  3, 'Cinnamon Spiced Brioche',       'Tender brioche swirl glazed with warm cinnamon and vanilla bean.', 6.00, 'assets/images/cinnamon_spiced_brioche.jpg', 8, 1),
(6,  3, 'Wild Berry Custard Danish',     'Crisp puff pastry filled with pastry cream and glazed berries.', 5.80, 'assets/images/wild_berry_custard_danish.jpg', 0, 1),
(7,  1, 'Almond Frangipane Bostock',     'Twice-baked brioche soaked in orange blossom syrup, topped with roasted almond cream and flaked almonds.', 11.50, 'assets/images/almond_frangipane_bostock.jpg', 10, 1),
(8,  1, 'Cardamom Sugar Knot',           'Hand-twisted laminated dough woven with freshly ground green cardamom, cultured butter, and pearl sugar.', 9.80, 'assets/images/cardamom_sugar_knot.jpg', 10, 1),
(9,  1, 'Brown Butter Financier',        'Crisp-edged French almond cake baked with nutty browned butter and a hint of vanilla bean.', 7.50, 'assets/images/brown_butter_financier.jpg', 10, 1),
(10, 2, 'Yuzu Honey Sparkling Tonic',    'Bright Japanese yuzu citrus and wildflower honey topped with chilled sparkling water and a sprig of rosemary.', 12.00, 'assets/images/yuzu_honey_sparkling_tonic.jpg', 10, 1),
(11, 2, 'Salted Caramel Oat Flat White', 'Velvety double ristretto poured over steamed oat milk with house-made sea salt caramel drizzle.', 13.50, 'assets/images/salted_caramel_oat_flat_white.jpg', 10, 1),
(12, 2, 'Roasted Hojicha Latte',         'Charcoal-roasted Kyoto green tea whisked with creamy milk for a warm, nutty, low-caffeine finish.', 13.00, 'assets/images/roasted_hojicha_latte.jpg', 10, 1),
(13, 3, 'Pistachio Raspberry Croissant', 'Flaky croissant filled with Sicilian pistachio praline cream and tart raspberry compote, dusted with crushed pistachios.', 14.90, 'assets/images/pistachio_raspberry_croissant.jpg', 10, 1),
(14, 3, 'Earl Grey Bergamot Tart',       'Crisp pâte sucrée shell filled with silky Earl Grey-infused dark chocolate ganache and candied citrus peel.', 14.50, 'assets/images/earl_grey_bergamot_tart.jpg', 10, 1),
(15, 3, 'Pandan Kaya Cruffin',           'Laminated muffin-shaped pastry rolled in caster sugar and filled with fragrant pandan coconut custard.', 12.50, 'assets/images/pandan_kaya_cruffin.jpg', 10, 1);

-- Pickup slots for the next 7 days, same hours as checkout.js
-- (9 AM - 6 PM hourly, closed 1-2 PM for lunch)
INSERT INTO pickup_slots (slot_date, start_time, end_time, max_orders)
SELECT CURDATE() + INTERVAL d.n DAY, t.start_time, ADDTIME(t.start_time, '01:00:00'), 10
FROM (
    SELECT 0 AS n UNION ALL SELECT 1 UNION ALL SELECT 2 UNION ALL SELECT 3
    UNION ALL SELECT 4 UNION ALL SELECT 5 UNION ALL SELECT 6
) d
CROSS JOIN (
    SELECT '09:00:00' AS start_time UNION ALL SELECT '10:00:00'
    UNION ALL SELECT '11:00:00'     UNION ALL SELECT '12:00:00'
    UNION ALL SELECT '14:00:00'     UNION ALL SELECT '15:00:00'
    UNION ALL SELECT '16:00:00'     UNION ALL SELECT '17:00:00'
) t
ORDER BY 1, 2;

-- One sample order so the admin dashboard and order history have data
INSERT INTO orders (order_no, user_id, slot_id, order_notes, total_amount, order_status) VALUES
('AC-0001', 3, 2, 'Less sugar for the latte please', 10.00, 'Received');

INSERT INTO order_items (order_id, item_id, quantity, unit_price) VALUES
(1, 3, 1, 5.50),
(1, 1, 1, 4.50);

INSERT INTO payments (order_id, payment_method, amount, payment_status, transaction_ref, paid_at) VALUES
(1, 'Card', 10.00, 'Paid', 'DUMMY-TXN-0001', NOW());

INSERT INTO email_notifications (order_id, notification_type, send_status) VALUES
(1, 'Order Confirmation', 'sent');
