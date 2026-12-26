<?php
require __DIR__ . '/crm.php';

try {
    kp_require_auth();
    $method = (string)($_SERVER['REQUEST_METHOD'] ?? 'GET');
    $action = (string)($_GET['action'] ?? '');
    $id = (string)($_GET['id'] ?? '');

    if ($method === 'GET') {
        kp_json(['ok' => true, 'items' => kp_read_brigades()]);
    }

    if ($method === 'POST' && $action === 'delete') {
        $items = array_values(array_filter(kp_read_brigades(), function ($item) use ($id) {
            return $item['id'] !== $id;
        }));
        kp_write_brigades($items);
        foreach (scandir(kp_clients_dir()) as $name) {
            $meta = kp_load_meta(kp_clients_dir(), $name);
            if ($meta && (string)($meta['brigadeId'] ?? '') === $id) {
                $meta['brigadeId'] = '';
                kp_write_meta(kp_clients_dir() . '/' . $name . '/meta.json', $meta);
            }
        }
        kp_json(['ok' => true, 'items' => $items]);
    }

    if ($method === 'POST') {
        $body = kp_json_body();
        $name = kp_clip($body['name'] ?? '', 120);
        if ($name === '') {
            kp_json(['ok' => false, 'error' => 'Укажите название бригады.'], 400);
        }
        $phone = kp_clip($body['phone'] ?? '', 32);
        $note = kp_clip($body['note'] ?? '', 500);
        $items = kp_read_brigades();
        if ($id !== '') {
            $found = false;
            foreach ($items as &$item) {
                if ($item['id'] === $id) {
                    $item['name'] = $name;
                    $item['phone'] = $phone;
                    $item['note'] = $note;
                    $found = true;
                    break;
                }
            }
            unset($item);
            if (!$found) {
                kp_json(['ok' => false, 'error' => 'Бригада не найдена.'], 404);
            }
        } else {
            $items[] = [
                'id' => bin2hex(random_bytes(8)),
                'name' => $name,
                'phone' => $phone,
                'note' => $note,
            ];
        }
        kp_write_brigades($items);
        kp_json(['ok' => true, 'items' => $items]);
    }

    kp_json(['ok' => false, 'error' => 'Неизвестный запрос.'], 405);
} catch (Throwable $e) {
    kp_json(['ok' => false, 'error' => $e->getMessage()], 500);
}
