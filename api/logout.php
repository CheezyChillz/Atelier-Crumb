<?php
/* POST api/logout.php - ends the session (FR-02.4, FR-04.1). */
require __DIR__ . '/_bootstrap.php';
require_post();

$_SESSION = [];
if (ini_get('session.use_cookies')) {
    $p = session_get_cookie_params();
    setcookie(session_name(), '', [
        'expires' => time() - 42000, 'path' => $p['path'], 'domain' => $p['domain'],
        'secure' => $p['secure'], 'httponly' => $p['httponly'], 'samesite' => $p['samesite'] ?? 'Lax',
    ]);
}
session_destroy();
json_out(['ok' => true]);
