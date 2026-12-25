<?php
require __DIR__ . '/bootstrap.php';

try {
    if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
        kp_json(['ok' => false, 'error' => 'Нужен POST.'], 405);
    }
    $raw = file_get_contents('php://input');
    $body = json_decode((string)$raw, true);
    $password = '';
    if (is_array($body) && isset($body['password'])) {
        $password = (string)$body['password'];
    } elseif (isset($_POST['password'])) {
        $password = (string)$_POST['password'];
    }
    $result = kp_login($password);
    if ($result === 'ok') {
        kp_json(['ok' => true]);
    }
    if ($result === 'locked') {
        kp_json(['ok' => false, 'error' => 'Слишком много попыток. Подождите 15 минут.'], 429);
    }
    kp_json(['ok' => false, 'error' => 'Неверный пароль.'], 401);
} catch (Throwable $e) {
    kp_json(['ok' => false, 'error' => $e->getMessage()], 500);
}
