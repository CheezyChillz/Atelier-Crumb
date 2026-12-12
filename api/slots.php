<?php
/* GET api/slots.php?date=YYYY-MM-DD
   Pick-up slots for one day with admin availability and live capacity.

   POST api/slots.php
   { action:'availability', availability:{'9:00–10:00 AM':'Available', ...} }
   Admin only. */
require __DIR__ . '/_bootstrap.php';
require_once __DIR__ . '/_orders_lib.php';

if (method() === 'POST') {
    require_post();
    require_role(['admin']);
    $action = str_in('action', 20);
    if ($action !== 'availability') fail('Unknown action.', 422);
    $availability = input()['availability'] ?? null;
    if (!is_array($availability)) fail('Choose slot availability.', 422);

    $settings = [];
    foreach (SLOT_HOURS as $hour) {
        $label = slot_label(sprintf('%02d:00:00', $hour), sprintf('%02d:00:00', $hour + 1));
        $status = $availability[$label] ?? null;
        if (!in_array($status, ['Available', 'Not available'], true)) {
            fail('Choose Available or Not available for every slot.', 422);
        }
        $settings[$label] = $status;
    }

    $pdo->beginTransaction();
    try {
        $save = $pdo->prepare(
            'INSERT INTO pickup_slot_settings (start_time, availability)
             VALUES (?, ?)
             ON DUPLICATE KEY UPDATE availability = VALUES(availability)'
        );
        foreach (SLOT_HOURS as $hour) {
            $label = slot_label(sprintf('%02d:00:00', $hour), sprintf('%02d:00:00', $hour + 1));
            $save->execute([sprintf('%02d:00:00', $hour), $settings[$label]]);
        }
        $pdo->commit();
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        throw $e;
    }
    json_out(['ok' => true, 'availability' => $settings]);
}

$date = (string) ($_GET['date'] ?? date('Y-m-d'));
if (!bookable_date($date)) fail('Choose a date from today up to ' . BOOK_AHEAD_DAYS . ' days ahead.', 422);
ensure_slots($pdo, $date);

$st = $pdo->prepare(
    "SELECT s.slot_id, s.start_time, s.end_time, s.max_orders,
            COALESCE(ps.availability, 'Available') AS availability,
            COUNT(o.order_id) AS booked
     FROM pickup_slots s
     LEFT JOIN orders o ON o.slot_id = s.slot_id AND o.order_status <> 'Cancelled'
     LEFT JOIN pickup_slot_settings ps ON ps.start_time = s.start_time
     WHERE s.slot_date = ?
     GROUP BY s.slot_id, s.start_time, s.end_time, s.max_orders, ps.availability
     ORDER BY s.start_time"
);
$st->execute([$date]);

$slots = [];
foreach ($st as $r) {
    $booked = (int) $r['booked'];
    $max    = (int) $r['max_orders'];
    $closed = slot_closed($date, $r['start_time']);
    $status = (string) $r['availability'];
    $slots[] = [
        'id'        => (int) $r['slot_id'],
        'label'     => slot_label($r['start_time'], $r['end_time']),
        'booked'    => $booked,
        'max'       => $max,
        'full'      => $booked >= $max,
        'closed'    => $closed,
        'status'    => $status,
        'available' => $status === 'Available' && !$closed && $booked < $max,
    ];
}

json_out([
    'ok'       => true,
    'date'     => $date,
    'today'    => date('Y-m-d'),
    'lastDate' => date('Y-m-d', strtotime('+' . BOOK_AHEAD_DAYS . ' days')),
    'slots'    => $slots,
]);
