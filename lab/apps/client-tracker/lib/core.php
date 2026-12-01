<?php
// Client Tracker: storage and rules. Clients and calendar blocks live in data/tracker.sqlite.
// The screens (app.js), the HTTP API (api.php) and the MCP server (mcp.php) all go through
// the functions here, so a bot sees exactly what the screens show.

declare(strict_types=1);

require_once __DIR__ . '/../../deadlines/lib/auth.php'; // shared lab login (one password for the lab)

const CT_DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];
// Working hours per weekday, in minutes after midnight. Blocks must fit inside them.
const CT_HOURS = [
    'Monday' => [480, 1020], 'Tuesday' => [480, 1020], 'Wednesday' => [480, 1020],
    'Thursday' => [480, 1020], 'Friday' => [480, 900],
];
const CT_KINDS = ['client', 'company'];
const CT_DEFAULT_TZ = 'America/Phoenix';

class CtError extends Exception
{
    public function __construct(string $message, public int $status = 400)
    {
        parent::__construct($message);
    }
}

function ct_db(): PDO
{
    static $db = null;
    if ($db) {
        return $db;
    }
    $dir = dirname(__DIR__) . '/data';
    if (!is_dir($dir)) {
        mkdir($dir, 0755, true);
    }
    $db = new PDO('sqlite:' . $dir . '/tracker.sqlite');
    $db->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
    $db->setAttribute(PDO::ATTR_DEFAULT_FETCH_MODE, PDO::FETCH_ASSOC);
    $db->exec('PRAGMA busy_timeout = 5000');
    $db->exec(<<<SQL
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT);
CREATE TABLE IF NOT EXISTS clients (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  rate REAL NOT NULL DEFAULT 0,
  notes TEXT NOT NULL DEFAULT '',
  removed INTEGER NOT NULL DEFAULT 0,
  sort INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS blocks (
  id TEXT PRIMARY KEY,
  date TEXT NOT NULL,
  week TEXT NOT NULL,
  day TEXT NOT NULL,
  start INTEGER NOT NULL,
  dur INTEGER NOT NULL,
  kind TEXT NOT NULL,
  client_id TEXT,
  note TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS blocks_date ON blocks (date);
CREATE INDEX IF NOT EXISTS blocks_week ON blocks (week);
CREATE INDEX IF NOT EXISTS blocks_client ON blocks (client_id);
SQL);
    return $db;
}

function ct_setting(PDO $db, string $key, ?string $default = null): ?string
{
    $st = $db->prepare('SELECT value FROM settings WHERE key = ?');
    $st->execute([$key]);
    $v = $st->fetchColumn();
    return $v === false ? $default : $v;
}

function ct_set_setting(PDO $db, string $key, ?string $value): void
{
    $db->prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value')
        ->execute([$key, $value]);
}

function ct_now(): string
{
    return gmdate('Y-m-d\TH:i:s\Z');
}

function ct_uid(): string
{
    return base_convert((string) (int) (microtime(true) * 1000), 10, 36) . bin2hex(random_bytes(3));
}

// ---------- API key (stored hashed; shown once when it's made) ----------

function ct_make_key(PDO $db): string
{
    $key = 'ct_' . bin2hex(random_bytes(24));
    ct_set_setting($db, 'api_key_hash', hash('sha256', $key));
    ct_set_setting($db, 'api_key_hint', substr($key, 0, 7) . '…' . substr($key, -4));
    ct_set_setting($db, 'api_key_created', ct_now());
    return $key;
}

function ct_key_ok(PDO $db, string $key): bool
{
    $hash = ct_setting($db, 'api_key_hash');
    return $hash !== null && $key !== '' && hash_equals($hash, hash('sha256', $key));
}

// The key a caller sent: X-Api-Key header, "Authorization: Bearer …", or ?key= on the URL
// (for AI apps that only take a URL). Empty string if none.
function ct_request_key(): string
{
    $key = trim((string) ($_SERVER['HTTP_X_API_KEY'] ?? ''));
    $auth = (string) ($_SERVER['HTTP_AUTHORIZATION'] ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ?? '');
    if ($key === '' && preg_match('/^Bearer\s+(\S+)$/i', $auth, $m)) {
        $key = $m[1];
    }
    if ($key === '' && isset($_GET['key'])) {
        $key = trim((string) $_GET['key']);
    }
    return $key;
}

// ---------- dates and times ----------

function ct_tz(PDO $db): DateTimeZone
{
    try {
        return new DateTimeZone(ct_setting($db, 'timezone', CT_DEFAULT_TZ) ?? CT_DEFAULT_TZ);
    } catch (Throwable) {
        return new DateTimeZone(CT_DEFAULT_TZ);
    }
}

function ct_today(PDO $db): string
{
    return (new DateTimeImmutable('now', ct_tz($db)))->format('Y-m-d');
}

function ct_date($v, string $what = 'date'): string
{
    $s = trim((string) $v);
    $d = DateTimeImmutable::createFromFormat('!Y-m-d', $s, new DateTimeZone('UTC'));
    if (!$d || $d->format('Y-m-d') !== $s) {
        throw new CtError("The $what must look like 2026-12-01 (got \"$s\").");
    }
    return $s;
}

function ct_add_days(string $date, int $n): string
{
    return (new DateTimeImmutable($date, new DateTimeZone('UTC')))->modify(($n >= 0 ? '+' : '') . $n . ' days')->format('Y-m-d');
}

// Monday of the week a date falls in.
function ct_monday(string $date): string
{
    $d = new DateTimeImmutable($date, new DateTimeZone('UTC'));
    return $d->modify('-' . ((int) $d->format('N') - 1) . ' days')->format('Y-m-d');
}

function ct_weekday(string $date): string
{
    return (new DateTimeImmutable($date, new DateTimeZone('UTC')))->format('l');
}

function ct_iso_week(string $date): string
{
    return (new DateTimeImmutable($date, new DateTimeZone('UTC')))->format('o-\WW');
}

// "9", "9:30", "9:30am", "2 PM", "14:15" or a number of minutes after midnight → minutes.
function ct_time($v, string $what = 'start time'): int
{
    if (is_int($v) || (is_string($v) && preg_match('/^\d{3,4}$/', $v) && (int) $v >= 300)) {
        return (int) $v;
    }
    if (is_float($v)) {
        return (int) round($v);
    }
    $s = strtolower(str_replace(['.', ' '], '', trim((string) $v)));
    if (!preg_match('/^(\d{1,2})(?::(\d{2}))?(am|pm|a|p)?$/', $s, $m)) {
        throw new CtError("Give the $what like \"9:30 AM\" or \"14:00\" (got \"$v\").");
    }
    $h = (int) $m[1];
    $min = isset($m[2]) && $m[2] !== '' ? (int) $m[2] : 0;
    $ap = $m[3] ?? '';
    if ($ap !== '') {
        if ($h < 1 || $h > 12) {
            throw new CtError("\"$v\" isn't a valid time.");
        }
        $h = $h % 12 + (str_starts_with($ap, 'p') ? 12 : 0);
    } elseif ($h >= 1 && $h <= 6) {
        $h += 12; // "3:00" with no am/pm during a workday means 3 PM
    }
    if ($h > 23 || $min > 59) {
        throw new CtError("\"$v\" isn't a valid time.");
    }
    return $h * 60 + $min;
}

function ct_fmt_time(int $min): string
{
    $h = intdiv($min, 60);
    $m = $min % 60;
    $d = $h % 12 ?: 12;
    return $d . ($m ? ':' . str_pad((string) $m, 2, '0', STR_PAD_LEFT) : '') . ' ' . ($h >= 12 ? 'PM' : 'AM');
}

function ct_money(float $n): float
{
    return round($n, 2);
}

// ---------- clients ----------

function ct_client_out(array $r): array
{
    $rate = (float) $r['rate'];
    return [
        'id' => $r['id'],
        'name' => $r['name'],
        'rate' => $rate,
        'ratePer15' => ct_money($rate / 4),
        'notes' => $r['notes'],
        'removed' => (bool) $r['removed'],
        'createdAt' => $r['created_at'],
        'updatedAt' => $r['updated_at'],
    ];
}

function ct_clients(PDO $db, bool $includeRemoved = true): array
{
    $sql = 'SELECT * FROM clients' . ($includeRemoved ? '' : ' WHERE removed = 0') . ' ORDER BY sort, created_at';
    return array_map('ct_client_out', $db->query($sql)->fetchAll());
}

function ct_clients_by_id(PDO $db): array
{
    $out = [];
    foreach (ct_clients($db) as $c) {
        $out[$c['id']] = $c;
    }
    return $out;
}

function ct_get_client(PDO $db, string $id): ?array
{
    $st = $db->prepare('SELECT * FROM clients WHERE id = ?');
    $st->execute([$id]);
    $r = $st->fetch();
    return $r ? ct_client_out($r) : null;
}

// Find a client by id, or by name (exact, then starts-with, then contains; case-insensitive).
function ct_find_client(PDO $db, $ref): array
{
    $ref = trim((string) $ref);
    if ($ref === '') {
        throw new CtError('Name the client (its name or id).');
    }
    if ($c = ct_get_client($db, $ref)) {
        return $c;
    }
    $all = ct_clients($db);
    $needle = mb_strtolower($ref);
    foreach (['exact', 'prefix', 'contains'] as $mode) {
        $hits = array_values(array_filter($all, function ($c) use ($needle, $mode) {
            $n = mb_strtolower($c['name']);
            return match ($mode) {
                'exact' => $n === $needle,
                'prefix' => str_starts_with($n, $needle),
                'contains' => str_contains($n, $needle),
            };
        }));
        $active = array_values(array_filter($hits, fn($c) => !$c['removed']));
        if (count($active) === 1) {
            return $active[0];
        }
        if (count($hits) === 1) {
            return $hits[0];
        }
        if (count($hits) > 1) {
            throw new CtError('More than one client matches "' . $ref . '": ' . implode(', ', array_column($hits, 'name')) . '. Use the full name or the id.');
        }
    }
    throw new CtError('No client called "' . $ref . '". Clients: ' . (implode(', ', array_column($all, 'name')) ?: 'none yet') . '.', 404);
}

function ct_clean_name($v): string
{
    $name = trim(preg_replace('/\s+/', ' ', (string) $v));
    if ($name === '') {
        throw new CtError('Enter a client name.');
    }
    return mb_substr($name, 0, 120);
}

function ct_clean_rate($v): float
{
    if (is_string($v)) {
        $v = str_replace(['$', ','], '', trim($v));
    }
    if ($v === '' || $v === null || !is_numeric($v) || (float) $v < 0) {
        throw new CtError('Enter a valid hourly rate (e.g. 75 or 75.00).');
    }
    return round((float) $v, 2);
}

function ct_create_client(PDO $db, array $b): array
{
    $name = ct_clean_name($b['name'] ?? '');
    $rate = ct_clean_rate($b['rate'] ?? null);
    $id = isset($b['id']) && preg_match('/^[A-Za-z0-9_-]{4,40}$/', (string) $b['id']) && !ct_get_client($db, (string) $b['id'])
        ? (string) $b['id'] : ct_uid();
    $sort = (int) $db->query('SELECT COALESCE(MAX(sort), 0) + 1 FROM clients')->fetchColumn();
    $now = ct_now();
    $db->prepare('INSERT INTO clients (id, name, rate, notes, removed, sort, created_at, updated_at) VALUES (?, ?, ?, ?, 0, ?, ?, ?)')
        ->execute([$id, $name, $rate, mb_substr(trim((string) ($b['notes'] ?? '')), 0, 4000), $sort, $now, $now]);
    return ct_get_client($db, $id);
}

function ct_update_client(PDO $db, string $id, array $b): array
{
    $c = ct_get_client($db, $id) ?? throw new CtError('No client with id "' . $id . '".', 404);
    $name = array_key_exists('name', $b) ? ct_clean_name($b['name']) : $c['name'];
    $rate = array_key_exists('rate', $b) ? ct_clean_rate($b['rate']) : $c['rate'];
    $notes = array_key_exists('notes', $b) ? mb_substr(trim((string) $b['notes']), 0, 4000) : $c['notes'];
    $removed = array_key_exists('removed', $b) ? (bool) $b['removed'] : $c['removed'];
    $db->prepare('UPDATE clients SET name = ?, rate = ?, notes = ?, removed = ?, updated_at = ? WHERE id = ?')
        ->execute([$name, $rate, $notes, $removed ? 1 : 0, ct_now(), $id]);
    return ct_get_client($db, $id);
}

// ---------- blocks ----------

function ct_block_out(array $r, array $clients): array
{
    $c = $r['client_id'] !== null ? ($clients[$r['client_id']] ?? null) : null;
    $isClient = $r['kind'] === 'client';
    $rate = $isClient && $c ? $c['rate'] : 0.0;
    $start = (int) $r['start'];
    $dur = (int) $r['dur'];
    return [
        'id' => $r['id'],
        'date' => $r['date'],
        'day' => $r['day'],
        'week' => $r['week'],
        'start' => $start,
        'dur' => $dur,
        'startTime' => ct_fmt_time($start),
        'endTime' => ct_fmt_time($start + $dur),
        'hours' => round($dur / 60, 2),
        'kind' => $r['kind'],
        'clientId' => $r['client_id'],
        'label' => $isClient ? ($c ? $c['name'] . ($c['removed'] && $c['name'] !== 'Removed client' ? ' (removed)' : '') : 'Removed client') : 'Company',
        'rate' => $rate,
        'amount' => ct_money($dur / 60 * $rate),
        'note' => $r['note'],
    ];
}

// Filters: from, to (dates, inclusive), week (any date in it), client (id or name), kind.
function ct_blocks(PDO $db, array $f = []): array
{
    $where = [];
    $args = [];
    if (!empty($f['week'])) {
        $mon = ct_monday(ct_date($f['week'], 'week'));
        $where[] = 'week = ?';
        $args[] = $mon;
    }
    if (!empty($f['from'])) {
        $where[] = 'date >= ?';
        $args[] = ct_date($f['from'], '"from" date');
    }
    if (!empty($f['to'])) {
        $where[] = 'date <= ?';
        $args[] = ct_date($f['to'], '"to" date');
    }
    if (!empty($f['client'])) {
        $where[] = 'client_id = ?';
        $args[] = ct_find_client($db, $f['client'])['id'];
    }
    if (!empty($f['kind'])) {
        if (!in_array($f['kind'], CT_KINDS, true)) {
            throw new CtError('kind is "client" or "company".');
        }
        $where[] = 'kind = ?';
        $args[] = $f['kind'];
    }
    $sql = 'SELECT * FROM blocks' . ($where ? ' WHERE ' . implode(' AND ', $where) : '') . ' ORDER BY date, start';
    $st = $db->prepare($sql);
    $st->execute($args);
    $clients = ct_clients_by_id($db);
    return array_map(fn($r) => ct_block_out($r, $clients), $st->fetchAll());
}

function ct_get_block(PDO $db, string $id): ?array
{
    $st = $db->prepare('SELECT * FROM blocks WHERE id = ?');
    $st->execute([$id]);
    $r = $st->fetch();
    return $r ? ct_block_out($r, ct_clients_by_id($db)) : null;
}

// Checks a block fits its day's hours and the 15-minute grid. Returns [date, week, day, start, dur, kind, clientId, note].
function ct_shape_block(PDO $db, array $b, bool $newClientMustBeActive = true): array
{
    $date = ct_date($b['date'] ?? '');
    $day = ct_weekday($date);
    if (!isset(CT_HOURS[$day])) {
        throw new CtError("$date is a $day. Blocks go on weekdays (Monday to Friday).");
    }
    [$open, $close] = CT_HOURS[$day];
    $start = (int) $b['start'];
    $dur = (int) $b['dur'];
    if ($start % 15 || $dur % 15) {
        throw new CtError('Times snap to 15 minutes (e.g. 9:00, 9:15, 9:30). Durations too: 15, 30, 45, 60…');
    }
    if ($dur < 15) {
        throw new CtError('A block is at least 15 minutes.');
    }
    if ($start < $open || $start + $dur > $close) {
        throw new CtError("$day hours are " . ct_fmt_time($open) . '–' . ct_fmt_time($close) . '. ' . ct_fmt_time($start) . '–' . ct_fmt_time($start + $dur) . " doesn't fit.");
    }
    $kind = (string) ($b['kind'] ?? 'client');
    if (!in_array($kind, CT_KINDS, true)) {
        throw new CtError('kind is "client" (billable time for a client) or "company" (your own company).');
    }
    $clientId = null;
    if ($kind === 'client') {
        $c = ct_find_client($db, $b['clientId'] ?? $b['client'] ?? '');
        if ($c['removed'] && $newClientMustBeActive) {
            throw new CtError($c['name'] . ' was removed. Restore the client first.');
        }
        $clientId = $c['id'];
    }
    $note = mb_substr(trim((string) ($b['note'] ?? '')), 0, 2000);
    return compact('date', 'day', 'start', 'dur', 'kind', 'clientId', 'note') + ['week' => ct_monday($date)];
}

function ct_overlaps(PDO $db, string $date, int $start, int $dur, array $exclude = []): array
{
    $st = $db->prepare('SELECT * FROM blocks WHERE date = ? AND start < ? AND start + dur > ?');
    $st->bindValue(1, $date);
    $st->bindValue(2, $start + $dur, PDO::PARAM_INT); // as integers: SQLite sorts text after every number
    $st->bindValue(3, $start, PDO::PARAM_INT);
    $st->execute();
    return array_values(array_filter($st->fetchAll(), fn($r) => !in_array($r['id'], $exclude, true)));
}

function ct_overlap_error(PDO $db, array $hits): CtError
{
    $clients = ct_clients_by_id($db);
    $h = ct_block_out($hits[0], $clients);
    return new CtError("That time overlaps {$h['label']} ({$h['startTime']}–{$h['endTime']}, block {$h['id']}) on {$h['date']}.", 409);
}

// First free gap of 30+ minutes on a day, up to an hour long (what the + buttons do).
function ct_find_slot(PDO $db, string $date, int $want = 60): ?array
{
    [$open, $close] = CT_HOURS[ct_weekday($date)] ?? [0, 0];
    $st = $db->prepare('SELECT start, dur FROM blocks WHERE date = ? ORDER BY start');
    $st->execute([$date]);
    $cursor = $open;
    foreach ($st->fetchAll() as $b) {
        if ((int) $b['start'] - $cursor >= 30) {
            return [$cursor, min($want, (int) $b['start'] - $cursor)];
        }
        $cursor = max($cursor, (int) $b['start'] + (int) $b['dur']);
    }
    return $close - $cursor >= 30 ? [$cursor, min($want, $close - $cursor)] : null;
}

// Body: date, start ("9:30 AM" or minutes; optional = first free slot), dur or duration (minutes,
// default 60) or end, kind, client (name or id) / clientId, note.
function ct_add_block(PDO $db, array $b): array
{
    $date = ct_date($b['date'] ?? '');
    if (!isset(CT_HOURS[ct_weekday($date)])) {
        throw new CtError("$date is a " . ct_weekday($date) . '. Blocks go on weekdays (Monday to Friday).');
    }
    $dur = isset($b['dur']) ? (int) $b['dur'] : (isset($b['duration']) ? (int) $b['duration'] : null);
    if (isset($b['start']) && $b['start'] !== '' && $b['start'] !== null) {
        $start = ct_time($b['start']);
        if ($dur === null && isset($b['end']) && $b['end'] !== '') {
            $dur = ct_time($b['end'], 'end time') - $start;
        }
        $dur ??= 60;
    } else {
        $slot = ct_find_slot($db, $date, $dur ?? 60) ?? throw new CtError("$date has no free time left. Resize or delete something first.", 409);
        [$start, $dur] = $slot;
    }
    $s = ct_shape_block($db, ['date' => $date, 'start' => $start, 'dur' => $dur] + $b);
    if ($hits = ct_overlaps($db, $s['date'], $s['start'], $s['dur'])) {
        throw ct_overlap_error($db, $hits);
    }
    $id = ct_uid();
    $now = ct_now();
    $db->prepare('INSERT INTO blocks (id, date, week, day, start, dur, kind, client_id, note, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
        ->execute([$id, $s['date'], $s['week'], $s['day'], $s['start'], $s['dur'], $s['kind'], $s['clientId'], $s['note'], $now, $now]);
    return ct_get_block($db, $id);
}

function ct_update_block(PDO $db, string $id, array $b): array
{
    $cur = ct_get_block($db, $id) ?? throw new CtError('No block with id "' . $id . '".', 404);
    $start = isset($b['start']) ? ct_time($b['start']) : $cur['start'];
    $dur = isset($b['dur']) ? (int) $b['dur'] : (isset($b['duration']) ? (int) $b['duration'] : null);
    if ($dur === null && isset($b['end']) && $b['end'] !== '') {
        $dur = ct_time($b['end'], 'end time') - $start;
    }
    $merged = [
        'date' => $b['date'] ?? $cur['date'],
        'start' => $start,
        'dur' => $dur ?? $cur['dur'],
        'kind' => $b['kind'] ?? $cur['kind'],
        'note' => array_key_exists('note', $b) ? $b['note'] : $cur['note'],
    ];
    if (($merged['kind']) === 'client') {
        $merged['clientId'] = $b['clientId'] ?? $b['client'] ?? $cur['clientId'];
    }
    $changedClient = isset($b['clientId']) || isset($b['client']);
    $s = ct_shape_block($db, $merged, $changedClient);
    if ($hits = ct_overlaps($db, $s['date'], $s['start'], $s['dur'], [$id])) {
        throw ct_overlap_error($db, $hits);
    }
    $db->prepare('UPDATE blocks SET date = ?, week = ?, day = ?, start = ?, dur = ?, kind = ?, client_id = ?, note = ?, updated_at = ? WHERE id = ?')
        ->execute([$s['date'], $s['week'], $s['day'], $s['start'], $s['dur'], $s['kind'], $s['clientId'], $s['note'], ct_now(), $id]);
    return ct_get_block($db, $id);
}

function ct_delete_block(PDO $db, string $id): array
{
    $cur = ct_get_block($db, $id) ?? throw new CtError('No block with id "' . $id . '".', 404);
    $db->prepare('DELETE FROM blocks WHERE id = ?')->execute([$id]);
    return $cur;
}

// Replace a whole week (what the screens save after a drag, resize, add, delete or clear).
// Each block: {id?, kind, clientId, day, start, dur, note?}.
function ct_put_week(PDO $db, string $anyDate, array $blocks): array
{
    $monday = ct_monday(ct_date($anyDate, 'week'));
    $shaped = [];
    foreach ($blocks as $i => $b) {
        if (!is_array($b)) {
            throw new CtError("Block $i isn't an object.");
        }
        $idx = array_search($b['day'] ?? '', CT_DAYS, true);
        if ($idx === false) {
            throw new CtError('Each block needs a day, Monday to Friday.');
        }
        $s = ct_shape_block($db, ['date' => ct_add_days($monday, $idx)] + $b, false);
        $s['id'] = isset($b['id']) && preg_match('/^[A-Za-z0-9_-]{4,40}$/', (string) $b['id']) ? (string) $b['id'] : ct_uid();
        foreach ($shaped as $o) {
            if ($o['date'] === $s['date'] && $s['start'] < $o['start'] + $o['dur'] && $s['start'] + $s['dur'] > $o['start']) {
                throw new CtError("Two blocks overlap on {$s['day']} at " . ct_fmt_time($s['start']) . '.', 409);
            }
        }
        $shaped[] = $s;
    }
    $db->beginTransaction();
    try {
        $old = $db->prepare('SELECT id, created_at FROM blocks WHERE week = ?');
        $old->execute([$monday]);
        $created = array_column($old->fetchAll(), 'created_at', 'id');
        $db->prepare('DELETE FROM blocks WHERE week = ?')->execute([$monday]);
        $ins = $db->prepare('INSERT INTO blocks (id, date, week, day, start, dur, kind, client_id, note, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
        $now = ct_now();
        foreach ($shaped as $s) {
            $exists = $db->prepare('SELECT 1 FROM blocks WHERE id = ?');
            $exists->execute([$s['id']]);
            if ($exists->fetchColumn()) {
                $s['id'] = ct_uid(); // id already used in another week: keep both
            }
            $ins->execute([$s['id'], $s['date'], $monday, $s['day'], $s['start'], $s['dur'], $s['kind'], $s['clientId'], $s['note'], $created[$s['id']] ?? $now, $now]);
        }
        $db->commit();
    } catch (Throwable $e) {
        $db->rollBack();
        throw $e;
    }
    return ct_week($db, $monday);
}

// Copy a block to every other same weekday in its calendar month. Days already booked at
// that time are skipped. With $dryRun, nothing is saved; you get the dates it would use.
function ct_copy_to_month(PDO $db, string $id, bool $dryRun = false): array
{
    $b = ct_get_block($db, $id) ?? throw new CtError('No block with id "' . $id . '".', 404);
    $month = substr($b['date'], 0, 7);
    $d = $month . '-01';
    while (ct_weekday($d) !== $b['day']) {
        $d = ct_add_days($d, 1);
    }
    $free = [];
    $busy = [];
    for (; substr($d, 0, 7) === $month; $d = ct_add_days($d, 7)) {
        if ($d === $b['date']) {
            continue;
        }
        (ct_overlaps($db, $d, $b['start'], $b['dur']) ? $busy[] = $d : $free[] = $d);
    }
    $created = [];
    if (!$dryRun) {
        foreach ($free as $date) {
            $created[] = ct_add_block($db, ['date' => $date, 'start' => $b['start'], 'dur' => $b['dur'], 'kind' => $b['kind'], 'clientId' => $b['clientId'], 'note' => $b['note']]);
        }
    }
    return ['source' => $b, 'dates' => $free, 'skipped' => $busy, 'dryRun' => $dryRun, 'created' => $created];
}

// ---------- totals and reports ----------

function ct_totals(array $blocks): array
{
    $clientMin = 0;
    $companyMin = 0;
    $billed = 0.0;
    foreach ($blocks as $b) {
        if ($b['kind'] === 'client') {
            $clientMin += $b['dur'];
            $billed += $b['amount'];
        } else {
            $companyMin += $b['dur'];
        }
    }
    return [
        'billed' => ct_money($billed),
        'clientHours' => round($clientMin / 60, 2),
        'companyHours' => round($companyMin / 60, 2),
        'blocks' => count($blocks),
    ];
}

function ct_week(PDO $db, string $anyDate): array
{
    $monday = ct_monday(ct_date($anyDate, 'week'));
    $blocks = ct_blocks($db, ['week' => $monday]);
    $days = [];
    foreach (CT_DAYS as $i => $name) {
        $date = ct_add_days($monday, $i);
        $dayBlocks = array_values(array_filter($blocks, fn($b) => $b['date'] === $date));
        [$open, $close] = CT_HOURS[$name];
        $days[] = ['day' => $name, 'date' => $date, 'hours' => ct_fmt_time($open) . '–' . ct_fmt_time($close)] + ct_totals($dayBlocks) + ['items' => $dayBlocks];
    }
    return ['week' => $monday, 'isoWeek' => ct_iso_week($monday), 'friday' => ct_add_days($monday, 4), 'totals' => ct_totals($blocks), 'days' => $days];
}

// Billing between two dates (inclusive), by client, by month and by year.
function ct_billing(PDO $db, array $f = []): array
{
    $blocks = ct_blocks($db, array_intersect_key($f, array_flip(['from', 'to', 'client'])));
    $byClient = [];
    $byMonth = [];
    $byYear = [];
    $tally = function (array &$bucket, string $k, array $b): void {
        $bucket[$k] ??= ['billed' => 0.0, 'clientMinutes' => 0, 'companyMinutes' => 0];
        if ($b['kind'] === 'client') {
            $bucket[$k]['billed'] += $b['amount'];
            $bucket[$k]['clientMinutes'] += $b['dur'];
        } else {
            $bucket[$k]['companyMinutes'] += $b['dur'];
        }
    };
    foreach ($blocks as $b) {
        $tally($byMonth, substr($b['date'], 0, 7), $b);
        $tally($byYear, substr($b['date'], 0, 4), $b);
        if ($b['kind'] === 'client') {
            $k = $b['clientId'];
            $byClient[$k] ??= ['clientId' => $k, 'client' => $b['label'], 'rate' => $b['rate'], 'minutes' => 0, 'billed' => 0.0, 'sessions' => 0, 'first' => $b['date'], 'last' => $b['date']];
            $byClient[$k]['minutes'] += $b['dur'];
            $byClient[$k]['billed'] += $b['amount'];
            $byClient[$k]['sessions']++;
            $byClient[$k]['last'] = $b['date'];
        }
    }
    $fmt = function (array $rows, string $keyName) {
        krsort($rows);
        $out = [];
        foreach ($rows as $k => $r) {
            $out[] = [$keyName => (string) $k, 'billed' => ct_money($r['billed']), 'clientHours' => round($r['clientMinutes'] / 60, 2), 'companyHours' => round($r['companyMinutes'] / 60, 2)];
        }
        return $out;
    };
    $clients = array_values(array_map(fn($r) => [
        'clientId' => $r['clientId'], 'client' => $r['client'], 'rate' => $r['rate'], 'hours' => round($r['minutes'] / 60, 2),
        'billed' => ct_money($r['billed']), 'sessions' => $r['sessions'], 'firstSession' => $r['first'], 'lastSession' => $r['last'],
    ], $byClient));
    usort($clients, fn($a, $b) => $b['billed'] <=> $a['billed']);
    return [
        'from' => $f['from'] ?? null,
        'to' => $f['to'] ?? null,
        'totals' => ct_totals($blocks),
        'byClient' => $clients,
        'byMonth' => $fmt($byMonth, 'month'),
        'byYear' => $fmt($byYear, 'year'),
    ];
}

// Everything about one client: details, all-time and this-year totals, recent and upcoming sessions.
function ct_client_report(PDO $db, $ref): array
{
    $c = ct_find_client($db, $ref);
    $today = ct_today($db);
    $all = ct_blocks($db, ['client' => $c['id']]);
    $past = array_values(array_filter($all, fn($b) => $b['date'] <= $today));
    $future = array_values(array_filter($all, fn($b) => $b['date'] > $today));
    $billing = ct_billing($db, ['client' => $c['id']]);
    return [
        'client' => $c,
        'allTime' => ct_totals($all),
        'byMonth' => $billing['byMonth'],
        'byYear' => $billing['byYear'],
        'firstSession' => $all[0]['date'] ?? null,
        'lastSession' => $past ? end($past)['date'] : null,
        'recentSessions' => array_slice(array_reverse($past), 0, 15),
        'upcomingSessions' => array_slice($future, 0, 15),
    ];
}

// A snapshot for "what's going on?" questions.
function ct_overview(PDO $db): array
{
    $today = ct_today($db);
    $month = substr($today, 0, 7);
    $monthBlocks = ct_blocks($db, ['from' => $month . '-01', 'to' => $month . '-31']);
    $year = ct_billing($db, ['from' => substr($today, 0, 4) . '-01-01', 'to' => substr($today, 0, 4) . '-12-31']);
    $week = ct_week($db, $today);
    $todayBlocks = ct_blocks($db, ['from' => $today, 'to' => $today]);
    return [
        'today' => $today,
        'weekday' => ct_weekday($today),
        'timezone' => ct_tz($db)->getName(),
        'workingHours' => array_map(fn($h) => ct_fmt_time($h[0]) . '–' . ct_fmt_time($h[1]), CT_HOURS),
        'clients' => ct_clients($db, false),
        'removedClients' => array_values(array_filter(ct_clients($db), fn($c) => $c['removed'])),
        'todaySchedule' => $todayBlocks,
        'thisWeek' => ['week' => $week['week'], 'isoWeek' => $week['isoWeek']] + $week['totals'],
        'thisMonth' => ['month' => $month] + ct_totals($monthBlocks),
        'thisYear' => ['year' => substr($today, 0, 4)] + $year['totals'] + ['byClient' => $year['byClient'], 'byMonth' => $year['byMonth']],
        'allTimeByYear' => ct_billing($db)['byYear'],
    ];
}

// ---------- import / export ----------

// Everything, in one JSON document (a backup).
function ct_export(PDO $db): array
{
    $clients = ct_clients($db);
    $rows = $db->query('SELECT * FROM blocks ORDER BY date, start')->fetchAll();
    return [
        'app' => 'client-tracker',
        'exportedAt' => ct_now(),
        'clients' => $clients,
        'blocks' => array_map(fn($r) => [
            'id' => $r['id'], 'date' => $r['date'], 'day' => $r['day'], 'start' => (int) $r['start'], 'dur' => (int) $r['dur'],
            'kind' => $r['kind'], 'clientId' => $r['client_id'], 'note' => $r['note'],
        ], $rows),
    ];
}

// Loads either a backup from ct_export() or the old tracker's data
// ({clients:[{id,name,rate}], schedules:{"YYYY-MM-DD":{blocks:[{id,kind,clientId,day,start,dur}]}}}).
// Replaces everything that's here now.
function ct_import(PDO $db, array $data): array
{
    $clients = $data['clients'] ?? null;
    if (!is_array($clients)) {
        throw new CtError('That file has no "clients" list.');
    }
    $blocks = [];
    if (isset($data['blocks']) && is_array($data['blocks'])) {
        $blocks = $data['blocks'];
    } elseif (isset($data['schedules']) && is_array($data['schedules'])) {
        foreach ($data['schedules'] as $monday => $wk) {
            $list = $wk['blocks'] ?? null;
            if (!is_array($list)) { // oldest shape: {Monday:[…], Tuesday:[…]}
                $list = [];
                foreach (CT_DAYS as $name) {
                    foreach ((array) ($wk[$name] ?? []) as $b) {
                        $list[] = ['day' => $name] + (array) $b;
                    }
                }
            }
            foreach ($list as $b) {
                $idx = array_search($b['day'] ?? '', CT_DAYS, true);
                if ($idx === false || !preg_match('/^\d{4}-\d{2}-\d{2}$/', (string) $monday)) {
                    continue;
                }
                $blocks[] = ['date' => ct_add_days(ct_monday((string) $monday), $idx)] + $b;
            }
        }
    }
    $db->beginTransaction();
    try {
        $db->exec('DELETE FROM blocks');
        $db->exec('DELETE FROM clients');
        $now = ct_now();
        $insC = $db->prepare('INSERT INTO clients (id, name, rate, notes, removed, sort, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
        $ids = [];
        foreach (array_values($clients) as $i => $c) {
            $id = preg_match('/^[A-Za-z0-9_-]{1,40}$/', (string) ($c['id'] ?? '')) ? (string) $c['id'] : ct_uid();
            if (isset($ids[$id])) {
                continue;
            }
            $ids[$id] = true;
            $insC->execute([$id, ct_clean_name($c['name'] ?? 'Client'), ct_clean_rate($c['rate'] ?? 0), (string) ($c['notes'] ?? ''), !empty($c['removed']) ? 1 : 0, $i + 1, $c['createdAt'] ?? $now, $now]);
        }
        $insB = $db->prepare('INSERT INTO blocks (id, date, week, day, start, dur, kind, client_id, note, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
        $count = 0;
        $skipped = 0;
        $seen = [];
        foreach ($blocks as $b) {
            $date = (string) ($b['date'] ?? '');
            if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $date) || !isset(CT_HOURS[ct_weekday($date)])) {
                $skipped++;
                continue;
            }
            $kind = ($b['kind'] ?? '') === 'company' ? 'company' : 'client';
            $clientId = $kind === 'client' ? (string) ($b['clientId'] ?? '') : null;
            if ($kind === 'client' && !isset($ids[$clientId])) {
                // The old tracker kept blocks of deleted clients. Keep them under a removed client.
                $clientId = $clientId !== '' && preg_match('/^[A-Za-z0-9_-]{1,40}$/', $clientId) ? $clientId : 'removed-client';
                $insC->execute([$clientId, 'Removed client', 0, '', 1, 999, $now, $now]);
                $ids[$clientId] = true;
            }
            $id = preg_match('/^[A-Za-z0-9_-]{1,40}$/', (string) ($b['id'] ?? '')) && !isset($seen[$b['id']]) ? (string) $b['id'] : ct_uid();
            $seen[$id] = true;
            $insB->execute([$id, $date, ct_monday($date), ct_weekday($date), (int) ($b['start'] ?? 480), max(15, (int) ($b['dur'] ?? 60)), $kind, $clientId, (string) ($b['note'] ?? ''), $now, $now]);
            $count++;
        }
        $db->commit();
    } catch (Throwable $e) {
        $db->rollBack();
        throw $e;
    }
    ct_set_setting($db, 'last_import', ct_now());
    return ['clients' => count($ids), 'blocks' => $count, 'skipped' => $skipped];
}
