<?php
/* GET api/slots.php?date=YYYY-MM-DD
   Pick-up slots for one day with how many orders each already has (FR-03.2, FR-03.3).
   Anyone can look; slots are created automatically for days customers may book. */
require __DIR__ . '/_bootstrap.php';
require_once __DIR__ . '/_orders_lib.php';

$date = (string) ($_GET['date'] ?? date('Y-m-d'));
if (!bookable_date($date)) {
    fail('Choose a date from today up to ' . BOOK_AHEAD_DAYS . ' days ahead.', 422);
}
ensure_slots($pdo, $date);

$st = $pdo->prepare(
    "SELECT s.slot_id, s.start_time, s.end_time, s.max_orders, COUNT(o.order_id) AS booked
     FROM pickup_slots s
     LEFT JOIN orders o ON o.slot_id = s.slot_id AND o.order_status <> 'Cancelled'
     WHERE s.slot_date = ?
     GROUP BY s.slot_id, s.start_time, s.end_time, s.max_orders
     ORDER BY s.start_time"
);
$st->execute([$date]);

$slots = [];
foreach ($st as $r) {
    $booked = (int) $r['booked'];
    $max    = (int) $r['max_orders'];
    $closed = slot_closed($date, $r['start_time']);
    $slots[] = [
        'id'        => (int) $r['slot_id'],
        'label'     => slot_label($r['start_time'], $r['end_time']),
        'booked'    => $booked,
        'max'       => $max,
        'full'      => $booked >= $max,
        'closed'    => $closed,
        'available' => !$closed && $booked < $max,
    ];
}

json_out([
    'ok'       => true,
    'date'     => $date,
    'today'    => date('Y-m-d'),
    'lastDate' => date('Y-m-d', strtotime('+' . BOOK_AHEAD_DAYS . ' days')),
    'slots'    => $slots,
]);
