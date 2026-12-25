<?php
require __DIR__ . '/store.php';

function kp_order_path() {
    return kp_data_dir() . '/order.json';
}

function kp_read_order() {
    $path = kp_order_path();
    if (!is_file($path)) {
        return [];
    }
    $data = json_decode((string)file_get_contents($path), true);
    if (!is_array($data)) {
        return [];
    }
    $ids = [];
    foreach ($data as $id) {
        if (kp_valid_id((string)$id) && !in_array((string)$id, $ids, true)) {
            $ids[] = (string)$id;
        }
    }
    return $ids;
}

function kp_write_order($ids) {
    $clean = [];
    foreach ($ids as $id) {
        $id = (string)$id;
        if (kp_valid_id($id) && !in_array($id, $clean, true)) {
            $clean[] = $id;
        }
    }
    if (file_put_contents(kp_order_path(), json_encode($clean), LOCK_EX) === false) {
        throw new RuntimeException('Не удалось сохранить порядок карточек.');
    }
}

function kp_order_put_first($id) {
    $ids = array_values(array_filter(kp_read_order(), function ($item) use ($id) {
        return $item !== $id;
    }));
    array_unshift($ids, $id);
    kp_write_order($ids);
}

function kp_order_remove($id) {
    kp_write_order(array_values(array_filter(kp_read_order(), function ($item) use ($id) {
        return $item !== $id;
    })));
}

function kp_list_favorites() {
    $items = [];
    foreach (scandir(kp_favorites_dir()) as $name) {
        $meta = kp_load_meta(kp_favorites_dir(), $name);
        if (!$meta) {
            continue;
        }
        $items[] = kp_card_meta($meta);
    }
    $order = kp_read_order();
    $ids = [];
    foreach ($items as $item) {
        $ids[] = $item['id'];
    }
    $missing = [];
    foreach ($items as $item) {
        if (!in_array($item['id'], $order, true)) {
            $missing[] = $item;
        }
    }
    if ($missing) {
        usort($missing, function ($a, $b) {
            $left = $a['updatedAt'] !== '' ? $a['updatedAt'] : $a['createdAt'];
            $right = $b['updatedAt'] !== '' ? $b['updatedAt'] : $b['createdAt'];
            return strcmp($right, $left);
        });
        foreach ($missing as $item) {
            $order[] = $item['id'];
        }
        kp_write_order($order);
    }
    $order = array_values(array_filter($order, function ($id) use ($ids) {
        return in_array($id, $ids, true);
    }));
    $rank = array_flip($order);
    usort($items, function ($a, $b) use ($rank) {
        return ($rank[$a['id']] ?? 0) <=> ($rank[$b['id']] ?? 0);
    });
    return $items;
}

function kp_delete_favorite($id) {
    if (!kp_delete_record(kp_favorites_dir(), $id)) {
        return false;
    }
    kp_order_remove($id);
    return true;
}

function kp_create_favorite() {
    $payload = kp_request_payload();
    $dir = null;
    try {
        do {
            $id = bin2hex(random_bytes(8));
            $dir = kp_favorites_dir() . '/' . $id;
        } while (is_dir($dir));
        if (!mkdir($dir, 0755, true) && !is_dir($dir)) {
            throw new RuntimeException('Не удалось создать папку для КП.');
        }
        $files = kp_install_images($dir, $payload['images']);
        $meta = kp_record_meta($id, $payload, $files, null);
        kp_write_meta($dir . '/meta.json', $meta);
        kp_order_put_first($id);
        kp_json(['ok' => true, 'item' => kp_card_meta($meta)]);
    } catch (Throwable $e) {
        if ($dir) {
            kp_rrmdir($dir);
        }
        kp_json(['ok' => false, 'error' => $e->getMessage()], 400);
    }
}

function kp_update_favorite($id) {
    if (!kp_valid_id($id)) {
        kp_json(['ok' => false, 'error' => 'Сохранённое КП не найдено.'], 404);
    }
    $dir = kp_favorites_dir() . '/' . $id;
    $previous = kp_load_meta(kp_favorites_dir(), $id);
    if (!$previous || !is_dir($dir)) {
        kp_json(['ok' => false, 'error' => 'Сохранённое КП не найдено.'], 404);
    }
    $payload = kp_request_payload();
    try {
        $files = kp_install_images($dir, $payload['images']);
        $meta = kp_record_meta($id, $payload, $files, $previous);
        kp_write_meta($dir . '/meta.json', $meta);
        kp_json(['ok' => true, 'item' => kp_card_meta($meta)]);
    } catch (Throwable $e) {
        kp_json(['ok' => false, 'error' => $e->getMessage()], 400);
    }
}

function kp_copy_name($name) {
    $suffix = ' (копия)';
    $base = trim((string)$name);
    if ($base === '') {
        return '(копия)';
    }
    $max = 120;
    if (function_exists('mb_strlen') && mb_strlen($base . $suffix) > $max) {
        $base = rtrim(mb_substr($base, 0, $max - mb_strlen($suffix)));
    } elseif (!function_exists('mb_strlen') && strlen($base . $suffix) > $max) {
        $base = rtrim(substr($base, 0, $max - strlen($suffix)));
    }
    return $base . $suffix;
}

function kp_copy_named_file($fromDir, $toDir, $name) {
    if (!is_string($name) || !kp_safe_image_name($name)) {
        return null;
    }
    $from = $fromDir . '/' . $name;
    if (!is_file($from)) {
        return null;
    }
    if (!copy($from, $toDir . '/' . $name)) {
        throw new RuntimeException('Не удалось скопировать изображения.');
    }
    return $name;
}

function kp_copy_files($fromDir, $toDir, $files) {
    $files = is_array($files) ? $files : [];
    $out = ['hero' => null, 'plans' => [], 'photos' => []];
    $out['hero'] = kp_copy_named_file($fromDir, $toDir, $files['hero'] ?? null);
    foreach (['plans', 'photos'] as $key) {
        $list = $files[$key] ?? [];
        if (!is_array($list)) {
            continue;
        }
        foreach ($list as $name) {
            $copied = kp_copy_named_file($fromDir, $toDir, $name);
            if ($copied) {
                $out[$key][] = $copied;
            }
        }
    }
    return $out;
}

function kp_copy_favorite($id) {
    if (!kp_valid_id($id)) {
        kp_json(['ok' => false, 'error' => 'Сохранённое КП не найдено.'], 404);
    }
    $source = kp_load_meta(kp_favorites_dir(), $id);
    $sourceDir = kp_favorites_dir() . '/' . $id;
    if (!$source || !is_dir($sourceDir)) {
        kp_json(['ok' => false, 'error' => 'Сохранённое КП не найдено.'], 404);
    }
    $dir = null;
    try {
        do {
            $newId = bin2hex(random_bytes(8));
            $dir = kp_favorites_dir() . '/' . $newId;
        } while (is_dir($dir));
        if (!mkdir($dir, 0755, true) && !is_dir($dir)) {
            throw new RuntimeException('Не удалось создать папку для КП.');
        }
        $files = kp_copy_files($sourceDir, $dir, $source['files'] ?? []);
        $form = is_array($source['form'] ?? null) ? $source['form'] : [];
        $form['client'] = kp_copy_name($form['client'] ?? ($source['client'] ?? ''));
        $phone = kp_decrypt_phone($source['phoneEnc'] ?? '', $id);
        $now = date('c');
        $meta = [
            'id' => $newId,
            'createdAt' => $now,
            'updatedAt' => $now,
            'comment' => (string)($source['comment'] ?? ''),
            'sourceUrl' => (string)($source['sourceUrl'] ?? ''),
            'client' => $form['client'],
            'projectName' => (string)($form['projectName'] ?? ($source['projectName'] ?? '')),
            'manager' => (string)($form['manager'] ?? ($source['manager'] ?? '')),
            'date' => (string)($form['date'] ?? ($source['date'] ?? '')),
            'phoneEnc' => kp_encrypt_phone($phone, $newId),
            'color' => kp_normalize_color($source['color'] ?? ''),
            'archived' => false,
            'form' => $form,
            'files' => $files,
        ];
        kp_write_meta($dir . '/meta.json', $meta);
        kp_order_put_first($newId);
        kp_json(['ok' => true, 'item' => kp_card_meta($meta)]);
    } catch (Throwable $e) {
        if ($dir) {
            kp_rrmdir($dir);
        }
        kp_json(['ok' => false, 'error' => $e->getMessage()], 400);
    }
}

function kp_set_color($id) {
    if (!kp_valid_id($id)) {
        kp_json(['ok' => false, 'error' => 'Сохранённое КП не найдено.'], 404);
    }
    $meta = kp_load_meta(kp_favorites_dir(), $id);
    if (!$meta) {
        kp_json(['ok' => false, 'error' => 'Сохранённое КП не найдено.'], 404);
    }
    $body = json_decode((string)file_get_contents('php://input'), true);
    if (!is_array($body)) {
        $body = [];
    }
    $meta['color'] = kp_normalize_color($body['color'] ?? '');
    kp_write_meta(kp_favorites_dir() . '/' . $id . '/meta.json', $meta);
    kp_json(['ok' => true, 'item' => kp_card_meta($meta)]);
}

function kp_set_archived($id) {
    if (!kp_valid_id($id)) {
        kp_json(['ok' => false, 'error' => 'Сохранённое КП не найдено.'], 404);
    }
    $meta = kp_load_meta(kp_favorites_dir(), $id);
    if (!$meta) {
        kp_json(['ok' => false, 'error' => 'Сохранённое КП не найдено.'], 404);
    }
    $body = json_decode((string)file_get_contents('php://input'), true);
    if (!is_array($body)) {
        $body = [];
    }
    $meta['archived'] = !empty($body['archived']);
    kp_write_meta(kp_favorites_dir() . '/' . $id . '/meta.json', $meta);
    kp_json(['ok' => true, 'item' => kp_card_meta($meta)]);
}

function kp_reorder() {
    $body = json_decode((string)file_get_contents('php://input'), true);
    $incoming = is_array($body) ? ($body['ids'] ?? null) : null;
    if (!is_array($incoming)) {
        kp_json(['ok' => false, 'error' => 'Некорректный порядок.'], 400);
    }
    $known = [];
    foreach (scandir(kp_favorites_dir()) as $name) {
        if (kp_valid_id($name) && is_file(kp_favorites_dir() . '/' . $name . '/meta.json')) {
            $known[$name] = true;
        }
    }
    $clean = [];
    foreach ($incoming as $id) {
        $id = (string)$id;
        if (isset($known[$id]) && !in_array($id, $clean, true)) {
            $clean[] = $id;
        }
    }
    $order = kp_read_order();
    foreach (array_keys($known) as $id) {
        if (!in_array($id, $order, true)) {
            $order[] = $id;
        }
    }
    $order = array_values(array_filter($order, function ($id) use ($known) {
        return isset($known[$id]);
    }));
    $pending = array_flip($clean);
    $index = 0;
    foreach ($order as $i => $id) {
        if (isset($pending[$id])) {
            $order[$i] = $clean[$index];
            $index++;
        }
    }
    kp_write_order(array_values($order));
    kp_json(['ok' => true]);
}

if (realpath((string)($_SERVER['SCRIPT_FILENAME'] ?? '')) !== __FILE__) {
    return;
}

try {
    kp_require_auth();
    $method = (string)($_SERVER['REQUEST_METHOD'] ?? 'GET');
    $action = (string)($_GET['action'] ?? '');
    $id = (string)($_GET['id'] ?? '');

    if ($method === 'GET' && $id === '') {
        kp_json(['ok' => true, 'items' => kp_list_favorites()]);
    }
    if ($method === 'GET') {
        $item = kp_read_record(kp_favorites_dir(), $id);
        if (!$item) {
            kp_json(['ok' => false, 'error' => 'Сохранённое КП не найдено.'], 404);
        }
        kp_json(['ok' => true, 'item' => $item]);
    }
    if ($method === 'POST' && $action === 'copy') {
        kp_copy_favorite($id);
    }
    if ($method === 'POST' && $action === 'delete') {
        if (!kp_delete_favorite($id)) {
            kp_json(['ok' => false, 'error' => 'Сохранённое КП не найдено.'], 404);
        }
        kp_json(['ok' => true]);
    }
    if ($method === 'POST' && $action === 'color') {
        kp_set_color($id);
    }
    if ($method === 'POST' && $action === 'archive') {
        kp_set_archived($id);
    }
    if ($method === 'POST' && $action === 'reorder') {
        kp_reorder();
    }
    if ($method === 'POST' && $id !== '') {
        kp_update_favorite($id);
    }
    if ($method === 'POST') {
        kp_create_favorite();
    }
    kp_json(['ok' => false, 'error' => 'Неизвестный запрос.'], 405);
} catch (Throwable $e) {
    kp_json(['ok' => false, 'error' => $e->getMessage()], 500);
}
