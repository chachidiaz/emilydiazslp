<?php
// Links: redirects and short links for lab.emilydiazslp.com.
//
// The list lives in data/links.json on the server (never committed, never touched by the FTP deploy).
// Every change rewrites one marked block in the lab's root .htaccess, so Apache/LiteSpeed sends each
// short link to go.php, which counts the click and redirects. The rules run before files are served,
// so a link also works on top of a page that still exists (it replaces it).

declare(strict_types=1);

const LK_BLOCK_BEGIN = '# BEGIN Lab links';
const LK_BLOCK_END = '# END Lab links';

// First segments a link can't use, so a link can never hide the admin, the apps or the brand files.
const LK_RESERVED = ['admin', 'apps', 'brand'];

// Added the first time the app runs (when data/links.json doesn't exist yet).
const LK_SEED = [
    ['path' => 'landing-pages/aac-cohort-call-1', 'to' => 'https://emilydiazslp.com/cohort-live', 'code' => 302,
     'note' => 'AAC Assessment Hub live cohort, call 1'],
];

function lk_root(): string
{
    return dirname(__DIR__, 3); // lab/
}

function lk_file(): string
{
    return dirname(__DIR__) . '/data/links.json';
}

function lk_h(string $s): string
{
    return htmlspecialchars($s, ENT_QUOTES, 'UTF-8');
}

// Runs $fn with the list under a lock and saves what it returns (null = no change).
function lk_update(callable $fn): array
{
    $dir = dirname(lk_file());
    if (!is_dir($dir)) {
        mkdir($dir, 0755, true);
    }
    $lock = fopen($dir . '/links.lock', 'c');
    flock($lock, LOCK_EX);
    try {
        $links = lk_read();
        $new = $fn($links);
        if (is_array($new)) {
            lk_write(array_values($new));
            $links = $new;
        }
        return $links;
    } finally {
        flock($lock, LOCK_UN);
        fclose($lock);
    }
}

function lk_read(): array
{
    $file = lk_file();
    if (!is_file($file)) {
        $links = [];
        foreach (LK_SEED as $s) {
            $links[] = lk_new($s['path'], $s['to'], $s['code'], $s['note']);
        }
        lk_write($links);
        lk_write_htaccess($links);
        return $links;
    }
    $data = json_decode((string) file_get_contents($file), true);
    return is_array($data['links'] ?? null) ? $data['links'] : [];
}

function lk_write(array $links): void
{
    $file = lk_file();
    $tmp = $file . '.' . bin2hex(random_bytes(4)) . '.tmp';
    file_put_contents($tmp, json_encode(['links' => $links], JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE));
    rename($tmp, $file);
}

function lk_all(): array
{
    return lk_update(fn() => null);
}

function lk_new(string $path, string $to, int $code, string $note): array
{
    return ['id' => bin2hex(random_bytes(4)), 'path' => $path, 'to' => $to, 'code' => $code, 'note' => $note,
            'clicks' => 0, 'last_click' => null, 'created' => time()];
}

// "/Landing-Pages/x/" → "Landing-Pages/x". Also takes a full lab URL.
function lk_clean_path(string $path): string
{
    $path = trim($path);
    $path = preg_replace('#^https?://[^/]+#i', '', $path);
    $path = strtok($path, '?#') ?: '';
    return trim($path, "/ \t");
}

// Returns an error message, or null when the link is fine.
function lk_validate(string $path, string $to, array $links, ?string $id): ?string
{
    if ($path === '') {
        return 'Add the short link address, e.g. go/cohort.';
    }
    if (!preg_match('#^[A-Za-z0-9._~-]+(/[A-Za-z0-9._~-]+)*$#', $path) || preg_match('#(^|/)\.\.?(/|$)#', $path)) {
        return 'The address can use letters, numbers, dashes, dots and slashes only.';
    }
    if (in_array(strtolower(explode('/', $path)[0]), LK_RESERVED, true)) {
        return 'Addresses starting with /' . explode('/', $path)[0] . '/ are kept for the lab itself.';
    }
    foreach ($links as $l) {
        if ($l['id'] !== $id && strcasecmp($l['path'], $path) === 0) {
            return '/' . $path . ' already goes somewhere. Edit that link instead.';
        }
    }
    if (!preg_match('#^https?://[^\s"<>\\\\]+$#i', $to) || !filter_var($to, FILTER_VALIDATE_URL)) {
        return 'The destination needs to be a full web address starting with https://.';
    }
    return null;
}

// True when a real page or file sits at this address (the link replaces it).
function lk_shadows_page(string $path): bool
{
    return file_exists(lk_root() . '/' . $path);
}

// The rules block for the root .htaccess.
function lk_rules(array $links): string
{
    $out = [LK_BLOCK_BEGIN,
        '# Written by the Links app (/apps/links/). Edit links there; changes made here are overwritten.',
        '<IfModule mod_rewrite.c>',
        'RewriteEngine On'];
    foreach ($links as $l) {
        $out[] = 'RewriteRule ^' . preg_quote($l['path'], null) . '/?$ /apps/links/go.php?lk=' . $l['id'] . ' [L,QSA]';
    }
    $out[] = '</IfModule>';
    $out[] = LK_BLOCK_END;
    return implode("\n", $out) . "\n";
}

// Puts the rules block at the top of lab/.htaccess, keeping anything else in that file.
// Returns false when the file can't be written.
function lk_write_htaccess(array $links): bool
{
    $file = lk_root() . '/.htaccess';
    $current = is_file($file) ? (string) file_get_contents($file) : '';
    $pattern = '/' . preg_quote(LK_BLOCK_BEGIN, '/') . '.*?' . preg_quote(LK_BLOCK_END, '/') . "\n?/s";
    $rest = ltrim(preg_replace($pattern, '', $current), "\n");
    $next = lk_rules($links) . ($rest !== '' ? "\n" . $rest : '');
    if ($next === $current) {
        return true;
    }
    $tmp = $file . '.' . bin2hex(random_bytes(4)) . '.tmp';
    if (@file_put_contents($tmp, $next) === false) {
        return false;
    }
    return @rename($tmp, $file);
}

// True when lab/.htaccess holds exactly the rules for $links.
function lk_htaccess_in_sync(array $links): bool
{
    $file = lk_root() . '/.htaccess';
    return is_file($file) && str_contains((string) file_get_contents($file), lk_rules($links));
}

function lk_is_bot(): bool
{
    return (bool) preg_match('/bot|crawl|spider|slurp|preview|facebookexternalhit|embedly|headless|curl|wget|python/i',
        (string) ($_SERVER['HTTP_USER_AGENT'] ?? ''));
}
