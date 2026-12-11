<?php
/* ==========================================================
   api/menu.php - MENU_ITEM (FR-01.1, FR-01.3, FR-04.5)

   GET  api/menu.php           public: items on the menu (is_available = 1)
   GET  api/menu.php?all=1     admin/staff: every item, including hidden ones
   POST api/menu.php  (admin only, multipart form)
        action=save    id?, name, category, price, stock, description, available, image (file, optional)
        action=toggle  id            show / hide on the menu
        action=delete  id            delete, or hide if it is in past orders (SRS 4.5)
   ========================================================== */
require __DIR__ . '/_bootstrap.php';

const MAX_IMAGE_BYTES = 1024 * 1024;
const UPLOAD_DIR      = __DIR__ . '/../assets/images/uploads/';
const UPLOAD_URL      = 'assets/images/uploads/';

function menu_row(array $r): array
{
    return [
        'id'          => (string) $r['item_id'],
        'name'        => $r['item_name'],
        'category'    => $r['category_name'],
        'price'       => (float) $r['price'],
        'stock'       => (int) $r['stock_qty'],
        'description' => (string) $r['description'],
        'image'       => (string) $r['image_url'],
        'available'   => (bool) $r['is_available'],
    ];
}

function load_item(int $id): ?array
{
    global $pdo;
    $st = $pdo->prepare('SELECT m.*, c.category_name FROM menu_items m
                         JOIN categories c ON c.category_id = m.category_id WHERE m.item_id = ?');
    $st->execute([$id]);
    $r = $st->fetch();
    return $r ?: null;
}

/* ---------- GET ---------- */
if (method() === 'GET') {
    $sql = 'SELECT m.*, c.category_name FROM menu_items m
            JOIN categories c ON c.category_id = m.category_id';
    $all = !empty($_GET['all']);
    if ($all) {
        require_role(['admin', 'staff']);
    } else {
        $sql .= ' WHERE m.is_available = 1';
    }
    $sql .= ' ORDER BY m.item_id';
    $rows = $pdo->query($sql)->fetchAll();
    json_out(['ok' => true, 'items' => array_map('menu_row', $rows)]);
}

/* ---------- POST ---------- */
require_post();
require_role(['admin']);
$action = str_in('action', 20);
$id     = (int) str_in('id', 11);

if ($action === 'toggle') {
    $item = load_item($id) ?? fail('That item no longer exists.', 404);
    $pdo->prepare('UPDATE menu_items SET is_available = 1 - is_available WHERE item_id = ?')->execute([$id]);
    json_out(['ok' => true, 'item' => menu_row(load_item($id))]);
}

if ($action === 'delete') {
    $item = load_item($id) ?? fail('That item no longer exists.', 404);
    $used = $pdo->prepare('SELECT COUNT(*) FROM order_items WHERE item_id = ?');
    $used->execute([$id]);
    if ((int) $used->fetchColumn() > 0) {
        // Past orders still point at this item, so archive (hide) it instead (Data Dictionary 4.5).
        $pdo->prepare('UPDATE menu_items SET is_available = 0 WHERE item_id = ?')->execute([$id]);
        json_out(['ok' => true, 'archived' => true]);
    }
    $pdo->prepare('DELETE FROM menu_items WHERE item_id = ?')->execute([$id]);
    if (str_starts_with((string) $item['image_url'], UPLOAD_URL)) {
        @unlink(UPLOAD_DIR . basename($item['image_url']));
    }
    json_out(['ok' => true, 'archived' => false]);
}

if ($action !== 'save') fail('Unknown action.');

/* ---- save (add or edit): re-check everything on the server ---- */
$errors = [];
$name   = str_in('name', 100);
$cat    = str_in('category', 50);
$price  = str_in('price', 10);
$stock  = str_in('stock', 10);
$desc   = str_in('description', 240);
$avail  = in_array(str_in('available', 5), ['1', 'true', 'on'], true) ? 1 : 0;

if (mb_strlen($name) < 3)                                   $errors['itemName']  = 'Use at least 3 characters.';
elseif (preg_match('/[<>]/', $name))                         $errors['itemName']  = 'Do not use < or > in the name.';
if (!in_array($cat, CATEGORIES, true))                       $errors['itemCategory'] = 'Choose a category.';
if (!preg_match('/^\d+(\.\d{1,2})?$/', $price) || $price < 0.5 || $price > 999)
                                                             $errors['itemPrice'] = 'Price must be RM 0.50 to RM 999, up to 2 decimal places.';
if (!preg_match('/^\d+$/', $stock) || (int) $stock > 9999)   $errors['itemStock'] = 'Stock must be a whole number from 0 to 9999.';

if (!isset($errors['itemName'])) {
    $dup = $pdo->prepare('SELECT COUNT(*) FROM menu_items WHERE item_name = ? AND item_id <> ?');
    $dup->execute([$name, $id]);
    if ((int) $dup->fetchColumn() > 0) $errors['itemName'] = 'Another item already has this name.';
}

$existing = null;
if ($id) {
    $existing = load_item($id) ?? fail('That item no longer exists.', 404);
}

/* Image upload: check size, real MIME type and that it is a real image. */
$imagePath = $existing['image_url'] ?? null;
$file = $_FILES['image'] ?? null;
if ($file && $file['error'] !== UPLOAD_ERR_NO_FILE) {
    $allowed = ['image/jpeg' => 'jpg', 'image/png' => 'png', 'image/webp' => 'webp'];
    if ($file['error'] !== UPLOAD_ERR_OK) {
        $errors['itemImage'] = 'The image could not be uploaded. Try a smaller file.';
    } elseif ($file['size'] > MAX_IMAGE_BYTES) {
        $errors['itemImage'] = 'That image is over 1 MB. Choose a smaller one.';
    } else {
        $mime = (new finfo(FILEINFO_MIME_TYPE))->file($file['tmp_name']);
        if (!isset($allowed[$mime]) || @getimagesize($file['tmp_name']) === false) {
            $errors['itemImage'] = 'Choose a JPG, PNG or WebP image.';
        } elseif (!$errors) {
            if (!is_dir(UPLOAD_DIR)) mkdir(UPLOAD_DIR, 0755, true);
            $fileName = 'item_' . bin2hex(random_bytes(8)) . '.' . $allowed[$mime];   // never trust the user's file name
            if (!move_uploaded_file($file['tmp_name'], UPLOAD_DIR . $fileName)) {
                $errors['itemImage'] = 'The image could not be saved on the server.';
            } else {
                if ($imagePath && str_starts_with($imagePath, UPLOAD_URL)) @unlink(UPLOAD_DIR . basename($imagePath));
                $imagePath = UPLOAD_URL . $fileName;
            }
        }
    }
}

if ($errors) fail('Please fix the highlighted fields.', 422, ['errors' => $errors]);

$catId = $pdo->prepare('SELECT category_id FROM categories WHERE category_name = ?');
$catId->execute([$cat]);
$categoryId = (int) $catId->fetchColumn();

if ($existing) {
    $st = $pdo->prepare('UPDATE menu_items SET category_id = ?, item_name = ?, description = ?, price = ?,
                         image_url = ?, stock_qty = ?, is_available = ? WHERE item_id = ?');
    $st->execute([$categoryId, $name, $desc, $price, $imagePath, (int) $stock, $avail, $id]);
} else {
    $st = $pdo->prepare('INSERT INTO menu_items (category_id, item_name, description, price, image_url, stock_qty, is_available)
                         VALUES (?, ?, ?, ?, ?, ?, ?)');
    $st->execute([$categoryId, $name, $desc, $price, $imagePath, (int) $stock, $avail]);
    $id = (int) $pdo->lastInsertId();
}

json_out(['ok' => true, 'item' => menu_row(load_item($id))]);
