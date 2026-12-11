<?php
/* ==========================================================
   api/profile.php - the logged-in member's own account (FR-02.5)

   GET  api/profile.php                                     name, email, phone
   POST api/profile.php {action:'update', name, phone}      edit details
   POST api/profile.php {action:'password', current, newPassword}
   ========================================================== */
require __DIR__ . '/_bootstrap.php';

$me = require_role(['customer', 'staff', 'admin']);

if (method() === 'GET') {
    json_out(['ok' => true, 'user' => public_user($me)]);
}

require_post();
$action = str_in('action', 20);

if ($action === 'update') {
    $name  = preg_replace('/\s+/', ' ', str_in('name', 100));
    $phone = str_in('phone', 20);
    $errors = array_filter(['name' => name_error($name), 'phone' => phone_error($phone)]);
    if ($errors) fail('Please fix the highlighted fields.', 422, ['errors' => $errors]);

    $pdo->prepare('UPDATE users SET full_name = ?, phone = ? WHERE user_id = ?')
        ->execute([$name, $phone, $me['user_id']]);
    $me['full_name'] = $name;
    $me['phone']     = $phone;
    json_out(['ok' => true, 'user' => public_user($me)]);
}

if ($action === 'password') {
    $current = (string) (input()['current'] ?? '');
    $new     = (string) (input()['newPassword'] ?? '');

    $st = $pdo->prepare('SELECT password_hash FROM users WHERE user_id = ?');
    $st->execute([$me['user_id']]);
    if (!password_verify($current, (string) $st->fetchColumn())) {
        fail('Please fix the highlighted fields.', 422, ['errors' => ['current' => 'Current password is incorrect.']]);
    }
    if ($err = password_error($new)) {
        fail('Please fix the highlighted fields.', 422, ['errors' => ['newPassword' => $err]]);
    }
    $pdo->prepare('UPDATE users SET password_hash = ? WHERE user_id = ?')
        ->execute([password_hash($new, PASSWORD_DEFAULT), $me['user_id']]);
    session_regenerate_id(true);
    json_out(['ok' => true]);
}

fail('Unknown action.');
