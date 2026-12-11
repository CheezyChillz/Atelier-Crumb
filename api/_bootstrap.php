<?php
/* ==========================================================
   api/_bootstrap.php - shared setup for every API endpoint.
   - starts the PHP session (who is logged in)
   - connects to MySQL through ../config.php (NFR-20)
   - JSON helpers, role checks (NFR-11) and input helpers
   Files starting with "_" cannot be opened directly (see .htaccess).
   ========================================================== */
declare(strict_types=1);

date_default_timezone_set('Asia/Kuala_Lumpur');   // the café's time, whatever the server's own zone is

if (session_status() !== PHP_SESSION_ACTIVE) {
    $https = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off')
        || (($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https');
    session_set_cookie_params([
        'lifetime' => 0,
        'path'     => '/',
        'secure'   => $https,
        'httponly' => true,      // JavaScript cannot read the session cookie
        'samesite' => 'Lax',     // not sent on POSTs from other websites
    ]);
    session_start();
}

require_once __DIR__ . '/../config.php';

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');

const ORDER_STATUSES = ['Received', 'Preparing', 'Ready for Pick-up', 'Collected', 'Cancelled'];
const CATEGORIES     = ['Pastries', 'Beverages', 'Seasonal'];

/* ---------- output ---------- */
function json_out(array $data, int $code = 200): void
{
    http_response_code($code);
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function fail(string $msg, int $code = 400, array $extra = []): void
{
    json_out(['ok' => false, 'msg' => $msg] + $extra, $code);
}

/* Any uncaught error: log the details, show the user a plain message. */
set_exception_handler(function (Throwable $e) {
    error_log('[api] ' . $e->getMessage() . ' in ' . $e->getFile() . ':' . $e->getLine());
    fail('Something went wrong on the server. Please try again.', 500);
});

/* ---------- input ---------- */
function method(): string
{
    return $_SERVER['REQUEST_METHOD'] ?? 'GET';
}

/* POSTs must come from our own pages: fetch() sends this header, a plain
   form on another website cannot (basic CSRF protection with SameSite=Lax). */
function require_post(): void
{
    if (method() !== 'POST') fail('Method not allowed.', 405);
    if (($_SERVER['HTTP_X_REQUESTED_WITH'] ?? '') !== 'fetch') fail('Bad request.', 400);
}

/* Reads a JSON body or a normal/multipart form. */
function input(): array
{
    static $data = null;
    if ($data !== null) return $data;
    $type = $_SERVER['CONTENT_TYPE'] ?? '';
    if (stripos($type, 'application/json') !== false) {
        $decoded = json_decode((string) file_get_contents('php://input'), true);
        $data = is_array($decoded) ? $decoded : [];
    } else {
        $data = $_POST;
    }
    return $data;
}

function str_in(string $key, int $max = 255): string
{
    $v = input()[$key] ?? '';
    return is_scalar($v) ? mb_substr(trim((string) $v), 0, $max) : '';
}

/* ---------- session / roles (NFR-11) ---------- */
function current_user(): ?array
{
    global $pdo;
    if (empty($_SESSION['user_id'])) return null;
    // Re-read from the database so a deactivated account is locked out straight away.
    $st = $pdo->prepare('SELECT user_id, full_name, email, phone, role, status FROM users WHERE user_id = ?');
    $st->execute([$_SESSION['user_id']]);
    $u = $st->fetch();
    if (!$u || $u['status'] !== 'active') {
        $_SESSION = [];
        return null;
    }
    return $u;
}

function public_user(array $u): array
{
    return [
        'id'    => (int) $u['user_id'],
        'name'  => $u['full_name'],
        'email' => $u['email'],
        'phone' => $u['phone'],
        'role'  => $u['role'],
    ];
}

function require_role(array $roles): array
{
    $u = current_user();
    if (!$u) fail('Please log in.', 401);
    if (!in_array($u['role'], $roles, true)) fail('You do not have access to this.', 403);
    return $u;
}

/* ---------- formatting shared by several endpoints ---------- */

/* '09:00:00','10:00:00' -> '9:00–10:00 AM' (same labels the front end uses) */
function slot_label(string $start, string $end): string
{
    $fmt = function (string $t): array {
        [$h, $m] = array_map('intval', explode(':', $t));
        $suffix = $h >= 12 ? 'PM' : 'AM';
        $h12 = $h % 12 === 0 ? 12 : $h % 12;
        return [sprintf('%d:%02d', $h12, $m), $suffix];
    };
    [$a, $sa] = $fmt($start);
    [$b, $sb] = $fmt($end);
    return $sa === $sb ? "{$a}–{$b} {$sb}" : "{$a} {$sa}–{$b} {$sb}";
}

function iso_datetime(?string $dt): ?string
{
    if (!$dt) return null;
    return (new DateTime($dt, new DateTimeZone('Asia/Kuala_Lumpur')))->format(DATE_ATOM);
}

/* ---------- field rules shared by register, profile, reset and add-staff ----------
   Same rules as the forms (C-09 / NFR-07); the server checks again because
   anything typed in a browser can be changed before it is sent. */
function name_error(string $name): string
{
    return preg_match('/^[A-Za-z]+( [A-Za-z]+)*$/', $name) && mb_strlen($name) <= 100
        ? '' : 'Use letters only (A to Z), with a single space between names.';
}

function phone_error(string $phone): string
{
    return preg_match('/^01\d-?\d{7,8}$/', $phone) ? '' : 'Use a Malaysian mobile number, like 019-1234567.';
}

function email_error(string $email): string
{
    return filter_var($email, FILTER_VALIDATE_EMAIL) && strlen($email) <= 150
        ? '' : 'Enter a valid email, like name@email.com.';
}

function password_error(string $pw): string
{
    $ok = strlen($pw) >= 6 && strlen($pw) <= 8
        && preg_match('/[A-Z]/', $pw) && preg_match('/\d/', $pw)
        && preg_match('/[^A-Za-z0-9\s]/', $pw) && !preg_match('/\s/', $pw);
    return $ok ? '' : 'Your password does not meet every rule below.';
}

/* Base address of the site, e.g. https://ateliercrumb.site.je/ (used in emailed links). */
function site_url(): string
{
    $https = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off')
        || (($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https');
    $host = $_SERVER['HTTP_HOST'] ?? 'localhost';
    $dir  = rtrim(str_replace('\\', '/', dirname(dirname($_SERVER['SCRIPT_NAME'] ?? '/api/x.php'))), '/');
    return ($https ? 'https' : 'http') . '://' . $host . $dir . '/';
}
