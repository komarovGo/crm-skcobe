<?php
$path = parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH);
$file = __DIR__ . $path;

if ($path !== '/' && is_file($file)) {
    return false;
}

if (preg_match('#^/api/([a-z]+)\\.php$#', $path, $m)) {
    $script = __DIR__ . '/api/' . $m[1] . '.php';
    if (is_file($script)) {
        require $script;
        return true;
    }
}

if (preg_match('#^/assets/#', $path) && is_file(__DIR__ . '/public' . $path)) {
    $ext = strtolower(pathinfo($file, PATHINFO_EXTENSION));
    $types = ['png' => 'image/png', 'jpg' => 'image/jpeg', 'ttf' => 'font/ttf', 'svg' => 'image/svg+xml'];
    $asset = __DIR__ . '/public' . $path;
    if (is_file($asset)) {
        header('Content-Type: ' . ($types[$ext] ?? 'application/octet-stream'));
        readfile($asset);
        return true;
    }
}

if (preg_match('#^/dist/#', $path) && is_file(__DIR__ . $path)) {
    return false;
}

if (is_file(__DIR__ . '/dist' . $path) && $path !== '/') {
    $built = __DIR__ . '/dist' . $path;
    $ext = strtolower(pathinfo($built, PATHINFO_EXTENSION));
    $types = [
        'js' => 'text/javascript',
        'css' => 'text/css',
        'png' => 'image/png',
        'svg' => 'image/svg+xml',
        'ttf' => 'font/ttf',
        'woff' => 'font/woff',
        'woff2' => 'font/woff2',
    ];
    header('Content-Type: ' . ($types[$ext] ?? 'application/octet-stream'));
    readfile($built);
    return true;
}

require __DIR__ . '/index.php';
return true;
