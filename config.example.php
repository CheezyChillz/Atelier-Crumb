<?php
// config.php - the ONLY file that changes between XAMPP and InfinityFree (NFR-20, NFR-22)
// Keep this file OUT of GitHub (it is listed in .gitignore). Copy config.example.php
// to config.php on each machine and fill in the real values.

$isLocal = in_array($_SERVER['SERVER_NAME'] ?? 'localhost', ['localhost', '127.0.0.1'], true);

if ($isLocal) {
    // XAMPP
    define('DB_HOST', 'localhost');
    define('DB_NAME', 'atelier_crumb');
    define('DB_USER', 'root');
    define('DB_PASS', '');
} else {
    // InfinityFree - from Control Panel > MySQL Databases
    define('DB_HOST', 'sqlXXX.infinityfree.com');     // MySQL Hostname (NOT localhost)
    define('DB_NAME', 'if0_XXXXXXXX_ateliercrumb');  
    define('DB_USER', 'if0_XXXXXXXX');
    define('DB_PASS', 'your_mysql_password');
}

// Email via Gmail SMTP + PHPMailer (FR-03.9, FR-03.10).
define('SMTP_HOST', 'smtp.gmail.com');
define('SMTP_PORT', 587);
define('SMTP_USER', 'ateliercrumbcafe@gmail.com');        
define('SMTP_PASS', '');            // 16-character Gmail App Password
define('MAIL_FROM_NAME', 'Atelier Crumb');

try {
    $pdo = new PDO(
        'mysql:host=' . DB_HOST . ';dbname=' . DB_NAME . ';charset=utf8mb4',
        DB_USER,
        DB_PASS,
        [
            PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES   => false,   // real prepared statements (NFR-08)
        ]
    );
    // Use Malaysia time for CURDATE()/NOW() regardless of the server's timezone.
    $pdo->exec("SET time_zone = '+08:00'");
} catch (PDOException $e) {
    error_log($e->getMessage());
    http_response_code(500);
    header('Content-Type: application/json');
    die(json_encode(['ok' => false, 'msg' => 'Database connection failed.']));
}
