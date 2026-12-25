<?php
require __DIR__ . '/store.php';

function kp_history_expired($meta, $now) {
    $created = strtotime((string)($meta['createdAt'] ?? ''));
    if (!$created) {
        return false;
    }
    return $created < $now - 30 * 86400;
}

function kp_purge_history() {
    $now = time();
    $root = kp_history_dir();
    foreach (scandir($root) as $name) {
        $meta = kp_load_meta($root, $name);
        if (!$meta) {
            continue;
        }
        if (kp_history_expired($meta, $now)) {
            kp_delete_record($root, $name);
        }
    }
}

function kp_list_history() {
    kp_purge_history();
    $items = [];
    foreach (scandir(kp_history_dir()) as $name) {
        $meta = kp_load_meta(kp_history_dir(), $name);
        if (!$meta) {
            continue;
        }
        $items[] = kp_card_meta($meta);
    }
    usort($items, function ($a, $b) {
        $left = $a['createdAt'] !== '' ? $a['createdAt'] : $a['updatedAt'];
        $right = $b['createdAt'] !== '' ? $b['createdAt'] : $b['updatedAt'];
        return strcmp($right, $left);
    });
    return $items;
}

function kp_create_history() {
    kp_purge_history();
    $payload = kp_request_payload();
    $dir = null;
    try {
        do {
            $id = bin2hex(random_bytes(8));
            $dir = kp_history_dir() . '/' . $id;
        } while (is_dir($dir));
        if (!mkdir($dir, 0755, true) && !is_dir($dir)) {
            throw new RuntimeException('Не удалось создать папку для истории.');
        }
        $files = kp_install_images($dir, $payload['images']);
        $meta = kp_record_meta($id, $payload, $files, null);
        kp_write_meta($dir . '/meta.json', $meta);
        kp_json(['ok' => true, 'item' => kp_card_meta($meta)]);
    } catch (Throwable $e) {
        if ($dir) {
            kp_rrmdir($dir);
        }
        kp_json(['ok' => false, 'error' => $e->getMessage()], 400);
    }
}

function kp_update_history($id) {
    if (!kp_valid_id($id)) {
        kp_json(['ok' => false, 'error' => 'КП в истории не найдено.'], 404);
    }
    kp_purge_history();
    $dir = kp_history_dir() . '/' . $id;
    $previous = kp_load_meta(kp_history_dir(), $id);
    if (!$previous || !is_dir($dir)) {
        kp_json(['ok' => false, 'error' => 'КП в истории не найдено.'], 404);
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

if (realpath((string)($_SERVER['SCRIPT_FILENAME'] ?? '')) !== __FILE__) {
    return;
}

try {
    kp_require_auth();
    $method = (string)($_SERVER['REQUEST_METHOD'] ?? 'GET');
    $action = (string)($_GET['action'] ?? '');
    $id = (string)($_GET['id'] ?? '');

    if ($method === 'GET' && $id === '') {
        kp_json(['ok' => true, 'items' => kp_list_history()]);
    }
    if ($method === 'GET') {
        kp_purge_history();
        $item = kp_read_record(kp_history_dir(), $id);
        if (!$item) {
            kp_json(['ok' => false, 'error' => 'КП в истории не найдено.'], 404);
        }
        kp_json(['ok' => true, 'item' => $item]);
    }
    if ($method === 'POST' && $action === 'delete') {
        if (!kp_delete_record(kp_history_dir(), $id)) {
            kp_json(['ok' => false, 'error' => 'КП в истории не найдено.'], 404);
        }
        kp_json(['ok' => true]);
    }
    if ($method === 'POST' && $id !== '') {
        kp_update_history($id);
    }
    if ($method === 'POST') {
        kp_create_history();
    }
    kp_json(['ok' => false, 'error' => 'Неизвестный запрос.'], 405);
} catch (Throwable $e) {
    kp_json(['ok' => false, 'error' => $e->getMessage()], 500);
}
