<?php
// Cohort call questions: everything sent from the "Submit your question" page, inside the lab's
// shared admin frame. Uses the lab login (same password as the dashboard). Storage: lib/core.php.

declare(strict_types=1);

require_once __DIR__ . '/lib/core.php';
require_once __DIR__ . '/../../admin/shell.php';

const QS_PAGE = '/landing-pages/cohort-questions/';

dl_session_start();
header('X-Robots-Tag: noindex, nofollow');
header('X-Frame-Options: SAMEORIGIN');
header('Cache-Control: no-store');

$self = strtok($_SERVER['REQUEST_URI'] ?? '/apps/questions/', '?');
$status = in_array($_GET['status'] ?? '', ['open', 'answered', 'all'], true) ? $_GET['status'] : 'open';
$call = isset($_GET['call']) && $_GET['call'] !== '' ? qs_call($_GET['call']) : null;

// The current filters as a query string, so a save comes back to the same view.
function qs_query(array $change = []): string
{
    global $status, $call;
    $q = array_filter(array_merge(['status' => $status, 'call' => $call], $change), fn($v) => $v !== null && $v !== '');
    return $q ? '?' . http_build_query($q) : '';
}

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    dl_check_csrf();
    $action = (string) ($_POST['action'] ?? '');
    if ($action === 'login') {
        $result = dl_login((string) ($_POST['password'] ?? ''));
        if ($result !== true) {
            $_SESSION['qs_flash'] = is_string($result) ? $result : "That password didn't work.";
        }
    } elseif (dl_is_admin()) {
        $id = (int) ($_POST['id'] ?? 0);
        if ($action === 'answered' || $action === 'reopen') {
            qs_set_answered($id, $action === 'answered');
            $_SESSION['qs_flash'] = $action === 'answered' ? 'Marked answered.' : 'Moved back to open.';
        } elseif ($action === 'delete') {
            qs_delete($id);
            $_SESSION['qs_flash'] = 'Question deleted.';
        }
    }
    header('Location: ' . $self . qs_query());
    exit;
}

$flash = $_SESSION['qs_flash'] ?? null;
unset($_SESSION['qs_flash']);

// No lab password yet (or a reset was requested): the deadline timers app sets it.
if (!dl_has_password() || dl_reset_requested()) {
    header('Location: /apps/deadlines/');
    exit;
}

if (!dl_is_admin()) {
    lab_login_screen('Cohort questions', 'Same password as the lab dashboard.', $flash);
    exit;
}

date_default_timezone_set('America/Chicago');
$rows = qs_list($status, $call);

if (isset($_GET['csv'])) {
    header('Content-Type: text/csv; charset=utf-8');
    header('Content-Disposition: attachment; filename="cohort-questions-' . date('Y-m-d') . '.csv"');
    $out = fopen('php://output', 'w');
    fwrite($out, "\xEF\xBB\xBF"); // so Excel reads accents and curly quotes correctly
    fputcsv($out, ['Sent (CT)', 'Name', 'Email', 'Question', 'Call', 'Answered (CT)']);
    foreach ($rows as $r) {
        fputcsv($out, [
            date('Y-m-d H:i', (int) $r['created_at']), $r['name'], $r['email'], $r['question'], $r['call'],
            $r['answered_at'] ? date('Y-m-d H:i', (int) $r['answered_at']) : '',
        ]);
    }
    exit;
}

$counts = qs_counts($call);
$calls = qs_calls();
$pageUrl = dl_site_url() . QS_PAGE;

lab_head('Cohort questions', ['/apps/questions/app.css']);
lab_shell_open('apps', [
    'name' => 'Cohort questions',
    'items' => [['Questions', $self, 'message', true]],
]);
?>
    <div class="page-head">
      <div>
        <h1 class="h-page">Cohort questions</h1>
        <p class="muted">Questions sent from the <a href="<?= dl_h(QS_PAGE) ?>" target="_blank" rel="noopener">Submit your question</a> page, newest first.</p>
      </div>
      <div class="qs-head-actions">
        <button type="button" class="btn btn-secondary" data-copy-url="<?= dl_h($pageUrl) ?>"><?= icon('copy', 16) ?>Copy page link</button>
        <?php if ($rows): ?><a class="btn btn-primary" href="<?= dl_h(qs_query(['csv' => '1'])) ?>">Download spreadsheet</a><?php endif; ?>
      </div>
    </div>

    <div class="qs-filters">
      <nav class="chips" aria-label="Show">
        <?php foreach (['open' => 'Open', 'answered' => 'Answered', 'all' => 'All'] as $k => $label): ?>
          <a class="chip" href="<?= dl_h(qs_query(['status' => $k])) ?>"<?= $status === $k ? ' aria-current="true"' : '' ?>><?= $label ?> <span class="n"><?= $counts[$k] ?></span></a>
        <?php endforeach; ?>
      </nav>
      <?php if ($calls): ?>
        <form method="get" class="chip chip-select">
          <input type="hidden" name="status" value="<?= dl_h($status) ?>">
          <select name="call" aria-label="Call" onchange="this.form.submit()">
            <option value="">Every call</option>
            <?php foreach ($calls as $tag => $n): ?>
              <option value="<?= dl_h((string) $tag) ?>"<?= $call === (string) $tag ? ' selected' : '' ?>><?= dl_h((string) $tag) ?> (<?= (int) $n ?>)</option>
            <?php endforeach; ?>
          </select>
          <span class="chip-caret"><?= icon('chevron-down', 18) ?></span>
        </form>
      <?php endif; ?>
    </div>

    <?php if (!$rows): ?>
      <div class="card empty-card">
        <?php if (!$counts['all'] && $call === null): ?>
          <p class="strong">No questions yet.</p>
          <p class="muted">They show up here as soon as someone sends one. Link the page from your reminder emails: <?= dl_h($pageUrl) ?></p>
        <?php elseif ($status === 'open'): ?>
          <p class="strong">You're all caught up.</p>
          <p class="muted">Every question<?= $call ? ' for this call' : '' ?> is marked answered.</p>
        <?php else: ?>
          <p class="muted">Nothing here.</p>
        <?php endif; ?>
      </div>
    <?php else: ?>
      <ol class="qs-list">
        <?php foreach ($rows as $r): $done = $r['answered_at'] !== null; ?>
          <li class="card qs-item<?= $done ? ' is-answered' : '' ?>">
            <p class="qs-q"><?= dl_h($r['question']) ?></p>
            <div class="qs-foot">
              <p class="qs-who">
                <span class="strong"><?= dl_h($r['name']) ?></span>
                <a href="mailto:<?= dl_h($r['email']) ?>"><?= dl_h($r['email']) ?></a>
                <span class="muted"><?= date('M j, g:ia', (int) $r['created_at']) ?> CT</span>
                <?php if ($r['call'] !== ''): ?><span class="pill pill-hidden"><?= dl_h($r['call']) ?></span><?php endif; ?>
                <?php if ($done): ?><span class="pill pill-live">Answered <?= date('M j', (int) $r['answered_at']) ?></span><?php endif; ?>
              </p>
              <div class="actions">
                <form method="post"><?= lab_csrf_field() ?><input type="hidden" name="id" value="<?= (int) $r['id'] ?>">
                  <?php if ($done): ?>
                    <button class="btn btn-ghost btn-sm" name="action" value="reopen"><?= icon('undo', 14) ?>Reopen</button>
                  <?php else: ?>
                    <button class="btn btn-secondary btn-sm" name="action" value="answered"><?= icon('check', 14) ?>Mark answered</button>
                  <?php endif; ?>
                </form>
                <button type="button" class="btn btn-ghost btn-sm" data-delete="<?= (int) $r['id'] ?>" data-name="<?= dl_h($r['name']) ?>" aria-label="Delete <?= dl_h($r['name']) ?>'s question"><?= icon('trash', 14) ?></button>
              </div>
            </div>
          </li>
        <?php endforeach; ?>
      </ol>
    <?php endif; ?>

    <p class="muted small qs-tip">Tip: add <code>?call=jan-15</code> to the link in each reminder email and you can sort questions by call here. Add <code>&amp;name={{ subscriber.first_name }}&amp;email={{ subscriber.email }}</code> and the form fills in for them.</p>
<?php ob_start(); ?>
<dialog class="modal" id="dlg-delete" aria-labelledby="dlg-delete-h">
  <form method="post" class="modal-body">
    <?= lab_csrf_field() ?><input type="hidden" name="action" value="delete"><input type="hidden" name="id">
    <h2 class="h-card" id="dlg-delete-h">Delete <span data-name></span>'s question?</h2>
    <p class="muted small">It's removed for good. To keep it but move it out of the way, mark it answered instead.</p>
    <div class="modal-actions">
      <button type="button" class="btn btn-ghost" data-close>Cancel</button>
      <button class="btn btn-danger">Delete</button>
    </div>
  </form>
</dialog>
<?php
lab_shell_close([
    'after' => ob_get_clean(),
    'toast' => $flash,
    'scripts' => ['/apps/questions/app.js'],
]);
