<?php
/* POST api/login.php  {email, password}
   Logs in any active account (customer, staff or admin) - FR-02.3, FR-04.1.
   Returns the user (without the password hash). */
require __DIR__ . '/_bootstrap.php';
require_post();

$email    = strtolower(str_in('email', 150));
$password = (string) (input()['password'] ?? '');

if ($email === '' || $password === '') fail('Enter your email and password.', 422);

$st = $pdo->prepare('SELECT user_id, full_name, email, phone, password_hash, role, status
                     FROM users WHERE email = ?');
$st->execute([$email]);
$u = $st->fetch();

if (!$u) {
    // 'unknown' lets the front end fall back to demo-only customer accounts
    // that were registered in the browser before register.php exists.
    fail('Email or password is incorrect. Check both and try again.', 401, ['reason' => 'unknown']);
}
if (!password_verify($password, $u['password_hash'])) {
    fail('Email or password is incorrect. Check both and try again.', 401, ['reason' => 'password']);
}
if ($u['status'] !== 'active') {
    fail('This account has been deactivated. Contact the cafe.', 403, ['reason' => 'inactive']);
}

session_regenerate_id(true);           // new session id after login (session fixation)
$_SESSION['user_id'] = (int) $u['user_id'];
$_SESSION['role']    = $u['role'];

json_out(['ok' => true, 'user' => public_user($u)]);
