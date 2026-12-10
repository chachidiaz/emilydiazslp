<?php
// Public: where every short link lands (lab/.htaccess sends /<path> here as ?lk=<id>).
// Counts the click and redirects, passing along any query string (e.g. utm_source) to the destination.

declare(strict_types=1);

require_once __DIR__ . '/lib/core.php';

header('X-Robots-Tag: noindex, nofollow');

$id = (string) ($_GET['lk'] ?? '');
$link = null;
$count = !lk_is_bot() && ($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'GET';
lk_update(function (array $links) use ($id, $count, &$link) {
    foreach ($links as $i => $l) {
        if ($l['id'] === $id) {
            $link = $l;
            if ($count) {
                $links[$i]['clicks'] = (int) $l['clicks'] + 1;
                $links[$i]['last_click'] = time();
                return $links;
            }
        }
    }
    return null;
});

if (!$link) {
    http_response_code(404);
    header('Content-Type: text/plain; charset=utf-8');
    exit('This link has been removed.');
}

$to = $link['to'];
$query = $_GET;
unset($query['lk']);
if ($query) {
    $to .= (str_contains($to, '?') ? '&' : '?') . http_build_query($query);
}

if ((int) $link['code'] === 301) {
    header('Cache-Control: public, max-age=3600');
} else {
    header('Cache-Control: no-store');
}
header('Location: ' . $to, true, (int) $link['code'] === 301 ? 301 : 302);
