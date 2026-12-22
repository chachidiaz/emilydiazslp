<?php
// The lab's shared admin frame: <head>, header, sidebar, toast, command palette and login screen.
// Used by the dashboard (admin/index.php) and, from Phase 2 of handoffs/lab-apps-admin-design.md,
// by every app in lab/apps/. Styles live in ui.css and behavior in ui.js, next to this file.
//
// A typical screen:
//   require_once __DIR__ . '/../../admin/shell.php';
//   lab_head('Campaigns · Deadline timers', ['/apps/deadlines/app.css']);
//   lab_shell_open('apps', ['name' => 'Deadline timers', 'items' => [['Campaigns', '?', 'timer', true]]]);
//   … the screen …
//   lab_shell_close();

declare(strict_types=1);

require_once __DIR__ . '/../apps/deadlines/lib/auth.php';

// Names, blurbs and icons for the apps in lab/apps/. A new app folder shows up even if it isn't listed here.
const LAB_APPS = [
    'deadlines' => ['Deadline timers', 'Evergreen and fixed-date countdowns for your offers, with announcement bars and inline timers.', 'timer'],
    'questions' => ['Cohort questions', 'Questions sent in for the live cohort calls, with who asked and which call. Mark them answered as you go.', 'message'],
    'surveys' => ['Surveys', 'Results from the surveys on your pages: tallies, written answers and a spreadsheet download.', 'clipboard'],
    'client-tracker' => ['Client tracker', 'Plan your week in 15-minute blocks and see billing by week, month and year.', 'calendar'],
    'content-studio' => ['Content studio', 'Ideas, reports and draft posts from the bots, ready for you to approve, revise or sign off.', 'message'],
    'links' => ['Links', 'Short links and redirects, e.g. send an old page to a new address, with click counts.', 'link'],
    'carousel-maker' => ['Carousel designer', 'Design Six Figure SLP carousels for Instagram and download the slides.', 'images'],
    'nook' => ['Nook', 'Tasks, docs and a morning briefing for Chachi and Emily, with Nook Bot connected over MCP.', 'columns'],
    'play-lab' => ['Play lab', 'Flag football play designer and sideline play caller. Works on the iPad with no service and uploads the game log when service is back.', 'grid'],
    'christmas-jeopardy' => ['Christmas Jeopardy', 'Family Christmas game for two teams: a gameplay screen for the TV and a player screen for a phone, paired with a 4-letter code.', 'grid'],
];

// A dashboard screen's address. '' is the dashboard itself.
function lab_admin_url(string $view = ''): string
{
    return '/admin/' . ($view !== '' ? '?view=' . $view : '');
}

// A file under lab/ with its modified time appended, so a changed file isn't served from cache.
function lab_asset(string $path): string
{
    $file = dirname(__DIR__) . $path;
    return $path . (is_file($file) ? '?v=' . filemtime($file) : '');
}

function lab_csrf_field(): string
{
    return '<input type="hidden" name="csrf" value="' . dl_h(dl_csrf()) . '">';
}

// Every folder in lab/apps/ with an index page, in LAB_APPS order.
function lab_apps(): array
{
    $root = dirname(__DIR__);
    $apps = [];
    foreach (glob($root . '/apps/*', GLOB_ONLYDIR) ?: [] as $dir) {
        $slug = basename($dir);
        if (!is_file($dir . '/index.php') && !is_file($dir . '/index.html')) {
            continue;
        }
        [$name, $blurb, $ico] = LAB_APPS[$slug] ?? [ucwords(str_replace('-', ' ', $slug)), '', 'grid'];
        if ($blurb === '' && is_file($dir . '/README.md')) {
            // First paragraph of the README, minus the heading.
            $para = preg_split('/\n\s*\n/', trim(preg_replace('/^#.*\n/', '', (string) file_get_contents($dir . '/README.md'))))[0] ?? '';
            $blurb = mb_strimwidth(trim(preg_replace('/\s+/', ' ', $para)), 0, 140, '…');
        }
        $apps[] = ['slug' => $slug, 'name' => $name, 'blurb' => $blurb, 'icon' => $ico, 'url' => '/apps/' . $slug . '/'];
    }
    $order = array_flip(array_keys(LAB_APPS));
    usort($apps, fn ($a, $b) => [$order[$a['slug']] ?? 99, $a['name']] <=> [$order[$b['slug']] ?? 99, $b['name']]);
    return $apps;
}

// Places the command palette offers on every screen. The dashboard adds every page to these.
function lab_palette_places(): array
{
    $places = [['Dashboard', lab_admin_url('')], ['Landing pages', lab_admin_url('landing-pages')], ['Docs', lab_admin_url('docs')], ['Artifacts', lab_admin_url('artifacts')],
               ['Apps', lab_admin_url('apps')], ['Recently deleted', lab_admin_url('trash')], ['Brand & tools', '/brand/thumbnail.html'], ['Lab home', '/']];
    foreach (lab_apps() as $a) {
        $places[] = [$a['name'], $a['url']];
    }
    return array_map(fn ($p) => ['kind' => 'place', 'name' => $p[0], 'url' => $p[1]], $places);
}

// How many pages wait in Recently deleted (the sidebar count). 0 before the dashboard has run once.
function lab_trash_count(): int
{
    try {
        return (int) dl_db()->query('SELECT COUNT(*) FROM lab_trash')->fetchColumn();
    } catch (Throwable $e) {
        return 0;
    }
}

// Inline Lucide outline icons.
function icon(string $name, int $size = 20): string
{
    $paths = [
        'dashboard' => '<rect x="3" y="3" width="7" height="9" rx="1"/><rect x="14" y="3" width="7" height="5" rx="1"/><rect x="14" y="12" width="7" height="9" rx="1"/><rect x="3" y="16" width="7" height="5" rx="1"/>',
        'pages' => '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M9 21V9"/>',
        'docs' => '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7z"/><path d="M14 2v4a2 2 0 0 0 2 2h4M10 9H8M16 13H8M16 17H8"/>',
        'artifacts' => '<path d="M9.9 2.6 8 8l-5.4 1.9a.5.5 0 0 0 0 .9L8 12.7l1.9 5.4a.5.5 0 0 0 .9 0l1.9-5.4 5.4-1.9a.5.5 0 0 0 0-.9L12.7 8l-1.9-5.4a.5.5 0 0 0-.9 0z"/><path d="M20 3v4M22 5h-4"/>',
        'timer' => '<path d="M10 2h4M12 14l3-3"/><circle cx="12" cy="14" r="8"/>',
        'palette' => '<circle cx="13.5" cy="6.5" r=".5" fill="currentColor"/><circle cx="17.5" cy="10.5" r=".5" fill="currentColor"/><circle cx="8.5" cy="7.5" r=".5" fill="currentColor"/><circle cx="6.5" cy="12.5" r=".5" fill="currentColor"/><path d="M12 2a10 10 0 1 0 0 20 1.7 1.7 0 0 0 1.7-1.7c0-.4-.2-.8-.4-1.1-.3-.3-.4-.7-.4-1.1a1.7 1.7 0 0 1 1.7-1.7h2a5.6 5.6 0 0 0 5.6-5.6C22 6 17.5 2 12 2z"/>',
        'link' => '<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>',
        'external' => '<path d="M15 3h6v6M10 14 21 3M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>',
        'logout' => '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>',
        'search' => '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
        'bell' => '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10.3 21a1.9 1.9 0 0 0 3.4 0"/>',
        'image-off' => '<path d="M2 2l20 20M10.4 3H19a2 2 0 0 1 2 2v8.6M21 15.5V19a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5c0-.6.2-1.1.6-1.4M13.5 13.5 6 21M18 12l-1-1"/>',
        'folder' => '<path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.7-.9l-.8-1.2A2 2 0 0 0 7.9 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2z"/>',
        'folder-plus' => '<path d="M12 10v6M9 13h6M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.7-.9l-.8-1.2A2 2 0 0 0 7.9 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2z"/>',
        'chevron-down' => '<path d="m6 9 6 6 6-6"/>',
        'chevron-left' => '<path d="m15 18-6-6 6-6"/>',
        'chevron-right' => '<path d="m9 18 6-6-6-6"/>',
        'copy' => '<rect x="8" y="8" width="14" height="14" rx="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/>',
        'check' => '<path d="M20 6 9 17l-5-5"/>',
        'x' => '<path d="M18 6 6 18M6 6l12 12"/>',
        'sparkle' => '<path d="M9.9 2.6 8 8l-5.4 1.9a.5.5 0 0 0 0 .9L8 12.7l1.9 5.4a.5.5 0 0 0 .9 0l1.9-5.4 5.4-1.9a.5.5 0 0 0 0-.9L12.7 8l-1.9-5.4a.5.5 0 0 0-.9 0z"/>',
        'pencil' => '<path d="M21.2 6.8a2.8 2.8 0 0 0-4-4L4 16l-1 5 5-1z"/>',
        'tag' => '<path d="M12.6 2.6A2 2 0 0 0 11.2 2H4a2 2 0 0 0-2 2v7.2a2 2 0 0 0 .6 1.4l8.7 8.7a2.4 2.4 0 0 0 3.4 0l6.6-6.6a2.4 2.4 0 0 0 0-3.4z"/><circle cx="7.5" cy="7.5" r=".5" fill="currentColor"/>',
        'code' => '<path d="m16 18 6-6-6-6M8 6l-6 6 6 6"/>',
        'trash' => '<path d="M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>',
        'eye-off' => '<path d="M10.7 5.1A10.7 10.7 0 0 1 22 12a14 14 0 0 1-2.2 3.2M14.1 14.1a3 3 0 1 1-4.2-4.2M17.5 17.5A10.7 10.7 0 0 1 2 12a14 14 0 0 1 4.5-5.4M2 2l20 20"/>',
        'undo' => '<path d="M3 7v6h6"/><path d="M21 17a9 9 0 0 0-15-6.7L3 13"/>',
        'grid' => '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/>',
        'calendar' => '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
        'clipboard' => '<rect x="8" y="2" width="8" height="4" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2M9 12h6M9 16h4"/>',
        'message' => '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
        'images' => '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.1-3.1a2 2 0 0 0-2.8 0L6 21"/>',
        'arrow-right' => '<path d="M5 12h14M12 5l7 7-7 7"/>',
        'chart' => '<path d="M3 3v18h18"/><path d="M18 17V9M13 17V5M8 17v-3"/>',
        'columns' => '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M9 3v18M15 3v18"/>',
        'book' => '<path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20"/>',
        'menu' => '<path d="M4 6h16M4 12h16M4 18h16"/>',
        'party' => '<path d="M5.8 11.3 2 22l10.7-3.8M4 3h.01M22 8h.01M15 2h.01M22 20h.01M22 2l-2.2.8a2.9 2.9 0 0 0-1.9 3.3c.1.9-.6 1.7-1.5 1.7h-.4c-.9 0-1.6.8-1.5 1.7"/><path d="M9.8 9.8 14 14c1.8 1.8 2.4 4 1.4 5s-3.2.4-5-1.4L6 13.4c-1.8-1.8-2.4-4-1.4-5s3.2-.4 5 1.4"/>',
    ];
    if ($name === 'dots') {
        return '<svg width="' . $size . '" height="' . $size . '" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/></svg>';
    }
    return '<svg width="' . $size . '" height="' . $size . '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' . ($paths[$name] ?? '') . '</svg>';
}

// Doctype through </head>. $extraCss: stylesheets after ui.css, as paths under lab/ ("/admin/admin.css").
// $extraHead: more HTML for the end of <head> (an app's meta tags, the Google Analytics tag).
function lab_head(string $title, array $extraCss = [], string $extraHead = ''): void
{
    ?>
<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title><?= dl_h($title) ?></title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&amp;family=Newsreader:opsz,wght@6..72,400;6..72,500&amp;display=swap">
<link rel="stylesheet" href="<?= dl_h(lab_asset('/admin/ui.css')) ?>">
<?php foreach ($extraCss as $css): ?>
<link rel="stylesheet" href="<?= dl_h(lab_asset($css)) ?>">
<?php endforeach; ?>
<?= $extraHead ?>
</head>
<?php
}

// The toast. Shows $text on load when given; $extraHtml goes before the close button (e.g. an Undo form).
function lab_toast(?string $text = null, string $extraHtml = ''): void
{
    ?>
<div class="toast" id="toast" role="status" aria-live="polite"<?= $text !== null && $text !== '' ? '' : ' hidden' ?>>
  <span class="toast-text"><?= dl_h((string) $text) ?></span>
  <?= $extraHtml ?>
  <button type="button" class="toast-close" aria-label="Dismiss"><?= icon('x', 16) ?></button>
</div>
<?php
}

// Header, sidebar and the opening of <main id="main">.
// $activeTop: '', 'landing-pages', 'docs', 'artifacts', 'apps' or 'trash' (the highlighted "Manage" item).
// $app: ['name' => 'Deadline timers', 'items' => [[label, href, icon, active], …]] adds that app's own section.
// $opts['alerts']: how many "Needs your attention" items there are (shows the dot on the bell).
function lab_shell_open(string $activeTop, ?array $app = null, array $opts = []): void
{
    $alerts = (int) ($opts['alerts'] ?? 0);
    $trash = lab_trash_count();
    if ($app) {
        $activeTop = 'apps';
    }
    ?>
<body>
<a class="skip" href="#main">Skip to content</a>
<header class="topbar">
  <button type="button" class="btn btn-ghost icon-btn nav-toggle" data-nav-toggle aria-controls="side" aria-expanded="false" aria-label="Open menu"><?= icon('menu', 22) ?></button>
  <a href="/admin/" class="brand"><img src="/brand/assets/logo-maroon.png" alt="Emily Diaz, SLP"><span class="admin-pill">Admin</span></a>
  <div class="top-right">
    <label class="input topsearch">
      <?= icon('search', 18) ?>
      <span class="lbl">Search pages, docs and tools</span>
      <input type="search" id="global-search" placeholder="Search, e.g. LP-002" autocomplete="off">
      <kbd data-mod-key>⌘K</kbd>
    </label>
    <a href="/admin/#attention" class="btn btn-ghost icon-btn bell" aria-label="Notifications<?= $alerts ? ', ' . $alerts . ' unread' : '' ?>"><?= icon('bell') ?><?php if ($alerts): ?><span class="bell-dot"></span><?php endif; ?></a>
    <a href="/" target="_blank" rel="noopener" class="site-link">View lab site</a>
    <div class="account">
      <button type="button" class="avatar" aria-label="Account: Emily Diaz" aria-haspopup="menu" aria-expanded="false" data-account>ED</button>
      <div class="menu account-menu" role="menu" hidden>
        <a role="menuitem" href="/apps/deadlines/?p=settings"><?= icon('pencil', 16) ?>Change password</a>
        <form method="post" action="/admin/"><?= lab_csrf_field() ?><button role="menuitem" name="action" value="logout"><?= icon('logout', 16) ?>Log out</button></form>
      </div>
    </div>
  </div>
</header>

<div class="app">

<aside class="side" id="side" aria-label="Main navigation">
  <div class="side-head">
    <a href="/admin/" class="brand"><img src="/brand/assets/logo-maroon.png" alt="Emily Diaz, SLP"><span class="admin-pill">Admin</span></a>
    <button type="button" class="btn btn-ghost icon-btn" data-nav-close aria-label="Close menu"><?= icon('x', 22) ?></button>
  </div>
  <span class="nav-label">Manage</span>
  <nav class="nav">
    <?php foreach (['' => ['Dashboard', 'dashboard'], 'landing-pages' => ['Landing pages', 'pages'], 'docs' => ['Docs', 'docs'],
                    'artifacts' => ['Artifacts', 'artifacts'], 'apps' => ['Apps', 'grid']] as $v => [$label, $ico]): ?>
      <a href="<?= lab_admin_url($v) ?>"<?= $activeTop === $v ? ' aria-current="page"' : '' ?>><?= icon($ico) ?><?= $label ?></a>
    <?php endforeach; ?>
  </nav>
  <?php if ($app): ?>
    <span class="nav-label"><?= dl_h($app['name']) ?></span>
    <nav class="nav" aria-label="<?= dl_h($app['name']) ?>"<?= isset($app['nav_id']) ? ' id="' . dl_h($app['nav_id']) . '"' : '' ?>>
      <?php foreach ($app['items'] as $item): [$label, $href, $ico, $active] = $item + [3 => false]; ?>
        <a href="<?= dl_h($href) ?>"<?= $active ? ' aria-current="page"' : '' ?>><?= icon($ico) ?><?= dl_h($label) ?></a>
      <?php endforeach; ?>
    </nav>
  <?php endif; ?>
  <span class="nav-label">Tools</span>
  <nav class="nav" aria-label="Tools">
    <a href="/brand/thumbnail.html"><?= icon('palette') ?>Brand &amp; tools</a>
    <a href="<?= lab_admin_url('trash') ?>"<?= $activeTop === 'trash' ? ' aria-current="page"' : '' ?>><?= icon('trash') ?>Recently deleted<?php if ($trash): ?><span class="nav-count"><?= $trash ?></span><?php endif; ?></a>
  </nav>
  <div class="nav nav-bottom">
    <form method="post" action="/admin/"><?= lab_csrf_field() ?><button name="action" value="logout"><?= icon('logout') ?>Log out</button></form>
  </div>
</aside>
<div class="nav-scrim" data-nav-close></div>

<div class="main-col">
  <main class="content" id="main">
<?php
}

// Closes <main> and the page.
// $opts: 'after' => HTML after the frame (the screen's menus and dialogs), 'toast' => text to show on load,
// 'toast_extra' => HTML inside the toast, 'palette' => command palette items (default: lab_palette_places()),
// 'scripts' => script paths under lab/ to load after ui.js.
function lab_shell_close(array $opts = []): void
{
    ?>
  </main>
</div>
</div>

<?= $opts['after'] ?? '' ?>

<dialog class="modal palette" id="dlg-palette" aria-label="Jump to a page or section">
  <div class="modal-body">
    <label class="input"><?= icon('search', 18) ?><span class="lbl">Jump to</span><input type="search" data-palette-input placeholder="Type a page ID, name or section" autocomplete="off"></label>
    <ul class="palette-list" role="listbox" data-palette-list></ul>
  </div>
</dialog>

<?php lab_toast($opts['toast'] ?? null, $opts['toast_extra'] ?? ''); ?>

<script>
  window.LAB = { palette: <?= json_encode($opts['palette'] ?? lab_palette_places(), JSON_UNESCAPED_SLASHES | JSON_HEX_TAG | JSON_HEX_AMP) ?> };
</script>
<script src="<?= dl_h(lab_asset('/admin/ui.js')) ?>"></script>
<?php foreach ($opts['scripts'] ?? [] as $js): ?>
<script src="<?= dl_h(lab_asset($js)) ?>"></script>
<?php endforeach; ?>
</body>
</html>
<?php
}

// The whole login page. The form posts to the current URL, which handles action=login with
// dl_login() from apps/deadlines/lib/auth.php. $flash: an error from the last try, shown as a toast.
function lab_login_screen(string $appName, string $hint = 'Same password as the lab dashboard.', ?string $flash = null, string $extraHead = ''): void
{
    lab_head('Log in · ' . $appName, [], $extraHead);
    ?>
<body class="login-body">
<main class="login">
  <form method="post" class="card login-card">
    <div class="login-brand"><img src="/brand/assets/logo-maroon.png" alt="Emily Diaz, SLP"><span class="admin-pill">Admin</span></div>
    <h1 class="h-page">Log in</h1>
    <p class="muted"><?= dl_h($hint) ?></p>
    <?= lab_csrf_field() ?>
    <label class="field">
      <span class="field-label">Password</span>
      <span class="input"><input type="password" name="password" required autofocus autocomplete="current-password"></span>
    </label>
    <button class="btn btn-primary" name="action" value="login">Log in</button>
    <?= forgot_password_help() ?>
  </form>
</main>
<?php lab_toast($flash); ?>
<script src="<?= dl_h(lab_asset('/admin/ui.js')) ?>"></script>
</body>
</html>
<?php
}
