<?php
if (realpath((string)($_SERVER['SCRIPT_FILENAME'] ?? '')) === __FILE__) {
    http_response_code(404);
    exit;
}

require_once __DIR__ . '/store.php';

function kp_stages() {
    return ['new', 'contact', 'proposal', 'talks', 'deal', 'lost'];
}

function kp_normalize_stage($value) {
    $value = (string)$value;
    return in_array($value, kp_stages(), true) ? $value : 'new';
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
        'color' => kp_normalize_color($meta['color'] ?? ''),
        'archived' => !empty($meta['archived']),
        'place' => (string)($meta['place'] ?? ''),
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

function kp_list_clients() {
    kp_migrate_legacy();
    $proposals = kp_list_proposal_cards();
    $items = [];
    foreach (scandir(kp_clients_dir()) as $name) {
        $meta = kp_load_meta(kp_clients_dir(), $name);
        if (!$meta) {
            continue;
        }
        $items[] = kp_client_card($meta, $proposals);
    }
    usort($items, function ($a, $b) {
        $left = $a['updatedAt'] !== '' ? $a['updatedAt'] : $a['createdAt'];
        $right = $b['updatedAt'] !== '' ? $b['updatedAt'] : $b['createdAt'];
        return strcmp($right, $left);
    });
    return $items;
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
        'color' => kp_normalize_color($body['color'] ?? ($previous['color'] ?? '')),
        'archived' => array_key_exists('archived', $body) ? !empty($body['archived']) : !empty($previous['archived']),
        'place' => kp_clip($body['place'] ?? ($previous['place'] ?? ''), 300),
    ];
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
        'stage' => $payload['stage'],
        'color' => $payload['color'],
        'archived' => !empty($payload['archived']),
        'place' => $payload['place'],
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
