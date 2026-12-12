<?php
/* ==========================================================
   api/checkout.php - place an order (FR-03.1 to FR-03.9)

   POST api/checkout.php
     { items: [{id, qty}], orderType, slotId, notes, paymentMethod }

   Members only (C-11). Prices and stock always come from the database,
   never from the browser. The order, its items, the dummy payment and the
   stock update are saved in ONE transaction with the menu rows and the
   slot locked, so two people can never buy the last piece (NFR-18).
   The confirmation email is sent after the order is saved; if it fails
   the order still stands (NFR-19).
   ========================================================== */
require __DIR__ . '/_bootstrap.php';
require_once __DIR__ . '/_orders_lib.php';
require_once __DIR__ . '/_mailer.php';

require_post();
$me = require_role(['customer']);

const PAYMENT_METHODS = ['Card', 'Online Banking', 'E-Wallet'];

/* ---------- read and tidy the request ---------- */
$in      = input();
$orderType = str_in('orderType', 20) ?: 'Take-out';
$slotId  = $orderType === 'Take-out' ? (int) ($in['slotId'] ?? 0) : null;
$notes   = str_in('notes', 500);
$method  = str_in('paymentMethod', 30) ?: 'Card';
$rawItems = is_array($in['items'] ?? null) ? $in['items'] : [];

if (!in_array($method, PAYMENT_METHODS, true)) fail('Choose a payment method.', 422);
if (!in_array($orderType, ['Dine-in', 'Take-out'], true)) fail('Choose Dine-in or Take-out.', 422);

$wanted = [];                                   // item_id => quantity (duplicates merged)
foreach ($rawItems as $it) {
    $id  = (int) ($it['id'] ?? 0);
    $qty = (int) ($it['qty'] ?? 0);
    if ($id <= 0 || $qty <= 0) continue;
    $wanted[$id] = ($wanted[$id] ?? 0) + $qty;
}
if (!$wanted)            fail('Your cart is empty.', 422);
if (count($wanted) > 30) fail('Too many different items in one order.', 422);
foreach ($wanted as $qty) if ($qty > 99) fail('Please order at most 99 of one item.', 422);
if ($orderType === 'Take-out' && $slotId <= 0) fail('Choose an available pick-up slot.', 422, ['field' => 'slot']);

/* ---------- save everything in one transaction ---------- */
$pdo->beginTransaction();
try {
    if ($orderType === 'Take-out') {
        // Lock the slot so two checkouts cannot both take its last place.
        $st = $pdo->prepare(
            'SELECT s.slot_id, s.slot_date, s.start_time, s.end_time, s.max_orders,
                    COALESCE(ps.availability, \'Available\') AS availability
             FROM pickup_slots s
             LEFT JOIN pickup_slot_settings ps ON ps.start_time = s.start_time
             WHERE s.slot_id = ? FOR UPDATE'
        );
        $st->execute([$slotId]);
        $slot = $st->fetch();
        if (!$slot || $slot['availability'] !== 'Available'
            || !bookable_date($slot['slot_date']) || slot_closed($slot['slot_date'], $slot['start_time'])) {
            $pdo->rollBack();
            fail('That pick-up slot is no longer available. Please choose another.', 409, ['field' => 'slot']);
        }
        $cnt = $pdo->prepare("SELECT COUNT(*) FROM orders WHERE slot_id = ? AND order_status <> 'Cancelled'");
        $cnt->execute([$slotId]);
        if ((int) $cnt->fetchColumn() >= (int) $slot['max_orders']) {
            $pdo->rollBack();
            fail('That pick-up slot just filled up. Please choose another.', 409, ['field' => 'slot']);
        }
    }

    // Lock the menu rows and check every line against real stock.
    $ids = array_keys($wanted);
    $marks = implode(',', array_fill(0, count($ids), '?'));
    $st = $pdo->prepare("SELECT item_id, item_name, price, stock_qty, is_available FROM menu_items WHERE item_id IN ($marks) FOR UPDATE");
    $st->execute($ids);
    $menu = [];
    foreach ($st as $r) $menu[(int) $r['item_id']] = $r;

    $problems = [];
    $total = 0.0;
    foreach ($wanted as $id => $qty) {
        $m = $menu[$id] ?? null;
        if (!$m || !(int) $m['is_available']) {
            $problems[] = ['id' => (string) $id, 'name' => $m['item_name'] ?? 'An item', 'stock' => 0,
                           'msg' => ($m['item_name'] ?? 'An item') . ' is no longer on the menu.'];
        } elseif ((int) $m['stock_qty'] < $qty) {
            $left = (int) $m['stock_qty'];
            $problems[] = ['id' => (string) $id, 'name' => $m['item_name'], 'stock' => $left,
                           'msg' => $left > 0 ? "Only $left {$m['item_name']} left." : "{$m['item_name']} is sold out."];
        } else {
            $total += $qty * (float) $m['price'];
        }
    }
    if ($problems) {
        $pdo->rollBack();
        fail(implode(' ', array_column($problems, 'msg')) . ' Your cart has been updated.', 409, ['stock' => $problems]);
    }
    $total = round($total, 2);

    // Order number like AC-261212-4821 (unique).
    $exists = $pdo->prepare('SELECT COUNT(*) FROM orders WHERE order_no = ?');
    do {
        $orderNo = 'AC-' . date('ymd') . '-' . random_int(1000, 9999);
        $exists->execute([$orderNo]);
    } while ((int) $exists->fetchColumn() > 0);

    $pdo->prepare('INSERT INTO orders (order_no, user_id, slot_id, order_type, order_notes, total_amount, order_status)
                   VALUES (?, ?, ?, ?, ?, ?, ?)')
        ->execute([$orderNo, $me['user_id'], $slotId, $orderType, $notes !== '' ? $notes : null, $total, 'Received']);
    $orderId = (int) $pdo->lastInsertId();

    $addItem = $pdo->prepare('INSERT INTO order_items (order_id, item_id, quantity, unit_price) VALUES (?, ?, ?, ?)');
    $takeStock = $pdo->prepare('UPDATE menu_items SET stock_qty = stock_qty - ? WHERE item_id = ? AND stock_qty >= ?');
    foreach ($wanted as $id => $qty) {
        $addItem->execute([$orderId, $id, $qty, $menu[$id]['price']]);   // price at the time of ordering
        $takeStock->execute([$qty, $id, $qty]);                           // FR-03.7
        if ($takeStock->rowCount() !== 1) throw new RuntimeException('Stock changed during checkout.');
    }

    // Dummy payment (A-03): no card details are ever sent or stored (FR-03.5).
    $pdo->prepare("INSERT INTO payments (order_id, payment_method, amount, payment_status, transaction_ref, paid_at)
                   VALUES (?, ?, ?, 'Paid', ?, NOW())")
        ->execute([$orderId, $method, $total, 'DEMO-' . strtoupper(bin2hex(random_bytes(5)))]);

    $pdo->commit();
} catch (Throwable $e) {
    if ($pdo->inTransaction()) $pdo->rollBack();
    throw $e;
}

$order = fetch_orders($pdo, 'WHERE o.order_id = ?', [$orderId])[0];

/* Send the receipt now if the server lets us finish the response first (faster checkout);
   otherwise send it before answering. Either way the order is already saved. */
$response = json_encode(['ok' => true, 'order' => $order], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
if (function_exists('fastcgi_finish_request')) {
    http_response_code(200);
    echo $response;
    session_write_close();
    fastcgi_finish_request();
    send_order_email($pdo, $orderId, 'Order Confirmation');      // FR-03.9
    exit;
}
send_order_email($pdo, $orderId, 'Order Confirmation');
http_response_code(200);
echo $response;
