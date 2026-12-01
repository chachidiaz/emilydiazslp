<?php
// Client Tracker: weekly planner and billing, in the lab's shared admin frame (admin/shell.php,
// ui.css, ui.js). Uses the lab login. app.js draws the three screens (planner, AI connection,
// import + backup) from the API into <main id="main"> and keeps the sidebar's #tabs links current.

declare(strict_types=1);

require_once __DIR__ . '/lib/core.php';
require_once __DIR__ . '/../../admin/shell.php';

dl_session_start();
header('X-Robots-Tag: noindex, nofollow');
header('X-Frame-Options: SAMEORIGIN');

$self = strtok($_SERVER['REQUEST_URI'] ?? '/apps/client-tracker/', '?');

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    dl_check_csrf();
    $action = (string) ($_POST['action'] ?? '');
    if ($action === 'login') {
        $result = dl_login((string) ($_POST['password'] ?? ''));
        if ($result !== true) {
            $_SESSION['ct_flash'] = is_string($result) ? $result : "That password didn't work.";
        }
    } elseif ($action === 'logout' && dl_is_admin()) {
        dl_logout();
    }
    header('Location: ' . $self);
    exit;
}
$error = $_SESSION['ct_flash'] ?? null;
unset($_SESSION['ct_flash']);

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
    lab_login_screen('Client tracker', 'Same password as the lab dashboard and your deadline timers.', $error, $ga);
    exit;
}

lab_head('Client tracker', ['/apps/client-tracker/app.css'], '<meta name="csrf" content="' . dl_h(dl_csrf()) . '">' . "\n" . $ga);
lab_shell_open('apps', [
    'name' => 'Client tracker',
    'nav_id' => 'tabs', // app.js marks the current screen on these links
    'items' => [
        ['Planner', '#planner', 'calendar', true],
        ['AI connection', '#ai', 'sparkle'],
        ['Import + backup', '#backup', 'folder'],
    ],
]);
?>
    <p class="muted">Loading your tracker…</p>
<?php
lab_shell_close(['scripts' => ['/apps/client-tracker/app.js']]);
