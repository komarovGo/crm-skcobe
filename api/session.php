<?php
require __DIR__ . '/bootstrap.php';

try {
    kp_json(['ok' => true, 'authed' => kp_is_authed()]);
} catch (Throwable $e) {
    kp_json(['ok' => false, 'error' => $e->getMessage()], 500);
}
