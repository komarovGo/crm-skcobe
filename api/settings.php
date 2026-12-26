<?php
require __DIR__ . '/crm.php';

try {
    kp_require_auth();
    $method = (string)($_SERVER['REQUEST_METHOD'] ?? 'GET');
    if ($method === 'GET') {
        $settings = kp_read_settings();
        kp_json(['ok' => true, 'stages' => $settings['stages'], 'tagOrder' => $settings['tagOrder']]);
    }
    if ($method !== 'POST') {
        kp_json(['ok' => false, 'error' => 'Неизвестный запрос.'], 405);
    }
    $body = kp_json_body();
    if (!isset($body['stages']) && isset($body['tagOrder'])) {
        $settings = kp_read_settings();
        kp_write_settings(['stages' => $settings['stages'], 'tagOrder' => $body['tagOrder']]);
        $saved = kp_read_settings();
        kp_json(['ok' => true, 'stages' => $saved['stages'], 'tagOrder' => $saved['tagOrder']]);
    }
    $incoming = $body['stages'] ?? null;
    if (!is_array($incoming) || !$incoming) {
        kp_json(['ok' => false, 'error' => 'Нужна хотя бы одна колонка воронки.'], 400);
    }
    $stages = [];
    $ids = [];
    foreach ($incoming as $stage) {
        if (!is_array($stage) || count($stages) >= 12) {
            continue;
        }
        $label = kp_clip($stage['label'] ?? '', 40);
        if ($label === '') {
            continue;
        }
        $id = preg_replace('/[^a-z0-9_]/', '', strtolower((string)($stage['id'] ?? '')));
        if ($id === '' || isset($ids[$id])) {
            $id = 's' . bin2hex(random_bytes(4));
        }
        $ids[$id] = true;
        $stages[] = ['id' => $id, 'label' => $label];
    }
    if (!$stages) {
        kp_json(['ok' => false, 'error' => 'Нужна хотя бы одна колонка воронки.'], 400);
    }
    $fallback = $stages[0]['id'];
    foreach (scandir(kp_clients_dir()) as $name) {
        $meta = kp_load_meta(kp_clients_dir(), $name);
        if (!$meta) {
            continue;
        }
        $stage = (string)($meta['stage'] ?? '');
        if (!isset($ids[$stage])) {
            $meta['stage'] = $fallback;
            kp_write_meta(kp_clients_dir() . '/' . $name . '/meta.json', $meta);
        }
    }
    kp_write_settings(['stages' => $stages, 'tagOrder' => $body['tagOrder'] ?? kp_tag_order()]);
    $saved = kp_read_settings();
    kp_json(['ok' => true, 'stages' => $saved['stages'], 'tagOrder' => $saved['tagOrder']]);
} catch (Throwable $e) {
    kp_json(['ok' => false, 'error' => $e->getMessage()], 500);
}
