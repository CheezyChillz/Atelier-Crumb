<?php
/* GET api/session.php - who is logged in right now?
   { ok: true, user: {...} } or { ok: true, user: null } */
require __DIR__ . '/_bootstrap.php';

$u = current_user();
json_out(['ok' => true, 'user' => $u ? public_user($u) : null]);
