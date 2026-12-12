<?php
/* api/_orders_lib.php - turns ORDER + ORDER_ITEM + PAYMENT rows into the order
   objects the pages use. Shared by orders.php (admin/staff) and my_orders.php (customers). */

/* Builds the order objects the JavaScript expects. $where filters the orders. */
function fetch_orders(PDO $pdo, string $where = '', array $params = []): array
{
    $st = $pdo->prepare(
        "SELECT o.order_id, o.order_no, o.order_type, o.order_notes, o.total_amount, o.order_status, o.created_at,
                s.slot_date, s.start_time, s.end_time,
                u.full_name, u.email,
                COALESCE(p.payment_status, 'Pending') AS payment_status, p.payment_method
         FROM orders o
         LEFT JOIN pickup_slots s ON s.slot_id = o.slot_id
         JOIN users u        ON u.user_id = o.user_id
         LEFT JOIN payments p ON p.order_id = o.order_id
         $where
         ORDER BY s.slot_date, s.start_time, o.created_at"
    );
    $st->execute($params);
    $orders = [];
    foreach ($st as $r) {
        $orders[(int) $r['order_id']] = [
            'no'         => $r['order_no'],
            'createdAt'  => iso_datetime($r['created_at']),
            'orderType'  => $r['order_type'],
            'pickupDate' => $r['slot_date'],
            'pickupSlot' => $r['start_time'] !== null ? slot_label($r['start_time'], $r['end_time']) : null,
            'customer'   => ['name' => $r['full_name'], 'email' => $r['email']],
            'notes'      => (string) $r['order_notes'],
            'items'      => [],
            'total'      => (float) $r['total_amount'],
            'status'     => $r['order_status'],
            'payment'    => $r['payment_status'],
            'paymentMethod' => $r['payment_method'],
        ];
    }
    if (!$orders) return [];

    // One query for all the items instead of one query per order.
    $ids = implode(',', array_keys($orders));            // integers from our own query, safe to join
    $items = $pdo->query(
        "SELECT oi.order_id, oi.item_id, oi.quantity, oi.unit_price, m.item_name
         FROM order_items oi JOIN menu_items m ON m.item_id = oi.item_id
         WHERE oi.order_id IN ($ids) ORDER BY oi.order_item_id"
    );
    foreach ($items as $it) {
        $orders[(int) $it['order_id']]['items'][] = [
            'id'    => (string) $it['item_id'],
            'name'  => $it['item_name'],
            'price' => (float) $it['unit_price'],
            'qty'   => (int) $it['quantity'],
        ];
    }
    return array_values($orders);
}

/* ---------- pick-up slots (FR-03.2, FR-03.3) ---------- */
const SLOT_HOURS      = [9, 10, 11, 12, 14, 15, 16, 17];   // 9 AM - 6 PM, closed 1-2 PM for lunch
const SLOT_CAPACITY   = 10;                                 // max_orders for new slots
const BOOK_AHEAD_DAYS = 14;                                 // customers can pre-order up to 2 weeks ahead
const LEAD_MINUTES    = 30;                                 // a slot closes 30 minutes before it starts

/* Is $date (YYYY-MM-DD) a day customers may book? */
function bookable_date(string $date): bool
{
    if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $date)) return false;
    $today = date('Y-m-d');
    $last  = date('Y-m-d', strtotime('+' . BOOK_AHEAD_DAYS . ' days'));
    return $date >= $today && $date <= $last;
}

/* Creates the day's standard slots the first time anyone looks at that day. */
function ensure_slots(PDO $pdo, string $date): void
{
    $st = $pdo->prepare('INSERT IGNORE INTO pickup_slots (slot_date, start_time, end_time, max_orders) VALUES (?, ?, ?, ?)');
    foreach (SLOT_HOURS as $h) {
        $st->execute([$date, sprintf('%02d:00:00', $h), sprintf('%02d:00:00', $h + 1), SLOT_CAPACITY]);
    }
}

/* Has the slot closed for new orders? */
function slot_closed(string $date, string $startTime): bool
{
    return strtotime("$date $startTime") - LEAD_MINUTES * 60 <= time();
}
