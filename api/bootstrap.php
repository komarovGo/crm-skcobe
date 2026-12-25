<?php
if (realpath((string)($_SERVER['SCRIPT_FILENAME'] ?? '')) === __FILE__) {
    http_response_code(404);
    exit;
}

function kp_config() {
    static $cfg;
    if ($cfg === null) {
        $cfg = require __DIR__ . '/config.php';
    }
    return $cfg;
}

function kp_data_dir() {
    $dir = dirname(__DIR__) . '/data';
    if (!is_dir($dir) && !mkdir($dir, 0755, true) && !is_dir($dir)) {
        throw new RuntimeException('Не удалось создать папку data. Выдайте хостингу право на запись.');
    }
    return $dir;
}

function kp_favorites_dir() {
    $dir = kp_data_dir() . '/favorites';
    if (!is_dir($dir) && !mkdir($dir, 0755, true) && !is_dir($dir)) {
        throw new RuntimeException('Не удалось создать папку data/favorites.');
    }
    return $dir;
}

function kp_history_dir() {
    $dir = kp_data_dir() . '/history';
    if (!is_dir($dir) && !mkdir($dir, 0755, true) && !is_dir($dir)) {
        throw new RuntimeException('Не удалось создать папку data/history.');
    }
    return $dir;
}

function kp_clients_dir() {
    $dir = kp_data_dir() . '/clients';
    if (!is_dir($dir) && !mkdir($dir, 0755, true) && !is_dir($dir)) {
        throw new RuntimeException('Не удалось создать папку data/clients.');
    }
    return $dir;
}

function kp_proposals_dir() {
    $dir = kp_data_dir() . '/proposals';
    if (!is_dir($dir) && !mkdir($dir, 0755, true) && !is_dir($dir)) {
        throw new RuntimeException('Не удалось создать папку data/proposals.');
    }
    return $dir;
}

function kp_secret() {
    $path = kp_data_dir() . '/secret.key';
    if (!is_file($path)) {
        file_put_contents($path, bin2hex(random_bytes(32)), LOCK_EX);
        @chmod($path, 0600);
    }
    $secret = trim((string)file_get_contents($path));
    if ($secret === '') {
        throw new RuntimeException('Не удалось прочитать ключ сессии.');
    }
    return $secret;
}

function kp_url_root() {
    $script = str_replace('\\', '/', (string)($_SERVER['SCRIPT_NAME'] ?? '/index.php'));
    if (preg_match('#^(.*)/api/[^/]+$#', $script, $m)) {
        $root = $m[1];
    } else {
        $root = rtrim(dirname($script), '/');
    }
    if ($root === '' || $root === '.' || $root === '/') {
        return '';
    }
    return $root;
}

function kp_cookie_path() {
    return kp_url_root() . '/';
}

function kp_is_https() {
    if (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') {
        return true;
    }
    if (isset($_SERVER['SERVER_PORT']) && (string)$_SERVER['SERVER_PORT'] === '443') {
        return true;
    }
    $proto = strtolower((string)($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? ''));
    return $proto === 'https';
}

function kp_send_security_headers() {
    header('X-Robots-Tag: noindex, nofollow, noarchive');
    header('X-Frame-Options: DENY');
    header('X-Content-Type-Options: nosniff');
    header('Referrer-Policy: same-origin');
    header('Permissions-Policy: geolocation=(), microphone=(), camera=()');
    header('Cache-Control: private, no-store');
    header('Vary: Cookie');
}

function kp_json($data, $code = 200) {
    http_response_code($code);
    header('Content-Type: application/json; charset=utf-8');
    kp_send_security_headers();
    echo json_encode($data, JSON_UNESCAPED_UNICODE);
    exit;
}

function kp_client_key() {
    return hash('sha256', (string)($_SERVER['REMOTE_ADDR'] ?? ''));
}

function kp_throttle_mutate($fn) {
    $path = kp_data_dir() . '/throttle.json';
    $fh = fopen($path, 'c+');
    if (!$fh) {
        throw new RuntimeException('Не удалось записать ограничение входа.');
    }
    flock($fh, LOCK_EX);
    $raw = stream_get_contents($fh);
    $data = json_decode($raw ? $raw : '', true);
    if (!is_array($data)) {
        $data = [];
    }
    $now = time();
    foreach ($data as $key => $row) {
        if (!is_array($row)) {
            unset($data[$key]);
            continue;
        }
        $until = (int)($row['until'] ?? 0);
        $seen = (int)($row['seen'] ?? 0);
        if ($until < $now && $seen < $now - 86400) {
            unset($data[$key]);
        }
    }
    $result = $fn($data, $now);
    rewind($fh);
    ftruncate($fh, 0);
    fwrite($fh, json_encode($data));
    fflush($fh);
    flock($fh, LOCK_UN);
    fclose($fh);
    return $result;
}

function kp_login($password) {
    $password = trim((string)$password);
    return kp_throttle_mutate(function (&$data, $now) use ($password) {
        $key = kp_client_key();
        $row = isset($data[$key]) && is_array($data[$key]) ? $data[$key] : ['fails' => 0, 'until' => 0, 'seen' => $now];
        if ((int)$row['until'] > $now) {
            return 'locked';
        }
        $expected = trim((string)(kp_config()['password'] ?? ''));
        $ok = $expected !== '' && hash_equals($expected, $password);
        if (!$ok) {
            $row['fails'] = (int)($row['fails'] ?? 0) + 1;
            $row['seen'] = $now;
            if ($row['fails'] >= 5) {
                $row['until'] = $now + 15 * 60;
                $row['fails'] = 0;
            }
            $data[$key] = $row;
            return (int)$row['until'] > $now ? 'locked' : 'bad';
        }
        unset($data[$key]);
        $ttl = (int)(kp_config()['ttl'] ?? 259200);
        if ($ttl < 60) {
            $ttl = 259200;
        }
        $exp = $now + $ttl;
        $sig = hash_hmac('sha256', kp_token_payload($exp), kp_secret());
        setcookie('kp_auth', $exp . '.' . $sig, [
            'expires' => $exp,
            'path' => kp_cookie_path(),
            'secure' => kp_is_https(),
            'httponly' => true,
            'samesite' => 'Lax',
        ]);
        return 'ok';
    });
}

function kp_token_payload($exp) {
    $password = trim((string)(kp_config()['password'] ?? ''));
    return (string)$exp . '|' . hash('sha256', $password);
}

function kp_is_authed() {
    $token = (string)($_COOKIE['kp_auth'] ?? '');
    if (!preg_match('/^(\d+)\.([a-f0-9]{64})$/', $token, $m)) {
        return false;
    }
    if ((int)$m[1] < time()) {
        return false;
    }
    $sig = hash_hmac('sha256', kp_token_payload($m[1]), kp_secret());
    return hash_equals($sig, $m[2]);
}

function kp_require_auth() {
    try {
        $ok = kp_is_authed();
    } catch (Throwable $e) {
        kp_json(['ok' => false, 'error' => $e->getMessage()], 500);
    }
    if (!$ok) {
        kp_json(['ok' => false, 'error' => 'Сессия истекла. Обновите страницу и введите пароль.'], 401);
    }
}
