<?php
/* ==========================================================
   api/orders.php - ORDER + ORDER_ITEM + PAYMENT for the admin/staff
   dashboard (FR-04.2, FR-04.3, FR-04.4, FR-04.7 to FR-04.9).

   GET  api/orders.php                    every order with its items
   GET  api/orders.php?from=YYYY-MM-DD&to=YYYY-MM-DD   pick-up dates in a range
   POST api/orders.php  {action:'status', no, status}  change an order status
   ========================================================== */
require __DIR__ . '/_bootstrap.php';
require_once __DIR__ . '/_mailer.php';
require_once __DIR__ . '/_orders_lib.php';

$user = require_role(['admin', 'staff']);

/* ---------- GET ---------- */
if (method() === 'GET') {
    $from = $_GET['from'] ?? '';
    $to   = $_GET['to'] ?? '';
    $isDate = fn ($d) => (bool) preg_match('/^\d{4}-\d{2}-\d{2}$/', $d);
    if ($from !== '' || $to !== '') {
        if (!$isDate($from) || !$isDate($to)) fail('Use dates like 2026-12-01.');
        $orders = fetch_orders($pdo, 'WHERE COALESCE(s.slot_date, DATE(o.created_at)) BETWEEN ? AND ?', [$from, $to]);
    } else {
        $orders = fetch_orders($pdo);
    }
    json_out(['ok' => true, 'orders' => $orders, 'serverTime' => date(DATE_ATOM)]);
}

/* ---------- POST: update status ---------- */
require_post();
if (str_in('action', 20) !== 'status') fail('Unknown action.');

$no        = str_in('no', 20);
$newStatus = str_in('status', 30);
if (!in_array($newStatus, ORDER_STATUSES, true)) fail('Choose a valid status.', 422);

$pdo->beginTransaction();       // status, payment and stock change together or not at all (NFR-18)
try {
    $st = $pdo->prepare('SELECT order_id, order_status FROM orders WHERE order_no = ? FOR UPDATE');
    $st->execute([$no]);
    $order = $st->fetch();
    if (!$order) { $pdo->rollBack(); fail('That order no longer exists.', 404); }

    $old     = $order['order_status'];
    $orderId = (int) $order['order_id'];

    if ($old === 'Cancelled' && $newStatus !== 'Cancelled') {
        $pdo->rollBack();
        fail('Cancelled orders cannot be reopened. Ask the customer to place a new order.', 409);
    }

    if ($old !== $newStatus) {
        $pdo->prepare('UPDATE orders SET order_status = ? WHERE order_id = ?')->execute([$newStatus, $orderId]);

        if ($newStatus === 'Cancelled') {
            // Put the pieces back on the shelf and mark the dummy payment as refunded.
            $pdo->prepare('UPDATE menu_items m JOIN order_items oi ON oi.item_id = m.item_id
                           SET m.stock_qty = m.stock_qty + oi.quantity WHERE oi.order_id = ?')->execute([$orderId]);
            $pdo->prepare("UPDATE payments SET payment_status = 'Refunded'
                           WHERE order_id = ? AND payment_status = 'Paid'")->execute([$orderId]);
        }
    }
    $pdo->commit();
} catch (Throwable $e) {
    if ($pdo->inTransaction()) $pdo->rollBack();
    throw $e;
}

// Email after the commit, so a slow or failed email never blocks the status change (NFR-19).
$email = null;
if ($newStatus === 'Ready for Pick-up' && $old !== $newStatus) {
    $email = send_order_email($pdo, $orderId, 'Ready for Pick-up');
}

$updated = fetch_orders($pdo, 'WHERE o.order_id = ?', [$orderId]);
json_out(['ok' => true, 'order' => $updated[0], 'email' => $email]);
