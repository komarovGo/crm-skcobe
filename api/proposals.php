<?php
require __DIR__ . '/crm.php';

try {
    kp_require_auth();
    $method = (string)($_SERVER['REQUEST_METHOD'] ?? 'GET');
    $action = (string)($_GET['action'] ?? '');
    $id = (string)($_GET['id'] ?? '');
    $clientId = (string)($_GET['clientId'] ?? '');

    if ($method === 'GET' && $id === '') {
        kp_migrate_legacy();
        kp_json(['ok' => true, 'items' => kp_list_proposal_cards($clientId)]);
    }

    if ($method === 'GET') {
        $item = kp_read_proposal($id);
        if (!$item) {
            kp_json(['ok' => false, 'error' => 'КП не найдено.'], 404);
        }
        $clientMeta = kp_load_meta(kp_clients_dir(), $item['clientId']);
        if (!$clientMeta || !empty($clientMeta['trashed'])) {
            kp_json(['ok' => false, 'error' => 'Клиент этого КП не найден.'], 404);
        }
        $item['client'] = kp_client_meta($clientMeta);
        $item['form']['client'] = $item['client']['name'];
        $item['form']['phone'] = $item['client']['phone'];
        kp_json(['ok' => true, 'item' => $item]);
    }

    if ($method === 'POST' && $action === 'delete') {
        $meta = kp_load_meta(kp_proposals_dir(), $id);
        if (!$meta || !kp_delete_record(kp_proposals_dir(), $id)) {
            kp_json(['ok' => false, 'error' => 'КП не найдено.'], 404);
        }
        kp_touch_client((string)($meta['clientId'] ?? ''));
        kp_json(['ok' => true]);
    }

    if ($method === 'POST' && $action === 'copy') {
        $source = kp_load_meta(kp_proposals_dir(), $id);
        if (!$source) {
            kp_json(['ok' => false, 'error' => 'КП не найдено.'], 404);
        }
        $targetClient = $clientId !== '' ? $clientId : (string)($source['clientId'] ?? '');
        if (!kp_load_meta(kp_clients_dir(), $targetClient)) {
            kp_json(['ok' => false, 'error' => 'Клиент не найден.'], 404);
        }
        $meta = kp_copy_proposal_record($source, $targetClient, true);
        kp_touch_client($targetClient);
        kp_json(['ok' => true, 'item' => kp_proposal_card($meta)]);
    }

    if ($method === 'POST' && $id !== '') {
        $previous = kp_load_meta(kp_proposals_dir(), $id);
        if (!$previous) {
            kp_json(['ok' => false, 'error' => 'КП не найдено.'], 404);
        }
        $body = kp_json_body();
        $meta = kp_save_proposal($id, (string)$previous['clientId'], $body, $previous);
        $item = kp_read_proposal($meta['id']);
        $item['client'] = kp_client_meta(kp_load_meta(kp_clients_dir(), $item['clientId']));
        kp_json(['ok' => true, 'item' => $item]);
    }

    if ($method === 'POST') {
        if (!kp_valid_id($clientId) || !kp_load_meta(kp_clients_dir(), $clientId)) {
            kp_json(['ok' => false, 'error' => 'Сначала выберите клиента.'], 400);
        }
        $client = kp_client_meta(kp_load_meta(kp_clients_dir(), $clientId));
        $body = kp_json_body();
        if (empty($body['form']) || !is_array($body['form'])) {
            $body['form'] = kp_default_form($client);
        }
        $newId = kp_new_id(kp_proposals_dir());
        $meta = kp_save_proposal($newId, $clientId, $body, null);
        $stageMeta = kp_load_meta(kp_clients_dir(), $clientId);
        if ($stageMeta && kp_normalize_stage($stageMeta['stage'] ?? '') === 'new') {
            $stageMeta['stage'] = 'proposal';
            $stageMeta['updatedAt'] = date('c');
            kp_write_meta(kp_clients_dir() . '/' . $clientId . '/meta.json', $stageMeta);
        }
        $item = kp_read_proposal($meta['id']);
        $item['client'] = kp_client_meta(kp_load_meta(kp_clients_dir(), $item['clientId']));
        kp_json(['ok' => true, 'item' => $item]);
    }

    kp_json(['ok' => false, 'error' => 'Неизвестный запрос.'], 405);
} catch (Throwable $e) {
    kp_json(['ok' => false, 'error' => $e->getMessage()], 500);
}
