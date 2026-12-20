<?php
// Connects this device to the playbook on the server. Log in once with the lab password and the
// device gets its own key (kept in the browser), so the app can upload on its own afterwards.
// Also lists the connected devices, with a button to disconnect one (a lost iPad, say).

declare(strict_types=1);

require_once __DIR__ . '/lib/core.php';
require_once __DIR__ . '/../../admin/shell.php';

dl_session_start();
header('X-Robots-Tag: noindex, nofollow');
header('X-Frame-Options: SAMEORIGIN');
header('Cache-Control: no-store');

$self = strtok($_SERVER['REQUEST_URI'] ?? '/apps/play-lab/connect.php', '?');
$newKey = null;

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    dl_check_csrf();
    $action = (string) ($_POST['action'] ?? '');
    if ($action === 'login') {
        $result = dl_login((string) ($_POST['password'] ?? ''));
        if ($result !== true) {
            $_SESSION['pl_flash'] = is_string($result) ? $result : "That password didn't work.";
        }
    } elseif ($action === 'pair' && dl_is_admin()) {
        $newKey = pl_add_device(pl_device_label((string) ($_SERVER['HTTP_USER_AGENT'] ?? '')));
    } elseif ($action === 'remove' && dl_is_admin()) {
        pl_remove_device((int) ($_POST['id'] ?? 0));
        $_SESSION['pl_flash'] = 'Disconnected. That device keeps its own copy but can no longer upload or download.';
    }
    if ($newKey === null) {
        header('Location: ' . $self);
        exit;
    }
}
$flash = $_SESSION['pl_flash'] ?? null;
unset($_SESSION['pl_flash']);

// No lab password yet (or a reset was requested): the deadline timers app sets it.
if (!dl_has_password() || dl_reset_requested()) {
    header('Location: /apps/deadlines/');
    exit;
}

if (!dl_is_admin()) {
    lab_login_screen('Play lab', 'Log in once to connect this device to your playbook. Same password as the lab dashboard.', $flash);
    exit;
}

lab_head('Connect this device · Play lab');
?>
<body class="login-body">
<main class="login">
<?php if ($newKey !== null): ?>
  <div class="card login-card">
    <h1 class="h-page">Connected</h1>
    <p class="muted" id="plMsg">Taking you back to the play lab…</p>
    <p><a class="btn btn-primary" href="./">Open the play lab</a></p>
  </div>
  <script>
    try { localStorage.setItem('ffpl.key', <?= json_encode($newKey) ?>); location.replace('./'); }
    catch (e) { document.getElementById('plMsg').textContent = 'This browser is blocking storage, so the device could not be connected. Turn off private browsing and try again.'; }
  </script>
<?php else: ?>
  <div class="card login-card">
    <h1 class="h-page">Connect this device</h1>
    <p class="muted">Your plays, sequences and game log are kept on this device and on your server. Connecting lets this device send what it has and pick up what your other devices saved. You only do this once per device.</p>
    <form method="post" style="display:flex;gap:10px;flex-wrap:wrap;margin:0">
      <?= lab_csrf_field() ?>
      <button class="btn btn-primary" name="action" value="pair">Connect this device</button>
      <a class="btn btn-secondary" href="./">Back to the play lab</a>
    </form>
<?php $devices = pl_devices(); if ($devices): ?>
    <h2 class="h-card" style="margin-top:24px">Connected devices</h2>
    <ul style="list-style:none;padding:0;margin:0;display:grid;gap:8px">
<?php foreach ($devices as $d): ?>
      <li style="display:flex;align-items:center;gap:12px;justify-content:space-between">
        <span><?= dl_h($d['label']) ?> <span class="muted">· connected <?= dl_h(date('M j, Y', (int) $d['created'])) ?><?= $d['seen'] ? ' · last seen ' . dl_h(date('M j, Y', (int) $d['seen'])) : '' ?></span></span>
        <form method="post" style="margin:0">
          <?= lab_csrf_field() ?>
          <input type="hidden" name="id" value="<?= (int) $d['id'] ?>">
          <button class="btn btn-secondary btn-sm" name="action" value="remove">Disconnect</button>
        </form>
      </li>
<?php endforeach; ?>
    </ul>
<?php endif; ?>
  </div>
<?php endif; ?>
</main>
<?php lab_toast($flash); ?>
<script src="<?= dl_h(lab_asset('/admin/ui.js')) ?>"></script>
</body>
</html>
