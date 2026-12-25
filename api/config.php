<?php
if (realpath((string)($_SERVER['SCRIPT_FILENAME'] ?? '')) === __FILE__) {
    http_response_code(404);
    exit;
}

return [
    // Пароль только на сервере. В браузер и в js/config.js он не попадает.
    'password' => '19052026',
    // Сколько секунд помнить вход: 3 суток.
    'ttl' => 3 * 24 * 60 * 60,
];
