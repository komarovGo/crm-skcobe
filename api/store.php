<?php
if (realpath((string)($_SERVER['SCRIPT_FILENAME'] ?? '')) === __FILE__) {
    http_response_code(404);
    exit;
}

require_once __DIR__ . '/bootstrap.php';

function kp_valid_id($id) {
    return is_string($id) && preg_match('/^[a-f0-9]{16}$/', $id) === 1;
}

function kp_clip($value, $max) {
    $text = trim(str_replace(["\r\n", "\r"], "\n", (string)$value));
    if (function_exists('mb_substr')) {
        return mb_substr($text, 0, $max);
    }
    return substr($text, 0, $max);
}

function kp_http_url($value, $allowEmpty) {
    $text = trim((string)$value);
    if ($text === '') {
        return $allowEmpty ? '' : null;
    }
    if (strlen($text) > 2000 || !preg_match('#^https?://#i', $text)) {
        return null;
    }
    $parts = parse_url($text);
    if (!is_array($parts) || empty($parts['host'])) {
        return null;
    }
    return $text;
}

function kp_rows($rows, $limit) {
    if (!is_array($rows)) {
        return [];
    }
    $out = [];
    foreach ($rows as $row) {
        if (!is_array($row) || count($out) >= $limit) {
            continue;
        }
        $out[] = [
            'name' => kp_clip($row['name'] ?? '', 300),
            'price' => kp_clip($row['price'] ?? '', 120),
            'discount' => kp_extra_discount($row['discount'] ?? ''),
            'included' => !empty($row['included']),
        ];
    }
    return $out;
}

function kp_normalize_form($form) {
    if (!is_array($form)) {
        $form = [];
    }
    $contour = (string)($form['contour'] ?? 'warm');
    if (!in_array($contour, ['cold', 'warm', 'turnkey'], true)) {
        $contour = 'warm';
    }
    $date = trim((string)($form['date'] ?? ''));
    if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $date)) {
        $date = '';
    }
    $km = str_replace(',', '.', trim((string)($form['km'] ?? '')));
    if ($km !== '' && preg_match('/^\d{1,6}(\.\d+)?$/', $km)) {
        $km = (string)(int)round((float)$km);
    } else {
        $km = '';
    }
    $delivery = $form['deliveryAmount'] ?? null;
    if ($delivery === '' || $delivery === null) {
        $deliveryAmount = null;
    } else {
        $deliveryAmount = (int)round((float)$delivery);
    }
    $cabin = is_array($form['cabin'] ?? null) ? $form['cabin'] : [];
    return [
        'manager' => kp_clip($form['manager'] ?? '', 120),
        'client' => kp_clip($form['client'] ?? '', 120),
        'date' => $date,
        'place' => kp_clip($form['place'] ?? '', 300),
        'km' => $km,
        'deliveryAmount' => $deliveryAmount,
        'deliveryTouched' => !empty($form['deliveryTouched']),
        'projectName' => kp_clip($form['projectName'] ?? '', 200),
        'projectUrl' => kp_clip($form['projectUrl'] ?? '', 500),
        'projectPrice' => kp_clip($form['projectPrice'] ?? '', 20),
        'extraDiscount' => kp_extra_discount($form['extraDiscount'] ?? ''),
        'priceNote' => kp_clip($form['priceNote'] ?? '', 300),
        'contour' => $contour,
        'area' => kp_clip($form['area'] ?? '', 20),
        'floors' => kp_clip($form['floors'] ?? '', 20),
        'length' => kp_clip($form['length'] ?? '', 20),
        'width' => kp_clip($form['width'] ?? '', 20),
        'turnkey' => kp_rows($form['turnkey'] ?? [], 40),
        'extras' => kp_rows($form['extras'] ?? [], 40),
        'cabin' => [
            'enabled' => !empty($cabin['enabled']),
            'price' => kp_clip($cabin['price'] ?? '', 20),
        ],
    ];
}

function kp_phone_digits($value) {
    $text = trim((string)$value);
    if ($text === '') {
        return '';
    }
    if (preg_match('/[^\d\s+\-().]/u', $text)) {
        return null;
    }
    $digits = preg_replace('/\D+/', '', $text);
    if (!is_string($digits)) {
        return null;
    }
    if (strlen($digits) === 11 && $digits[0] === '8') {
        $digits = '7' . substr($digits, 1);
    } elseif (strlen($digits) === 10) {
        $digits = '7' . $digits;
    }
    if (strlen($digits) < 10 || strlen($digits) > 15) {
        return null;
    }
    return '+' . $digits;
}

function kp_phone_key() {
    return hash('sha256', "kp-phone-v1\0" . kp_secret(), true);
}

function kp_encrypt_phone($phone, $id) {
    if ($phone === '') {
        return '';
    }
    if (!function_exists('openssl_encrypt')) {
        throw new RuntimeException('На сервере нет OpenSSL, поэтому телефон нельзя сохранить безопасно.');
    }
    $iv = random_bytes(12);
    $tag = '';
    $cipher = openssl_encrypt($phone, 'aes-256-gcm', kp_phone_key(), OPENSSL_RAW_DATA, $iv, $tag, (string)$id);
    if ($cipher === false || strlen($tag) !== 16) {
        throw new RuntimeException('Не удалось зашифровать телефон.');
    }
    return 'v1.' . base64_encode($iv . $tag . $cipher);
}

function kp_decrypt_phone($stored, $id) {
    if (!is_string($stored) || $stored === '' || strpos($stored, 'v1.') !== 0) {
        return '';
    }
    if (!function_exists('openssl_decrypt')) {
        return '';
    }
    $raw = base64_decode(substr($stored, 3), true);
    if ($raw === false || strlen($raw) < 29) {
        return '';
    }
    $iv = substr($raw, 0, 12);
    $tag = substr($raw, 12, 16);
    $cipher = substr($raw, 28);
    $plain = openssl_decrypt($cipher, 'aes-256-gcm', kp_phone_key(), OPENSSL_RAW_DATA, $iv, $tag, (string)$id);
    if (!is_string($plain) || preg_match('/^\+\d{10,15}$/', $plain) !== 1) {
        return '';
    }
    return $plain;
}

function kp_extra_discount($raw) {
    $text = str_replace(['%', ' ', ','], ['', '', '.'], trim((string)$raw));
    if ($text === '' || preg_match('/^\d+(\.\d+)?$/', $text) !== 1) {
        return '';
    }
    $n = round((float)$text, 2);
    if ($n <= 0) {
        return '';
    }
    if ($n > 100) {
        $n = 100;
    }
    if (abs($n - round($n)) < 0.001) {
        return (string)(int)round($n);
    }
    return rtrim(rtrim(number_format($n, 2, '.', ''), '0'), '.');
}

function kp_amount($raw) {
    $text = trim(str_replace(["\xc2\xa0", ' ', '₽'], '', (string)$raw));
    $text = str_replace(',', '.', $text);
    if ($text !== '' && preg_match('/^\d+(\.\d+)?$/', $text)) {
        return (int)round((float)$text);
    }
    if (preg_match('/=\s*([\d\s]+)\s*$/u', (string)$raw, $m)) {
        $digits = preg_replace('/\D+/', '', $m[1]);
        if ($digits !== '') {
            return (int)$digits;
        }
    }
    return null;
}

function kp_percent_cut($amount, $raw) {
    if (!is_int($amount) && !is_float($amount)) {
        return 0;
    }
    $percent = kp_extra_discount($raw);
    if ($percent === '') {
        return 0;
    }
    $cut = (int)round(((float)$amount) * ((float)$percent) / 100);
    return $cut > 0 ? $cut : 0;
}

function kp_quote_total($form) {
    if (!is_array($form)) {
        return null;
    }
    $sum = 0;
    $has = false;
    $add = function ($amount) use (&$sum, &$has) {
        if ($amount === null) {
            return;
        }
        $sum += $amount;
        $has = true;
    };
    $project = kp_amount($form['projectPrice'] ?? '');
    $add($project);
    if ($project !== null) {
        $sum -= kp_percent_cut($project, $form['extraDiscount'] ?? '');
    }
    if (($form['contour'] ?? '') === 'turnkey') {
        foreach ($form['turnkey'] ?? [] as $row) {
            if (!is_array($row) || trim((string)($row['name'] ?? '')) === '') {
                continue;
            }
            $add(kp_amount($row['price'] ?? ''));
        }
    }
    foreach ($form['extras'] ?? [] as $row) {
        if (!is_array($row) || empty($row['included']) || trim((string)($row['name'] ?? '')) === '') {
            continue;
        }
        $amount = kp_amount($row['price'] ?? '');
        if ($amount !== null) {
            $amount -= kp_percent_cut($amount, $row['discount'] ?? '');
        }
        $add($amount);
    }
    $cabin = is_array($form['cabin'] ?? null) ? $form['cabin'] : [];
    if (!empty($cabin['enabled'])) {
        $price = kp_amount($cabin['price'] ?? '');
        $add($price === null ? 25000 : $price);
    }
    if (array_key_exists('deliveryAmount', $form) && $form['deliveryAmount'] !== '' && $form['deliveryAmount'] !== null) {
        $add((int)$form['deliveryAmount']);
    }
    return $has ? $sum : null;
}

function kp_safe_image_name($name) {
    return is_string($name) && preg_match('/^(hero|plans-\d+|photos-\d+|done-\d+)\.(jpg|png|webp)$/', $name) === 1;
}

function kp_write_image($dir, $base, $dataUrl) {
    if (!is_string($dataUrl) || $dataUrl === '') {
        return null;
    }
    if (!preg_match('#^data:image/(jpeg|jpg|png|webp);base64,#i', $dataUrl)) {
        throw new RuntimeException('Изображение должно быть картинкой JPEG, PNG или WebP.');
    }
    $comma = strpos($dataUrl, ',');
    if ($comma === false) {
        throw new RuntimeException('Не удалось прочитать изображение.');
    }
    $raw = base64_decode(substr($dataUrl, $comma + 1), true);
    if ($raw === false || strlen($raw) < 32 || strlen($raw) > 8 * 1024 * 1024) {
        throw new RuntimeException('Одно из изображений слишком большое или повреждено.');
    }
    $info = @getimagesizefromstring($raw);
    $mime = is_array($info) ? (string)($info['mime'] ?? '') : '';
    $ext = ['image/jpeg' => 'jpg', 'image/png' => 'png', 'image/webp' => 'webp'][$mime] ?? '';
    if ($ext === '') {
        throw new RuntimeException('Изображение должно быть картинкой JPEG, PNG или WebP.');
    }
    $name = $base . '.' . $ext;
    if (file_put_contents($dir . '/' . $name, $raw, LOCK_EX) === false) {
        throw new RuntimeException('Не удалось записать изображение. Проверьте права на папку data.');
    }
    return $name;
}

function kp_store_images($dir, $images) {
    $files = ['hero' => null, 'plans' => [], 'photos' => []];
    if (!is_array($images)) {
        return $files;
    }
    $total = 0;
    $write = function ($base, $dataUrl) use ($dir, &$total) {
        if (!is_string($dataUrl) || $dataUrl === '') {
            return null;
        }
        $total += (int)(strlen($dataUrl) * 0.75);
        if ($total > 32 * 1024 * 1024) {
            throw new RuntimeException('Слишком большой объём изображений для одного КП.');
        }
        return kp_write_image($dir, $base, $dataUrl);
    };
    $files['hero'] = $write('hero', $images['hero'] ?? null);
    foreach (['plans' => 6, 'photos' => 12] as $key => $limit) {
        $list = $images[$key] ?? [];
        if (!is_array($list)) {
            continue;
        }
        $index = 0;
        foreach ($list as $dataUrl) {
            if ($index >= $limit) {
                break;
            }
            $name = $write($key . '-' . $index, $dataUrl);
            if ($name) {
                $files[$key][] = $name;
                $index++;
            }
        }
    }
    return $files;
}

function kp_data_url($dir, $name) {
    if (!kp_safe_image_name($name)) {
        return null;
    }
    $path = $dir . '/' . $name;
    if (!is_file($path)) {
        return null;
    }
    $info = @getimagesize($path);
    $mime = is_array($info) ? (string)($info['mime'] ?? '') : '';
    if ($mime === '') {
        return null;
    }
    $raw = file_get_contents($path);
    if ($raw === false) {
        return null;
    }
    return 'data:' . $mime . ';base64,' . base64_encode($raw);
}

function kp_load_meta($root, $id) {
    if (!kp_valid_id($id)) {
        return null;
    }
    $path = $root . '/' . $id . '/meta.json';
    if (!is_file($path)) {
        return null;
    }
    $meta = json_decode((string)file_get_contents($path), true);
    return is_array($meta) ? $meta : null;
}

function kp_card_meta($meta) {
    $form = is_array($meta['form'] ?? null) ? $meta['form'] : [];
    return [
        'id' => (string)($meta['id'] ?? ''),
        'createdAt' => (string)($meta['createdAt'] ?? ''),
        'updatedAt' => (string)($meta['updatedAt'] ?? ''),
        'comment' => (string)($meta['comment'] ?? ''),
        'sourceUrl' => (string)($meta['sourceUrl'] ?? ''),
        'client' => (string)($meta['client'] ?? ''),
        'projectName' => (string)($meta['projectName'] ?? ''),
        'manager' => (string)($meta['manager'] ?? ''),
        'date' => (string)($meta['date'] ?? ''),
        'place' => (string)($form['place'] ?? ''),
        'total' => kp_quote_total($form),
        'color' => kp_normalize_color($meta['color'] ?? ''),
        'archived' => !empty($meta['archived']),
    ];
}

function kp_form_for_client($meta) {
    $form = is_array($meta['form'] ?? null) ? $meta['form'] : [];
    unset($form['phone'], $form['phoneEnc']);
    $form['phone'] = kp_decrypt_phone($meta['phoneEnc'] ?? '', (string)($meta['id'] ?? ''));
    return $form;
}

function kp_normalize_color($value) {
    $value = (string)$value;
    return in_array($value, ['red', 'yellow', 'orange', 'green', 'blue'], true) ? $value : '';
}

function kp_rrmdir($dir) {
    if (!is_dir($dir)) {
        return;
    }
    foreach (scandir($dir) as $item) {
        if ($item === '.' || $item === '..') {
            continue;
        }
        $path = $dir . '/' . $item;
        if (is_dir($path)) {
            kp_rrmdir($path);
        } else {
            unlink($path);
        }
    }
    rmdir($dir);
}

function kp_file_names($files) {
    $names = [];
    if (!empty($files['hero'])) {
        $names[] = $files['hero'];
    }
    foreach (['plans', 'photos'] as $key) {
        foreach ($files[$key] as $name) {
            $names[] = $name;
        }
    }
    return $names;
}

function kp_write_meta($path, $meta) {
    $written = file_put_contents(
        $path,
        json_encode($meta, JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT),
        LOCK_EX
    );
    if ($written === false) {
        throw new RuntimeException('Не удалось записать КП. Проверьте права на папку data.');
    }
}

function kp_install_images($dir, $images) {
    $staging = $dir . '/.incoming';
    if (is_dir($staging)) {
        kp_rrmdir($staging);
    }
    if (!mkdir($staging, 0755, true) && !is_dir($staging)) {
        throw new RuntimeException('Не удалось подготовить изображения.');
    }
    try {
        $files = kp_store_images($staging, $images);
    } catch (Throwable $e) {
        kp_rrmdir($staging);
        throw $e;
    }
    $names = kp_file_names($files);
    foreach ($names as $name) {
        $target = $dir . '/' . $name;
        if (is_file($target)) {
            unlink($target);
        }
        if (!rename($staging . '/' . $name, $target)) {
            kp_rrmdir($staging);
            throw new RuntimeException('Не удалось заменить изображения.');
        }
    }
    kp_rrmdir($staging);
    foreach (scandir($dir) as $item) {
        if ($item === '.' || $item === '..' || $item === 'meta.json') {
            continue;
        }
        $path = $dir . '/' . $item;
        if (is_file($path) && !in_array($item, $names, true)) {
            unlink($path);
        }
    }
    return $files;
}

function kp_request_payload() {
    $len = (int)($_SERVER['CONTENT_LENGTH'] ?? 0);
    if ($len > 40 * 1024 * 1024) {
        kp_json(['ok' => false, 'error' => 'Слишком большой объём изображений.'], 413);
    }
    $raw = file_get_contents('php://input');
    if (($raw === '' || $raw === false) && $len > 0) {
        kp_json(['ok' => false, 'error' => 'Сервер не принял запрос. На хостинге нужно увеличить post_max_size и upload_max_filesize.'], 413);
    }
    $body = json_decode((string)$raw, true);
    if (!is_array($body)) {
        kp_json(['ok' => false, 'error' => 'Некорректные данные.'], 400);
    }
    $source = kp_http_url($body['sourceUrl'] ?? '', true);
    if ($source === null) {
        kp_json(['ok' => false, 'error' => 'Ссылка на источник должна начинаться с http:// или https://.'], 400);
    }
    $incoming = is_array($body['form'] ?? null) ? $body['form'] : [];
    $phone = kp_phone_digits($incoming['phone'] ?? '');
    if ($phone === null) {
        kp_json(['ok' => false, 'error' => 'Телефон указан некорректно. Оставьте поле пустым или впишите номер.'], 400);
    }
    return [
        'comment' => kp_clip($body['comment'] ?? '', 2000),
        'source' => $source,
        'phone' => $phone,
        'form' => kp_normalize_form($incoming),
        'images' => $body['images'] ?? [],
    ];
}

function kp_record_meta($id, $payload, $files, $previous) {
    $now = date('c');
    $previous = is_array($previous) ? $previous : [];
    return [
        'id' => $id,
        'createdAt' => !empty($previous['createdAt']) ? (string)$previous['createdAt'] : $now,
        'updatedAt' => $now,
        'comment' => $payload['comment'],
        'sourceUrl' => $payload['source'],
        'client' => $payload['form']['client'],
        'projectName' => $payload['form']['projectName'],
        'manager' => $payload['form']['manager'],
        'date' => $payload['form']['date'],
        'phoneEnc' => kp_encrypt_phone($payload['phone'], $id),
        'color' => kp_normalize_color($previous['color'] ?? ''),
        'archived' => !empty($previous['archived']),
        'form' => $payload['form'],
        'files' => $files,
    ];
}

function kp_read_record($root, $id) {
    $meta = kp_load_meta($root, $id);
    if (!$meta) {
        return null;
    }
    $dir = $root . '/' . $id;
    $files = is_array($meta['files'] ?? null) ? $meta['files'] : [];
    $item = kp_card_meta($meta);
    $item['form'] = kp_form_for_client($meta);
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

function kp_delete_record($root, $id) {
    if (!kp_valid_id($id)) {
        return false;
    }
    $dir = $root . '/' . $id;
    if (!is_dir($dir)) {
        return false;
    }
    kp_rrmdir($dir);
    return true;
}
