<?php
/* ==========================================================
   api/password_reset.php - "Forgot password" (FR-02.8)

   POST {action:'request', email}          email a reset link (if the account exists)
   GET  ?token=...                         is this link still valid?
   POST {action:'reset', token, newPassword}  set the new password

   The answer to 'request' is the same whether or not the email is
   registered, so the page never reveals who has an account. Only a
   SHA-256 hash of the token is stored; links work once, for 30 minutes.
   ========================================================== */
require __DIR__ . '/_bootstrap.php';
require_once __DIR__ . '/_mailer.php';

const RESET_MINUTES = 30;

/* Returns the reset row for a token if it is unused and not expired. */
function find_reset(PDO $pdo, string $token): ?array
{
    if (!preg_match('/^[a-f0-9]{64}$/', $token)) return null;
    $st = $pdo->prepare("SELECT r.reset_id, r.user_id, u.email, u.status
                         FROM password_resets r JOIN users u ON u.user_id = r.user_id
                         WHERE r.token_hash = ? AND r.used_at IS NULL AND r.expires_at > NOW()");
    $st->execute([hash('sha256', $token)]);
    $r = $st->fetch();
    return $r && $r['status'] === 'active' ? $r : null;
}

if (method() === 'GET') {
    $ok = find_reset($pdo, (string) ($_GET['token'] ?? '')) !== null;
    json_out(['ok' => true, 'valid' => $ok]);
}

require_post();
$action = str_in('action', 20);

if ($action === 'request') {
    $email = strtolower(str_in('email', 150));
    $done  = ['ok' => true, 'msg' => 'If that email is registered, a reset link is on its way. Check your inbox.'];
    if (email_error($email)) fail('Enter a valid email, like name@email.com.', 422, ['errors' => ['email' => 'Enter a valid email, like name@email.com.']]);

    $st = $pdo->prepare("SELECT user_id, full_name, email FROM users WHERE email = ? AND status = 'active'");
    $st->execute([$email]);
    $u = $st->fetch();
    if (!$u) json_out($done);

    // At most 3 links per account every 30 minutes, so the form cannot be used to spam someone.
    $recent = $pdo->prepare('SELECT COUNT(*) FROM password_resets WHERE user_id = ? AND created_at > NOW() - INTERVAL ' . RESET_MINUTES . ' MINUTE');
    $recent->execute([$u['user_id']]);
    if ((int) $recent->fetchColumn() >= 3) json_out($done);

    $token = bin2hex(random_bytes(32));
    $pdo->prepare('INSERT INTO password_resets (user_id, token_hash, expires_at) VALUES (?, ?, NOW() + INTERVAL ' . RESET_MINUTES . ' MINUTE)')
        ->execute([$u['user_id'], hash('sha256', $token)]);

    $link = site_url() . 'forgot_password.html?token=' . $token;
    $h = fn ($v) => htmlspecialchars((string) $v, ENT_QUOTES, 'UTF-8');
    $body = '<div style="font-family:Arial,sans-serif;color:#2C241E;max-width:520px">'
          . '<h2 style="color:#8B4513;margin-bottom:4px">Atelier Crumb</h2>'
          . '<p>Hi ' . $h($u['full_name']) . ',</p>'
          . '<p>We received a request to reset your password. This link works once and expires in ' . RESET_MINUTES . ' minutes:</p>'
          . '<p><a href="' . $h($link) . '" style="background:#8B4513;color:#fff;padding:10px 18px;border-radius:999px;text-decoration:none;display:inline-block">Reset my password</a></p>'
          . '<p style="color:#6E6259;font-size:12px">If you did not ask for this, ignore this email. Your password stays the same.</p></div>';
    send_mail($u['email'], $u['full_name'], 'Reset your Atelier Crumb password', $body);
    json_out($done);
}

if ($action === 'reset') {
    $token = str_in('token', 64);
    $new   = (string) (input()['newPassword'] ?? '');
    $r = find_reset($pdo, $token);
    if (!$r) fail('This reset link has expired or was already used. Ask for a new one.', 410);
    if ($err = password_error($new)) fail('Please fix the highlighted fields.', 422, ['errors' => ['newPassword' => $err]]);

    $pdo->beginTransaction();
    $pdo->prepare('UPDATE users SET password_hash = ? WHERE user_id = ?')->execute([password_hash($new, PASSWORD_DEFAULT), $r['user_id']]);
    // Use up this link and any other open links for the same account.
    $pdo->prepare('UPDATE password_resets SET used_at = NOW() WHERE user_id = ? AND used_at IS NULL')->execute([$r['user_id']]);
    $pdo->commit();
    json_out(['ok' => true, 'msg' => 'Password changed. You can log in with your new password.']);
}

fail('Unknown action.');
