<?php
if (realpath((string)($_SERVER['SCRIPT_FILENAME'] ?? '')) === __FILE__) {
    http_response_code(404);
    exit;
}

require_once __DIR__ . '/store.php';

function kp_default_stages() {
    return [
        ['id' => 'new', 'label' => 'Новый'],
        ['id' => 'contact', 'label' => 'Связались'],
        ['id' => 'proposal', 'label' => 'КП отправлено'],
        ['id' => 'talks', 'label' => 'Переговоры'],
        ['id' => 'deal', 'label' => 'Договор'],
        ['id' => 'lost', 'label' => 'Отказ'],
    ];
}

function kp_settings_path() {
    return kp_data_dir() . '/settings.json';
}

function kp_read_settings() {
    $path = kp_settings_path();
    $data = is_file($path) ? json_decode((string)file_get_contents($path), true) : null;
    if (!is_array($data)) {
        $data = [];
    }
    $stages = [];
    foreach (($data['stages'] ?? []) as $stage) {
        if (!is_array($stage)) {
            continue;
        }
        $id = preg_replace('/[^a-z0-9_]/', '', strtolower((string)($stage['id'] ?? '')));
        $label = kp_clip($stage['label'] ?? '', 40);
        if ($id === '' || $label === '') {
            continue;
        }
        $stages[] = ['id' => $id, 'label' => $label];
    }
    if (!$stages) {
        $stages = kp_default_stages();
    }
    return [
        'stages' => $stages,
        'tagOrder' => kp_normalize_tag_order($data['tagOrder'] ?? [], $stages),
    ];
}

function kp_default_tag_order($stages) {
    $order = [];
    foreach ($stages as $stage) {
        $order[] = 'stage:' . $stage['id'];
    }
    $order[] = 'build';
    $order[] = 'done';
    return $order;
}

function kp_normalize_tag_order($incoming, $stages) {
    $allowed = kp_default_tag_order($stages);
    $known = array_fill_keys($allowed, true);
    $order = [];
    if (is_array($incoming)) {
        foreach ($incoming as $id) {
            $id = (string)$id;
            if (!isset($known[$id]) || in_array($id, $order, true)) {
                continue;
            }
            $order[] = $id;
        }
    }
    foreach ($allowed as $id) {
        if (!in_array($id, $order, true)) {
            $order[] = $id;
        }
    }
    return $order;
}

function kp_write_settings($settings) {
    $current = is_file(kp_settings_path()) ? kp_read_settings() : ['stages' => kp_default_stages(), 'tagOrder' => []];
    $stages = isset($settings['stages']) && is_array($settings['stages']) ? $settings['stages'] : $current['stages'];
    $tagOrder = kp_normalize_tag_order($settings['tagOrder'] ?? ($current['tagOrder'] ?? []), $stages);
    $written = file_put_contents(
        kp_settings_path(),
        json_encode(['stages' => $stages, 'tagOrder' => $tagOrder], JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT),
        LOCK_EX
    );
    if ($written === false) {
        throw new RuntimeException('Не удалось сохранить настройки воронки.');
    }
}

function kp_stage_defs() {
    return kp_read_settings()['stages'];
}

function kp_tag_order() {
    return kp_read_settings()['tagOrder'];
}

function kp_stages() {
    return array_map(function ($stage) {
        return $stage['id'];
    }, kp_stage_defs());
}

function kp_normalize_stage($value) {
    $value = (string)$value;
    $ids = kp_stages();
    if (in_array($value, $ids, true)) {
        return $value;
    }
    return $ids[0] ?? 'new';
}

function kp_brigades_path() {
    return kp_data_dir() . '/brigades.json';
}

function kp_read_brigades() {
    $path = kp_brigades_path();
    $data = is_file($path) ? json_decode((string)file_get_contents($path), true) : [];
    if (!is_array($data)) {
        return [];
    }
    $items = [];
    foreach ($data as $row) {
        if (!is_array($row) || empty($row['id'])) {
            continue;
        }
        $items[] = [
            'id' => (string)$row['id'],
            'name' => (string)($row['name'] ?? ''),
            'phone' => (string)($row['phone'] ?? ''),
            'note' => (string)($row['note'] ?? ''),
        ];
    }
    return $items;
}

function kp_write_brigades($items) {
    $written = file_put_contents(
        kp_brigades_path(),
        json_encode(array_values($items), JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT),
        LOCK_EX
    );
    if ($written === false) {
        throw new RuntimeException('Не удалось сохранить бригады.');
    }
}

function kp_normalize_links($links) {
    if (!is_array($links)) {
        return [];
    }
    $out = [];
    foreach ($links as $link) {
        if (!is_array($link) || count($out) >= 20) {
            continue;
        }
        $url = kp_http_url($link['url'] ?? '', true);
        if ($url === null || $url === '') {
            continue;
        }
        $out[] = [
            'title' => kp_clip($link['title'] ?? '', 120) ?: 'Документы',
            'url' => $url,
        ];
    }
    return $out;
}

function kp_json_body() {
    $len = (int)($_SERVER['CONTENT_LENGTH'] ?? 0);
    if ($len > 40 * 1024 * 1024) {
        kp_json(['ok' => false, 'error' => 'Слишком большой объём данных.'], 413);
    }
    $raw = file_get_contents('php://input');
    if (($raw === '' || $raw === false) && $len > 0) {
        kp_json(['ok' => false, 'error' => 'Сервер не принял запрос. На хостинге нужно увеличить post_max_size и upload_max_filesize.'], 413);
    }
    $body = json_decode((string)$raw, true);
    return is_array($body) ? $body : [];
}

function kp_new_id($root) {
    do {
        $id = bin2hex(random_bytes(8));
        $dir = $root . '/' . $id;
    } while (is_dir($dir));
    return $id;
}

function kp_client_meta($meta) {
    $id = (string)($meta['id'] ?? '');
    return [
        'id' => $id,
        'createdAt' => (string)($meta['createdAt'] ?? ''),
        'updatedAt' => (string)($meta['updatedAt'] ?? ''),
        'name' => (string)($meta['name'] ?? ''),
        'email' => (string)($meta['email'] ?? ''),
        'phone' => kp_decrypt_phone($meta['phoneEnc'] ?? '', $id),
        'sourceUrl' => (string)($meta['sourceUrl'] ?? ''),
        'comment' => (string)($meta['comment'] ?? ''),
        'manager' => (string)($meta['manager'] ?? ''),
        'stage' => kp_normalize_stage($meta['stage'] ?? 'new'),
        'status' => (string)($meta['status'] ?? ''),
        'color' => kp_normalize_color($meta['color'] ?? ''),
        'archived' => !empty($meta['archived']),
        'trashed' => !empty($meta['trashed']),
        'trashedAt' => (string)($meta['trashedAt'] ?? ''),
        'place' => (string)($meta['place'] ?? ''),
        'inBuild' => !empty($meta['inBuild']),
        'inDone' => !empty($meta['inDone']),
        'constructionStart' => (string)($meta['constructionStart'] ?? ''),
        'diskLinks' => kp_normalize_links($meta['diskLinks'] ?? []),
        'brigadeId' => (string)($meta['brigadeId'] ?? ''),
        'funnelOrder' => (int)($meta['funnelOrder'] ?? 0),
        'doneComment' => (string)($meta['doneComment'] ?? ''),
        'donePhotos' => kp_done_photo_urls($id, $meta['donePhotos'] ?? []),
    ];
}

function kp_media_url($kind, $id, $file) {
    return '/api/media.php?kind=' . rawurlencode($kind) . '&id=' . rawurlencode($id) . '&file=' . rawurlencode($file);
}

function kp_done_photo_urls($id, $files) {
    if (!is_array($files)) {
        return [];
    }
    $out = [];
    foreach ($files as $name) {
        if (kp_safe_image_name($name) && strpos($name, 'done-') === 0) {
            $out[] = ['file' => $name, 'url' => kp_media_url('done', $id, $name)];
        }
    }
    return $out;
}

function kp_proposal_house($meta) {
    $id = (string)($meta['id'] ?? '');
    $files = is_array($meta['files'] ?? null) ? $meta['files'] : [];
    $photos = [];
    if (!empty($files['hero']) && kp_safe_image_name($files['hero'])) {
        $photos[] = kp_media_url('proposal', $id, $files['hero']);
    }
    foreach (($files['photos'] ?? []) as $name) {
        if (kp_safe_image_name($name)) {
            $photos[] = kp_media_url('proposal', $id, $name);
        }
    }
    return [
        'id' => $id,
        'projectName' => (string)($meta['projectName'] ?? ''),
        'photos' => $photos,
    ];
}

function kp_client_card($meta, $proposals) {
    $card = kp_client_meta($meta);
    $own = [];
    foreach ($proposals as $item) {
        if (($item['clientId'] ?? '') === $card['id']) {
            $own[] = $item;
        }
    }
    $card['proposalCount'] = count($own);
    $card['total'] = null;
    $card['projectName'] = '';
    $card['lastProposalAt'] = '';
    $card['houses'] = [];
    foreach ($own as $proposal) {
        $full = kp_load_meta(kp_proposals_dir(), $proposal['id'] ?? '');
        if ($full) {
            $card['houses'][] = kp_proposal_house($full);
        }
    }
    if ($own) {
        usort($own, function ($a, $b) {
            $left = $a['updatedAt'] !== '' ? $a['updatedAt'] : $a['createdAt'];
            $right = $b['updatedAt'] !== '' ? $b['updatedAt'] : $b['createdAt'];
            return strcmp($right, $left);
        });
        $card['projectName'] = (string)($own[0]['projectName'] ?? '');
        $card['total'] = $own[0]['total'] ?? null;
        $card['lastProposalAt'] = (string)($own[0]['updatedAt'] ?? $own[0]['createdAt'] ?? '');
        if ($card['place'] === '') {
            $card['place'] = (string)($own[0]['place'] ?? '');
        }
    }
    return $card;
}

function kp_proposal_card($meta) {
    $form = is_array($meta['form'] ?? null) ? $meta['form'] : [];
    return [
        'id' => (string)($meta['id'] ?? ''),
        'clientId' => (string)($meta['clientId'] ?? ''),
        'createdAt' => (string)($meta['createdAt'] ?? ''),
        'updatedAt' => (string)($meta['updatedAt'] ?? ''),
        'projectName' => (string)($meta['projectName'] ?? ($form['projectName'] ?? '')),
        'manager' => (string)($meta['manager'] ?? ($form['manager'] ?? '')),
        'date' => (string)($meta['date'] ?? ($form['date'] ?? '')),
        'place' => (string)($form['place'] ?? ''),
        'contour' => (string)($form['contour'] ?? 'warm'),
        'total' => kp_quote_total($form),
        'comment' => (string)($meta['comment'] ?? ''),
    ];
}

function kp_read_proposal($id) {
    $meta = kp_load_meta(kp_proposals_dir(), $id);
    if (!$meta) {
        return null;
    }
    $dir = kp_proposals_dir() . '/' . $id;
    $files = is_array($meta['files'] ?? null) ? $meta['files'] : [];
    $item = kp_proposal_card($meta);
    $item['form'] = is_array($meta['form'] ?? null) ? $meta['form'] : [];
    $item['images'] = [
        'hero' => kp_data_url($dir, $files['hero'] ?? null),
        'plans' => [],
        'photos' => [],
    ];
    foreach (['plans', 'photos'] as $key) {
        $names = $files[$key] ?? [];
        if (!is_array($names)) {
            continue;
        }
        foreach ($names as $name) {
            $url = kp_data_url($dir, $name);
            if ($url) {
                $item['images'][$key][] = $url;
            }
        }
    }
    return $item;
}

function kp_list_proposal_cards($clientId = '') {
    $items = [];
    foreach (scandir(kp_proposals_dir()) as $name) {
        $meta = kp_load_meta(kp_proposals_dir(), $name);
        if (!$meta) {
            continue;
        }
        if ($clientId !== '' && (string)($meta['clientId'] ?? '') !== $clientId) {
            continue;
        }
        $items[] = kp_proposal_card($meta);
    }
    usort($items, function ($a, $b) {
        $left = $a['updatedAt'] !== '' ? $a['updatedAt'] : $a['createdAt'];
        $right = $b['updatedAt'] !== '' ? $b['updatedAt'] : $b['createdAt'];
        return strcmp($right, $left);
    });
    return $items;
}

function kp_trash_ttl() {
    return '-3 months';
}

function kp_trash_expired($meta) {
    if (empty($meta['trashed'])) {
        return false;
    }
    $stamp = strtotime((string)($meta['trashedAt'] ?? ''));
    if (!$stamp) {
        return false;
    }
    return $stamp < strtotime(kp_trash_ttl());
}

function kp_purge_expired_trash() {
    foreach (scandir(kp_clients_dir()) as $name) {
        $meta = kp_load_meta(kp_clients_dir(), $name);
        if ($meta && kp_trash_expired($meta)) {
            kp_delete_client($name);
        }
    }
}

function kp_trash_client($id) {
    $meta = kp_load_meta(kp_clients_dir(), $id);
    if (!$meta) {
        return null;
    }
    $meta['trashed'] = true;
    $meta['trashedAt'] = date('c');
    $meta['updatedAt'] = date('c');
    kp_write_meta(kp_clients_dir() . '/' . $id . '/meta.json', $meta);
    return $meta;
}

function kp_restore_client($id) {
    $meta = kp_load_meta(kp_clients_dir(), $id);
    if (!$meta || empty($meta['trashed'])) {
        return null;
    }
    $meta['trashed'] = false;
    $meta['trashedAt'] = '';
    $meta['updatedAt'] = date('c');
    kp_write_meta(kp_clients_dir() . '/' . $id . '/meta.json', $meta);
    return $meta;
}

function kp_list_clients() {
    kp_migrate_legacy();
    kp_purge_expired_trash();
    $proposals = kp_list_proposal_cards();
    $items = [];
    foreach (scandir(kp_clients_dir()) as $name) {
        $meta = kp_load_meta(kp_clients_dir(), $name);
        if (!$meta || !empty($meta['trashed'])) {
            continue;
        }
        $items[] = kp_client_card($meta, $proposals);
    }
    usort($items, function ($a, $b) {
        $order = ((int)($a['funnelOrder'] ?? 0)) <=> ((int)($b['funnelOrder'] ?? 0));
        if ($order !== 0) {
            return $order;
        }
        $left = $a['updatedAt'] !== '' ? $a['updatedAt'] : $a['createdAt'];
        $right = $b['updatedAt'] !== '' ? $b['updatedAt'] : $b['createdAt'];
        return strcmp($right, $left);
    });
    return $items;
}

function kp_list_trash() {
    kp_purge_expired_trash();
    $proposals = kp_list_proposal_cards();
    $items = [];
    foreach (scandir(kp_clients_dir()) as $name) {
        $meta = kp_load_meta(kp_clients_dir(), $name);
        if (!$meta || empty($meta['trashed'])) {
            continue;
        }
        $card = kp_client_card($meta, $proposals);
        $stamp = strtotime((string)($meta['trashedAt'] ?? '')) ?: time();
        $card['trashedAt'] = date('c', $stamp);
        $card['purgeAt'] = date('c', strtotime('+3 months', $stamp));
        $items[] = $card;
    }
    usort($items, function ($a, $b) {
        return strcmp($b['trashedAt'] ?? '', $a['trashedAt'] ?? '');
    });
    return $items;
}

function kp_store_done_photos($id, $incoming, $previous) {
    $dir = kp_clients_dir() . '/' . $id;
    if (!is_dir($dir) && !mkdir($dir, 0755, true) && !is_dir($dir)) {
        throw new RuntimeException('Не удалось создать папку клиента.');
    }
    $keep = [];
    $previous = is_array($previous) ? $previous : [];
    if (!is_array($incoming)) {
        return $previous;
    }
    $index = 0;
    foreach ($incoming as $item) {
        if ($index >= 3) {
            break;
        }
        $file = '';
        if (is_array($item) && !empty($item['file']) && in_array($item['file'], $previous, true) && is_file($dir . '/' . $item['file'])) {
            $file = $item['file'];
        } elseif (is_string($item) && strpos($item, 'data:image/') === 0) {
            $file = kp_write_image($dir, 'done-tmp-' . $index . '-' . bin2hex(random_bytes(2)), $item);
        } elseif (is_array($item) && !empty($item['dataUrl'])) {
            $file = kp_write_image($dir, 'done-tmp-' . $index . '-' . bin2hex(random_bytes(2)), $item['dataUrl']);
        }
        if ($file) {
            $keep[] = $file;
            $index++;
        }
    }
    $temps = [];
    foreach ($keep as $i => $name) {
        $ext = pathinfo($name, PATHINFO_EXTENSION);
        $tmp = 'done-swap-' . $i . '.' . $ext;
        if ($name !== $tmp) {
            @rename($dir . '/' . $name, $dir . '/' . $tmp);
        }
        $temps[] = $tmp;
    }
    $final = [];
    foreach ($temps as $i => $name) {
        $ext = pathinfo($name, PATHINFO_EXTENSION);
        $target = 'done-' . $i . '.' . $ext;
        if ($name !== $target) {
            @rename($dir . '/' . $name, $dir . '/' . $target);
        }
        $final[] = $target;
    }
    foreach ($previous as $old) {
        if (!in_array($old, $final, true) && is_file($dir . '/' . $old)) {
            @unlink($dir . '/' . $old);
        }
    }
    foreach (glob($dir . '/done-tmp-*') ?: [] as $tmp) {
        @unlink($tmp);
    }
    return $final;
}

function kp_normalize_client_payload($body, $previous) {
    $previous = is_array($previous) ? $previous : [];
    $source = kp_http_url($body['sourceUrl'] ?? ($previous['sourceUrl'] ?? ''), true);
    if ($source === null) {
        kp_json(['ok' => false, 'error' => 'Ссылка на источник должна начинаться с http:// или https://.'], 400);
    }
    $phoneRaw = array_key_exists('phone', $body) ? $body['phone'] : kp_decrypt_phone($previous['phoneEnc'] ?? '', (string)($previous['id'] ?? ''));
    $phone = kp_phone_digits($phoneRaw);
    if ($phone === null) {
        kp_json(['ok' => false, 'error' => 'Телефон указан некорректно. Оставьте поле пустым или впишите номер.'], 400);
    }
    $name = kp_clip($body['name'] ?? ($previous['name'] ?? ''), 120);
    if ($name === '') {
        kp_json(['ok' => false, 'error' => 'Укажите имя клиента.'], 400);
    }
    $email = kp_clip($body['email'] ?? ($previous['email'] ?? ''), 180);
    if ($email !== '' && !filter_var($email, FILTER_VALIDATE_EMAIL)) {
        kp_json(['ok' => false, 'error' => 'Проверьте адрес почты или очистите поле.'], 400);
    }
    return [
        'name' => $name,
        'email' => $email,
        'phone' => $phone,
        'sourceUrl' => $source,
        'comment' => kp_clip($body['comment'] ?? ($previous['comment'] ?? ''), 4000),
        'manager' => kp_clip($body['manager'] ?? ($previous['manager'] ?? ''), 120),
        'stage' => kp_normalize_stage($body['stage'] ?? ($previous['stage'] ?? 'new')),
        'status' => kp_clip($body['status'] ?? ($previous['status'] ?? ''), 80),
        'color' => kp_normalize_color($body['color'] ?? ($previous['color'] ?? '')),
        'archived' => array_key_exists('archived', $body) ? !empty($body['archived']) : !empty($previous['archived']),
        'place' => kp_clip($body['place'] ?? ($previous['place'] ?? ''), 300),
        'inBuild' => array_key_exists('inBuild', $body) ? !empty($body['inBuild']) : !empty($previous['inBuild']),
        'inDone' => array_key_exists('inDone', $body) ? !empty($body['inDone']) : !empty($previous['inDone']),
        'constructionStart' => kp_normalize_date($body['constructionStart'] ?? ($previous['constructionStart'] ?? '')),
        'diskLinks' => array_key_exists('diskLinks', $body) ? kp_normalize_links($body['diskLinks']) : kp_normalize_links($previous['diskLinks'] ?? []),
        'brigadeId' => kp_clip($body['brigadeId'] ?? ($previous['brigadeId'] ?? ''), 32),
        'funnelOrder' => array_key_exists('funnelOrder', $body) ? (int)$body['funnelOrder'] : (int)($previous['funnelOrder'] ?? 0),
        'doneComment' => kp_clip($body['doneComment'] ?? ($previous['doneComment'] ?? ''), 4000),
        'donePhotos' => is_array($previous['donePhotos'] ?? null) ? $previous['donePhotos'] : [],
    ];
}

function kp_normalize_date($value) {
    $date = trim((string)$value);
    return preg_match('/^\d{4}-\d{2}-\d{2}$/', $date) ? $date : '';
}

function kp_write_client($id, $payload, $previous) {
    $now = date('c');
    $previous = is_array($previous) ? $previous : [];
    $meta = [
        'id' => $id,
        'createdAt' => !empty($previous['createdAt']) ? (string)$previous['createdAt'] : $now,
        'updatedAt' => !empty($previous['keepUpdatedAt']) && !empty($previous['updatedAt']) ? (string)$previous['updatedAt'] : $now,
        'name' => $payload['name'],
        'email' => $payload['email'],
        'phoneEnc' => kp_encrypt_phone($payload['phone'], $id),
        'sourceUrl' => $payload['sourceUrl'],
        'comment' => $payload['comment'],
        'manager' => $payload['manager'],
        'stage' => $payload['stage'] ?? 'new',
        'status' => $payload['status'] ?? '',
        'color' => $payload['color'] ?? '',
        'archived' => !empty($payload['archived']),
        'trashed' => !empty($previous['trashed']),
        'trashedAt' => (string)($previous['trashedAt'] ?? ''),
        'place' => $payload['place'] ?? '',
        'inBuild' => !empty($payload['inBuild']),
        'inDone' => !empty($payload['inDone']),
        'constructionStart' => $payload['constructionStart'] ?? '',
        'diskLinks' => is_array($payload['diskLinks'] ?? null) ? $payload['diskLinks'] : [],
        'brigadeId' => $payload['brigadeId'] ?? '',
        'funnelOrder' => (int)($payload['funnelOrder'] ?? ($previous['funnelOrder'] ?? 0)),
        'doneComment' => $payload['doneComment'] ?? ($previous['doneComment'] ?? ''),
        'donePhotos' => is_array($payload['donePhotos'] ?? null) ? $payload['donePhotos'] : (is_array($previous['donePhotos'] ?? null) ? $previous['donePhotos'] : []),
    ];
    $dir = kp_clients_dir() . '/' . $id;
    if (!is_dir($dir) && !mkdir($dir, 0755, true) && !is_dir($dir)) {
        throw new RuntimeException('Не удалось создать папку клиента.');
    }
    kp_write_meta($dir . '/meta.json', $meta);
    return $meta;
}

function kp_touch_client($id) {
    $meta = kp_load_meta(kp_clients_dir(), $id);
    if (!$meta) {
        return;
    }
    $meta['updatedAt'] = date('c');
    kp_write_meta(kp_clients_dir() . '/' . $id . '/meta.json', $meta);
}

function kp_default_form($client) {
    $client = is_array($client) ? $client : [];
    return [
        'manager' => (string)($client['manager'] ?? ''),
        'client' => (string)($client['name'] ?? ''),
        'date' => date('Y-m-d'),
        'place' => (string)($client['place'] ?? ''),
        'km' => '',
        'deliveryAmount' => null,
        'deliveryTouched' => false,
        'projectName' => '',
        'projectUrl' => '',
        'projectPrice' => '',
        'extraDiscount' => '',
        'priceNote' => '',
        'contour' => 'warm',
        'area' => '',
        'floors' => '',
        'length' => '',
        'width' => '',
        'turnkey' => [],
        'extras' => [
            ['name' => 'Покраска снаружи (заводская) 2 слоя', 'price' => '430000', 'discount' => '', 'included' => true],
            ['name' => 'Установка снегозадержателей на кровлю', 'price' => '85000', 'discount' => '', 'included' => true],
            ['name' => 'Установка системы вентиляции КИВ-125', 'price' => '5 шт × 10 000 = Подарок', 'discount' => '', 'included' => true],
            ['name' => 'Установка системы вентиляции Vilpa', 'price' => '3 шт × 20 000 = 60 000', 'discount' => '', 'included' => true],
            ['name' => 'Установка сетки от грызунов', 'price' => 'Подарок', 'discount' => '', 'included' => true],
            ['name' => 'Установка водосточной системы', 'price' => '80000', 'discount' => '', 'included' => true],
            ['name' => 'Террасная доска', 'price' => '55000', 'discount' => '', 'included' => true],
        ],
        'cabin' => ['enabled' => false, 'price' => '25000'],
    ];
}

function kp_save_proposal($id, $clientId, $body, $previous) {
    $client = kp_load_meta(kp_clients_dir(), $clientId);
    if (!$client) {
        kp_json(['ok' => false, 'error' => 'Клиент не найден.'], 404);
    }
    $incoming = is_array($body['form'] ?? null) ? $body['form'] : [];
    $incoming['client'] = (string)($client['name'] ?? '');
    $incoming['phone'] = kp_decrypt_phone($client['phoneEnc'] ?? '', $clientId);
    if (empty($incoming['manager'])) {
        $incoming['manager'] = (string)($client['manager'] ?? '');
    }
    $form = kp_normalize_form($incoming);
    $dir = kp_proposals_dir() . '/' . $id;
    if (!is_dir($dir) && !mkdir($dir, 0755, true) && !is_dir($dir)) {
        throw new RuntimeException('Не удалось создать папку для КП.');
    }
    $files = kp_install_images($dir, $body['images'] ?? []);
    $now = date('c');
    $previous = is_array($previous) ? $previous : [];
    $meta = [
        'id' => $id,
        'clientId' => $clientId,
        'createdAt' => !empty($previous['createdAt']) ? (string)$previous['createdAt'] : $now,
        'updatedAt' => $now,
        'comment' => kp_clip($body['comment'] ?? ($previous['comment'] ?? ''), 2000),
        'projectName' => $form['projectName'],
        'manager' => $form['manager'],
        'date' => $form['date'],
        'form' => $form,
        'files' => $files,
    ];
    kp_write_meta($dir . '/meta.json', $meta);
    kp_touch_client($clientId);
    return $meta;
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

function kp_copy_proposal_record($source, $clientId, $renameProject) {
    $sourceId = (string)($source['id'] ?? '');
    $sourceDir = kp_proposals_dir() . '/' . $sourceId;
    $newId = kp_new_id(kp_proposals_dir());
    $dir = kp_proposals_dir() . '/' . $newId;
    if (!mkdir($dir, 0755, true) && !is_dir($dir)) {
        throw new RuntimeException('Не удалось создать папку для КП.');
    }
    $files = kp_copy_files($sourceDir, $dir, $source['files'] ?? []);
    $form = is_array($source['form'] ?? null) ? $source['form'] : [];
    if ($renameProject) {
        $form['projectName'] = kp_copy_label($form['projectName'] ?? ($source['projectName'] ?? ''));
    }
    $now = date('c');
    $meta = [
        'id' => $newId,
        'clientId' => $clientId,
        'createdAt' => $now,
        'updatedAt' => $now,
        'comment' => (string)($source['comment'] ?? ''),
        'projectName' => (string)($form['projectName'] ?? ''),
        'manager' => (string)($form['manager'] ?? ($source['manager'] ?? '')),
        'date' => (string)($form['date'] ?? ($source['date'] ?? '')),
        'form' => $form,
        'files' => $files,
    ];
    kp_write_meta($dir . '/meta.json', $meta);
    return $meta;
}

function kp_copy_label($name) {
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

function kp_delete_client($id) {
    if (!kp_valid_id($id)) {
        return false;
    }
    $dir = kp_clients_dir() . '/' . $id;
    if (!is_dir($dir)) {
        return false;
    }
    foreach (scandir(kp_proposals_dir()) as $name) {
        $meta = kp_load_meta(kp_proposals_dir(), $name);
        if ($meta && (string)($meta['clientId'] ?? '') === $id) {
            kp_delete_record(kp_proposals_dir(), $name);
        }
    }
    kp_rrmdir($dir);
    return true;
}

function kp_legacy_stage($meta) {
    if (!empty($meta['archived'])) {
        return 'lost';
    }
    $color = kp_normalize_color($meta['color'] ?? '');
    if ($color === 'red') {
        return 'talks';
    }
    if ($color === 'orange') {
        return 'proposal';
    }
    if ($color === 'yellow') {
        return 'contact';
    }
    return 'proposal';
}

function kp_migrate_legacy() {
    $flag = kp_data_dir() . '/migrated.json';
    if (is_file($flag)) {
        return;
    }
    $clientsExist = false;
    foreach (scandir(kp_clients_dir()) as $name) {
        if (kp_valid_id($name) && is_file(kp_clients_dir() . '/' . $name . '/meta.json')) {
            $clientsExist = true;
            break;
        }
    }
    if ($clientsExist) {
        file_put_contents($flag, json_encode(['at' => date('c'), 'skipped' => true]), LOCK_EX);
        return;
    }

    $roots = [
        ['dir' => kp_favorites_dir(), 'archivedLost' => true],
        ['dir' => kp_history_dir(), 'archivedLost' => false],
    ];
    foreach ($roots as $root) {
        if (!is_dir($root['dir'])) {
            continue;
        }
        foreach (scandir($root['dir']) as $name) {
            $old = kp_load_meta($root['dir'], $name);
            if (!$old) {
                continue;
            }
            $form = is_array($old['form'] ?? null) ? $old['form'] : [];
            $clientId = kp_new_id(kp_clients_dir());
            $phone = kp_decrypt_phone($old['phoneEnc'] ?? '', $name);
            $payload = [
                'name' => kp_clip($old['client'] ?? ($form['client'] ?? 'Без имени'), 120) ?: 'Без имени',
                'email' => '',
                'phone' => $phone,
                'sourceUrl' => (string)($old['sourceUrl'] ?? ''),
                'comment' => (string)($old['comment'] ?? ''),
                'manager' => (string)($old['manager'] ?? ($form['manager'] ?? '')),
                'stage' => $root['archivedLost'] ? kp_legacy_stage($old) : 'new',
                'color' => kp_normalize_color($old['color'] ?? ''),
                'archived' => !empty($old['archived']),
                'place' => (string)($form['place'] ?? ''),
            ];
            kp_write_client($clientId, $payload, [
                'createdAt' => (string)($old['createdAt'] ?? ''),
                'updatedAt' => (string)($old['updatedAt'] ?? ''),
                'keepUpdatedAt' => true,
            ]);
            $proposalId = kp_new_id(kp_proposals_dir());
            $proposalDir = kp_proposals_dir() . '/' . $proposalId;
            if (!mkdir($proposalDir, 0755, true) && !is_dir($proposalDir)) {
                continue;
            }
            $files = kp_copy_files($root['dir'] . '/' . $name, $proposalDir, $old['files'] ?? []);
            $normalized = kp_normalize_form($form);
            $normalized['client'] = $payload['name'];
            $meta = [
                'id' => $proposalId,
                'clientId' => $clientId,
                'createdAt' => (string)($old['createdAt'] ?? date('c')),
                'updatedAt' => (string)($old['updatedAt'] ?? date('c')),
                'comment' => (string)($old['comment'] ?? ''),
                'projectName' => (string)($normalized['projectName'] ?? ''),
                'manager' => (string)($normalized['manager'] ?? ''),
                'date' => (string)($normalized['date'] ?? ''),
                'form' => $normalized,
                'files' => $files,
            ];
            kp_write_meta($proposalDir . '/meta.json', $meta);
        }
    }
    file_put_contents($flag, json_encode(['at' => date('c')]), LOCK_EX);
}
