<?php
// Content Studio: storage, rules and example data. Posts and reports are stored as JSON
// documents in data/studio.sqlite, so the API returns exactly the shapes in the agent playbook.

declare(strict_types=1);

require_once __DIR__ . '/../../deadlines/lib/auth.php'; // shared lab login (one password for the lab)

const CS_STATUSES = ['idea', 'needs_revision', 'approved', 'drafting', 'review', 'scheduled', 'posted', 'rejected'];
const CS_OWNER_ONLY = ['approved', 'scheduled', 'rejected']; // only Chachi sets these
const CS_FORMATS = ['reel', 'carousel', 'static', 'story', 'live', 'other'];
const CS_HISTORY_MAX = 80;

// Fields anyone may write on a post. Status, history and feedback have their own rules.
const CS_POST_FIELDS = ['title', 'format', 'pillar', 'hook', 'summary', 'reasoning', 'source', 'sourceUrl',
    'week', 'scheduledDate', 'caption', 'script', 'assets', 'reportId', 'reportRec', 'postedUrl'];

function cs_db(): PDO
{
    static $db = null;
    if ($db) {
        return $db;
    }
    $dir = dirname(__DIR__) . '/data';
    if (!is_dir($dir)) {
        mkdir($dir, 0755, true);
    }
    $db = new PDO('sqlite:' . $dir . '/studio.sqlite');
    $db->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
    $db->setAttribute(PDO::ATTR_DEFAULT_FETCH_MODE, PDO::FETCH_ASSOC);
    $db->exec('PRAGMA busy_timeout = 5000');
    $db->exec(<<<SQL
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT);
CREATE TABLE IF NOT EXISTS posts (
  id TEXT PRIMARY KEY,
  status TEXT NOT NULL,
  week TEXT,
  doc TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS posts_status ON posts (status);
CREATE INDEX IF NOT EXISTS posts_week ON posts (week);
CREATE TABLE IF NOT EXISTS reports (
  week TEXT PRIMARY KEY,
  doc TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
SQL);
    if (cs_setting($db, 'seeded') === null) {
        cs_seed($db);
        cs_set_setting($db, 'seeded', cs_now());
    }
    return $db;
}

function cs_setting(PDO $db, string $key, ?string $default = null): ?string
{
    $st = $db->prepare('SELECT value FROM settings WHERE key = ?');
    $st->execute([$key]);
    $v = $st->fetchColumn();
    return $v === false ? $default : $v;
}

function cs_set_setting(PDO $db, string $key, ?string $value): void
{
    $db->prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value')
        ->execute([$key, $value]);
}

function cs_now(): string
{
    return gmdate('Y-m-d\TH:i:s\Z');
}

class CsError extends Exception
{
    public function __construct(string $message, public int $status = 400)
    {
        parent::__construct($message);
    }
}

// ---------- API keys (stored hashed; the key itself is shown once, when it's made) ----------

function cs_make_key(PDO $db): string
{
    $key = 'cs_' . bin2hex(random_bytes(24));
    cs_set_setting($db, 'api_key_hash', hash('sha256', $key));
    cs_set_setting($db, 'api_key_hint', substr($key, 0, 7) . '…' . substr($key, -4));
    cs_set_setting($db, 'api_key_created', cs_now());
    return $key;
}

function cs_key_ok(PDO $db, string $key): bool
{
    $hash = cs_setting($db, 'api_key_hash');
    return $hash !== null && $key !== '' && hash_equals($hash, hash('sha256', $key));
}

// ---------- validation ----------

function cs_clean_id(string $id): string
{
    if (!preg_match('/^[A-Za-z0-9][A-Za-z0-9._-]{0,79}$/', $id)) {
        throw new CsError('Post ids use letters, numbers, dots, dashes and underscores (up to 80).');
    }
    return $id;
}

function cs_valid_week(string $w): bool
{
    return (bool) preg_match('/^\d{4}-W(0[1-9]|[1-4]\d|5[0-3])$/', $w);
}

function cs_actor_name($by): string
{
    $by = strtolower(trim((string) $by));
    $by = preg_replace('/[^a-z0-9._-]+/', '-', $by);
    return trim(substr((string) $by, 0, 40), '-') ?: 'agent';
}

function cs_https($u): string
{
    $u = trim((string) $u);
    return ($u === '' || preg_match('#^https://#i', $u)) ? $u : throw new CsError('Links must start with https://');
}

// Cleans the writable fields of a post patch. Unknown keys are ignored.
function cs_clean_fields(array $in): array
{
    $out = [];
    foreach (CS_POST_FIELDS as $k) {
        if (!array_key_exists($k, $in)) {
            continue;
        }
        $v = $in[$k];
        switch ($k) {
            case 'assets':
                $list = [];
                foreach (is_array($v) ? $v : [] as $a) {
                    if (is_array($a) && !empty($a['url'])) {
                        $list[] = ['label' => substr(trim((string) ($a['label'] ?? '')), 0, 120), 'url' => cs_https($a['url'])];
                    }
                }
                $out[$k] = array_slice($list, 0, 30);
                break;
            case 'reportRec':
                $out[$k] = $v === null || $v === '' ? null : (int) $v;
                break;
            case 'week':
                $v = trim((string) $v);
                if ($v !== '' && !cs_valid_week($v)) {
                    throw new CsError('week must look like 2026-W49.');
                }
                $out[$k] = $v;
                break;
            case 'scheduledDate':
                $v = trim((string) $v);
                if ($v !== '' && !preg_match('/^\d{4}-\d{2}-\d{2}$/', $v)) {
                    throw new CsError('scheduledDate must look like 2026-12-03.');
                }
                $out[$k] = $v;
                break;
            case 'format':
                $v = strtolower(trim((string) $v));
                if ($v !== '' && !in_array($v, CS_FORMATS, true)) {
                    throw new CsError('format must be one of: ' . implode(', ', CS_FORMATS) . '.');
                }
                $out[$k] = $v;
                break;
            case 'sourceUrl':
            case 'postedUrl':
                $out[$k] = cs_https($v);
                break;
            case 'source':
                $out[$k] = cs_actor_name($v);
                break;
            default:
                $out[$k] = substr(is_scalar($v) ? (string) $v : '', 0, 20000);
        }
    }
    return $out;
}

// ---------- posts ----------

function cs_get_post(PDO $db, string $id): ?array
{
    $st = $db->prepare('SELECT id, doc FROM posts WHERE id = ?');
    $st->execute([$id]);
    $row = $st->fetch();
    return $row ? ['id' => $row['id']] + json_decode($row['doc'], true) : null;
}

function cs_save_post(PDO $db, array $p): array
{
    $id = $p['id'];
    unset($p['id']);
    $p['history'] = array_slice($p['history'] ?? [], -CS_HISTORY_MAX);
    $db->prepare('INSERT INTO posts (id, status, week, doc, updated_at) VALUES (?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET status = excluded.status, week = excluded.week, doc = excluded.doc, updated_at = excluded.updated_at')
        ->execute([$id, $p['status'], $p['week'] ?? '', json_encode($p, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE), $p['updatedAt']]);
    return ['id' => $id] + $p;
}

function cs_list_posts(PDO $db, array $q): array
{
    $sql = 'SELECT id, doc FROM posts WHERE 1';
    $args = [];
    if (!empty($q['status'])) {
        $sts = array_values(array_intersect(explode(',', (string) $q['status']), CS_STATUSES));
        if (!$sts) {
            return [];
        }
        $sql .= ' AND status IN (' . implode(',', array_fill(0, count($sts), '?')) . ')';
        array_push($args, ...$sts);
    }
    if (!empty($q['week'])) {
        $sql .= ' AND week = ?';
        $args[] = (string) $q['week'];
    }
    if (!empty($q['since'])) {
        $sql .= ' AND updated_at > ?';
        $args[] = (string) $q['since'];
    }
    $st = $db->prepare($sql . ' ORDER BY updated_at DESC');
    $st->execute($args);
    $out = [];
    foreach ($st as $row) {
        $p = ['id' => $row['id']] + json_decode($row['doc'], true);
        if (!empty($q['source']) && ($p['source'] ?? '') !== $q['source']) {
            continue;
        }
        $out[] = $p;
    }
    return $out;
}

// $actor is 'you' for Chachi (logged in to the lab) or the bot's name.
function cs_create_post(PDO $db, array $in, string $actor): array
{
    $isOwner = $actor === 'you';
    $id = isset($in['id']) && $in['id'] !== '' ? cs_clean_id((string) $in['id'])
        : 'p-' . base_convert((string) time(), 10, 36) . '-' . bin2hex(random_bytes(3));
    if (cs_get_post($db, $id)) {
        throw new CsError("A post with id \"$id\" already exists. Use PATCH to change it.", 409);
    }
    $status = (string) ($in['status'] ?? 'idea');
    if (!in_array($status, CS_STATUSES, true)) {
        throw new CsError('Unknown status "' . $status . '".');
    }
    if (!$isOwner && $status !== 'idea') {
        throw new CsError('Agents create posts as "idea". Chachi approves them.', 403);
    }
    $fields = cs_clean_fields($in);
    if (trim($fields['title'] ?? '') === '') {
        throw new CsError('A post needs a title.');
    }
    $now = cs_now();
    $p = ['id' => $id] + $fields + [
        'source' => $isOwner ? 'you' : $actor,
        'status' => $status,
        'week' => '', 'scheduledDate' => '', 'caption' => '', 'script' => '', 'assets' => [],
        'feedback' => [],
        'history' => [['at' => $now, 'by' => $actor, 'action' => 'created', 'to' => $status]],
        'example' => false,
        'createdAt' => $now, 'updatedAt' => $now,
    ];
    $p['status'] = $status;
    return cs_save_post($db, $p);
}

function cs_patch_post(PDO $db, string $id, array $in, string $actor): array
{
    $p = cs_get_post($db, $id) ?? throw new CsError('No post with id "' . $id . '".', 404);
    $fields = cs_clean_fields($in);
    if ($actor !== 'you') {
        unset($fields['source']);
    }
    $changed = [];
    foreach ($fields as $k => $v) {
        if (($p[$k] ?? null) !== $v) {
            $p[$k] = $v;
            $changed[] = $k;
        }
    }
    $now = cs_now();
    if (isset($in['note']) && trim((string) $in['note']) !== '') {
        $p['feedback'][] = ['at' => $now, 'by' => $actor, 'kind' => 'note', 'text' => substr(trim((string) $in['note']), 0, 4000)];
        $changed[] = 'feedback';
    }
    if (isset($in['status']) && $in['status'] !== $p['status']) {
        $p = cs_apply_status($p, (string) $in['status'], $actor, null, $now);
    } elseif ($changed) {
        $p['history'][] = ['at' => $now, 'by' => $actor, 'action' => 'edit', 'fields' => $changed];
    } else {
        return $p;
    }
    $p['updatedAt'] = $now;
    return cs_save_post($db, $p);
}

function cs_apply_status(array $p, string $to, string $actor, ?string $note, string $now): array
{
    if (!in_array($to, CS_STATUSES, true)) {
        throw new CsError('Unknown status "' . $to . '". Use one of: ' . implode(', ', CS_STATUSES) . '.');
    }
    if ($actor !== 'you') {
        if (in_array($to, CS_OWNER_ONLY, true)) {
            throw new CsError("Only Chachi can set \"$to\". Move the post to \"review\" (finished drafts) or leave it as \"idea\".", 403);
        }
        if ($to === 'needs_revision') {
            throw new CsError('Only Chachi sends posts back for revision.', 403);
        }
        if ($to === 'posted' && $p['status'] !== 'scheduled') {
            throw new CsError('Only scheduled posts (signed off by Chachi) can be marked posted.', 403);
        }
        if ($p['status'] === 'rejected') {
            throw new CsError('This idea was rejected. Suggest a new idea instead of reviving it.', 403);
        }
    }
    $from = $p['status'];
    $p['status'] = $to;
    $note = $note !== null ? trim($note) : '';
    $entry = ['at' => $now, 'by' => $actor, 'action' => 'status', 'from' => $from, 'to' => $to];
    if ($note !== '') {
        $entry['note'] = substr($note, 0, 4000);
        $kind = $to === 'needs_revision' ? 'revision' : ($to === 'rejected' ? 'rejection' : 'note');
        $p['feedback'][] = ['at' => $now, 'by' => $actor, 'kind' => $kind, 'text' => $entry['note']];
    }
    $p['history'][] = $entry;
    return $p;
}

function cs_set_status(PDO $db, string $id, array $in, string $actor): array
{
    $p = cs_get_post($db, $id) ?? throw new CsError('No post with id "' . $id . '".', 404);
    $to = (string) ($in['to'] ?? $in['status'] ?? '');
    if ($to === 'needs_revision' && $actor === 'you' && trim((string) ($in['note'] ?? '')) === '') {
        throw new CsError('Add a note so the agent knows what to change.');
    }
    $now = cs_now();
    $p = cs_apply_status($p, $to, $actor, isset($in['note']) ? (string) $in['note'] : null, $now);
    $p['updatedAt'] = $now;
    return cs_save_post($db, $p);
}

// ---------- reports ----------

function cs_get_report(PDO $db, string $week): ?array
{
    $st = $db->prepare('SELECT week, doc FROM reports WHERE week = ?');
    $st->execute([$week]);
    $row = $st->fetch();
    return $row ? ['id' => $row['week']] + json_decode($row['doc'], true) : null;
}

function cs_list_reports(PDO $db): array
{
    $out = [];
    foreach ($db->query('SELECT week, doc FROM reports ORDER BY week DESC') as $row) {
        $out[] = ['id' => $row['week']] + json_decode($row['doc'], true);
    }
    return $out;
}

function cs_put_report(PDO $db, string $week, array $in, string $actor): array
{
    if (!cs_valid_week($week)) {
        throw new CsError('Report ids are ISO weeks, like 2026-W48.');
    }
    $old = cs_get_report($db, $week);
    $metrics = [];
    foreach ((is_array($in['metrics'] ?? null) ? $in['metrics'] : []) as $k => $m) {
        $k = preg_replace('/[^A-Za-z0-9_]/', '', (string) $k);
        if ($k === '') {
            continue;
        }
        $metrics[$k] = is_array($m)
            ? ['value' => is_numeric($m['value'] ?? null) ? $m['value'] + 0 : null, 'change' => is_numeric($m['change'] ?? null) ? $m['change'] + 0 : null]
            : ['value' => is_numeric($m) ? $m + 0 : null, 'change' => null];
    }
    $str = fn($v, $max = 4000) => substr(is_scalar($v) ? trim((string) $v) : '', 0, $max);
    $list = fn($v) => array_values(array_filter(is_array($v) ? $v : [], 'is_array'));
    $topPosts = array_map(fn($t) => ['title' => $str($t['title'] ?? '', 300), 'url' => preg_match('#^https://#i', (string) ($t['url'] ?? '')) ? (string) $t['url'] : '',
        'format' => $str($t['format'] ?? '', 20), 'metric' => $str($t['metric'] ?? '', 120)], array_slice($list($in['topPosts'] ?? []), 0, 20));
    $recs = array_map(fn($r) => ['title' => $str($r['title'] ?? '', 300), 'why' => $str($r['why'] ?? ''),
        'format' => $str($r['format'] ?? '', 20), 'pillar' => $str($r['pillar'] ?? '', 80)], array_slice($list($in['recommendations'] ?? []), 0, 20));
    $now = cs_now();
    $r = [
        'week' => $week,
        'periodStart' => $str($in['periodStart'] ?? '', 10),
        'periodEnd' => $str($in['periodEnd'] ?? '', 10),
        'summary' => $str($in['summary'] ?? '', 8000),
        'metrics' => (object) $metrics,
        'topPosts' => $topPosts,
        'insights' => array_values(array_map(fn($x) => $str($x, 1000), array_filter(is_array($in['insights'] ?? null) ? $in['insights'] : [], 'is_scalar'))),
        'recommendations' => $recs,
        'by' => $actor === 'you' ? 'you' : $actor,
        'example' => false,
        'createdAt' => $old['createdAt'] ?? $now,
        'updatedAt' => $now,
    ];
    $db->prepare('INSERT INTO reports (week, doc, updated_at) VALUES (?, ?, ?) ON CONFLICT(week) DO UPDATE SET doc = excluded.doc, updated_at = excluded.updated_at')
        ->execute([$week, json_encode($r, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE), $now]);
    return ['id' => $week] + $r;
}

// ---------- example data (loaded once, on the first visit) ----------

function cs_seed(PDO $db): void
{
    $h = fn($at, $by, $action, $to, $from = null, $note = null) => array_filter(
        ['at' => $at, 'by' => $by, 'action' => $action, 'from' => $from, 'to' => $to, 'note' => $note], fn($v) => $v !== null);
    $post = function (string $id, array $p) use ($db) {
        $p += ['format' => '', 'pillar' => '', 'hook' => '', 'summary' => '', 'reasoning' => '', 'sourceUrl' => '', 'week' => '2026-W49',
            'scheduledDate' => '', 'caption' => '', 'script' => '', 'assets' => [], 'feedback' => [], 'example' => true];
        $p['createdAt'] = $p['history'][0]['at'];
        $p['updatedAt'] = end($p['history'])['at'];
        cs_save_post($db, ['id' => $id] + $p);
    };

    $post('ex-pricing-carousel', [
        'title' => '5 signs your pricing is costing you clients', 'format' => 'carousel', 'pillar' => 'Business',
        'hook' => "If you hear 'let me think about it' a lot, read this.",
        'summary' => 'Slide-by-slide breakdown of pricing red flags for private-practice SLPs, ending with one fix to try this week.',
        'reasoning' => 'Carousels about pricing earned 2.3× the average saves over the last 4 weeks.',
        'source' => 'data-analyst', 'status' => 'idea', 'reportId' => '2026-W48', 'reportRec' => 0,
        'history' => [$h('2026-11-29T14:10:00Z', 'data-analyst', 'created', 'idea')],
    ]);
    $post('ex-day-in-life-reel', [
        'title' => 'A day in my life as an AAC specialist', 'format' => 'reel', 'pillar' => 'Behind the scenes',
        'hook' => 'Nobody told me AAC evals would look like this.',
        'summary' => 'Fast-cut reel from morning device prep to a family coaching call, with on-screen captions.',
        'reasoning' => 'Day-in-the-life reels from two other SLP accounts got 5–8× their usual views this month.',
        'source' => 'ig-scout', 'sourceUrl' => 'https://www.instagram.com/p/example-day-in-life/', 'status' => 'idea',
        'history' => [$h('2026-11-29T15:30:00Z', 'ig-scout', 'created', 'idea')],
    ]);
    $post('ex-myth-reel', [
        'title' => "Myth: AAC stops kids from talking", 'format' => 'reel', 'pillar' => 'AAC myths',
        'hook' => "\"If we give him a device, he'll never talk.\" Let's talk about that.",
        'summary' => 'Myth-busting reel with the research in plain words.',
        'reasoning' => 'Myth posts drive the most shares from parents.',
        'source' => 'ig-scout', 'sourceUrl' => 'https://www.instagram.com/p/example-aac-myth/', 'status' => 'needs_revision',
        'feedback' => [['at' => '2026-11-28T18:05:00Z', 'by' => 'you', 'kind' => 'revision', 'text' => 'Lead with a parent story instead of the research. Keep it under 30 seconds.']],
        'history' => [$h('2026-11-27T16:00:00Z', 'ig-scout', 'created', 'idea'),
            $h('2026-11-28T18:05:00Z', 'you', 'status', 'needs_revision', 'idea', 'Lead with a parent story instead of the research. Keep it under 30 seconds.')],
    ]);
    $post('ex-core-words-static', [
        'title' => '10 core words to model this week', 'format' => 'static', 'pillar' => 'Tips',
        'hook' => 'Save this for your next session.',
        'summary' => 'Printable-style graphic of 10 core words, with one example phrase each.',
        'reasoning' => 'Save-worthy single graphics had the best save rate in W47 and W48.',
        'source' => 'data-analyst', 'status' => 'approved', 'scheduledDate' => '2026-12-04',
        'history' => [$h('2026-11-26T14:00:00Z', 'data-analyst', 'created', 'idea'), $h('2026-11-27T17:20:00Z', 'you', 'status', 'approved', 'idea')],
    ]);
    $post('ex-iep-carousel', [
        'title' => 'How to ask for AAC in an IEP meeting', 'format' => 'carousel', 'pillar' => 'Advocacy',
        'hook' => 'Bring these 4 sentences to your next IEP meeting.',
        'summary' => 'Scripts parents can use word for word, one per slide.',
        'source' => 'you', 'status' => 'drafting', 'scheduledDate' => '2026-12-02',
        'script' => "Slide 1: Bring these 4 sentences to your next IEP meeting\nSlide 2: \"I'd like to request an AAC evaluation.\"\nSlide 3: …",
        'history' => [$h('2026-11-25T19:00:00Z', 'you', 'created', 'approved'), $h('2026-11-28T15:00:00Z', 'creator', 'status', 'drafting', 'approved')],
    ]);
    $post('ex-gestalt-reel', [
        'title' => 'What is gestalt language processing?', 'format' => 'reel', 'pillar' => 'Education',
        'hook' => 'If your child talks in movie lines, this is for you.',
        'summary' => '30-second explainer with three examples of gestalts.',
        'reasoning' => 'GLP posts brought in the most new followers in W48.',
        'source' => 'data-analyst', 'status' => 'review', 'scheduledDate' => '2026-12-01',
        'caption' => "If your child repeats lines from movies, songs or shows, that might be gestalt language processing. Here's what it is, and how to respond. Save this one for later.",
        'script' => "0–3s: Hook on screen\n3–15s: What a gestalt is, with 3 examples\n15–30s: One way to respond today",
        'assets' => [['label' => 'Canva design', 'url' => 'https://www.canva.com/design/example-gestalt']],
        'history' => [$h('2026-11-24T14:00:00Z', 'data-analyst', 'created', 'idea'), $h('2026-11-24T20:00:00Z', 'you', 'status', 'approved', 'idea'),
            $h('2026-11-25T15:00:00Z', 'creator', 'status', 'drafting', 'approved'), $h('2026-11-29T13:00:00Z', 'creator', 'status', 'review', 'drafting')],
    ]);
    $post('ex-workshop-story', [
        'title' => 'December workshop: last call', 'format' => 'story', 'pillar' => 'Promotion',
        'hook' => 'Doors close Friday.',
        'summary' => '3-frame story with a countdown sticker and the link.',
        'source' => 'you', 'status' => 'scheduled', 'scheduledDate' => '2026-12-03',
        'caption' => 'Last call for the December workshop. Link in the sticker.',
        'history' => [$h('2026-11-23T18:00:00Z', 'you', 'created', 'approved'), $h('2026-11-24T15:00:00Z', 'creator', 'status', 'drafting', 'approved'),
            $h('2026-11-26T15:00:00Z', 'creator', 'status', 'review', 'drafting'), $h('2026-11-27T17:00:00Z', 'you', 'status', 'scheduled', 'review')],
    ]);
    $post('ex-devices-carousel', [
        'title' => '3 AAC apps I recommend most (and who they fit)', 'format' => 'carousel', 'pillar' => 'Education',
        'summary' => 'One slide per app, with who it fits best.',
        'source' => 'data-analyst', 'status' => 'posted', 'week' => '2026-W48', 'scheduledDate' => '2026-11-26',
        'postedUrl' => 'https://www.instagram.com/p/example-aac-apps/',
        'history' => [$h('2026-11-18T14:00:00Z', 'data-analyst', 'created', 'idea'), $h('2026-11-18T20:00:00Z', 'you', 'status', 'approved', 'idea'),
            $h('2026-11-20T15:00:00Z', 'creator', 'status', 'review', 'drafting'), $h('2026-11-21T17:00:00Z', 'you', 'status', 'scheduled', 'review'),
            $h('2026-11-26T16:00:00Z', 'publisher', 'status', 'posted', 'scheduled')],
    ]);
    $post('ex-trend-dance', [
        'title' => 'Trending dance with AAC captions', 'format' => 'reel', 'pillar' => 'Trends',
        'summary' => 'Hop on the trending audio with AAC facts as captions.',
        'reasoning' => 'This audio is up 400% this week.',
        'source' => 'ig-scout', 'sourceUrl' => 'https://www.instagram.com/p/example-trend/', 'status' => 'rejected',
        'feedback' => [['at' => '2026-11-27T17:30:00Z', 'by' => 'you', 'kind' => 'rejection', 'text' => "Off-brand for us. We don't do trend dances."]],
        'history' => [$h('2026-11-27T16:00:00Z', 'ig-scout', 'created', 'idea'),
            $h('2026-11-27T17:30:00Z', 'you', 'status', 'rejected', 'idea', "Off-brand for us. We don't do trend dances.")],
    ]);

    $report = [
        'week' => '2026-W48', 'periodStart' => '2026-11-23', 'periodEnd' => '2026-11-29',
        'summary' => 'Reach rose 12% on the back of two GLP reels. Saves jumped 22%, mostly from the AAC apps carousel. Shares dipped a little, so next week leans on shareable myth-busting and save-worthy tips.',
        'metrics' => [
            'followers' => ['value' => 12840, 'change' => 1.4], 'reach' => ['value' => 48200, 'change' => 12],
            'impressions' => ['value' => 71500, 'change' => 8], 'engagementRate' => ['value' => 4.6, 'change' => 0.3],
            'saves' => ['value' => 930, 'change' => 22], 'shares' => ['value' => 412, 'change' => -6],
            'profileVisits' => ['value' => 1710, 'change' => 9], 'linkClicks' => ['value' => 286, 'change' => 4],
        ],
        'topPosts' => [
            ['title' => '3 AAC apps I recommend most', 'url' => 'https://www.instagram.com/p/example-aac-apps/', 'format' => 'carousel', 'metric' => '612 saves'],
            ['title' => 'Is it echolalia or a gestalt?', 'url' => 'https://www.instagram.com/p/example-glp/', 'format' => 'reel', 'metric' => '31k views'],
        ],
        'insights' => ['Reels under 20 seconds held viewers 2× longer than longer reels.', 'Carousels with a "save this" last slide got 40% more saves.', 'Tuesday and Thursday mornings beat every other slot.'],
        'recommendations' => [
            ['title' => '5 signs your pricing is costing you clients', 'why' => 'Business carousels earn the most saves from SLP followers.', 'format' => 'carousel', 'pillar' => 'Business'],
            ['title' => 'GLP part 2: how to respond to gestalts', 'why' => 'The GLP reel was the top reach driver; a follow-up keeps the momentum.', 'format' => 'reel', 'pillar' => 'Education'],
            ['title' => 'Parent quote graphic: "She said her first word with AAC"', 'why' => 'Story-led posts get shared by parents, which helps the dip in shares.', 'format' => 'static', 'pillar' => 'Stories'],
        ],
        'by' => 'data-analyst', 'example' => true, 'createdAt' => '2026-11-29T14:00:00Z', 'updatedAt' => '2026-11-29T14:00:00Z',
    ];
    $db->prepare('INSERT OR REPLACE INTO reports (week, doc, updated_at) VALUES (?, ?, ?)')
        ->execute(['2026-W48', json_encode($report, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE), $report['updatedAt']]);
}
