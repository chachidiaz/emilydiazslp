<?php
// Nook: Chachi and Emily's private workspace (tasks, docs and a morning briefing across four spaces).
// Uses the lab login; after logging in you pick who you are (Chachi or Emily). app.js draws every screen
// from api.php. Nook Bot connects through mcp.php with the key from Settings & API.

declare(strict_types=1);

require_once __DIR__ . '/lib/core.php';
require_once __DIR__ . '/../../admin/shell.php';

dl_session_start();
header('X-Robots-Tag: noindex, nofollow');
header('X-Frame-Options: SAMEORIGIN');

$self = strtok($_SERVER['REQUEST_URI'] ?? '/apps/nook/', '?');

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    dl_check_csrf();
    $action = (string) ($_POST['action'] ?? '');
    if ($action === 'login') {
        $result = dl_login((string) ($_POST['password'] ?? ''));
        if ($result !== true) {
            $_SESSION['nk_flash'] = is_string($result) ? $result : "That password didn't work.";
        }
    } elseif ($action === 'logout' && dl_is_admin()) {
        dl_logout();
    }
    header('Location: ' . $self);
    exit;
}
$error = $_SESSION['nk_flash'] ?? null;
unset($_SESSION['nk_flash']);

if (!dl_has_password() || dl_reset_requested()) {
    header('Location: /apps/deadlines/');
    exit;
}

$ga = <<<'HTML'
<!-- Google tag (gtag.js) -->
<script async src="https://www.googletagmanager.com/gtag/js?id=G-JVTDYG6V1B"></script>
<script>
  window.dataLayer = window.dataLayer || [];
  function gtag(){dataLayer.push(arguments);}
  gtag('js', new Date());
  gtag('config', 'G-JVTDYG6V1B');
</script>
HTML;

if (!dl_is_admin()) {
    lab_login_screen('Nook', 'Same password as the lab dashboard.', $error, $ga);
    exit;
}

nk_db(); // creates the database and the four spaces on first visit
$v = fn (string $f) => $f . '?v=' . filemtime(__DIR__ . '/' . $f);
?>
<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<meta name="csrf" content="<?= dl_h(dl_csrf()) ?>">
<title>Nook</title>
<link rel="icon" href="img/favicon.svg" type="image/svg+xml">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,400;12..96,500;12..96,600;12..96,700;12..96,800&family=Radley:ital@0;1&display=swap">
<script>try{if(JSON.parse(localStorage.getItem('nook-ui')||'{}').theme==='dark')document.documentElement.dataset.theme='dark'}catch(e){}</script>
<link rel="stylesheet" href="<?= dl_h($v('tokens.css')) ?>">
<link rel="stylesheet" href="<?= dl_h($v('app.css')) ?>">
<?= $ga ?>
</head>
<body>
<div id="app" data-picked="<?= isset($_SESSION['nook_person']) ? '1' : '0' ?>">
  <p class="boot">Opening Nook…</p>
</div>
<form id="logout" method="post" hidden><?= lab_csrf_field() ?><input type="hidden" name="action" value="logout"></form>
<script src="<?= dl_h($v('app.js')) ?>"></script>
</body>
</html>
