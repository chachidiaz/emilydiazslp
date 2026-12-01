<?php
// Content Studio: Chachi's screens, inside the lab's shared admin frame (/admin/shell.php, ui.css,
// ui.js). Uses the lab login (same password as the dashboard). The screens themselves are drawn by
// app.js from the API into <main id="main">.

declare(strict_types=1);

require_once __DIR__ . '/lib/core.php';
require_once __DIR__ . '/../../admin/shell.php';

dl_session_start();
header('X-Robots-Tag: noindex, nofollow');
header('X-Frame-Options: SAMEORIGIN');

$self = strtok($_SERVER['REQUEST_URI'] ?? '/apps/content-studio/', '?');
$error = null;

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    dl_check_csrf();
    $action = (string) ($_POST['action'] ?? '');
    if ($action === 'login') {
        $result = dl_login((string) ($_POST['password'] ?? ''));
        if ($result !== true) {
            $_SESSION['cs_flash'] = is_string($result) ? $result : "That password didn't work.";
        }
    } elseif ($action === 'logout' && dl_is_admin()) {
        dl_logout();
    }
    header('Location: ' . $self);
    exit;
}
$error = $_SESSION['cs_flash'] ?? null;
unset($_SESSION['cs_flash']);

// No lab password yet (or a reset was requested): the deadline timers app sets it.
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
    lab_login_screen('Content Studio', 'Same password as the lab dashboard.', $error, $ga);
    exit;
}

lab_head('Content Studio', ['/apps/content-studio/app.css'], '<meta name="csrf" content="' . dl_h(dl_csrf()) . '">' . "\n" . $ga);
lab_shell_open('apps', [
    'name' => 'Content studio',
    'nav_id' => 'nav',
    'items' => [
        ['Today', '#today', 'dashboard'],
        ['Weekly ideas', '#ideas', 'sparkle'],
        ['Calendar', '#calendar', 'calendar'],
        ['Pipeline', '#pipeline', 'columns'],
        ['Data reports', '#reports', 'chart'],
        ['Agent playbook', '#agents', 'book'],
    ],
]);
// app.js draws the screen here.
lab_shell_close([
    'after' => '<div id="layer"></div>',
    'scripts' => ['/apps/content-studio/app.js'],
]);
