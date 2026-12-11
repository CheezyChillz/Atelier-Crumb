<?php
/* POST api/register.php {name, email, phone, password}
   Creates a customer account and logs it in (FR-02.1, FR-02.2). */
require __DIR__ . '/_bootstrap.php';
require_post();

$name     = preg_replace('/\s+/', ' ', str_in('name', 100));
$email    = strtolower(str_in('email', 150));
$phone    = str_in('phone', 20);
$password = (string) (input()['password'] ?? '');

// Field names match the inputs on register.html so errors show next to the right field (NFR-14).
$errors = array_filter([
    'name'     => name_error($name),
    'email'    => email_error($email),
    'phone'    => phone_error($phone),
    'password' => password_error($password),
]);

if (!isset($errors['email'])) {
    $dup = $pdo->prepare('SELECT COUNT(*) FROM users WHERE email = ?');
    $dup->execute([$email]);
    if ((int) $dup->fetchColumn() > 0) $errors['email'] = 'This email is already registered. Log in instead.';
}
if ($errors) fail('Please fix the highlighted fields.', 422, ['errors' => $errors]);

$st = $pdo->prepare("INSERT INTO users (full_name, email, phone, password_hash, role, status)
                     VALUES (?, ?, ?, ?, 'customer', 'active')");
$st->execute([$name, $email, $phone, password_hash($password, PASSWORD_DEFAULT)]);   // bcrypt (NFR-06)
$id = (int) $pdo->lastInsertId();

session_regenerate_id(true);
$_SESSION['user_id'] = $id;
$_SESSION['role']    = 'customer';

json_out(['ok' => true, 'user' => [
    'id' => $id, 'name' => $name, 'email' => $email, 'phone' => $phone, 'role' => 'customer',
]]);
