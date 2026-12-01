<?php
// Client Tracker: weekly planner and billing. Uses the lab login (same password as the
// deadline timers, Content Studio and the lab dashboard). app.js draws the screens from the API.

declare(strict_types=1);

require_once __DIR__ . '/lib/core.php';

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

$admin = dl_is_admin();
$csrf = dl_csrf();
$v = (string) @filemtime(__DIR__ . '/app.js') . '-' . (string) @filemtime(__DIR__ . '/app.css');
?>
<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="robots" content="noindex, nofollow">
<meta name="csrf" content="<?= dl_h($csrf) ?>">
<title>Client Tracker</title>
<link rel="stylesheet" href="/brand/styles.css">
<link rel="stylesheet" href="app.css?v=<?= dl_h($v) ?>">
<!-- Google tag (gtag.js) -->
<script async src="https://www.googletagmanager.com/gtag/js?id=G-JVTDYG6V1B"></script>
<script>
  window.dataLayer = window.dataLayer || [];
  function gtag(){dataLayer.push(arguments);}
  gtag('js', new Date());
  gtag('config', 'G-JVTDYG6V1B');
</script>
</head>
<?php if (!$admin): ?>
<body class="login-body">
<main class="login">
  <form method="post" class="login-card">
    <img src="/brand/assets/logo-maroon.png" alt="Emily Diaz, SLP" class="login-logo">
    <h1>Client Tracker</h1>
    <p class="muted">Log in with your lab password (the same one as your deadline timers).</p>
    <?php if ($error): ?><p class="login-error" role="alert"><?= dl_h($error) ?></p><?php endif; ?>
    <input type="hidden" name="csrf" value="<?= dl_h($csrf) ?>">
    <label class="field">
      <span class="label">Password</span>
      <input type="password" name="password" required autofocus autocomplete="current-password">
    </label>
    <button class="btn primary" name="action" value="login">log in</button>
    <?= forgot_password_help() ?>
  </form>
</main>
</body>
</html>
<?php exit; endif; ?>
<body>
<header class="topbar">
  <div class="wrap topbar-in">
    <a class="brand" href="#planner"><img src="/brand/assets/logo-maroon.png" alt="" class="brand-logo"><span>Client Tracker<small>weekly planner + billing</small></span></a>
    <nav class="tabs" id="tabs" aria-label="Client Tracker">
      <a href="#planner">planner</a>
      <a href="#ai">AI connection</a>
      <a href="#backup">import + backup</a>
    </nav>
    <form method="post" class="logout"><input type="hidden" name="csrf" value="<?= dl_h($csrf) ?>"><button class="btn ghost sm" name="action" value="logout">log out</button></form>
  </div>
</header>
<main class="wrap" id="main"><p class="muted loading">Loading your tracker…</p></main>
<div class="toast" id="toast" role="status" aria-live="polite"></div>
<script src="app.js?v=<?= dl_h($v) ?>"></script>
</body>
</html>
