<?php
require __DIR__ . '/crm.php';

try {
    kp_require_auth();
    $kind = (string)($_GET['kind'] ?? '');
    $id = (string)($_GET['id'] ?? '');
    $file = (string)($_GET['file'] ?? '');
    if (!kp_valid_id($id) || !kp_safe_image_name($file)) {
        http_response_code(404);
        exit;
    }
    if ($kind === 'proposal') {
        $path = kp_proposals_dir() . '/' . $id . '/' . $file;
    } elseif ($kind === 'done' && strpos($file, 'done-') === 0) {
        $path = kp_clients_dir() . '/' . $id . '/' . $file;
    } else {
        http_response_code(404);
        exit;
    }
    if (!is_file($path)) {
        http_response_code(404);
        exit;
    }
    $info = @getimagesize($path);
    $mime = is_array($info) ? (string)($info['mime'] ?? '') : '';
    if ($mime === '') {
        http_response_code(404);
        exit;
    }
    header('Content-Type: ' . $mime);
    header('Cache-Control: private, max-age: 120');
    readfile($path);
} catch (Throwable $e) {
    http_response_code(401);
}
