<?php
require __DIR__ . '/crm.php';

try {
    kp_require_auth();
    $method = (string)($_SERVER['REQUEST_METHOD'] ?? 'GET');
    $action = (string)($_GET['action'] ?? '');
    $id = (string)($_GET['id'] ?? '');

    if ($method === 'GET' && $id === '') {
        kp_json(['ok' => true, 'items' => kp_list_clients(), 'stages' => kp_stages()]);
    }

    if ($method === 'GET') {
        kp_migrate_legacy();
        $meta = kp_load_meta(kp_clients_dir(), $id);
        if (!$meta) {
            kp_json(['ok' => false, 'error' => 'Клиент не найден.'], 404);
        }
        $proposals = kp_list_proposal_cards($id);
        $item = kp_client_card($meta, $proposals);
        $item['proposals'] = $proposals;
        kp_json(['ok' => true, 'item' => $item]);
    }

    if ($method === 'POST' && $action === 'delete') {
        if (!kp_delete_client($id)) {
            kp_json(['ok' => false, 'error' => 'Клиент не найден.'], 404);
        }
        kp_json(['ok' => true]);
    }

    if ($method === 'POST' && $action === 'copy') {
        $source = kp_load_meta(kp_clients_dir(), $id);
        if (!$source) {
            kp_json(['ok' => false, 'error' => 'Клиент не найден.'], 404);
        }
        $payload = kp_normalize_client_payload([
            'name' => kp_copy_label($source['name'] ?? ''),
            'email' => $source['email'] ?? '',
            'phone' => kp_decrypt_phone($source['phoneEnc'] ?? '', $id),
            'sourceUrl' => $source['sourceUrl'] ?? '',
            'comment' => $source['comment'] ?? '',
            'manager' => $source['manager'] ?? '',
            'stage' => $source['stage'] ?? 'new',
            'color' => $source['color'] ?? '',
            'archived' => false,
            'place' => $source['place'] ?? '',
        ], null);
        $newId = kp_new_id(kp_clients_dir());
        $meta = kp_write_client($newId, $payload, null);
        foreach (scandir(kp_proposals_dir()) as $name) {
            $proposal = kp_load_meta(kp_proposals_dir(), $name);
            if ($proposal && (string)($proposal['clientId'] ?? '') === $id) {
                kp_copy_proposal_record($proposal, $newId, false);
            }
        }
        $card = kp_client_card($meta, kp_list_proposal_cards($newId));
        kp_json(['ok' => true, 'item' => $card]);
    }

    if ($method === 'POST' && $action === 'stage') {
        $meta = kp_load_meta(kp_clients_dir(), $id);
        if (!$meta) {
            kp_json(['ok' => false, 'error' => 'Клиент не найден.'], 404);
        }
        $body = kp_json_body();
        $meta['stage'] = kp_normalize_stage($body['stage'] ?? '');
        $meta['updatedAt'] = date('c');
        kp_write_meta(kp_clients_dir() . '/' . $id . '/meta.json', $meta);
        kp_json(['ok' => true, 'item' => kp_client_card($meta, kp_list_proposal_cards($id))]);
    }

    if ($method === 'POST' && $id !== '') {
        $previous = kp_load_meta(kp_clients_dir(), $id);
        if (!$previous) {
            kp_json(['ok' => false, 'error' => 'Клиент не найден.'], 404);
        }
        $payload = kp_normalize_client_payload(kp_json_body(), $previous);
        $meta = kp_write_client($id, $payload, $previous);
        kp_json(['ok' => true, 'item' => kp_client_card($meta, kp_list_proposal_cards($id))]);
    }

    if ($method === 'POST') {
        kp_migrate_legacy();
        $payload = kp_normalize_client_payload(kp_json_body(), null);
        $newId = kp_new_id(kp_clients_dir());
        $meta = kp_write_client($newId, $payload, null);
        kp_json(['ok' => true, 'item' => kp_client_card($meta, [])]);
    }

    kp_json(['ok' => false, 'error' => 'Неизвестный запрос.'], 405);
} catch (Throwable $e) {
    kp_json(['ok' => false, 'error' => $e->getMessage()], 500);
}
