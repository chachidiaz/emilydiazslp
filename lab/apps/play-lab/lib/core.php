<?php
// Play Lab: storage for the flag football playbook. Plays, sequences, the game log and the
// defense settings live in data/playlab.sqlite as small JSON documents, one row each.
// Every device keeps its own full copy and trades changes with this file through api.php,
// so the app keeps working when there is no service and catches up when it returns.

declare(strict_types=1);

require_once __DIR__ . '/../../deadlines/lib/auth.php'; // shared lab login (one password for the lab)

const PL_COLLECTIONS = 'plays|sequences|calls|settings';
const PL_MAX_DOC_BYTES = 60000;
const PL_MAX_DOCS = 6000;
const PL_MAX_OPS = 500;

class PlError extends Exception
{
    public function __construct(string $message, public int $status = 400)
    {
        parent::__construct($message);
    }
}

function pl_db(): PDO
{
    static $db = null;
    if ($db) {
        return $db;
    }
    $dir = dirname(__DIR__) . '/data';
    if (!is_dir($dir)) {
        mkdir($dir, 0755, true);
    }
    $db = new PDO('sqlite:' . $dir . '/playlab.sqlite');
    $db->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
    $db->setAttribute(PDO::ATTR_DEFAULT_FETCH_MODE, PDO::FETCH_ASSOC);
    $db->exec('PRAGMA busy_timeout = 5000');
    $db->exec('CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT NOT NULL)');
    // v is the document as JSON, or NULL once it has been deleted (kept so other devices hear about it).
    // t is when the device made the change (ms); rev counts every change the server has taken.
    $db->exec('CREATE TABLE IF NOT EXISTS docs (k TEXT PRIMARY KEY, v TEXT, t INTEGER NOT NULL, rev INTEGER NOT NULL)');
    $db->exec('CREATE INDEX IF NOT EXISTS docs_rev ON docs (rev)');
    $db->exec('CREATE TABLE IF NOT EXISTS devices (id INTEGER PRIMARY KEY AUTOINCREMENT, hash TEXT NOT NULL UNIQUE, label TEXT NOT NULL, created INTEGER NOT NULL, seen INTEGER NOT NULL DEFAULT 0)');
    if (pl_meta($db, 'epoch') === null) {
        // Names this database. A device that last talked to a different one sends everything again.
        pl_set_meta($db, 'epoch', bin2hex(random_bytes(8)));
    }
    return $db;
}

function pl_meta(PDO $db, string $k): ?string
{
    $q = $db->prepare('SELECT v FROM meta WHERE k = ?');
    $q->execute([$k]);
    $v = $q->fetchColumn();
    return $v === false ? null : (string) $v;
}

function pl_set_meta(PDO $db, string $k, string $v): void
{
    $db->prepare('INSERT INTO meta (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v')->execute([$k, $v]);
}

// ---------- devices ----------
// A device connects once with the lab password (connect.php) and gets a long random key. Only its
// hash is stored. The key lets the iPad upload on its own for months without logging in again.

function pl_add_device(string $label): string
{
    $key = bin2hex(random_bytes(32));
    pl_db()->prepare('INSERT INTO devices (hash, label, created) VALUES (?, ?, ?)')
        ->execute([hash('sha256', $key), mb_substr($label, 0, 80), time()]);
    return $key;
}

function pl_devices(): array
{
    return pl_db()->query('SELECT id, label, created, seen FROM devices ORDER BY created DESC')->fetchAll();
}

function pl_remove_device(int $id): void
{
    pl_db()->prepare('DELETE FROM devices WHERE id = ?')->execute([$id]);
}

// The device a request comes from, or null. The key travels in X-Playlab-Key (some hosts drop Authorization).
function pl_request_device(): ?array
{
    $key = (string) ($_SERVER['HTTP_X_PLAYLAB_KEY'] ?? '');
    if ($key === '' && preg_match('/^Bearer\s+(\S+)$/i', (string) ($_SERVER['HTTP_AUTHORIZATION'] ?? ''), $m)) {
        $key = $m[1];
    }
    if (!preg_match('/^[a-f0-9]{64}$/', $key)) {
        return null;
    }
    $q = pl_db()->prepare('SELECT id, label, seen FROM devices WHERE hash = ?');
    $q->execute([hash('sha256', $key)]);
    $dev = $q->fetch();
    if (!$dev) {
        return null;
    }
    if (time() - (int) $dev['seen'] > 300) {
        pl_db()->prepare('UPDATE devices SET seen = ? WHERE id = ?')->execute([time(), $dev['id']]);
    }
    return $dev;
}

// "iPad", "iPhone", "Mac" and so on, for the list of connected devices.
function pl_device_label(string $ua): string
{
    foreach (['iPad' => 'iPad', 'iPhone' => 'iPhone', 'Android' => 'Android', 'Macintosh' => 'Mac or iPad', 'Windows' => 'Windows computer', 'Linux' => 'Linux computer'] as $needle => $name) {
        if (stripos($ua, $needle) !== false) {
            return $name;
        }
    }
    return 'Device';
}

// ---------- documents ----------

function pl_key_ok(mixed $k): bool
{
    return is_string($k) && preg_match('#^(' . PL_COLLECTIONS . ')/[\w.~:@+\-]{1,60}$#', $k) === 1;
}

// Takes one change from a device. The newest change wins, by the time the device made it, so an
// iPad that was offline for a day cannot undo a later edit made somewhere else. True if it was taken.
function pl_apply(PDO $db, string $k, ?string $json, int $t, int &$rev): bool
{
    $q = $db->prepare('SELECT t FROM docs WHERE k = ?');
    $q->execute([$k]);
    $old = $q->fetchColumn();
    if ($old !== false && (int) $old > $t) {
        return false;
    }
    if ($old === false && (int) $db->query('SELECT COUNT(*) FROM docs')->fetchColumn() >= PL_MAX_DOCS) {
        throw new PlError('The playbook is full. Delete old plays or log entries first.', 507);
    }
    $rev++;
    $db->prepare('INSERT INTO docs (k, v, t, rev) VALUES (?, ?, ?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v, t = excluded.t, rev = excluded.rev')
        ->execute([$k, $json, $t, $rev]);
    return true;
}

// One round with a device: take its changes, hand back everything it has not seen.
// $in: ['epoch' => string, 'since' => int, 'ops' => [['k' => 'plays/abc', 'v' => array|null, 't' => ms], …]]
function pl_sync(array $in): array
{
    $db = pl_db();
    $ops = $in['ops'] ?? [];
    if (!is_array($ops) || count($ops) > PL_MAX_OPS) {
        throw new PlError('Too many changes in one request.');
    }
    $epoch = (string) pl_meta($db, 'epoch');
    $since = ($in['epoch'] ?? '') === $epoch ? max(0, (int) ($in['since'] ?? 0)) : 0;
    $nowMs = (int) (microtime(true) * 1000);
    $lost = [];

    $db->exec('BEGIN IMMEDIATE');
    try {
        $rev = (int) (pl_meta($db, 'rev') ?? '0');
        pl_import_file($db, $rev);
        foreach ($ops as $op) {
            if (!is_array($op) || !pl_key_ok($op['k'] ?? null)) {
                continue;
            }
            $v = $op['v'] ?? null;
            if ($v !== null && !is_array($v)) {
                continue;
            }
            $json = $v === null ? null : json_encode($v, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
            if ($json !== null && strlen($json) > PL_MAX_DOC_BYTES) {
                continue;
            }
            // A device clock that runs ahead must not beat every later change.
            $t = min(max(1, (int) ($op['t'] ?? 0)), $nowMs + 86400000);
            if (!pl_apply($db, $op['k'], $json, $t, $rev)) {
                $lost[] = $op['k'];
            }
        }
        pl_set_meta($db, 'rev', (string) $rev);
        $db->exec('COMMIT');
    } catch (Throwable $e) {
        $db->exec('ROLLBACK');
        throw $e;
    }

    $changes = [];
    $q = $db->prepare('SELECT k, v, t, rev FROM docs WHERE rev > ? ORDER BY rev');
    $q->execute([$since]);
    foreach ($q as $row) {
        $changes[$row['k']] = $row;
    }
    // A change that lost to a newer one: send the device the version that won.
    foreach ($lost as $k) {
        if (!isset($changes[$k])) {
            $q = $db->prepare('SELECT k, v, t, rev FROM docs WHERE k = ?');
            $q->execute([$k]);
            $changes[$k] = $q->fetch();
        }
    }
    return [
        'epoch' => $epoch,
        'rev' => $rev,
        'changes' => array_map(fn ($r) => ['k' => $r['k'], 'v' => $r['v'] === null ? null : json_decode($r['v'], true), 't' => (int) $r['t']], array_values($changes)),
    ];
}

// Moving in from somewhere else: put a file at data/import.json shaped like
// {"docs":[{"k":"plays/abc","v":{…},"t":1700000000000}, …]} and the next sync takes it in
// (newest change still wins) and renames the file so it only happens once.
function pl_import_file(PDO $db, int &$rev): void
{
    $file = dirname(__DIR__) . '/data/import.json';
    if (!is_file($file)) {
        return;
    }
    $data = json_decode((string) file_get_contents($file), true);
    foreach (is_array($data['docs'] ?? null) ? $data['docs'] : [] as $d) {
        if (!is_array($d) || !pl_key_ok($d['k'] ?? null) || !is_array($d['v'] ?? null)) {
            continue;
        }
        $json = json_encode($d['v'], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        if (strlen($json) <= PL_MAX_DOC_BYTES) {
            pl_apply($db, $d['k'], $json, max(1, (int) ($d['t'] ?? 1)), $rev);
        }
    }
    @rename($file, dirname($file) . '/import.done-' . date('Ymd-His') . '.json');
}
