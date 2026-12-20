<?php
// Play Lab sync. A connected device posts the changes it made (often a batch saved up while
// offline) and gets back what changed elsewhere. See lib/core.php for the rules.
//   GET  api.php?a=ping  → {"ok":true}                     no key needed; "is the server reachable?"
//   POST api.php?a=sync  → {"epoch","rev","changes":[…]}   needs the device key in X-Playlab-Key

declare(strict_types=1);

require_once __DIR__ . '/lib/core.php';

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Robots-Tag: noindex, nofollow');

function pl_out(array $data, int $status = 200): never
{
    http_response_code($status);
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

try {
    $a = (string) ($_GET['a'] ?? '');
    if ($a === 'ping') {
        pl_out(['ok' => true]);
    }
    if (!pl_request_device()) {
        pl_out(['error' => 'This device is not connected.'], 401);
    }
    if ($a === 'sync' && ($_SERVER['REQUEST_METHOD'] ?? '') === 'POST') {
        $raw = (string) file_get_contents('php://input', false, null, 0, 4000001);
        if (strlen($raw) > 4000000) {
            throw new PlError('That request is too large.', 413);
        }
        $in = json_decode($raw, true);
        if (!is_array($in)) {
            throw new PlError('Send JSON.');
        }
        pl_out(pl_sync($in));
    }
    throw new PlError('Unknown request.', 404);
} catch (PlError $e) {
    pl_out(['error' => $e->getMessage()], $e->status);
} catch (Throwable $e) {
    error_log('play-lab api: ' . $e->getMessage());
    pl_out(['error' => 'The server had a problem. Nothing was lost; the app will try again.'], 500);
}
