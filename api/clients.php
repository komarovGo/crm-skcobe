<?php
require __DIR__ . '/crm.php';

try {
    kp_require_auth();
    $method = (string)($_SERVER['REQUEST_METHOD'] ?? 'GET');
    $action = (string)($_GET['action'] ?? '');
    $id = (string)($_GET['id'] ?? '');

    if ($method === 'GET' && $action === 'trash') {
        kp_json(['ok' => true, 'items' => kp_list_trash()]);
    }

    if ($method === 'GET' && $id === '') {
        kp_json(['ok' => true, 'items' => kp_list_clients(), 'stages' => kp_stage_defs(), 'tagOrder' => kp_tag_order()]);
    }

    if ($method === 'GET') {
        kp_migrate_legacy();
        kp_purge_expired_trash();
        $meta = kp_load_meta(kp_clients_dir(), $id);
        if (!$meta || !empty($meta['trashed'])) {
            kp_json(['ok' => false, 'error' => 'Клиент не найден.'], 404);
        }
        $proposals = kp_list_proposal_cards($id);
        $item = kp_client_card($meta, $proposals);
        $item['proposals'] = $proposals;
        kp_json(['ok' => true, 'item' => $item]);
    }

    if ($method === 'POST' && ($action === 'delete' || $action === 'trash')) {
        if (!kp_trash_client($id)) {
            kp_json(['ok' => false, 'error' => 'Клиент не найден.'], 404);
        }
        kp_json(['ok' => true]);
    }

    if ($method === 'POST' && $action === 'restore') {
        $meta = kp_restore_client($id);
        if (!$meta) {
            kp_json(['ok' => false, 'error' => 'Клиент не найден в корзине.'], 404);
        }
        kp_json(['ok' => true, 'item' => kp_client_card($meta, kp_list_proposal_cards($id))]);
    }

    if ($method === 'POST' && $action === 'purge') {
        $meta = kp_load_meta(kp_clients_dir(), $id);
        if (!$meta || empty($meta['trashed']) || !kp_delete_client($id)) {
            kp_json(['ok' => false, 'error' => 'Клиент не найден в корзине.'], 404);
        }
        kp_json(['ok' => true]);
    }

    if ($method === 'POST' && $action === 'copy') {
        $source = kp_load_meta(kp_clients_dir(), $id);
        if (!$source || !empty($source['trashed'])) {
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
            'status' => $source['status'] ?? '',
            'color' => $source['color'] ?? '',
            'archived' => false,
            'place' => $source['place'] ?? '',
            'inBuild' => false,
            'inDone' => false,
            'constructionStart' => '',
            'diskLinks' => [],
            'brigadeId' => '',
            'funnelOrder' => 0,
            'doneComment' => '',
            'donePhotos' => [],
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

    if ($method === 'POST' && $action === 'color') {
        $meta = kp_load_meta(kp_clients_dir(), $id);
        if (!$meta) {
            kp_json(['ok' => false, 'error' => 'Клиент не найден.'], 404);
        }
        $body = kp_json_body();
        $meta['color'] = kp_normalize_color($body['color'] ?? '');
        $meta['updatedAt'] = date('c');
        kp_write_meta(kp_clients_dir() . '/' . $id . '/meta.json', $meta);
        kp_json(['ok' => true, 'item' => kp_client_card($meta, kp_list_proposal_cards($id))]);
    }

    if ($method === 'POST' && $action === 'build') {
        $meta = kp_load_meta(kp_clients_dir(), $id);
        if (!$meta) {
            kp_json(['ok' => false, 'error' => 'Клиент не найден.'], 404);
        }
        $body = kp_json_body();
        if (array_key_exists('inBuild', $body)) {
            $meta['inBuild'] = !empty($body['inBuild']);
            if (!empty($meta['inBuild'])) {
                $meta['inDone'] = false;
            }
        }
        if (array_key_exists('inDone', $body)) {
            $meta['inDone'] = !empty($body['inDone']);
            if (!empty($meta['inDone'])) {
                $meta['inBuild'] = false;
            }
        }
        if (array_key_exists('constructionStart', $body)) {
            $meta['constructionStart'] = kp_normalize_date($body['constructionStart']);
        }
        if (array_key_exists('diskLinks', $body)) {
            $meta['diskLinks'] = kp_normalize_links($body['diskLinks']);
        }
        if (array_key_exists('brigadeId', $body)) {
            $meta['brigadeId'] = kp_clip($body['brigadeId'] ?? '', 32);
        }
        $meta['updatedAt'] = date('c');
        kp_write_meta(kp_clients_dir() . '/' . $id . '/meta.json', $meta);
        kp_json(['ok' => true, 'item' => kp_client_card($meta, kp_list_proposal_cards($id))]);
    }

    if ($method === 'POST' && $action === 'done') {
        $meta = kp_load_meta(kp_clients_dir(), $id);
        if (!$meta) {
            kp_json(['ok' => false, 'error' => 'Клиент не найден.'], 404);
        }
        $body = kp_json_body();
        $meta['inDone'] = array_key_exists('inDone', $body) ? !empty($body['inDone']) : true;
        if (!empty($meta['inDone'])) {
            $meta['inBuild'] = false;
        } elseif (array_key_exists('inDone', $body)) {
            $meta['inBuild'] = true;
        }
        if (array_key_exists('doneComment', $body)) {
            $meta['doneComment'] = kp_clip($body['doneComment'] ?? '', 4000);
        }
        if (array_key_exists('diskLinks', $body)) {
            $meta['diskLinks'] = kp_normalize_links($body['diskLinks']);
        }
        if (array_key_exists('photos', $body)) {
            $meta['donePhotos'] = kp_store_done_photos($id, $body['photos'], $meta['donePhotos'] ?? []);
        }
        $meta['updatedAt'] = date('c');
        kp_write_meta(kp_clients_dir() . '/' . $id . '/meta.json', $meta);
        kp_json(['ok' => true, 'item' => kp_client_card($meta, kp_list_proposal_cards($id))]);
    }

    if ($method === 'POST' && $action === 'order') {
        $body = kp_json_body();
        $stage = kp_normalize_stage($body['stage'] ?? '');
        $ids = $body['ids'] ?? [];
        if (!is_array($ids) || !$ids) {
            kp_json(['ok' => false, 'error' => 'Нужен порядок карточек.'], 400);
        }
        foreach ($ids as $index => $clientId) {
            $clientId = (string)$clientId;
            $meta = kp_load_meta(kp_clients_dir(), $clientId);
            if (!$meta) {
                continue;
            }
            $meta['stage'] = $stage;
            $meta['funnelOrder'] = (int)$index;
            $meta['updatedAt'] = date('c');
            kp_write_meta(kp_clients_dir() . '/' . $clientId . '/meta.json', $meta);
        }
        kp_json(['ok' => true, 'items' => kp_list_clients(), 'stages' => kp_stage_defs(), 'tagOrder' => kp_tag_order()]);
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
