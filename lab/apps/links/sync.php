<?php
// Public and harmless: rewrites the links block in lab/.htaccess from data/links.json.
// The deploy workflow calls it after every upload, and the first call adds the starting links.

declare(strict_types=1);

require_once __DIR__ . '/lib/core.php';

header('Content-Type: text/plain; charset=utf-8');
header('Cache-Control: no-store');
header('X-Robots-Tag: noindex, nofollow');

$links = lk_all();
if (!lk_write_htaccess($links)) {
    http_response_code(500);
    exit("Couldn't write lab/.htaccess.\n");
}
echo 'OK: ' . count($links) . ' ' . (count($links) === 1 ? 'link' : 'links') . "\n";
