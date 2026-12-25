<?php
require __DIR__ . '/bootstrap.php';

setcookie('kp_auth', '', [
    'expires' => time() - 3600,
    'path' => kp_cookie_path(),
    'secure' => kp_is_https(),
    'httponly' => true,
    'samesite' => 'Lax',
]);
kp_json(['ok' => true]);
