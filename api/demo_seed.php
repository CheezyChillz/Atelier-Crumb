<?php
/* ==========================================================
   api/demo_seed.php - "Reset demo data" button on the admin dashboard.
   Admin only. Replaces ALL orders with about two months of sample
   orders so the charts, reports and baking plan have data
   (NFR-05 asks for 100+ sample transactions). Also makes sure
   pick-up slots exist from 60 days ago to 14 days ahead and adds
   six sample customers (password Demo1!). Menu items are not touched.
   ========================================================== */
require __DIR__ . '/_bootstrap.php';
require_post();
require_role(['admin']);

set_time_limit(60);
mt_srand(20261210);                          // same sample data every time
$rand = fn () => mt_rand() / mt_getrandmax();

const SLOT_HOURS = [9, 10, 11, 12, 14, 15, 16, 17];   // closed 1-2 PM
$customers = [
    ['Victoria Ngui', 'victoria@ateliercrumb.test', '012-3456789'],
    ['Aiman Hakim',   'aiman@example.test',         '013-8812345'],
    ['Grace Lim',     'grace@example.test',         '016-2233445'],
    ['Nurul Izzah',   'nurul@example.test',         '019-7788123'],
    ['Jason Ting',    'jason@example.test',         '014-5566778'],
    ['Melissa Jong',  'melissa@example.test',       '017-9900112'],
];
$notes = ['No nuts please.', 'Less sugar for the latte.', 'Birthday - please add a candle.', 'Oat milk instead of dairy.'];

$pdo->beginTransaction();
try {
    /* sample customers */
    $hash = password_hash('Demo1!', PASSWORD_DEFAULT);
    $addUser = $pdo->prepare("INSERT IGNORE INTO users (full_name, email, phone, password_hash, role, status, created_at)
                              VALUES (?, ?, ?, ?, 'customer', ?, ?)");
    foreach ($customers as $i => $c) {
        $addUser->execute([$c[0], $c[1], $c[2], $hash, $i === 5 ? 'inactive' : 'active', sprintf('2026-11-%02d 10:00:00', 5 + $i * 3)]);
    }
    $ids = $pdo->prepare('SELECT user_id FROM users WHERE email = ?');
    $customerIds = [];
    foreach ($customers as $c) { $ids->execute([$c[1]]); $customerIds[] = (int) $ids->fetchColumn(); }

    /* pick-up slots: 60 days back to 14 days ahead */
    $today = new DateTimeImmutable('today', new DateTimeZone('Asia/Kuala_Lumpur'));
    $addSlot = $pdo->prepare('INSERT IGNORE INTO pickup_slots (slot_date, start_time, end_time, max_orders) VALUES (?, ?, ?, 10)');
    for ($d = -60; $d <= 14; $d++) {
        $date = $today->modify("$d day")->format('Y-m-d');
        foreach (SLOT_HOURS as $h) $addSlot->execute([$date, sprintf('%02d:00:00', $h), sprintf('%02d:00:00', $h + 1)]);
    }
    $slotId = $pdo->prepare('SELECT slot_id FROM pickup_slots WHERE slot_date = ? AND start_time = ?');

    /* menu with popularity weights so "top-selling" has a clear shape */
    $menu = $pdo->query('SELECT item_id, price FROM menu_items ORDER BY item_id')->fetchAll();
    if (!$menu) throw new RuntimeException('Add menu items first.');
    $weights = [9, 6, 8, 5, 4, 3, 3, 4, 5, 2, 4, 3, 6, 3, 5];
    $weighted = [];
    foreach ($menu as $i => $m) for ($k = 0; $k < ($weights[$i] ?? 2); $k++) $weighted[] = $m;
    $pick = fn (array $a) => $a[(int) floor($rand() * count($a))];

    /* wipe old orders (order_items, payments and emails go with them: ON DELETE CASCADE) */
    $pdo->exec('DELETE FROM orders');

    $addOrder = $pdo->prepare('INSERT INTO orders (order_no, user_id, slot_id, order_notes, total_amount, order_status, created_at)
                               VALUES (?, ?, ?, ?, ?, ?, ?)');
    $addItem  = $pdo->prepare('INSERT INTO order_items (order_id, item_id, quantity, unit_price) VALUES (?, ?, ?, ?)');
    $addPay   = $pdo->prepare("INSERT INTO payments (order_id, payment_method, amount, payment_status, transaction_ref, paid_at)
                               VALUES (?, ?, ?, ?, ?, ?)");

    $counter = 1001;
    for ($d = -60; $d <= 1; $d++) {
        $day = $today->modify("$d day");
        $weekend = in_array((int) $day->format('w'), [0, 6], true);
        $count = $d > 0 ? 5 : ($d === 0 ? 11 : ($weekend ? 7 : 4) + (int) floor($rand() * 5));
        for ($n = 0; $n < $count; $n++) {
            $slotIndex = (int) floor($rand() * count(SLOT_HOURS));
            $lines = [];
            $lineCount = 1 + (int) floor($rand() * 3);
            for ($l = 0; $l < $lineCount; $l++) {
                $m = $pick($weighted);
                $id = (int) $m['item_id'];
                if (isset($lines[$id])) $lines[$id]['qty']++;
                else $lines[$id] = ['qty' => 1 + (int) floor($rand() * 3), 'price' => (float) $m['price']];
            }
            $total = round(array_sum(array_map(fn ($x) => $x['qty'] * $x['price'], $lines)), 2);

            if ($d < 0)       $status = $rand() < 0.06 ? 'Cancelled' : 'Collected';
            elseif ($d === 0) $status = $slotIndex < 3 ? ($rand() < 0.5 ? 'Collected' : 'Ready for Pick-up')
                                                       : $pick(['Received', 'Received', 'Preparing', 'Ready for Pick-up']);
            else              $status = 'Received';

            $created = $day->modify($d > 0 ? '-1 day' : '+0 day')
                            ->setTime(7 + (int) floor($rand() * 9), (int) floor($rand() * 60));
            $slotId->execute([$day->format('Y-m-d'), sprintf('%02d:00:00', SLOT_HOURS[$slotIndex])]);
            $note = $rand() < 0.12 ? $pick($notes) : null;

            $addOrder->execute([(string) $counter, $pick($customerIds), (int) $slotId->fetchColumn(), $note, $total, $status, $created->format('Y-m-d H:i:s')]);
            $orderId = (int) $pdo->lastInsertId();
            foreach ($lines as $itemId => $x) $addItem->execute([$orderId, $itemId, $x['qty'], $x['price']]);
            $addPay->execute([$orderId, $pick(['Card', 'Online Banking', 'E-Wallet']), $total,
                              $status === 'Cancelled' ? 'Refunded' : 'Paid', 'DEMO-' . $counter, $created->format('Y-m-d H:i:s')]);
            $counter++;
        }
    }
    $pdo->commit();
} catch (Throwable $e) {
    if ($pdo->inTransaction()) $pdo->rollBack();
    throw $e;
}

json_out(['ok' => true, 'orders' => $counter - 1001]);
