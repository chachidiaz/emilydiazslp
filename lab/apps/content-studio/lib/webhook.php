<?php
// Outgoing webhook: when Chachi moves a post (e.g. sends it back for revision), POST the post to
// a URL she sets on the Agent playbook screen, so a bot can start on it right away.
//
// Body:    {"event":"post.needs_revision","at":"…","from":"idea","to":"needs_revision","note":"…","by":"you","post":{…},"api":"…"}
// Headers: X-Studio-Event, X-Studio-Delivery (unique id), X-Studio-Signature: sha256=<HMAC-SHA256 of the body with the secret>

declare(strict_types=1);

const CS_WEBHOOK_EVENTS = [
    'needs_revision' => 'You send a post back for revision',
    'approved' => 'You approve an idea',
    'scheduled' => 'You sign off a finished post',
    'rejected' => 'You reject an idea',
];

function cs_webhook_settings(PDO $db): array
{
    $events = json_decode((string) cs_setting($db, 'webhook_events', '["needs_revision"]'), true);
    return [
        'url' => (string) cs_setting($db, 'webhook_url', ''),
        'events' => is_array($events) ? array_values(array_intersect($events, array_keys(CS_WEBHOOK_EVENTS))) : ['needs_revision'],
        'secret' => cs_webhook_secret($db),
        'last' => json_decode((string) cs_setting($db, 'webhook_last', 'null'), true),
        'available' => CS_WEBHOOK_EVENTS,
    ];
}

function cs_webhook_secret(PDO $db, bool $new = false): string
{
    $s = cs_setting($db, 'webhook_secret');
    if ($s === null || $new) {
        $s = 'whsec_' . bin2hex(random_bytes(24));
        cs_set_setting($db, 'webhook_secret', $s);
    }
    return $s;
}

function cs_webhook_save(PDO $db, array $in): array
{
    $url = trim((string) ($in['url'] ?? ''));
    if ($url !== '' && (!filter_var($url, FILTER_VALIDATE_URL) || strtolower((string) parse_url($url, PHP_URL_SCHEME)) !== 'https' || !parse_url($url, PHP_URL_HOST))) {
        throw new CsError('The webhook URL must be a full https:// address.');
    }
    $events = array_values(array_intersect(is_array($in['events'] ?? null) ? $in['events'] : [], array_keys(CS_WEBHOOK_EVENTS)));
    cs_set_setting($db, 'webhook_url', $url);
    cs_set_setting($db, 'webhook_events', json_encode($events));
    if (!empty($in['newSecret'])) {
        cs_webhook_secret($db, true);
    }
    return cs_webhook_settings($db);
}

// Status changes made during this request, sent after the response goes out.
function cs_webhook_queue(string $id, string $from, string $to, string $actor, ?string $note, string $at): void
{
    if ($actor !== 'you') {
        return; // only Chachi's moves trigger the webhook; bots already know what they did
    }
    $GLOBALS['cs_webhook_queue'][] = compact('id', 'from', 'to', 'note', 'at');
}

function cs_webhook_flush(PDO $db): void
{
    $queue = $GLOBALS['cs_webhook_queue'] ?? [];
    $GLOBALS['cs_webhook_queue'] = [];
    if (!$queue) {
        return;
    }
    $cfg = cs_webhook_settings($db);
    if ($cfg['url'] === '') {
        return;
    }
    foreach ($queue as $e) {
        if (!in_array($e['to'], $cfg['events'], true) || !($post = cs_get_post($db, $e['id']))) {
            continue;
        }
        cs_webhook_send($db, $cfg, 'post.' . $e['to'], [
            'from' => $e['from'], 'to' => $e['to'], 'note' => $e['note'], 'by' => 'you', 'post' => $post,
        ], $e['at']);
    }
}

function cs_webhook_api_base(): string
{
    $host = $_SERVER['HTTP_HOST'] ?? 'lab.emilydiazslp.com';
    $dir = rtrim(dirname($_SERVER['SCRIPT_NAME'] ?? '/apps/content-studio/api.php'), '/');
    return 'https://' . $host . $dir . '/api';
}

function cs_webhook_send(PDO $db, array $cfg, string $event, array $data, ?string $at = null): array
{
    $delivery = bin2hex(random_bytes(8));
    $body = json_encode(['event' => $event, 'at' => $at ?? cs_now(), 'delivery' => $delivery] + $data + ['api' => cs_webhook_api_base()],
        JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
    $headers = [
        'Content-Type: application/json',
        'User-Agent: ContentStudio-Webhook/1',
        'X-Studio-Event: ' . $event,
        'X-Studio-Delivery: ' . $delivery,
        'X-Studio-Signature: sha256=' . hash_hmac('sha256', $body, $cfg['secret']),
    ];
    $code = 0;
    $error = '';
    if (function_exists('curl_init')) {
        $ch = curl_init($cfg['url']);
        curl_setopt_array($ch, [
            CURLOPT_POST => true, CURLOPT_POSTFIELDS => $body, CURLOPT_HTTPHEADER => $headers,
            CURLOPT_RETURNTRANSFER => true, CURLOPT_CONNECTTIMEOUT => 5, CURLOPT_TIMEOUT => 10,
            CURLOPT_FOLLOWLOCATION => false, CURLOPT_PROTOCOLS => CURLPROTO_HTTPS,
        ]);
        curl_exec($ch);
        $code = (int) curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
        $error = $code ? '' : curl_error($ch);
        curl_close($ch);
    } else {
        $ctx = stream_context_create(['http' => ['method' => 'POST', 'header' => implode("\r\n", $headers), 'content' => $body,
            'timeout' => 10, 'ignore_errors' => true, 'follow_location' => 0]]);
        $ok = @file_get_contents($cfg['url'], false, $ctx);
        if (isset($http_response_header[0]) && preg_match('#\s(\d{3})\s#', $http_response_header[0] . ' ', $m)) {
            $code = (int) $m[1];
        }
        $error = $ok === false && !$code ? 'Could not connect' : '';
    }
    $result = ['at' => cs_now(), 'event' => $event, 'code' => $code, 'ok' => $code >= 200 && $code < 300,
        'error' => $error !== '' ? substr($error, 0, 200) : ($code >= 300 ? 'The receiver answered ' . $code : '')];
    cs_set_setting($db, 'webhook_last', json_encode($result));
    return $result;
}
