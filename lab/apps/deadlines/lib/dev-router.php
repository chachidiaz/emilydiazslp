<?php
// Local preview only: php -S 127.0.0.1:8000 -t lab lab/apps/deadlines/lib/dev-router.php
// PHP's built-in server ignores .htaccess, so block the same folders Hostinger does.
if (preg_match('#^/(apps/(deadlines|surveys|content-studio|client-tracker)/(data|lib)|admin/trash)(/|$)#', parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH))) {
    http_response_code(403);
    exit('Forbidden');
}
// Stand-in for content-studio/.htaccess: /apps/content-studio/api/… → api.php?route=…
if (preg_match('#^/apps/content-studio/api/?(.*)$#', parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH), $m)) {
    $_GET['route'] = $m[1];
    require __DIR__ . '/../../content-studio/api.php';
    exit;
}
// Stand-ins for client-tracker/.htaccess: /api/… → api.php?route=…, /mcp → mcp.php
if (preg_match('#^/apps/client-tracker/api/?(.*)$#', parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH), $m)) {
    $_GET['route'] = $m[1];
    require __DIR__ . '/../../client-tracker/api.php';
    exit;
}
if (preg_match('#^/apps/client-tracker/mcp/?$#', parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH))) {
    require __DIR__ . '/../../client-tracker/mcp.php';
    exit;
}
return false;
