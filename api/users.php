<?php
/* ==========================================================
   api/users.php - account management for the administrator (FR-04.6)

   GET  api/users.php                                   every account + order count
   POST api/users.php {action:'status', email, status}  'active' or 'inactive'
   POST api/users.php {action:'add_staff', name, email, phone, password}
   ========================================================== */
require __DIR__ . '/_bootstrap.php';

$me = require_role(['admin']);

if (method() === 'GET') {
    $rows = $pdo->query(
        'SELECT u.user_id, u.full_name, u.email, u.phone, u.role, u.status, u.created_at,
                COUNT(o.order_id) AS order_count
         FROM users u LEFT JOIN orders o ON o.user_id = u.user_id
         GROUP BY u.user_id
         ORDER BY FIELD(u.role, "admin", "staff", "customer"), u.full_name'
    )->fetchAll();
    $users = array_map(fn ($u) => [
        'id'         => (int) $u['user_id'],
        'name'       => $u['full_name'],
        'email'      => $u['email'],
        'phone'      => $u['phone'],
        'role'       => $u['role'],
        'status'     => $u['status'],
        'createdAt'  => substr($u['created_at'], 0, 10),
        'orderCount' => (int) $u['order_count'],
    ], $rows);
    json_out(['ok' => true, 'users' => $users]);
}

require_post();
$action = str_in('action', 20);

if ($action === 'status') {
    $email  = strtolower(str_in('email', 150));
    $status = str_in('status', 10);
    if (!in_array($status, ['active', 'inactive'], true)) fail('Choose a valid status.', 422);
    if ($email === strtolower($me['email'])) fail('You cannot deactivate your own account.', 409);
    $st = $pdo->prepare('UPDATE users SET status = ? WHERE email = ?');
    $st->execute([$status, $email]);
    $check = $pdo->prepare('SELECT COUNT(*) FROM users WHERE email = ?');
    $check->execute([$email]);
    if (!(int) $check->fetchColumn()) fail('That account no longer exists.', 404);
    json_out(['ok' => true]);
}

if ($action === 'add_staff') {
    $name     = str_in('name', 100);
    $email    = strtolower(str_in('email', 150));
    $phone    = str_in('phone', 20);
    $password = (string) (input()['password'] ?? '');
    $errors   = [];

    // Same rules as the form in admin_manage.html (C-09 / NFR-07), checked again here.
    if (!preg_match('/^[A-Za-z]+( [A-Za-z]+)*$/', $name))          $errors['staffName']  = 'Use letters only, with a single space between names.';
    if (!filter_var($email, FILTER_VALIDATE_EMAIL))                $errors['staffEmail'] = 'Enter a valid email, like name@email.com.';
    if (!preg_match('/^01\d-?\d{7,8}$/', $phone))                  $errors['staffPhone'] = 'Use a Malaysian mobile number, like 019-1234567.';
    $pwOk = strlen($password) >= 6 && strlen($password) <= 8
        && preg_match('/[A-Z]/', $password) && preg_match('/\d/', $password)
        && preg_match('/[^A-Za-z0-9\s]/', $password) && !preg_match('/\s/', $password);
    if (!$pwOk)                                                    $errors['staffPassword'] = 'The password does not meet the rules below.';

    if (!isset($errors['staffEmail'])) {
        $dup = $pdo->prepare('SELECT COUNT(*) FROM users WHERE email = ?');
        $dup->execute([$email]);
        if ((int) $dup->fetchColumn() > 0) $errors['staffEmail'] = 'This email already has an account.';
    }
    if ($errors) fail('Please fix the highlighted fields.', 422, ['errors' => $errors]);

    $st = $pdo->prepare("INSERT INTO users (full_name, email, phone, password_hash, role, status)
                         VALUES (?, ?, ?, ?, 'staff', 'active')");
    $st->execute([$name, $email, $phone, password_hash($password, PASSWORD_DEFAULT)]);   // bcrypt, $2y$ (NFR-06)
    json_out(['ok' => true]);
}

fail('Unknown action.');
