<?php
// Links: add, edit and delete redirects and short links, inside the lab's shared admin frame.
// Uses the lab login (same password as the dashboard). Storage and rules: lib/core.php.

declare(strict_types=1);

require_once __DIR__ . '/lib/core.php';
require_once __DIR__ . '/../../admin/shell.php';

dl_session_start();
header('X-Robots-Tag: noindex, nofollow');
header('X-Frame-Options: SAMEORIGIN');
header('Cache-Control: no-store');

$self = strtok($_SERVER['REQUEST_URI'] ?? '/apps/links/', '?');

function lk_flash(string $text): void
{
    $_SESSION['lk_flash'] = $text;
}

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    dl_check_csrf();
    $action = (string) ($_POST['action'] ?? '');
    if ($action === 'login') {
        $result = dl_login((string) ($_POST['password'] ?? ''));
        if ($result !== true) {
            lk_flash(is_string($result) ? $result : "That password didn't work.");
        }
    } elseif ($action === 'logout' && dl_is_admin()) {
        dl_logout();
    } elseif (dl_is_admin()) {
        $id = (string) ($_POST['id'] ?? '');
        if ($action === 'save') {
            $path = lk_clean_path((string) ($_POST['path'] ?? ''));
            $to = trim((string) ($_POST['to'] ?? ''));
            $code = ($_POST['code'] ?? '') === '301' ? 301 : 302;
            $note = mb_substr(trim((string) ($_POST['note'] ?? '')), 0, 200);
            $error = null;
            $links = lk_update(function (array $links) use ($id, $path, $to, $code, $note, &$error) {
                $error = lk_validate($path, $to, $links, $id !== '' ? $id : null);
                if ($error) {
                    return null;
                }
                if ($id === '') {
                    $links[] = lk_new($path, $to, $code, $note);
                    return $links;
                }
                foreach ($links as $i => $l) {
                    if ($l['id'] === $id) {
                        $links[$i] = ['path' => $path, 'to' => $to, 'code' => $code, 'note' => $note] + $l;
                    }
                }
                return $links;
            });
            if ($error) {
                lk_flash($error);
                $_SESSION['lk_draft'] = compact('id', 'path', 'to', 'code', 'note');
            } else {
                lk_flash(lk_write_htaccess($links) ? 'Saved. /' . $path . ' is live.' : "Saved, but the server wouldn't let me update the redirect rules.");
            }
        } elseif ($action === 'delete') {
            $gone = '';
            $links = lk_update(function (array $links) use ($id, &$gone) {
                foreach ($links as $l) {
                    if ($l['id'] === $id) {
                        $gone = $l['path'];
                    }
                }
                return array_filter($links, fn($l) => $l['id'] !== $id);
            });
            lk_write_htaccess($links);
            lk_flash('Deleted /' . $gone . '.');
        } elseif ($action === 'repair') {
            lk_flash(lk_write_htaccess(lk_all()) ? 'Redirect rules updated.' : "The server wouldn't let me update the redirect rules.");
        }
    }
    header('Location: ' . $self);
    exit;
}

$flash = $_SESSION['lk_flash'] ?? null;
$draft = $_SESSION['lk_draft'] ?? null;
unset($_SESSION['lk_flash'], $_SESSION['lk_draft']);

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
    lab_login_screen('Links', 'Same password as the lab dashboard.', $flash, $ga);
    exit;
}

$links = lk_all();
$inSync = lk_htaccess_in_sync($links);
usort($links, fn($a, $b) => $b['created'] <=> $a['created']);
$site = dl_site_url();
$host = preg_replace('#^https?://#', '', $site);
date_default_timezone_set('America/Chicago');

lab_head('Links', ['/apps/links/app.css'], $ga);
lab_shell_open('apps', [
    'name' => 'Links',
    'items' => [['Redirects & short links', $self, 'link', true]],
]);
?>
    <div class="page-head">
      <div>
        <h1 class="h-page">Links</h1>
        <p class="muted">Short links and redirects on <?= lk_h($host) ?>. A link works the moment you save it.</p>
      </div>
      <button type="button" class="btn btn-primary" data-new-link>New link</button>
    </div>

    <?php if (!$inSync): ?>
      <div class="card lk-warn">
        <p><strong>Some links may not be working.</strong> The redirect rules on the server are out of date.</p>
        <form method="post"><?= lab_csrf_field() ?><button class="btn btn-secondary btn-sm" name="action" value="repair">Fix it</button></form>
      </div>
    <?php endif; ?>

    <?php if (!$links): ?>
      <div class="card empty-card"><p class="muted">No links yet. Make one with <strong>New link</strong>, e.g. <?= lk_h($host) ?>/go/cohort.</p></div>
    <?php else: ?>
      <section class="card dt" aria-label="Links">
        <div class="tbl-wrap">
          <table class="tbl lk-tbl">
            <thead><tr><th class="col-pad">Short link</th><th>Goes to</th><th class="hide-sm">Clicks</th><th class="col-actions"><span class="lbl">Actions</span></th></tr></thead>
            <tbody>
              <?php foreach ($links as $l): $url = $site . '/' . $l['path']; ?>
                <tr>
                  <td class="col-pad">
                    <a class="lk-from" href="<?= lk_h($url) ?>" target="_blank" rel="noopener">/<?= lk_h($l['path']) ?></a>
                    <?php if ($l['note'] !== ''): ?><span class="muted small lk-note"><?= lk_h($l['note']) ?></span><?php endif; ?>
                    <span class="lk-tags">
                      <span class="pill"><?= (int) $l['code'] === 301 ? 'Permanent' : 'Temporary' ?></span>
                      <?php if (lk_shadows_page($l['path'])): ?><span class="pill" title="A page sits at this address. Visitors go to the link instead; delete the link to bring the page back.">Replaces a page</span><?php endif; ?>
                    </span>
                  </td>
                  <td><a class="lk-to" href="<?= lk_h($l['to']) ?>" target="_blank" rel="noopener"><?= lk_h(preg_replace('#^https?://#', '', $l['to'])) ?></a></td>
                  <td class="hide-sm nowrap"><span class="strong"><?= number_format((int) $l['clicks']) ?></span><?php if ($l['last_click']): ?><span class="muted small lk-note">last <?= date('M j, g:ia', (int) $l['last_click']) ?></span><?php endif; ?></td>
                  <td class="col-actions">
                    <div class="actions">
                      <button type="button" class="btn btn-ghost btn-sm" data-copy-url="<?= lk_h($url) ?>"><?= icon('copy', 14) ?>Copy</button>
                      <button type="button" class="btn btn-ghost btn-sm" data-edit='<?= lk_h(json_encode(['id' => $l['id'], 'path' => $l['path'], 'to' => $l['to'], 'code' => (int) $l['code'], 'note' => $l['note']])) ?>'><?= icon('pencil', 14) ?>Edit</button>
                      <button type="button" class="btn btn-ghost btn-sm" data-delete="<?= lk_h($l['id']) ?>" data-name="/<?= lk_h($l['path']) ?>" aria-label="Delete /<?= lk_h($l['path']) ?>"><?= icon('trash', 14) ?></button>
                    </div>
                  </td>
                </tr>
              <?php endforeach; ?>
            </tbody>
          </table>
        </div>
        <p class="muted small dt-note">Query strings carry over, so <?= lk_h($host) ?>/go/cohort?utm_source=email lands on the destination with utm_source=email.</p>
      </section>
    <?php endif; ?>
<?php ob_start(); ?>
<dialog class="modal" id="dlg-link" aria-labelledby="dlg-link-h">
  <form method="post" class="modal-body">
    <?= lab_csrf_field() ?><input type="hidden" name="action" value="save"><input type="hidden" name="id">
    <h2 class="h-card" id="dlg-link-h">New link</h2>
    <label class="field"><span class="field-label">Short link</span>
      <span class="input lk-path"><span class="muted"><?= lk_h($host) ?>/</span><input name="path" required placeholder="go/cohort" autocomplete="off" spellcheck="false"></span>
    </label>
    <p class="muted small">Any address works, including an existing page's (the link replaces it). For a new short link, go/<em>name</em> is easy to remember.</p>
    <label class="field"><span class="field-label">Goes to</span>
      <span class="input"><input name="to" type="url" required placeholder="https://emilydiazslp.com/cohort-live" autocomplete="off"></span>
    </label>
    <label class="field"><span class="field-label">Note (optional)</span>
      <span class="input"><input name="note" maxlength="200" placeholder="What it's for"></span>
    </label>
    <fieldset class="field lk-code">
      <legend class="field-label">Type</legend>
      <label><input type="radio" name="code" value="302" checked> Temporary <span class="muted small">(you can change where it goes any time)</span></label>
      <label><input type="radio" name="code" value="301"> Permanent <span class="muted small">(browsers remember it; only for moves that won't change)</span></label>
    </fieldset>
    <div class="modal-actions">
      <button type="button" class="btn btn-ghost" data-close>Cancel</button>
      <button class="btn btn-primary">Save</button>
    </div>
  </form>
</dialog>

<dialog class="modal" id="dlg-delete" aria-labelledby="dlg-delete-h">
  <form method="post" class="modal-body">
    <?= lab_csrf_field() ?><input type="hidden" name="action" value="delete"><input type="hidden" name="id">
    <h2 class="h-card" id="dlg-delete-h">Delete <span data-name></span>?</h2>
    <p class="muted small">It stops redirecting right away. If a page sits at that address, the page shows again.</p>
    <div class="modal-actions">
      <button type="button" class="btn btn-ghost" data-close>Cancel</button>
      <button class="btn btn-danger">Delete</button>
    </div>
  </form>
</dialog>
<script>
  window.LK_DRAFT = <?= json_encode($draft, JSON_HEX_TAG | JSON_HEX_AMP | JSON_UNESCAPED_SLASHES) ?>;
</script>
<?php
lab_shell_close([
    'after' => ob_get_clean(),
    'toast' => $flash,
    'scripts' => ['/apps/links/app.js'],
]);
