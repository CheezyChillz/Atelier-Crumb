<?php
/* ==========================================================
   api/my_orders.php - a customer's own orders (FR-02.6, FR-02.7, FR-03.8)

   GET api/my_orders.php            all of the member's orders, newest first
   GET api/my_orders.php?no=1234    one order (its receipt and live status)

   A member only ever sees their own orders. Staff and admin may open
   any single receipt (for help at the counter).
   ========================================================== */
require __DIR__ . '/_bootstrap.php';
require_once __DIR__ . '/_orders_lib.php';

$me = require_role(['customer', 'staff', 'admin']);
$no = trim((string) ($_GET['no'] ?? ''));

if ($no !== '') {
    if ($me['role'] === 'customer') {
        $orders = fetch_orders($pdo, 'WHERE o.order_no = ? AND o.user_id = ?', [$no, $me['user_id']]);
    } else {
        $orders = fetch_orders($pdo, 'WHERE o.order_no = ?', [$no]);
    }
    if (!$orders) fail('We could not find that order on your account.', 404);
    json_out(['ok' => true, 'order' => $orders[0]]);
}

$orders = fetch_orders($pdo, 'WHERE o.user_id = ?', [$me['user_id']]);
usort($orders, fn ($a, $b) => strcmp($b['createdAt'] ?? '', $a['createdAt'] ?? ''));
json_out(['ok' => true, 'orders' => $orders]);
