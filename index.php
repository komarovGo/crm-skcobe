<?php
require __DIR__ . '/api/bootstrap.php';

$index = __DIR__ . '/dist/index.html';
if (!is_file($index)) {
    http_response_code(503);
    header('Content-Type: text/plain; charset=utf-8');
    echo "Соберите интерфейс: npm install && npm run build\nДля локальной разработки: docker compose up и npm run dev";
    exit;
}

header('Content-Type: text/html; charset=utf-8');
kp_send_security_headers();
readfile($index);
