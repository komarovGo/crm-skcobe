<?php
if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}

require dirname(__DIR__) . '/api/crm.php';

$root = dirname(__DIR__) . '/old-data/data/favorites';
$flag = kp_data_dir() . '/imported-old-data.json';
if (!is_dir($root)) {
    fwrite(STDERR, "Папка old-data/data/favorites не найдена.\n");
    exit(1);
}
if (is_file($flag) && empty($argv[1])) {
    fwrite(STDERR, "Эти клиенты уже импортированы. Повтор: php scripts/import-old-data.php --again\n");
    exit(1);
}

function import_group_key($meta) {
    $form = is_array($meta['form'] ?? null) ? $meta['form'] : [];
    $name = trim((string)($meta['client'] ?? ($form['client'] ?? '')));
    $source = trim((string)($meta['sourceUrl'] ?? ''));
    $place = trim((string)($form['place'] ?? ''));
    $key = $name . '|' . $source . '|' . $place;
    return function_exists('mb_strtolower') ? mb_strtolower($key) : strtolower($key);
}

$groups = [];
foreach (scandir($root) as $name) {
    $meta = kp_load_meta($root, $name);
    if (!$meta) {
        continue;
    }
    $groups[import_group_key($meta)][] = $meta;
}

$importedClients = 0;
$importedProposals = 0;

foreach ($groups as $items) {
    usort($items, function ($a, $b) {
        $left = (string)($a['updatedAt'] ?? $a['createdAt'] ?? '');
        $right = (string)($b['updatedAt'] ?? $b['createdAt'] ?? '');
        return strcmp($right, $left);
    });
    $head = $items[0];
    $form = is_array($head['form'] ?? null) ? $head['form'] : [];
    $oldId = (string)($head['id'] ?? '');
    $phone = '';
    foreach ($items as $item) {
        $try = kp_decrypt_phone($item['phoneEnc'] ?? '', (string)($item['id'] ?? ''));
        if ($try !== '') {
            $phone = $try;
            break;
        }
    }
    $archived = true;
    foreach ($items as $item) {
        if (empty($item['archived'])) {
            $archived = false;
            break;
        }
    }
    $clientId = kp_new_id(kp_clients_dir());
    $payload = [
        'name' => kp_clip($head['client'] ?? ($form['client'] ?? 'Без имени'), 120) ?: 'Без имени',
        'email' => '',
        'phone' => $phone,
        'sourceUrl' => (string)($head['sourceUrl'] ?? ''),
        'comment' => (string)($head['comment'] ?? ''),
        'manager' => (string)($head['manager'] ?? ($form['manager'] ?? '')),
        'stage' => $archived ? 'lost' : 'proposal',
        'color' => kp_normalize_color($head['color'] ?? ''),
        'archived' => $archived,
        'place' => (string)($form['place'] ?? ''),
    ];
    kp_write_client($clientId, $payload, [
        'createdAt' => (string)($head['createdAt'] ?? ''),
        'updatedAt' => (string)($head['updatedAt'] ?? ''),
        'keepUpdatedAt' => true,
    ]);
    $importedClients++;

    foreach ($items as $item) {
        $proposalId = kp_new_id(kp_proposals_dir());
        $proposalDir = kp_proposals_dir() . '/' . $proposalId;
        if (!mkdir($proposalDir, 0755, true) && !is_dir($proposalDir)) {
            throw new RuntimeException('Не удалось создать папку КП.');
        }
        $files = kp_copy_files($root . '/' . $item['id'], $proposalDir, $item['files'] ?? []);
        $normalized = kp_normalize_form(is_array($item['form'] ?? null) ? $item['form'] : []);
        $normalized['client'] = $payload['name'];
        $meta = [
            'id' => $proposalId,
            'clientId' => $clientId,
            'createdAt' => (string)($item['createdAt'] ?? date('c')),
            'updatedAt' => (string)($item['updatedAt'] ?? date('c')),
            'comment' => (string)($item['comment'] ?? ''),
            'projectName' => (string)($normalized['projectName'] ?? ''),
            'manager' => (string)($normalized['manager'] ?? ''),
            'date' => (string)($normalized['date'] ?? ''),
            'form' => $normalized,
            'files' => $files,
        ];
        kp_write_meta($proposalDir . '/meta.json', $meta);
        $importedProposals++;
        echo $payload['name'] . ' — ' . ($meta['projectName'] ?: 'без названия') . "\n";
    }
}

file_put_contents($flag, json_encode([
    'at' => date('c'),
    'clients' => $importedClients,
    'proposals' => $importedProposals,
], JSON_UNESCAPED_UNICODE), LOCK_EX);

echo "Готово: клиентов {$importedClients}, КП {$importedProposals}\n";
