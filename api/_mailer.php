<?php
/* ==========================================================
   api/_mailer.php - order emails through Gmail SMTP + PHPMailer
   (FR-03.9 order confirmation, FR-03.10 ready for pick-up).

   Every attempt is stored in EMAIL_NOTIFICATION with send_status
   'sent' or 'failed'. A failed email never stops the order (NFR-19).
   Needs SMTP_USER and SMTP_PASS (Gmail App Password) in config.php.
   ========================================================== */
use PHPMailer\PHPMailer\PHPMailer;

require_once __DIR__ . '/../lib/PHPMailer/Exception.php';
require_once __DIR__ . '/../lib/PHPMailer/PHPMailer.php';
require_once __DIR__ . '/../lib/PHPMailer/SMTP.php';

/* Sends one HTML email through Gmail SMTP. Returns ['status' => 'sent'|'failed', 'error' => ?string]. */
function send_mail(string $toEmail, string $toName, string $subject, string $html): array
{
    if (SMTP_USER === '' || SMTP_PASS === '') {
        return ['status' => 'failed', 'error' => 'Email is not set up yet (SMTP_USER / SMTP_PASS in config.php).'];
    }
    try {
        $mail = new PHPMailer(true);
        $mail->isSMTP();
        $mail->Host       = SMTP_HOST;
        $mail->Port       = SMTP_PORT;
        $mail->SMTPAuth   = true;
        $mail->SMTPSecure = PHPMailer::ENCRYPTION_STARTTLS;
        $mail->Username   = SMTP_USER;
        $mail->Password   = SMTP_PASS;
        $mail->Timeout    = 10;
        $mail->CharSet    = 'UTF-8';
        $mail->setFrom(SMTP_USER, MAIL_FROM_NAME);
        $mail->addAddress($toEmail, $toName);
        $mail->isHTML(true);
        $mail->Subject = $subject;
        $mail->Body    = $html;
        $mail->AltBody = trim(html_entity_decode(strip_tags(str_replace(['<br>', '</p>', '</tr>'], "\n", $html)), ENT_QUOTES, 'UTF-8'));
        $mail->send();
        return ['status' => 'sent', 'error' => null];
    } catch (Throwable $e) {
        error_log('[mail] to ' . $toEmail . ': ' . $e->getMessage());
        return ['status' => 'failed', 'error' => 'Email could not be sent.'];
    }
}

/** @param string $type 'Order Confirmation' or 'Ready for Pick-up' */
function send_order_email(PDO $pdo, int $orderId, string $type): array
{
    $st = $pdo->prepare('SELECT o.order_id, o.order_no, o.order_type, o.total_amount, u.full_name, u.email,
                                s.slot_date, s.start_time, s.end_time
                         FROM orders o
                         JOIN users u        ON u.user_id = o.user_id
                     LEFT JOIN pickup_slots s ON s.slot_id = o.slot_id
                         WHERE o.order_id = ?');
    $st->execute([$orderId]);
    $o = $st->fetch();

    $status = 'failed';
    $error  = null;

    if (!$o) {
        $error = 'Order not found.';
    } else {
        $items = $pdo->prepare('SELECT m.item_name, oi.quantity, oi.unit_price
                                FROM order_items oi JOIN menu_items m ON m.item_id = oi.item_id
                                WHERE oi.order_id = ?');
        $items->execute([$orderId]);

        $h    = fn ($v) => htmlspecialchars((string) $v, ENT_QUOTES, 'UTF-8');
        $slot = $o['order_type'] === 'Dine-in'
            ? 'Dine-in'
            : date('j M Y', strtotime($o['slot_date'])) . ', ' . slot_label($o['start_time'], $o['end_time']);
        $rows = '';
        foreach ($items as $it) {
            $rows .= '<tr><td>' . $h($it['quantity']) . ' × ' . $h($it['item_name']) . '</td>'
                   . '<td align="right">RM ' . number_format($it['quantity'] * $it['unit_price'], 2) . '</td></tr>';
        }

        if ($type === 'Ready for Pick-up' && $o['order_type'] === 'Dine-in') {
            $subject = 'Your order #' . $o['order_no'] . ' is ready';
            $intro   = 'Good news! Your order is ready. Please collect it at the counter and enjoy it at the cafe.';
        } elseif ($type === 'Ready for Pick-up') {
            $subject = 'Your order #' . $o['order_no'] . ' is ready for pick-up';
            $intro   = 'Good news! Your order is ready. Please collect it at the counter.';
        } else {
            $subject = 'Order confirmed: #' . $o['order_no'];
            $intro   = 'Thank you for your order. Here is your receipt.';
        }

        $body = '<div style="font-family:Arial,sans-serif;color:#2C241E;max-width:520px">'
              . '<h2 style="color:#8B4513;margin-bottom:4px">Atelier Crumb</h2>'
              . '<p>Hi ' . $h($o['full_name']) . ',</p><p>' . $intro . '</p>'
              . '<p><strong>Order:</strong> #' . $h($o['order_no']) . '<br><strong>Order type:</strong> ' . $h($o['order_type']) . '<br><strong>' . ($o['order_type'] === 'Dine-in' ? 'Service' : 'Pick-up') . ':</strong> ' . $h($slot) . '</p>'
              . '<table width="100%" cellpadding="4" style="border-collapse:collapse">' . $rows
              . '<tr><td><strong>Total</strong></td><td align="right"><strong>RM ' . number_format((float) $o['total_amount'], 2) . '</strong></td></tr>'
              . '</table><p><a href="' . $h(site_url() . 'receipt.html?order=' . rawurlencode($o['order_no'])) . '" style="color:#8B4513">View your order status</a></p>'
              . '<p style="color:#6E6259;font-size:12px">This is an automated email from the Atelier Crumb ordering system.</p></div>';

        $sent = send_mail($o['email'], $o['full_name'], $subject, $body);
        $status = $sent['status'];
        $error  = $sent['error'];
    }

    if ($o) {
        $log = $pdo->prepare('INSERT INTO email_notifications (order_id, notification_type, send_status) VALUES (?, ?, ?)');
        $log->execute([$orderId, $type, $status]);
    }

    return ['status' => $status, 'error' => $error];
}
