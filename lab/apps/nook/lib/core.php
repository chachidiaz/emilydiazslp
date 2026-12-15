<?php
// Nook: storage and rules. Spaces, lists, tasks, subtasks, activity, docs and saved views live in
// data/nook.sqlite. The screens (app.js via api.php), the HTTP API and the MCP server (mcp.php)
// all go through the functions here, so Nook Bot sees exactly what Chachi and Emily see.

declare(strict_types=1);

require_once __DIR__ . '/dash.php';

require_once __DIR__ . '/../../deadlines/lib/auth.php'; // shared lab login (one password for the lab)

const NK_TZ = 'America/Chicago'; // New Braunfels, TX
const NK_STATUSES = ['todo' => 'To do', 'in_progress' => 'In progress', 'review' => 'Review', 'done' => 'Done'];
// Each list has its own statuses (lists.statuses), in order. The first is where new tasks start; the one with
// id "done" is the closed status (it can be renamed, not removed) and always comes last.
const NK_STATUS_DEFAULT = [['id' => 'todo', 'name' => 'To do', 'color' => 'neutral'], ['id' => 'in_progress', 'name' => 'In progress', 'color' => 'coral'],
    ['id' => 'review', 'name' => 'Review', 'color' => 'butter'], ['id' => 'done', 'name' => 'Done', 'color' => 'sage']];
const NK_STATUS_COLORS = ['neutral', 'coral', 'butter', 'tan', 'sage', 'mauve', 'maroon'];
const NK_PRIORITIES = ['urgent' => 'Urgent', 'high' => 'High', '' => 'None'];
const NK_PEOPLE = [
    'chachi' => ['id' => 'chachi', 'name' => 'Chachi', 'initial' => 'C', 'role' => 'Admin', 'bot' => false],
    'emily' => ['id' => 'emily', 'name' => 'Emily', 'initial' => 'E', 'role' => 'Owner', 'bot' => false],
    'bot' => ['id' => 'bot', 'name' => 'Nook Bot', 'initial' => 'AI', 'role' => 'AI helper', 'bot' => true],
];
const NK_COVERS = ['gift', 'page', 'envelope', 'camera', 'chart', 'calendar', 'heart', 'star'];
// Icons and colors a space can have (the icon names match the screens' icon set).
const NK_SPACE_ICONS = ['megaphone', 'people', 'briefcase', 'globe', 'heart', 'star', 'book', 'cal', 'chart', 'gift', 'camera', 'mail', 'chat', 'home', 'spark', 'folder'];
const NK_SPACE_COLORS = ['coral', 'sage', 'mauve', 'tan', 'maroon', 'butter'];
const NK_BLOCK_TYPES = ['text', 'heading', 'todo', 'bullet', 'number', 'toggle', 'callout', 'banner', 'quote', 'pullquote', 'code', 'divider', 'image', 'db', 'task'];

class NkError extends Exception
{
    public function __construct(string $message, public int $status = 400)
    {
        parent::__construct($message);
    }
}

function nk_db(): PDO
{
    static $db = null;
    if ($db) {
        return $db;
    }
    $dir = dirname(__DIR__) . '/data';
    if (!is_dir($dir)) {
        mkdir($dir, 0755, true);
    }
    $db = new PDO('sqlite:' . $dir . '/nook.sqlite');
    $db->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
    $db->setAttribute(PDO::ATTR_DEFAULT_FETCH_MODE, PDO::FETCH_ASSOC);
    $db->exec('PRAGMA busy_timeout = 5000');
    $db->exec('PRAGMA journal_mode = WAL');
    $db->exec(<<<SQL
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT);
CREATE TABLE IF NOT EXISTS spaces (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, color TEXT NOT NULL, icon TEXT NOT NULL, sort INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS lists (
  id TEXT PRIMARY KEY, space_id TEXT NOT NULL, name TEXT NOT NULL, folder TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT '', doc_id TEXT, sort INTEGER NOT NULL DEFAULT 0, archived INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS tasks (
  id TEXT PRIMARY KEY, list_id TEXT NOT NULL, title TEXT NOT NULL, description TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'todo', priority TEXT NOT NULL DEFAULT '', assignee TEXT NOT NULL DEFAULT '',
  due TEXT, platform TEXT NOT NULL DEFAULT '', est_hours REAL, tags TEXT NOT NULL DEFAULT '[]',
  doc_id TEXT, cover TEXT NOT NULL DEFAULT '', custom TEXT NOT NULL DEFAULT '{}', sort REAL NOT NULL DEFAULT 0,
  created_by TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL, updated_at TEXT NOT NULL, done_at TEXT
);
CREATE INDEX IF NOT EXISTS tasks_list ON tasks (list_id);
CREATE INDEX IF NOT EXISTS tasks_status ON tasks (status);
CREATE TABLE IF NOT EXISTS subtasks (
  id TEXT PRIMARY KEY, task_id TEXT NOT NULL, title TEXT NOT NULL, done INTEGER NOT NULL DEFAULT 0, sort INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS subtasks_task ON subtasks (task_id);
CREATE TABLE IF NOT EXISTS activity (
  id TEXT PRIMARY KEY, task_id TEXT, doc_id TEXT, person TEXT NOT NULL, kind TEXT NOT NULL,
  text TEXT NOT NULL, created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS activity_task ON activity (task_id);
CREATE INDEX IF NOT EXISTS activity_doc ON activity (doc_id);
CREATE TABLE IF NOT EXISTS docs (
  id TEXT PRIMARY KEY, space_id TEXT, title TEXT NOT NULL, blocks TEXT NOT NULL DEFAULT '[]',
  sort INTEGER NOT NULL DEFAULT 0, created_by TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL,
  updated_by TEXT NOT NULL DEFAULT '', updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS folders (
  id TEXT PRIMARY KEY, space_id TEXT NOT NULL, name TEXT NOT NULL, sort INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS views (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, filters TEXT NOT NULL DEFAULT '{}', pinned INTEGER NOT NULL DEFAULT 0,
  sort INTEGER NOT NULL DEFAULT 0
);
SQL);
    nk_seed($db);
    nk_migrate($db);
    return $db;
}

// Small schema and data upgrades for databases made by an older Nook.
function nk_add_col(PDO $db, string $table, string $col, string $def): void
{
    $cols = array_column($db->query("PRAGMA table_info($table)")->fetchAll(), 'name');
    if (!in_array($col, $cols, true)) $db->exec("ALTER TABLE $table ADD COLUMN $col $def");
}

function nk_migrate(PDO $db): void
{
    nk_dash_migrate($db);
    $db->exec("CREATE TABLE IF NOT EXISTS projects (id TEXT PRIMARY KEY, space_id TEXT NOT NULL, folder_id TEXT NOT NULL DEFAULT '',
        name TEXT NOT NULL, sort INTEGER NOT NULL DEFAULT 0, default_view TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL)");
    $db->exec("CREATE TABLE IF NOT EXISTS files (id TEXT PRIMARY KEY, task_id TEXT NOT NULL, field_id TEXT NOT NULL, name TEXT NOT NULL,
        mime TEXT NOT NULL, size INTEGER NOT NULL, path TEXT NOT NULL, created_by TEXT NOT NULL, created_at TEXT NOT NULL)");
    nk_add_col($db, 'lists', 'project_id', "TEXT NOT NULL DEFAULT ''");
    nk_add_col($db, 'lists', 'default_view', "TEXT NOT NULL DEFAULT ''");
    nk_add_col($db, 'folders', 'default_view', "TEXT NOT NULL DEFAULT ''");
    nk_add_col($db, 'spaces', 'default_view', "TEXT NOT NULL DEFAULT ''");
    nk_add_col($db, 'docs', 'folder_id', "TEXT NOT NULL DEFAULT ''");
    nk_add_col($db, 'views', 'scope', "TEXT NOT NULL DEFAULT ''");
    nk_add_col($db, 'views', 'owner', "TEXT NOT NULL DEFAULT ''");
    nk_add_col($db, 'folders', 'board', "TEXT NOT NULL DEFAULT ''");
    nk_add_col($db, 'docs', 'list_id', "TEXT NOT NULL DEFAULT ''");
    nk_add_col($db, 'docs', 'project_id', "TEXT NOT NULL DEFAULT ''");
    nk_add_col($db, 'files', 'list_id', "TEXT NOT NULL DEFAULT ''");
    nk_add_col($db, 'lists', 'statuses', "TEXT NOT NULL DEFAULT ''");
    nk_add_col($db, 'tasks', 'parent_id', "TEXT NOT NULL DEFAULT ''");
    nk_add_col($db, 'tasks', 'desc_blocks', "TEXT NOT NULL DEFAULT ''");
    if (nk_setting($db, 'subtasks_v2') === null) nk_migrate_subtasks($db);
    $hadLayouts = in_array('fields', array_column($db->query('PRAGMA table_info(lists)')->fetchAll(), 'name'), true);
    nk_add_col($db, 'lists', 'fields', "TEXT NOT NULL DEFAULT ''");
    $cols = array_column($db->query('PRAGMA table_info(lists)')->fetchAll(), 'name');
    if (!in_array('hide_everything', $cols, true)) {
        $db->exec('ALTER TABLE lists ADD COLUMN hide_everything INTEGER NOT NULL DEFAULT 0');
    }
    if (!in_array('stage', $cols, true)) {
        $db->exec("ALTER TABLE lists ADD COLUMN stage TEXT NOT NULL DEFAULT ''");
        $db->exec("ALTER TABLE lists ADD COLUMN record TEXT NOT NULL DEFAULT '{}'");
    }
    $scols = array_column($db->query('PRAGMA table_info(spaces)')->fetchAll(), 'name');
    if (!in_array('kind', $scols, true)) {
        $db->exec("ALTER TABLE spaces ADD COLUMN kind TEXT NOT NULL DEFAULT 'tasks'");
        $db->exec("ALTER TABLE spaces ADD COLUMN board TEXT NOT NULL DEFAULT ''");
    }
    if (!$hadLayouts && nk_setting($db, 'fields') !== null) {
        // Fields used to show on every task. Now each list has its own: start every list with the
        // built-in fields plus every custom field there was.
        $keys = array_merge(NK_LAYOUT_DEFAULT, array_map(fn ($f) => 'cf:' . $f['id'], nk_fields($db)));
        $db->prepare('UPDATE lists SET fields = ?')->execute([json_encode($keys)]);
    }
    if (nk_setting($db, 'clients_v1') === null) {
        // Client Hub becomes a client board (its lists become clients at the first stage), and a
        // "Business clients" board is added next to it.
        $db->beginTransaction();
        $st = $db->prepare('SELECT 1 FROM spaces WHERE id = ?');
        $old = $db->query("SELECT kind FROM spaces WHERE id = 'client'")->fetchColumn();
        if ($old !== false && $old !== 'clients') {
            $board = nk_default_board();
            $db->prepare("UPDATE spaces SET kind = 'clients', board = ? WHERE id = 'client'")->execute([json_encode($board, JSON_UNESCAPED_UNICODE)]);
            $db->prepare("UPDATE lists SET stage = ? WHERE space_id = 'client' AND stage = ''")->execute([$board['stages'][0]['id']]);
        }
        nk_set_setting($db, 'clients_v1', '1');
        $db->commit();
        $st->execute(['business-clients']);
        if (!$st->fetchColumn()) nk_create_space($db, ['name' => 'Business clients', 'icon' => 'briefcase', 'color' => 'coral', 'kind' => 'clients']);
    }
    if (nk_setting($db, 'branches_v1') === null) nk_migrate_branches($db);
    if (nk_setting($db, 'fields') === null) {
        // Custom fields used to be free-form names on each task. Turn every name in use into a text field,
        // and key each task's values by the new field's id.
        $byName = [];
        $rows = $db->query("SELECT id, custom FROM tasks WHERE custom NOT IN ('', '{}', '[]')")->fetchAll();
        foreach ($rows as $r) {
            foreach ((array) (json_decode($r['custom'], true) ?: []) as $k => $v) {
                $lk = mb_strtolower((string) $k);
                if (!isset($byName[$lk]) && count($byName) < NK_MAX_FIELDS) $byName[$lk] = ['id' => nk_uid(), 'name' => mb_substr((string) $k, 0, 40), 'type' => 'text', 'options' => []];
            }
        }
        $db->beginTransaction();
        foreach ($rows as $r) {
            $c = [];
            foreach ((array) (json_decode($r['custom'], true) ?: []) as $k => $v) {
                $f = $byName[mb_strtolower((string) $k)] ?? null;
                if ($f && (string) $v !== '') $c[$f['id']] = mb_substr((string) $v, 0, 200);
            }
            $db->prepare('UPDATE tasks SET custom = ? WHERE id = ?')->execute([json_encode((object) $c, JSON_UNESCAPED_UNICODE), $r['id']]);
        }
        nk_set_setting($db, 'fields', json_encode(array_values($byName), JSON_UNESCAPED_UNICODE));
        $db->commit();
    }
}

// ---------- fields: custom field definitions, renamed field labels ----------

const NK_MAX_FIELDS = 80;
const NK_FIELD_TYPES = ['text' => 'Text', 'paragraph' => 'Paragraph', 'number' => 'Number', 'money' => 'Money', 'url' => 'URL', 'email' => 'Email',
    'select' => 'Dropdown', 'labels' => 'Labels', 'person' => 'Person', 'date' => 'Date', 'file' => 'File upload', 'location' => 'Location',
    'checkbox' => 'Checkbox'];
// The built-in task fields a list shows by default, in order. A list can remove any of them.
const NK_LAYOUT_DEFAULT = ['status', 'priority', 'assignee', 'due', 'platform', 'est_hours', 'tags', 'doc', 'cover'];
const NK_VIEW_MODES = ['list', 'gallery', 'kanban'];
// Built-in task fields whose label can be renamed.
const NK_BUILTIN_FIELDS = ['title' => 'Title', 'status' => 'Status', 'priority' => 'Priority', 'assignee' => 'Assignee', 'due' => 'Due date',
    'list' => 'List', 'space' => 'Space', 'folder' => 'Folder', 'platform' => 'Platform', 'est_hours' => 'Est. hours', 'tags' => 'Tags',
    'doc' => 'Linked doc', 'cover' => 'Cover', 'created_at' => 'Created', 'updated_at' => 'Updated'];

function nk_fields(PDO $db): array
{
    return json_decode(nk_setting($db, 'fields', '[]'), true) ?: [];
}

function nk_field_names(PDO $db): array
{
    return json_decode(nk_setting($db, 'field_names', '{}'), true) ?: [];
}

// A custom field by id or name (case-insensitive).
function nk_find_field(PDO $db, $ref): array
{
    $ref = trim((string) $ref);
    foreach (nk_fields($db) as $f) {
        if ($f['id'] === $ref || mb_strtolower($f['name']) === mb_strtolower($ref)) return $f;
    }
    $names = array_column(nk_fields($db), 'name');
    throw new NkError("No custom field called \"$ref\"." . ($names ? ' Fields: ' . implode(', ', $names) . '.' : ' Add fields on the Nook screens first.'), 404);
}

// One value for a custom field, checked against its type. '' (or [] for labels and files) clears it.
function nk_field_value(array $f, $v)
{
    if ($f['type'] === 'labels') {
        $vals = is_array($v) ? $v : (is_scalar($v) && trim((string) $v) !== '' ? explode(',', (string) $v) : []);
        $out = [];
        foreach ($vals as $x) {
            $x = mb_substr(trim(is_scalar($x) ? (string) $x : ''), 0, 40);
            if ($x === '') continue;
            foreach ($f['options'] as $o) {
                if (mb_strtolower($o) === mb_strtolower($x)) $x = $o;
            }
            if (!in_array($x, $out, true)) $out[] = $x;
        }
        return array_slice($out, 0, 30);
    }
    if ($f['type'] === 'file') {
        // Files are added by uploading; here only the ones to keep are sent ([{id}] or [id]).
        $ids = [];
        foreach (is_array($v) ? $v : [] as $x) {
            $id = is_array($x) ? (string) ($x['id'] ?? '') : (string) $x;
            if (preg_match('/^[a-z0-9]{6,24}$/', $id)) $ids[] = $id;
        }
        return $ids;
    }
    if ($v === null || $v === false && $f['type'] !== 'checkbox') return '';
    $v = is_bool($v) ? ($v ? '1' : '') : trim((string) (is_scalar($v) ? $v : ''));
    if ($v === '') return '';
    switch ($f['type']) {
        case 'number':
            if (!is_numeric($v)) throw new NkError("{$f['name']} takes a number.");
            return (string) (0 + $v);
        case 'money':
            $n = str_replace([',', '$', ' '], '', $v);
            if (!is_numeric($n)) throw new NkError("{$f['name']} takes an amount, like 450 or 1,200.50.");
            return number_format((float) $n, 2, '.', '');
        case 'paragraph':
            return mb_substr($v, 0, 4000);
        case 'url':
            if (!preg_match('#^[a-z][a-z0-9+.-]*://#i', $v)) $v = 'https://' . $v;
            if (!filter_var($v, FILTER_VALIDATE_URL) || !preg_match('#^https?://#i', $v)) throw new NkError("{$f['name']} needs a web address, like example.com.");
            return mb_substr($v, 0, 500);
        case 'email':
            if (!filter_var($v, FILTER_VALIDATE_EMAIL)) throw new NkError("{$f['name']} needs an email address.");
            return mb_substr($v, 0, 200);
        case 'person':
            return nk_person($v);
        case 'date':
            return (string) nk_date($v);
        case 'checkbox':
            return in_array(mb_strtolower($v), ['0', 'false', 'no', 'off'], true) ? '' : '1';
        case 'select':
            foreach ($f['options'] as $o) {
                if (mb_strtolower($o) === mb_strtolower($v)) return $o;
            }
            return mb_substr($v, 0, 40); // a new option; nk_shape_task adds it to the field
        default:
            return mb_substr($v, 0, 200);
    }
}

// Save the field definitions and the renamed labels. Values of removed fields are dropped from tasks,
// and values that no longer fit a changed type are cleared.
function nk_save_fields(PDO $db, array $b): array
{
    if (array_key_exists('fields', $b)) {
        $old = nk_index(nk_fields($db));
        $out = [];
        $seen = [];
        foreach (array_slice((array) $b['fields'], 0, NK_MAX_FIELDS) as $f) {
            if (!is_array($f)) continue;
            $name = nk_text($f['name'] ?? '', 40, 'field name', true);
            if (isset($seen[mb_strtolower($name)])) throw new NkError("Two fields are called \"$name\". Give each its own name.");
            $seen[mb_strtolower($name)] = true;
            $type = (string) ($f['type'] ?? 'text');
            if (!isset(NK_FIELD_TYPES[$type])) throw new NkError('Field type must be one of: ' . implode(', ', array_keys(NK_FIELD_TYPES)) . '.');
            $opts = [];
            if ($type === 'select' || $type === 'labels') {
                foreach ((array) ($f['options'] ?? []) as $o) {
                    $o = nk_text(is_scalar($o) ? $o : '', 40, 'option');
                    if ($o !== '' && !in_array(mb_strtolower($o), array_map('mb_strtolower', $opts), true)) $opts[] = $o;
                }
                $opts = array_slice($opts, 0, 60);
            }
            $id = (string) ($f['id'] ?? '');
            $out[] = ['id' => isset($old[$id]) ? $id : nk_uid(), 'name' => $name, 'type' => $type, 'options' => $opts];
        }
        $new = nk_index($out);
        $changed = array_filter($old, fn ($o) => !isset($new[$o['id']]) || $new[$o['id']]['type'] !== $o['type'] || $new[$o['id']]['options'] !== $o['options']);
        $db->beginTransaction();
        if ($changed) {
            foreach ($db->query("SELECT id, custom FROM tasks WHERE custom NOT IN ('', '{}', '[]')")->fetchAll() as $r) {
                $c = json_decode($r['custom'], true) ?: [];
                $n = [];
                foreach ($c as $k => $v) {
                    if (!isset($new[$k])) continue;
                    if ($new[$k]['type'] === 'file' || $old[$k]['type'] === 'file') { if ($new[$k]['type'] === $old[$k]['type']) $n[$k] = $v; continue; }
                    if ($new[$k]['type'] === 'labels' && !is_array($v)) $v = [$v];
                    if ($new[$k]['type'] !== 'labels' && is_array($v)) $v = implode(', ', $v);
                    try { $v = nk_field_value($new[$k], $v); } catch (NkError $e) { $v = ''; }
                    if ($v !== '' && $v !== []) $n[$k] = $v;
                }
                if ($n != $c) $db->prepare('UPDATE tasks SET custom = ? WHERE id = ?')->execute([json_encode((object) $n, JSON_UNESCAPED_UNICODE), $r['id']]);
            }
        }
        nk_set_setting($db, 'fields', json_encode($out, JSON_UNESCAPED_UNICODE));
        $gone = array_diff(array_keys($old), array_keys($new));
        if ($gone) {
            foreach ($db->query("SELECT id, fields FROM lists WHERE fields != ''")->fetchAll() as $r) {
                $keys = json_decode($r['fields'], true) ?: [];
                $keep = array_values(array_filter($keys, fn ($k) => !in_array(substr($k, 3), $gone, true) || !str_starts_with($k, 'cf:')));
                if ($keep !== $keys) $db->prepare('UPDATE lists SET fields = ? WHERE id = ?')->execute([json_encode($keep), $r['id']]);
            }
            $files = $db->prepare('SELECT * FROM files WHERE field_id = ?');
            foreach ($gone as $g) { $files->execute([$g]); foreach ($files->fetchAll() as $fr) nk_delete_file_row($db, $fr); }
        }
        $db->commit();
    }
    if (array_key_exists('names', $b)) {
        $names = [];
        foreach ((array) $b['names'] as $k => $v) {
            $v = nk_text(is_scalar($v) ? $v : '', 40, 'field name');
            if (isset(NK_BUILTIN_FIELDS[$k]) && $v !== '' && $v !== NK_BUILTIN_FIELDS[$k]) $names[$k] = $v;
        }
        nk_set_setting($db, 'field_names', json_encode((object) $names, JSON_UNESCAPED_UNICODE));
    }
    return ['fields' => nk_fields($db), 'field_names' => nk_field_names($db) ?: new stdClass()];
}

// ---------- field templates: a saved set of fields to give other lists ----------

function nk_field_templates(PDO $db): array
{
    return json_decode(nk_setting($db, 'field_templates', '[]'), true) ?: [];
}

function nk_clean_layout(PDO $db, $keys): array
{
    $ids = array_column(nk_fields($db), 'id');
    $out = [];
    foreach (array_slice((array) $keys, 0, 80) as $k) {
        $k = (string) $k;
        if ((in_array($k, NK_LAYOUT_DEFAULT, true) || (str_starts_with($k, 'cf:') && in_array(substr($k, 3), $ids, true))) && !in_array($k, $out, true)) $out[] = $k;
    }
    return $out;
}

function nk_save_field_templates(PDO $db, $items): array
{
    $out = [];
    foreach (array_slice((array) $items, 0, 40) as $t) {
        if (!is_array($t)) continue;
        $id = (string) ($t['id'] ?? '');
        $out[] = ['id' => preg_match('/^[a-z0-9]{6,24}$/', $id) ? $id : nk_uid(), 'name' => nk_text($t['name'] ?? '', 40, 'template name', true),
            'fields' => nk_clean_layout($db, $t['fields'] ?? [])];
    }
    nk_set_setting($db, 'field_templates', json_encode($out, JSON_UNESCAPED_UNICODE));
    return $out;
}

// ---------- files in "File upload" fields (kept in data/files, which the web can't reach) ----------

function nk_files_dir(): string
{
    $dir = dirname(__DIR__) . '/data/files';
    if (!is_dir($dir)) mkdir($dir, 0755, true);
    return $dir;
}

function nk_add_file(PDO $db, string $taskId, string $fieldRef, array $file, string $by): array
{
    $t = nk_get_task($db, $taskId);
    $f = nk_find_field($db, $fieldRef);
    if ($f['type'] !== 'file') throw new NkError("{$f['name']} isn't a file field.");
    if (($file['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_OK) throw new NkError("The file didn't upload. Files can be up to 20 MB.");
    if ($file['size'] > 20 * 1024 * 1024) throw new NkError('That file is over 20 MB.');
    $name = mb_substr(preg_replace('/[\x00-\x1f\/\\\\]+/', '', (string) ($file['name'] ?? 'file')) ?: 'file', 0, 120);
    $mime = (new finfo(FILEINFO_MIME_TYPE))->file($file['tmp_name']) ?: 'application/octet-stream';
    $id = nk_uid();
    if (!move_uploaded_file($file['tmp_name'], nk_files_dir() . '/' . $id)) throw new NkError("Couldn't save the file on the server.", 500);
    $db->prepare('INSERT INTO files (id, task_id, field_id, name, mime, size, path, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
        ->execute([$id, $t['id'], $f['id'], $name, $mime, (int) $file['size'], $id, $by, nk_now()]);
    $cur = (array) (((array) $t['custom'])[$f['id']] ?? []);
    $cur[] = ['id' => $id];
    nk_add_activity($db, $by, 'event', "added the file $name", $t['id']);
    return nk_update_task($db, $t['id'], ['custom' => [$f['id'] => $cur]], $by);
}

function nk_get_file(PDO $db, string $id): array
{
    $st = $db->prepare('SELECT * FROM files WHERE id = ?');
    $st->execute([$id]);
    $r = $st->fetch();
    if (!$r) throw new NkError('No file with that id.', 404);
    return $r;
}

function nk_delete_file_row(PDO $db, array $r): void
{
    @unlink(nk_files_dir() . '/' . basename($r['path']));
    $db->prepare('DELETE FROM files WHERE id = ?')->execute([$r['id']]);
}

// ---------- projects (inside a space, or inside a folder; they hold lists) ----------

function nk_project_out(array $r): array
{
    return ['id' => $r['id'], 'space_id' => $r['space_id'], 'folder_id' => $r['folder_id'], 'name' => $r['name'],
        'sort' => (int) $r['sort'], 'default_view' => $r['default_view']];
}

function nk_projects(PDO $db): array
{
    return array_map('nk_project_out', $db->query('SELECT * FROM projects ORDER BY sort, name COLLATE NOCASE')->fetchAll());
}

function nk_get_project(PDO $db, string $id): array
{
    $st = $db->prepare('SELECT * FROM projects WHERE id = ?');
    $st->execute([$id]);
    $r = $st->fetch();
    if (!$r) throw new NkError('No project with that id.', 404);
    return nk_project_out($r);
}

function nk_find_project(PDO $db, $ref): array
{
    $ref = trim((string) $ref);
    foreach (nk_projects($db) as $p) {
        if ($p['id'] === $ref) return $p;
    }
    $hits = array_values(array_filter(nk_projects($db), fn ($p) => mb_strtolower($p['name']) === mb_strtolower($ref)));
    if (count($hits) === 1) return $hits[0];
    throw new NkError($hits ? "More than one project is called \"$ref\". Use its id." : "No project called \"$ref\".", $hits ? 400 : 404);
}

function nk_view_mode($v): string
{
    $v = (string) $v;
    if ($v !== '' && !in_array($v, NK_VIEW_MODES, true)) throw new NkError('Default view must be list, gallery or kanban.');
    return $v;
}

function nk_create_project(PDO $db, array $b): array
{
    $folderId = (string) ($b['folder_id'] ?? '');
    if ($folderId === '' && !empty($b['folder'])) {
        $space = nk_find_space($db, $b['space_id'] ?? $b['space'] ?? '');
        $st = $db->prepare('SELECT id FROM folders WHERE space_id = ? AND name = ?');
        $st->execute([$space['id'], (string) $b['folder']]);
        $folderId = (string) ($st->fetchColumn() ?: '');
        if ($folderId === '') throw new NkError("No folder called \"{$b['folder']}\" in {$space['name']}.");
    }
    $spaceId = $folderId !== '' ? nk_get_folder($db, $folderId)['space_id'] : nk_find_space($db, $b['space_id'] ?? $b['space'] ?? '')['id'];
    $id = nk_uid();
    $sort = (int) $db->query('SELECT COALESCE(MAX(sort), 0) + 1 FROM projects')->fetchColumn();
    $db->prepare('INSERT INTO projects (id, space_id, folder_id, name, sort, default_view, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
        ->execute([$id, $spaceId, $folderId, nk_text($b['name'] ?? '', 80, 'project name', true), $sort, nk_view_mode($b['default_view'] ?? ''), nk_now()]);
    return nk_get_project($db, $id);
}

function nk_update_project(PDO $db, string $id, array $b): array
{
    $p = nk_get_project($db, $id);
    if (array_key_exists('name', $b)) $db->prepare('UPDATE projects SET name = ? WHERE id = ?')->execute([nk_text($b['name'], 80, 'project name', true), $id]);
    if (array_key_exists('default_view', $b)) $db->prepare('UPDATE projects SET default_view = ? WHERE id = ?')->execute([nk_view_mode($b['default_view']), $id]);
    if (array_key_exists('folder_id', $b) || array_key_exists('space_id', $b)) {
        $folderId = (string) ($b['folder_id'] ?? '');
        $spaceId = $folderId !== '' ? nk_get_folder($db, $folderId)['space_id'] : nk_find_space($db, $b['space_id'] ?? $p['space_id'])['id'];
        $folderName = $folderId !== '' ? nk_get_folder($db, $folderId)['name'] : '';
        $db->prepare('UPDATE projects SET folder_id = ?, space_id = ? WHERE id = ?')->execute([$folderId, $spaceId, $id]);
        $db->prepare('UPDATE lists SET folder = ?, space_id = ?, updated_at = ? WHERE project_id = ?')->execute([$folderName, $spaceId, nk_now(), $id]);
    }
    return nk_get_project($db, $id);
}

// Deleting a project keeps its lists and docs: they move up to where the project was.
function nk_delete_project(PDO $db, string $id): void
{
    $p = nk_get_project($db, $id);
    $db->prepare("UPDATE docs SET project_id = '', folder_id = ? WHERE project_id = ?")->execute([$p['folder_id'] ?? '', $id]);
    $db->prepare("UPDATE lists SET project_id = '', updated_at = ? WHERE project_id = ?")->execute([nk_now(), $id]);
    $db->prepare('DELETE FROM projects WHERE id = ?')->execute([$id]);
}

// ---------- favorites (each person has their own) ----------

function nk_favorites(PDO $db, string $person): array
{
    $all = json_decode(nk_setting($db, 'favorites', '{}'), true) ?: [];
    return array_values($all[$person] ?? []);
}

function nk_save_favorites(PDO $db, string $person, $items): array
{
    $out = [];
    foreach (array_slice((array) $items, 0, 60) as $i) {
        $type = (string) ($i['type'] ?? '');
        $id = (string) ($i['id'] ?? '');
        if (!in_array($type, ['folder', 'list', 'doc', 'project'], true) || !preg_match('/^[A-Za-z0-9_-]{1,40}$/', $id)) continue;
        $out[$type . ':' . $id] = ['type' => $type, 'id' => $id];
    }
    $all = json_decode(nk_setting($db, 'favorites', '{}'), true) ?: [];
    $all[$person] = array_values($out);
    nk_set_setting($db, 'favorites', json_encode($all));
    return $all[$person];
}

// First run: the four spaces, a few starter lists, the team wiki doc and the saved views.
function nk_seed(PDO $db): void
{
    if ((int) $db->query('SELECT COUNT(*) FROM spaces')->fetchColumn() > 0) {
        return;
    }
    $now = nk_now();
    $spaces = [
        ['marketing', 'Marketing Hub', 'coral', 'megaphone', ['Launches' => ['Holiday bundle'], '' => ['Instagram content', 'Newsletter']]],
        ['client', 'Client Hub', 'sage', 'people', ['' => ['Consult pipeline', 'Active consults', 'Follow-ups']]],
        ['ops', 'Business Operations', 'mauve', 'briefcase', ['' => ['Finance', 'Customer support', 'Admin & legal']]],
        ['apps', 'Apps & Website', 'tan', 'globe', ['' => ['Bugs & fixes', 'Apps']]],
    ];
    $db->beginTransaction();
    foreach ($spaces as $i => [$id, $name, $color, $icon, $folders]) {
        $db->prepare('INSERT INTO spaces (id, name, color, icon, sort) VALUES (?, ?, ?, ?, ?)')->execute([$id, $name, $color, $icon, $i]);
        $n = 0;
        foreach ($folders as $folder => $lists) {
            foreach ($lists as $list) {
                $db->prepare('INSERT INTO lists (id, space_id, name, folder, sort, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
                    ->execute([nk_uid(), $id, $list, $folder, $n++, $now, $now]);
            }
        }
    }
    $views = [
        ['All open', ['status' => 'open'], 0],
        ['My Week', ['who' => 'me', 'due' => 'week', 'status' => 'open'], 0],
        ['Overdue', ['due' => 'overdue', 'status' => 'open'], 0],
        ['Urgent & High Priority', ['priority' => 'urgent_high', 'status' => 'open'], 1],
        ['Needs Review', ['status' => 'review'], 1],
    ];
    foreach ($views as $i => [$name, $f, $pinned]) {
        $db->prepare('INSERT INTO views (id, name, filters, pinned, sort) VALUES (?, ?, ?, ?, ?)')
            ->execute([nk_uid(), $name, json_encode($f), $pinned, $i]);
    }
    $wiki = [
        ['type' => 'text', 'text' => 'Nook Bot can read, add and update tasks and docs here. It shows up as "Nook Bot" anywhere it makes a change.'],
        ['type' => 'heading', 'text' => 'What to hand Nook Bot'],
        ['type' => 'bullet', 'text' => 'First drafts: captions, emails, sales page sections'],
        ['type' => 'bullet', 'text' => 'Tidying: moving tasks along, adding subtasks, writing summaries'],
        ['type' => 'heading', 'text' => 'What stays with us'],
        ['type' => 'bullet', 'text' => 'Anything that goes out to a client or family'],
        ['type' => 'callout', 'text' => 'Add notes under a heading so Nook Bot can find them.'],
    ];
    $db->prepare('INSERT INTO docs (id, space_id, title, blocks, created_by, created_at, updated_by, updated_at) VALUES (?, NULL, ?, ?, ?, ?, ?, ?)')
        ->execute([nk_uid(), 'How our AI bots work here', json_encode(nk_clean_blocks($wiki)), 'chachi', $now, 'chachi', $now]);
    $db->commit();
}

// ---------- helpers ----------

function nk_setting(PDO $db, string $key, ?string $default = null): ?string
{
    $st = $db->prepare('SELECT value FROM settings WHERE key = ?');
    $st->execute([$key]);
    $v = $st->fetchColumn();
    return $v === false ? $default : $v;
}

function nk_set_setting(PDO $db, string $key, ?string $value): void
{
    if ($value === null) {
        $db->prepare('DELETE FROM settings WHERE key = ?')->execute([$key]);
        return;
    }
    $db->prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value')
        ->execute([$key, $value]);
}

function nk_now(): string
{
    return gmdate('Y-m-d\TH:i:s\Z');
}

function nk_uid(): string
{
    return base_convert((string) (int) (microtime(true) * 1000), 10, 36) . bin2hex(random_bytes(3));
}

function nk_tz(): DateTimeZone
{
    return new DateTimeZone(NK_TZ);
}

function nk_today(): string
{
    return (new DateTimeImmutable('now', nk_tz()))->format('Y-m-d');
}

function nk_add_days(string $date, int $n): string
{
    return (new DateTimeImmutable($date, nk_tz()))->modify(($n >= 0 ? '+' : '') . $n . ' days')->format('Y-m-d');
}

function nk_date($v): ?string
{
    if ($v === null || $v === '') {
        return null;
    }
    $v = trim((string) $v);
    $low = strtolower($v);
    if ($low === 'today') {
        return nk_today();
    }
    if ($low === 'tomorrow') {
        return nk_add_days(nk_today(), 1);
    }
    if ($low === 'yesterday') {
        return nk_add_days(nk_today(), -1);
    }
    if (preg_match('/^\d{4}-\d{2}-\d{2}$/', $v) && checkdate((int) substr($v, 5, 2), (int) substr($v, 8, 2), (int) substr($v, 0, 4))) {
        return $v;
    }
    try {
        return (new DateTimeImmutable($v, nk_tz()))->format('Y-m-d');
    } catch (Exception) {
        throw new NkError("\"$v\" isn't a date I understand. Use YYYY-MM-DD, \"today\" or \"tomorrow\".");
    }
}

function nk_text($v, int $max, string $what, bool $required = false): string
{
    $s = trim(preg_replace('/[\x00-\x08\x0B\x0C\x0E-\x1F]/u', '', (string) $v) ?? '');
    if ($required && $s === '') {
        throw new NkError("Give the $what.");
    }
    return mb_substr($s, 0, $max);
}

function nk_person($v, bool $allowEmpty = true): string
{
    $v = strtolower(trim((string) $v));
    if ($v === '' || $v === 'none' || $v === 'nobody') {
        if ($allowEmpty) {
            return '';
        }
        throw new NkError('Pick a person.');
    }
    if (in_array($v, ['nook bot', 'nookbot', 'ai', 'bot'], true)) {
        return 'bot';
    }
    if (!isset(NK_PEOPLE[$v])) {
        throw new NkError("\"$v\" isn't someone in Nook. Use chachi, emily or bot.");
    }
    return $v;
}

function nk_list_statuses(array $l): array
{
    $raw = $l['statuses'] ?? '';
    $s = is_array($raw) ? $raw : (($raw === '' || $raw === null) ? null : json_decode($raw, true));
    return $s ?: NK_STATUS_DEFAULT;
}

function nk_statuses_of(PDO $db, string $listId): array
{
    $st = $db->prepare('SELECT statuses FROM lists WHERE id = ?');
    $st->execute([$listId]);
    return nk_list_statuses(['statuses' => (string) $st->fetchColumn()]);
}

// A status for a task in this list, given its id or name ("In progress", "in_progress", "done", "open", …).
function nk_status_in(PDO $db, string $listId, $v): string
{
    $sts = nk_statuses_of($db, $listId);
    $raw = trim((string) $v);
    $norm = fn ($x) => strtolower(str_replace([' ', '-'], '_', trim((string) $x)));
    foreach ($sts as $s) if ($s['id'] === $raw) return $s['id'];
    foreach ($sts as $s) if ($norm($s['name']) === $norm($raw)) return $s['id'];
    $alias = ['to_do' => 'todo', 'open' => 'todo', 'doing' => 'in_progress', 'complete' => 'done', 'completed' => 'done', 'closed' => 'done'][$norm($raw)] ?? $norm($raw);
    foreach ($sts as $s) if ($s['id'] === $alias) return $s['id'];
    if ($alias === 'todo') return $sts[0]['id'];
    throw new NkError('Status must be one of: ' . implode(', ', array_column($sts, 'name')) . '.');
}

// Where a task lands when it moves to another list: the same status, else one with the same name, else the first.
function nk_map_status(PDO $db, string $fromList, string $toList, string $status): string
{
    $to = nk_statuses_of($db, $toList);
    if (in_array($status, array_column($to, 'id'), true)) return $status;
    $name = '';
    foreach (nk_statuses_of($db, $fromList) as $s) if ($s['id'] === $status) $name = mb_strtolower($s['name']);
    foreach ($to as $s) if ($name !== '' && mb_strtolower($s['name']) === $name) return $s['id'];
    return $to[0]['id'];
}

function nk_status_name(PDO $db, string $listId, string $status): string
{
    foreach (nk_statuses_of($db, $listId) as $s) if ($s['id'] === $status) return $s['name'];
    return NK_STATUSES[$status] ?? $status;
}

function nk_clean_statuses($v): array
{
    $out = [];
    $names = [];
    foreach (array_slice((array) $v, 0, 20) as $s) {
        if (!is_array($s)) $s = ['name' => (string) $s];
        $name = nk_text($s['name'] ?? '', 40, 'status name', true);
        if (isset($names[mb_strtolower($name)])) throw new NkError("Two statuses are called \"$name\".");
        $names[mb_strtolower($name)] = 1;
        $id = (string) ($s['id'] ?? '');
        if (!preg_match('/^[a-z0-9_]{2,20}$/', $id)) $id = 's' . substr(nk_uid(), 0, 9);
        $c = strtolower((string) ($s['color'] ?? 'neutral'));
        if (!in_array($c, NK_STATUS_COLORS, true) && !preg_match('/^#[0-9a-f]{6}$/', $c)) $c = 'neutral';
        $out[$id] = ['id' => $id, 'name' => $name, 'color' => $c];
    }
    if (!isset($out['done'])) throw new NkError('Keep a closed status (Done). You can rename it.');
    $done = $out['done'];
    unset($out['done']);
    if (!$out) throw new NkError('Add at least one status besides ' . $done['name'] . '.');
    return [...array_values($out), $done];
}

function nk_priority($v): string
{
    $v = strtolower(trim((string) $v));
    if ($v === 'none' || $v === 'normal' || $v === 'low' || $v === '-') {
        $v = '';
    }
    if (!array_key_exists($v, NK_PRIORITIES)) {
        throw new NkError('Priority must be urgent, high or none.');
    }
    return $v;
}

function nk_tags($v): array
{
    if (is_string($v)) {
        $v = preg_split('/\s*,\s*/', $v);
    }
    $out = [];
    foreach ((array) $v as $t) {
        $t = nk_text($t, 30, 'tag');
        if ($t !== '' && !in_array(mb_strtolower($t), array_map('mb_strtolower', $out), true)) {
            $out[] = $t;
        }
    }
    return array_slice($out, 0, 12);
}

function nk_add_activity(PDO $db, string $person, string $kind, string $text, ?string $taskId = null, ?string $docId = null): array
{
    $a = ['id' => nk_uid(), 'task_id' => $taskId, 'doc_id' => $docId, 'person' => $person, 'kind' => $kind, 'text' => mb_substr($text, 0, 4000), 'created_at' => nk_now()];
    $db->prepare('INSERT INTO activity (id, task_id, doc_id, person, kind, text, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
        ->execute(array_values($a));
    return $a;
}

// ---------- spaces and lists ----------

function nk_spaces(PDO $db): array
{
    return array_map('nk_space_out', $db->query('SELECT * FROM spaces ORDER BY sort, name')->fetchAll());
}

function nk_space_out(array $r): array
{
    $kind = ($r['kind'] ?? 'tasks') === 'clients' ? 'clients' : 'tasks';
    $o = ['id' => $r['id'], 'name' => $r['name'], 'color' => $r['color'], 'icon' => $r['icon'], 'sort' => (int) $r['sort'], 'kind' => $kind,
        'default_view' => $r['default_view'] ?? ''];
    return $o;
}

// ---------- client boards: a space whose lists are clients, each at a stage with its own field values ----------

// Client fields take every task field type, plus "note": a big notes area.
const NK_RECORD_TYPES = NK_FIELD_TYPES + ['note' => 'Notes'];

function nk_default_board(): array
{
    $f = fn ($name, $type, $options = []) => ['id' => nk_uid(), 'name' => $name, 'type' => $type, 'options' => $options];
    return [
        'stages' => array_map(fn ($n) => ['id' => nk_uid(), 'name' => $n], ['Lead', 'Onboarding', 'Client In Progress', 'Off Boarding']),
        'fields' => [$f('Package type', 'select'), $f('Payment option', 'select', ['Paid in full', '2 installments', '4 installments']),
            $f('Start date', 'date'), $f('End date', 'date'), $f('Notes', 'note')],
    ];
}

// Check a board's stages and fields. Kept ids stay; new ones get an id.
function nk_clean_board(array $b, array $old): array
{
    $stages = [];
    $seen = [];
    foreach (array_slice((array) ($b['stages'] ?? []), 0, 12) as $st) {
        $name = nk_text(is_array($st) ? ($st['name'] ?? '') : $st, 30, 'stage name', true);
        if (isset($seen[mb_strtolower($name)])) throw new NkError("Two stages are called \"$name\".");
        $seen[mb_strtolower($name)] = true;
        $id = is_array($st) ? (string) ($st['id'] ?? '') : '';
        $stages[] = ['id' => preg_match('/^[a-z0-9]{6,20}$/', $id) ? $id : nk_uid(), 'name' => $name];
    }
    if (!$stages) throw new NkError('A client board needs at least one stage.');
    $fields = [];
    $seen = [];
    foreach (array_slice((array) ($b['fields'] ?? []), 0, 40) as $f) {
        if (!is_array($f)) continue;
        $name = nk_text($f['name'] ?? '', 40, 'field name', true);
        if (isset($seen[mb_strtolower($name)])) throw new NkError("Two fields are called \"$name\".");
        $seen[mb_strtolower($name)] = true;
        $type = (string) ($f['type'] ?? 'text');
        if (!isset(NK_RECORD_TYPES[$type])) throw new NkError('Field type must be one of: ' . implode(', ', array_keys(NK_RECORD_TYPES)) . '.');
        $opts = [];
        foreach (in_array($type, ['select', 'labels'], true) ? (array) ($f['options'] ?? []) : [] as $o) {
            $o = nk_text(is_scalar($o) ? $o : '', 40, 'option');
            if ($o !== '' && !in_array(mb_strtolower($o), array_map('mb_strtolower', $opts), true)) $opts[] = $o;
        }
        $id = (string) ($f['id'] ?? '');
        $fields[] = ['id' => preg_match('/^[a-z0-9]{6,20}$/', $id) ? $id : nk_uid(), 'name' => $name, 'type' => $type, 'options' => array_slice($opts, 0, 40)];
    }
    return ['stages' => $stages, 'fields' => $fields];
}

// One client field value, checked against its type. Dropdowns and labels take new options (added to the branch).
function nk_record_value(array $f, $v)
{
    if ($f['type'] === 'note') return mb_substr(trim(is_scalar($v) ? (string) $v : ''), 0, 20000);
    if (is_array($v) && !in_array($f['type'], ['labels', 'file'], true)) $v = implode(', ', array_map(fn ($x) => is_scalar($x) ? (string) $x : '', $v));
    return nk_field_value($f, $v);
}

// Stage and field values for a client (a list in a branch of a client board). Keys are field ids or names;
// "_files" is the client's own Files section. File values are the ids of files to keep.
function nk_shape_record(PDO $db, array $br, array $l, array $b): array
{
    $o = [];
    $board = $br['board'];
    if (array_key_exists('stage', $b)) {
        $ref = mb_strtolower(trim((string) $b['stage']));
        $hit = null;
        foreach ($board['stages'] as $st) {
            if ($st['id'] === $b['stage'] || mb_strtolower($st['name']) === $ref) $hit = $st;
        }
        if (!$hit) throw new NkError('Stage must be one of: ' . implode(', ', array_column($board['stages'], 'name')) . '.');
        $o['stage'] = $hit['id'];
    }
    $vals = $b['record'] ?? $b['fields'] ?? null;
    if (is_array($vals)) {
        $rec = (array) ($l['record'] ?? []);
        $addOpts = false;
        foreach ($vals as $k => $v) {
            if ($k === '_files') { $rec['_files'] = nk_keep_client_files($db, $l['id'] ?? '', '_files', $v); continue; }
            $fi = null;
            foreach ($board['fields'] as $i => $f) {
                if ($f['id'] === $k || mb_strtolower($f['name']) === mb_strtolower((string) $k)) $fi = $i;
            }
            if ($fi === null) throw new NkError("No field called \"$k\" in {$br['name']}. Fields: " . implode(', ', array_column($board['fields'], 'name')) . '.');
            $f = $board['fields'][$fi];
            if ($f['type'] === 'file') { $rec[$f['id']] = nk_keep_client_files($db, $l['id'] ?? '', $f['id'], $v); continue; }
            $val = nk_record_value($f, $v);
            foreach (in_array($f['type'], ['select', 'labels'], true) ? (array) $val : [] as $x) {
                if ($x !== '' && !in_array($x, $board['fields'][$fi]['options'], true)) { $board['fields'][$fi]['options'][] = $x; $addOpts = true; }
            }
            $rec[$f['id']] = $val;
        }
        $o['record'] = json_encode((object) array_filter($rec, fn ($v) => $v !== '' && $v !== []), JSON_UNESCAPED_UNICODE);
        if ($addOpts) $db->prepare('UPDATE folders SET board = ? WHERE id = ?')->execute([json_encode($board, JSON_UNESCAPED_UNICODE), $br['id']]);
    }
    return $o;
}

// The files a client keeps under one key: the ids sent that belong to it. Files not sent are deleted.
function nk_keep_client_files(PDO $db, string $listId, string $key, $v): array
{
    if ($listId === '') return [];
    $ids = [];
    foreach (is_array($v) ? $v : [] as $x) $ids[] = is_array($x) ? (string) ($x['id'] ?? '') : (string) $x;
    $st = $db->prepare('SELECT * FROM files WHERE list_id = ? AND field_id = ?');
    $st->execute([$listId, $key]);
    $keep = [];
    foreach ($st->fetchAll() as $r) {
        if (in_array($r['id'], $ids, true)) $keep[] = ['id' => $r['id'], 'name' => $r['name'], 'size' => (int) $r['size'], 'mime' => $r['mime'], 'at' => $r['created_at']];
        else nk_delete_file_row($db, $r);
    }
    return $keep;
}

// Add an uploaded file to a client: to its Files section (no field) or to one of its file fields.
function nk_add_client_file(PDO $db, string $listId, string $fieldRef, array $file, string $by): array
{
    $l = nk_get_list($db, $listId);
    $br = nk_branch_of_list($db, $l);
    if (!$br) throw new NkError("{$l['name']} isn't a client.");
    $key = '_files';
    if ($fieldRef !== '') {
        $f = null;
        foreach ($br['board']['fields'] as $x) if ($x['id'] === $fieldRef || mb_strtolower($x['name']) === mb_strtolower($fieldRef)) $f = $x;
        if (!$f || $f['type'] !== 'file') throw new NkError('That isn\'t a file field.');
        $key = $f['id'];
    }
    if (($file['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_OK) throw new NkError("The file didn't upload. Files can be up to 20 MB.");
    if ($file['size'] > 20 * 1024 * 1024) throw new NkError('That file is over 20 MB.');
    $name = mb_substr(preg_replace('/[\x00-\x1f\/\\\\]+/', '', (string) ($file['name'] ?? 'file')) ?: 'file', 0, 120);
    $mime = (new finfo(FILEINFO_MIME_TYPE))->file($file['tmp_name']) ?: 'application/octet-stream';
    $id = nk_uid();
    if (!move_uploaded_file($file['tmp_name'], nk_files_dir() . '/' . $id)) throw new NkError("Couldn't save the file on the server.", 500);
    $db->prepare('INSERT INTO files (id, task_id, list_id, field_id, name, mime, size, path, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
        ->execute([$id, '', $l['id'], $key, $name, $mime, (int) $file['size'], $id, $by, nk_now()]);
    $cur = array_column((array) (((array) $l['record'])[$key] ?? []), 'id');
    $cur[] = $id;
    return nk_update_list($db, $l['id'], ['record' => [$key => $cur]]);
}

// ---------- branches: the folders of a client board. Each has its own stages and client fields. ----------

function nk_folder_out(array $r): array
{
    $o = ['id' => $r['id'], 'space_id' => $r['space_id'], 'name' => $r['name'], 'sort' => (int) $r['sort'], 'default_view' => $r['default_view'] ?? ''];
    if (($r['board'] ?? '') !== '') $o['board'] = (json_decode($r['board'], true) ?: []) + ['stages' => [], 'fields' => []];
    return $o;
}

// The branches of a client board, each with a board (one is given to a branch that has none).
function nk_branches(PDO $db, string $spaceId): array
{
    $out = [];
    foreach (nk_folders($db) as $f) {
        if ($f['space_id'] !== $spaceId) continue;
        if (empty($f['board']['stages'])) {
            $f['board'] = nk_default_board();
            $db->prepare('UPDATE folders SET board = ? WHERE id = ?')->execute([json_encode($f['board'], JSON_UNESCAPED_UNICODE), $f['id']]);
        }
        $out[] = $f;
    }
    return $out;
}

// A branch by id or name. With no name: the only branch, or a new "Clients" branch when there are none.
function nk_branch_for(PDO $db, array $space, $ref): array
{
    $ref = trim((string) $ref);
    $brs = nk_branches($db, $space['id']);
    if ($ref !== '') {
        foreach ($brs as $br) if ($br['id'] === $ref || mb_strtolower($br['name']) === mb_strtolower($ref)) return $br;
        throw new NkError("No branch called \"$ref\" in {$space['name']}. Branches: " . (implode(', ', array_column($brs, 'name')) ?: 'none yet') . '.');
    }
    if (count($brs) === 1) return $brs[0];
    if (!$brs) return nk_create_folder($db, ['space_id' => $space['id'], 'name' => 'Clients']);
    throw new NkError("Say which branch of {$space['name']}: " . implode(', ', array_column($brs, 'name')) . '.');
}

function nk_branch_of_list(PDO $db, array $l): ?array
{
    $space = nk_get_space($db, $l['space_id']);
    if ($space['kind'] !== 'clients' || $l['folder'] === '') return null;
    foreach (nk_branches($db, $space['id']) as $br) if ($br['name'] === $l['folder']) return $br;
    return null;
}

// Every client in a client board sits in a branch with a board, at one of its stages. Clients with no branch go
// into $name; branches with no board get $board (or the default one).
function nk_ensure_branches(PDO $db, string $spaceId, ?array $board, string $name): void
{
    $st = $db->prepare("SELECT COUNT(*) FROM lists WHERE space_id = ? AND folder = ''");
    $st->execute([$spaceId]);
    if ((int) $st->fetchColumn() > 0) {
        nk_ensure_folder($db, $spaceId, $name);
        $db->prepare("UPDATE lists SET folder = ?, project_id = '' WHERE space_id = ? AND folder = ''")->execute([$name, $spaceId]);
    }
    $st = $db->prepare("UPDATE folders SET board = ? WHERE space_id = ? AND board = ''");
    $st->execute([json_encode($board ?: nk_default_board(), JSON_UNESCAPED_UNICODE), $spaceId]);
    foreach (nk_branches($db, $spaceId) as $br) {
        $ids = array_column($br['board']['stages'], 'id');
        $in = implode(',', array_map([$db, 'quote'], $ids));
        $db->prepare("UPDATE lists SET stage = ? WHERE space_id = ? AND folder = ? AND stage NOT IN ($in)")->execute([$ids[0], $spaceId, $br['name']]);
    }
}

// One-time: client boards get branches. The "Business clients" board becomes a branch of Client Hub, and
// Client Hub's own clients go into a "Private practice" branch. Each keeps its stages, fields and values.
function nk_migrate_branches(PDO $db): void
{
    $db->beginTransaction();
    $hub = $db->query("SELECT * FROM spaces WHERE id = 'client' AND kind = 'clients'")->fetch();
    $biz = $hub ? $db->query("SELECT * FROM spaces WHERE kind = 'clients' AND id != 'client' AND lower(name) = 'business clients'")->fetch() : false;
    if ($biz) {
        $name = 'Business clients';
        nk_ensure_folder($db, 'client', $name);
        $fid = $db->query("SELECT id FROM folders WHERE space_id = 'client' AND name = " . $db->quote($name))->fetchColumn();
        $db->prepare('UPDATE folders SET board = ? WHERE id = ?')->execute([$biz['board'] ?: json_encode(nk_default_board(), JSON_UNESCAPED_UNICODE), $fid]);
        $db->prepare("UPDATE lists SET space_id = 'client', folder = ?, project_id = '' WHERE space_id = ?")->execute([$name, $biz['id']]);
        $db->prepare("UPDATE docs SET space_id = 'client', folder_id = ? WHERE space_id = ?")->execute([$fid, $biz['id']]);
        $db->prepare('UPDATE views SET scope = ? WHERE scope = ?')->execute(['folder:' . $fid, 'space:' . $biz['id']]);
        $db->prepare('DELETE FROM folders WHERE space_id = ?')->execute([$biz['id']]);
        $db->prepare('DELETE FROM projects WHERE space_id = ?')->execute([$biz['id']]);
        $db->prepare('DELETE FROM spaces WHERE id = ?')->execute([$biz['id']]);
    }
    foreach ($db->query("SELECT * FROM spaces WHERE kind = 'clients'")->fetchAll() as $sp) {
        nk_ensure_branches($db, $sp['id'], json_decode($sp['board'] ?: 'null', true), $sp['id'] === 'client' ? 'Private practice' : 'Clients');
    }
    nk_set_setting($db, 'branches_v1', '1');
    $db->commit();
}

// Stages and fields of one branch. Clients in a removed stage move to the first one; values follow type changes.
function nk_save_branch_board(PDO $db, array $br, array $nb): void
{
    $old = nk_index($br['board']['fields']);
    $board = nk_clean_board($nb, $br['board']);
    $byId = nk_index($board['fields']);
    $db->beginTransaction();
    $stageIds = array_column($board['stages'], 'id');
    $in = implode(',', array_map([$db, 'quote'], $stageIds));
    $db->prepare("UPDATE lists SET stage = ? WHERE space_id = ? AND folder = ? AND stage NOT IN ($in)")->execute([$stageIds[0], $br['space_id'], $br['name']]);
    $st = $db->prepare("SELECT id, record FROM lists WHERE space_id = ? AND folder = ? AND record NOT IN ('', '{}', '[]')");
    $st->execute([$br['space_id'], $br['name']]);
    $files = $db->prepare('SELECT * FROM files WHERE list_id = ? AND field_id = ?');
    foreach ($st->fetchAll() as $r) {
        $rec = json_decode($r['record'], true) ?: [];
        $n = [];
        foreach ($rec as $k => $v) {
            if ($k === '_files') { $n[$k] = $v; continue; }
            $was = $old[$k]['type'] ?? '';
            $now = $byId[$k]['type'] ?? '';
            if ($was === 'file' || $now === 'file') {
                if ($was === $now) { $n[$k] = $v; continue; }
                $files->execute([$r['id'], $k]);
                foreach ($files->fetchAll() as $fr) nk_delete_file_row($db, $fr);
                continue;
            }
            if ($now === '') continue;
            try { $v = nk_record_value($byId[$k], $v); } catch (NkError $e) { $v = ''; }
            if ($v !== '' && $v !== []) $n[$k] = $v;
        }
        if ($n != $rec) $db->prepare('UPDATE lists SET record = ? WHERE id = ?')->execute([json_encode((object) $n, JSON_UNESCAPED_UNICODE), $r['id']]);
    }
    $db->prepare('UPDATE folders SET board = ? WHERE id = ?')->execute([json_encode($board, JSON_UNESCAPED_UNICODE), $br['id']]);
    $db->commit();
}

function nk_get_space(PDO $db, string $id): array
{
    $st = $db->prepare('SELECT * FROM spaces WHERE id = ?');
    $st->execute([$id]);
    $s = $st->fetch();
    if (!$s) {
        throw new NkError('No space with that id.', 404);
    }
    return nk_space_out($s);
}

function nk_space_fields(array $b, bool $create): array
{
    $out = [];
    if ($create || array_key_exists('name', $b)) $out['name'] = nk_text($b['name'] ?? '', 40, 'name', true);
    if ($create || array_key_exists('icon', $b)) {
        $out['icon'] = in_array($b['icon'] ?? '', NK_SPACE_ICONS, true) ? $b['icon'] : ($create ? 'folder' : throw new NkError('Pick one of the icons.'));
    }
    if ($create || array_key_exists('color', $b)) {
        $c = mb_strtolower(trim((string) ($b['color'] ?? '')));
        $out['color'] = in_array($c, NK_SPACE_COLORS, true) || preg_match('/^#[0-9a-f]{6}$/', $c) ? $c : ($create ? 'sage' : throw new NkError('Pick one of the colors, or a hex color like #3A7CA5.'));
    }
    return $out;
}

function nk_create_space(PDO $db, array $b): array
{
    $f = nk_space_fields($b, true);
    $base = trim(preg_replace('/[^a-z0-9]+/', '-', mb_strtolower($f['name'])), '-') ?: 'space';
    $id = $base;
    for ($i = 2; $db->query('SELECT 1 FROM spaces WHERE id = ' . $db->quote($id))->fetchColumn(); $i++) $id = $base . '-' . $i;
    $sort = (int) $db->query('SELECT COALESCE(MAX(sort), 0) + 1 FROM spaces')->fetchColumn();
    $clients = ($b['kind'] ?? '') === 'clients';
    $db->prepare('INSERT INTO spaces (id, name, color, icon, sort, kind, board) VALUES (?, ?, ?, ?, ?, ?, ?)')
        ->execute([$id, $f['name'], $f['color'], $f['icon'], $sort, $clients ? 'clients' : 'tasks', '']);
    if ($clients) nk_create_folder($db, ['space_id' => $id, 'name' => 'Clients']);
    return nk_get_space($db, $id);
}

function nk_update_space(PDO $db, string $id, array $b): array
{
    $space = nk_get_space($db, $id);
    foreach (nk_space_fields($b, false) as $k => $v) {
        $db->prepare("UPDATE spaces SET $k = ? WHERE id = ?")->execute([$v, $id]);
    }
    if (array_key_exists('default_view', $b)) $db->prepare('UPDATE spaces SET default_view = ? WHERE id = ?')->execute([nk_view_mode($b['default_view']), $id]);
    if (($b['kind'] ?? '') === 'clients' && $space['kind'] !== 'clients') {
        // Its folders become branches and lists outside a folder go into a "Clients" branch.
        $db->prepare("UPDATE spaces SET kind = 'clients' WHERE id = ?")->execute([$id]);
        $db->prepare("UPDATE lists SET project_id = '' WHERE space_id = ?")->execute([$id]);
        $db->prepare("UPDATE projects SET folder_id = '' WHERE space_id = ?")->execute([$id]);
        nk_ensure_branches($db, $id, null, 'Clients');
    }
    return nk_get_space($db, $id);
}

// Only a space with no open lists can go. Its archived lists (and their tasks) go with it; its docs move to the Team wiki.
function nk_delete_space(PDO $db, string $id): void
{
    $s = nk_get_space($db, $id);
    $st = $db->prepare('SELECT COUNT(*) FROM lists WHERE space_id = ? AND archived = 0');
    $st->execute([$id]);
    if ((int) $st->fetchColumn() > 0) {
        throw new NkError("Move or archive the lists in {$s['name']} first.");
    }
    $db->beginTransaction();
    $lists = $db->prepare('SELECT id FROM lists WHERE space_id = ?');
    $lists->execute([$id]);
    foreach ($lists->fetchAll(PDO::FETCH_COLUMN) as $lid) {
        $tasks = $db->prepare('SELECT id FROM tasks WHERE list_id = ?');
        $tasks->execute([$lid]);
        foreach ($tasks->fetchAll(PDO::FETCH_COLUMN) as $tid) nk_delete_task($db, $tid);
    }
    $db->prepare('DELETE FROM lists WHERE space_id = ?')->execute([$id]);
    $db->prepare('DELETE FROM folders WHERE space_id = ?')->execute([$id]);
    $db->prepare('DELETE FROM projects WHERE space_id = ?')->execute([$id]);
    $db->prepare("UPDATE docs SET space_id = NULL, folder_id = '' WHERE space_id = ?")->execute([$id]);
    $db->prepare('DELETE FROM spaces WHERE id = ?')->execute([$id]);
    $db->commit();
}

// ---------- folders (a name lists share; kept in their own table so a folder can be empty) ----------

function nk_folders(PDO $db): array
{
    // Folders named on lists (by the bot or older data) but not in the table yet are added.
    $db->exec("INSERT INTO folders (id, space_id, name, sort)
        SELECT lower(hex(randomblob(8))), l.space_id, l.folder, 0 FROM lists l
        WHERE l.folder != '' AND l.archived = 0 AND NOT EXISTS (SELECT 1 FROM folders f WHERE f.space_id = l.space_id AND f.name = l.folder)
        GROUP BY l.space_id, l.folder");
    return array_map('nk_folder_out', $db->query('SELECT * FROM folders ORDER BY sort, name COLLATE NOCASE')->fetchAll());
}

function nk_get_folder(PDO $db, string $id): array
{
    $st = $db->prepare('SELECT * FROM folders WHERE id = ?');
    $st->execute([$id]);
    $f = $st->fetch();
    if (!$f) {
        throw new NkError('No folder with that id.', 404);
    }
    return nk_folder_out($f);
}

function nk_ensure_folder(PDO $db, string $spaceId, string $name): void
{
    if ($name === '') return;
    $st = $db->prepare('SELECT 1 FROM folders WHERE space_id = ? AND name = ?');
    $st->execute([$spaceId, $name]);
    if (!$st->fetchColumn()) {
        $sort = (int) $db->query('SELECT COALESCE(MAX(sort), 0) + 1 FROM folders')->fetchColumn();
        $db->prepare('INSERT INTO folders (id, space_id, name, sort) VALUES (?, ?, ?, ?)')->execute([nk_uid(), $spaceId, $name, $sort]);
    }
}

function nk_create_folder(PDO $db, array $b): array
{
    $space = nk_find_space($db, $b['space_id'] ?? $b['space'] ?? '');
    $clients = $space['kind'] === 'clients';
    $name = nk_text($b['name'] ?? '', 60, $clients ? 'branch name' : 'folder name', true);
    $st = $db->prepare('SELECT id FROM folders WHERE space_id = ? AND name = ?');
    $st->execute([$space['id'], $name]);
    if ($st->fetchColumn()) {
        throw new NkError("{$space['name']} already has a " . ($clients ? 'branch' : 'folder') . " called \"$name\".");
    }
    nk_ensure_folder($db, $space['id'], $name);
    $st->execute([$space['id'], $name]);
    $id = (string) $st->fetchColumn();
    if ($clients) {
        // A new branch starts with the default stages and fields, or a copy of another branch's.
        $board = nk_default_board();
        if (!empty($b['copy_from'])) { $src = nk_get_folder($db, (string) $b['copy_from']); if (!empty($src['board'])) $board = $src['board']; }
        if (isset($b['board']) && is_array($b['board'])) $board = nk_clean_board($b['board'], $board);
        $db->prepare('UPDATE folders SET board = ? WHERE id = ?')->execute([json_encode($board, JSON_UNESCAPED_UNICODE), $id]);
    }
    return nk_get_folder($db, $id);
}

function nk_update_folder(PDO $db, string $id, array $b): array
{
    $f = nk_get_folder($db, $id);
    if (array_key_exists('default_view', $b)) $db->prepare('UPDATE folders SET default_view = ? WHERE id = ?')->execute([nk_view_mode($b['default_view']), $id]);
    if (isset($b['board']) && is_array($b['board'])) {
        if (nk_get_space($db, $f['space_id'])['kind'] !== 'clients') throw new NkError('Only branches of a client board have stages and fields.');
        $br = array_values(array_filter(nk_branches($db, $f['space_id']), fn ($x) => $x['id'] === $id))[0];
        nk_save_branch_board($db, $br, $b['board']);
    }
    if (array_key_exists('name', $b)) {
        $name = nk_text($b['name'], 60, 'folder name', true);
        $st = $db->prepare('SELECT 1 FROM folders WHERE space_id = ? AND name = ? AND id != ?');
        $st->execute([$f['space_id'], $name, $id]);
        if ($st->fetchColumn()) throw new NkError("There's already one called \"$name\" here.");
        $db->prepare('UPDATE folders SET name = ? WHERE id = ?')->execute([$name, $id]);
        $db->prepare('UPDATE lists SET folder = ?, updated_at = ? WHERE space_id = ? AND folder = ?')->execute([$name, nk_now(), $f['space_id'], $f['name']]);
    }
    return nk_get_folder($db, $id);
}

// Deleting a folder keeps its lists: they move out of the folder.
function nk_delete_folder(PDO $db, string $id): void
{
    $f = nk_get_folder($db, $id);
    if (nk_get_space($db, $f['space_id'])['kind'] === 'clients') {
        $st = $db->prepare('SELECT COUNT(*) FROM lists WHERE space_id = ? AND folder = ? AND archived = 0');
        $st->execute([$f['space_id'], $f['name']]);
        if ((int) $st->fetchColumn() > 0) throw new NkError("Move or archive the clients in {$f['name']} first.");
    }
    $db->prepare("UPDATE lists SET folder = '', updated_at = ? WHERE space_id = ? AND folder = ?")->execute([nk_now(), $f['space_id'], $f['name']]);
    $db->prepare("UPDATE projects SET folder_id = '' WHERE folder_id = ?")->execute([$id]);
    $db->prepare("UPDATE docs SET folder_id = '' WHERE folder_id = ?")->execute([$id]);
    $db->prepare('DELETE FROM folders WHERE id = ?')->execute([$id]);
}

function nk_list_out(array $r): array
{
    return ['id' => $r['id'], 'space_id' => $r['space_id'], 'name' => $r['name'], 'folder' => $r['folder'],
        'note' => $r['note'], 'doc_id' => $r['doc_id'], 'sort' => (int) $r['sort'], 'archived' => (bool) $r['archived'],
        'hide_everything' => (bool) ($r['hide_everything'] ?? 0), 'stage' => $r['stage'] ?? '',
        'record' => json_decode($r['record'] ?? '{}', true) ?: new stdClass(), 'project_id' => $r['project_id'] ?? '',
        'default_view' => $r['default_view'] ?? '', 'statuses' => nk_list_statuses($r), 'fields' => ($r['fields'] ?? '') === '' ? NK_LAYOUT_DEFAULT : (json_decode($r['fields'], true) ?: [])];
}

function nk_lists(PDO $db, bool $withArchived = false): array
{
    $sql = 'SELECT l.* FROM lists l JOIN spaces s ON s.id = l.space_id' . ($withArchived ? '' : ' WHERE l.archived = 0') . ' ORDER BY s.sort, l.folder, l.sort, l.name';
    return array_map('nk_list_out', $db->query($sql)->fetchAll());
}

function nk_get_list(PDO $db, string $id): array
{
    $st = $db->prepare('SELECT * FROM lists WHERE id = ?');
    $st->execute([$id]);
    $r = $st->fetch();
    if (!$r) {
        throw new NkError('No list with that id.', 404);
    }
    return nk_list_out($r);
}

// A list by id or by name (case-insensitive, optionally within a space).
function nk_find_list(PDO $db, $ref, $space = null): array
{
    $ref = trim((string) $ref);
    if ($ref === '') {
        throw new NkError('Say which list (its name or id).');
    }
    $st = $db->prepare('SELECT * FROM lists WHERE id = ?');
    $st->execute([$ref]);
    if ($r = $st->fetch()) {
        return nk_list_out($r);
    }
    $matches = array_values(array_filter(nk_lists($db), fn ($l) => mb_strtolower($l['name']) === mb_strtolower($ref)
        && ($space === null || $space === '' || $l['space_id'] === nk_find_space($db, $space)['id'])));
    if (count($matches) === 1) {
        return $matches[0];
    }
    if (count($matches) > 1) {
        throw new NkError("More than one list is called \"$ref\". Add the space, or use the list id.");
    }
    throw new NkError("No list called \"$ref\". Call list_spaces to see them.", 404);
}

function nk_find_space(PDO $db, $ref): array
{
    $ref = mb_strtolower(trim((string) $ref));
    foreach (nk_spaces($db) as $s) {
        if ($s['id'] === $ref || mb_strtolower($s['name']) === $ref || str_starts_with(mb_strtolower($s['name']), $ref)) {
            return $s;
        }
    }
    throw new NkError('No space like that. Spaces: ' . implode(', ', array_column(nk_spaces($db), 'name')) . '.', 404);
}

function nk_create_list(PDO $db, array $b): array
{
    if (!empty($b['project_id']) || !empty($b['project'])) {
        $p = nk_find_project($db, $b['project_id'] ?? $b['project']);
        $b['space_id'] = $p['space_id'];
        $b['folder'] = $p['folder_id'] !== '' ? nk_get_folder($db, $p['folder_id'])['name'] : '';
        $b['project_id'] = $p['id'];
    }
    $space = nk_find_space($db, $b['space_id'] ?? $b['space'] ?? '');
    // On a client board a list is a client in a branch: check the stage and field values before anything is saved.
    $rec = [];
    if ($space['kind'] === 'clients') {
        $br = nk_branch_for($db, $space, $b['branch'] ?? $b['folder'] ?? '');
        $b['folder'] = $br['name'];
        $b['project_id'] = '';
        $rec = nk_shape_record($db, $br, ['record' => []], $b + ['stage' => $br['board']['stages'][0]['id']]);
    }
    $now = nk_now();
    $id = nk_uid();
    $sort = (int) $db->query('SELECT COALESCE(MAX(sort), 0) + 1 FROM lists')->fetchColumn();
    $db->prepare('INSERT INTO lists (id, space_id, name, folder, note, doc_id, sort, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
        ->execute([$id, $space['id'], nk_text($b['name'] ?? '', 80, 'list name', true), nk_text($b['folder'] ?? '', 60, 'folder'),
            nk_text($b['note'] ?? '', 160, 'note'), ($b['doc_id'] ?? '') ?: null, $sort, $now, $now]);
    foreach ($rec as $k => $v) $db->prepare("UPDATE lists SET $k = ? WHERE id = ?")->execute([$v, $id]);
    $extra = ['project_id' => (string) ($b['project_id'] ?? '')];
    if (isset($b['fields'])) $extra['fields'] = json_encode(nk_clean_layout($db, $b['fields']));
    if (isset($b['default_view'])) $extra['default_view'] = nk_view_mode($b['default_view']);
    if (!empty($b['statuses'])) $extra['statuses'] = json_encode(nk_clean_statuses($b['statuses']), JSON_UNESCAPED_UNICODE);
    foreach ($extra as $k => $v) $db->prepare("UPDATE lists SET $k = ? WHERE id = ?")->execute([$v, $id]);
    $l = nk_get_list($db, $id);
    nk_ensure_folder($db, $l['space_id'], $l['folder']);
    return $l;
}

function nk_update_list(PDO $db, string $id, array $b): array
{
    $l = nk_get_list($db, $id);
    // A client always sits in a branch: work out which before anything changes.
    $target = nk_get_space($db, array_key_exists('space_id', $b) ? nk_find_space($db, $b['space_id'])['id'] : $l['space_id']);
    if ($target['kind'] === 'clients') {
        $ref = $b['branch'] ?? (array_key_exists('folder', $b) ? $b['folder'] : ($target['id'] === $l['space_id'] ? $l['folder'] : ''));
        $b['folder'] = nk_branch_for($db, $target, $ref)['name'];
        unset($b['project_id']);
    }
    // A project decides the list's space and folder. Moving to another folder or space leaves the project.
    if (array_key_exists('project_id', $b)) {
        $pid = (string) $b['project_id'];
        if ($pid !== '') {
            $p = nk_get_project($db, $pid);
            $b['space_id'] = $p['space_id'];
            $b['folder'] = $p['folder_id'] !== '' ? nk_get_folder($db, $p['folder_id'])['name'] : '';
        }
        $db->prepare('UPDATE lists SET project_id = ?, updated_at = ? WHERE id = ?')->execute([$pid, nk_now(), $id]);
    } elseif ((array_key_exists('folder', $b) && $b['folder'] !== $l['folder']) || (array_key_exists('space_id', $b) && $b['space_id'] !== $l['space_id'])) {
        $db->prepare("UPDATE lists SET project_id = '' WHERE id = ?")->execute([$id]);
    }
    $map = ['name' => fn ($v) => nk_text($v, 80, 'list name', true), 'folder' => fn ($v) => nk_text($v, 60, 'folder'),
        'note' => fn ($v) => nk_text($v, 160, 'note'), 'doc_id' => fn ($v) => ($v ?? '') ?: null,
        'archived' => fn ($v) => $v ? 1 : 0, 'hide_everything' => fn ($v) => $v ? 1 : 0,
        'fields' => fn ($v) => json_encode(nk_clean_layout($db, $v)), 'default_view' => fn ($v) => nk_view_mode($v), 'space_id' => fn ($v) => nk_find_space($db, $v)['id']];
    foreach ($map as $k => $fn) {
        if (array_key_exists($k, $b)) {
            $db->prepare("UPDATE lists SET $k = ?, updated_at = ? WHERE id = ?")->execute([$fn($b[$k]), nk_now(), $l['id']]);
        }
    }
    if (array_key_exists('statuses', $b)) {
        // Tasks in a status that was taken away move to the first status.
        $sts = nk_clean_statuses($b['statuses']);
        $db->prepare('UPDATE lists SET statuses = ?, updated_at = ? WHERE id = ?')->execute([json_encode($sts, JSON_UNESCAPED_UNICODE), nk_now(), $id]);
        $ids = array_column($sts, 'id');
        $db->prepare('UPDATE tasks SET status = ?, done_at = NULL, updated_at = ? WHERE list_id = ? AND status NOT IN (' . implode(',', array_fill(0, count($ids), '?')) . ')')
            ->execute([$sts[0]['id'], nk_now(), $id, ...$ids]);
    }
    $l = nk_get_list($db, $id);
    nk_ensure_folder($db, $l['space_id'], $l['folder']);
    $space = nk_get_space($db, $l['space_id']);
    if ($space['kind'] === 'clients' && ($br = nk_branch_of_list($db, $l))) {
        // A client moved into a branch without one of its stages starts at the first one.
        $stageOk = in_array($l['stage'], array_column($br['board']['stages'], 'id'), true);
        $o = nk_shape_record($db, $br, $l, $b + ($stageOk ? [] : ['stage' => $br['board']['stages'][0]['id']]));
    } else {
        $o = $l['stage'] !== '' ? ['stage' => ''] : [];
    }
    foreach ($o as $k => $v) $db->prepare("UPDATE lists SET $k = ?, updated_at = ? WHERE id = ?")->execute([$v, nk_now(), $id]);
    return $o ? nk_get_list($db, $id) : $l;
}

// ---------- tasks ----------

// A subtask as its parent shows it.
function nk_sub_brief(array $r): array
{
    return ['id' => $r['id'], 'title' => $r['title'], 'done' => $r['status'] === 'done', 'status' => $r['status'],
        'assignee' => $r['assignee'], 'due' => $r['due'], 'priority' => $r['priority']];
}

function nk_task_out(array $r, array $subs = [], ?array $lists = null, ?array $spaces = null): array
{
    $list = $lists[$r['list_id']] ?? null;
    $space = $list && $spaces ? ($spaces[$list['space_id']] ?? null) : null;
    $done = count(array_filter($subs, fn ($s) => $s['done']));
    return [
        'id' => $r['id'], 'list_id' => $r['list_id'], 'list' => $list['name'] ?? '', 'space_id' => $list['space_id'] ?? '',
        'space' => $space['name'] ?? '', 'title' => $r['title'], 'description' => $r['description'],
        'status' => $r['status'], 'priority' => $r['priority'], 'assignee' => $r['assignee'], 'due' => $r['due'],
        'platform' => $r['platform'], 'est_hours' => $r['est_hours'] === null ? null : (float) $r['est_hours'],
        'tags' => json_decode($r['tags'], true) ?: [], 'doc_id' => $r['doc_id'], 'cover' => $r['cover'],
        'custom' => json_decode($r['custom'], true) ?: new stdClass(), 'sort' => (float) $r['sort'],
        'subtasks' => $subs, 'subtasks_done' => $done, 'subtasks_total' => count($subs), 'parent_id' => $r['parent_id'] ?? '',
        'created_by' => $r['created_by'], 'created_at' => $r['created_at'], 'updated_at' => $r['updated_at'], 'done_at' => $r['done_at'],
    ];
}

function nk_index(array $rows): array
{
    $o = [];
    foreach ($rows as $r) {
        $o[$r['id']] = $r;
    }
    return $o;
}

// Every task, optionally filtered. Filters: status (todo|in_progress|review|done|open|all), list, space,
// assignee/who, priority (urgent|high|none|urgent_high), due (overdue|today|week|later|none), q (text),
// me (the person "me" means). Default: open tasks only.
function nk_tasks(PDO $db, array $f = []): array
{
    $lists = nk_index(nk_lists($db, true));
    $spaces = nk_index(nk_spaces($db));
    $rows = $db->query('SELECT * FROM tasks ORDER BY sort, created_at')->fetchAll();
    $subs = [];
    foreach ($rows as $r) if ($r['parent_id'] !== '') $subs[$r['parent_id']][] = nk_sub_brief($r);
    $out = [];
    $today = nk_today();
    $week = nk_add_days($today, 7);
    $status = (string) ($f['status'] ?? 'open');
    // Subtasks are tasks with a parent: left out unless asked for ("include" or "only").
    $sm = (string) ($f['subtasks'] ?? '');
    foreach ($rows as $r) {
        if ($sm === 'only' ? $r['parent_id'] === '' : ($sm !== 'include' && $r['parent_id'] !== '')) continue;
        $t = nk_task_out($r, $subs[$r['id']] ?? [], $lists, $spaces);
        if (!isset($lists[$t['list_id']]) || $lists[$t['list_id']]['archived'] && empty($f['list'])) {
            continue;
        }
        if ($status === 'open' && $t['status'] === 'done') continue;
        if ($status !== 'open' && $status !== 'all' && $status !== '' && $t['status'] !== $status
            && !in_array(mb_strtolower(str_replace('_', ' ', $status)), array_map(fn ($x) => mb_strtolower($x['name']), array_filter($lists[$t['list_id']]['statuses'], fn ($x) => $x['id'] === $t['status'])), true)) continue;
        if (!empty($f['list']) && $t['list_id'] !== $f['list']) continue;
        if (!empty($f['space']) && $t['space_id'] !== $f['space']) continue;
        $who = (string) ($f['who'] ?? $f['assignee'] ?? '');
        if ($who === 'me') $who = (string) ($f['me'] ?? '');
        if ($who !== '' && $who !== 'anyone' && ($who === 'none' ? $t['assignee'] !== '' : $t['assignee'] !== $who)) continue;
        $p = (string) ($f['priority'] ?? '');
        if ($p === 'urgent_high' && !in_array($t['priority'], ['urgent', 'high'], true)) continue;
        if (in_array($p, ['urgent', 'high'], true) && $t['priority'] !== $p) continue;
        if ($p === 'none' && $t['priority'] !== '') continue;
        $d = (string) ($f['due'] ?? '');
        if ($d === 'overdue' && !($t['due'] && $t['due'] < $today)) continue;
        if ($d === 'today' && $t['due'] !== $today) continue;
        if ($d === 'week' && !($t['due'] && $t['due'] <= $week)) continue;
        if ($d === 'later' && !($t['due'] && $t['due'] > $week)) continue;
        if ($d === 'none' && $t['due']) continue;
        if (!empty($f['tag']) && !in_array(mb_strtolower((string) $f['tag']), array_map('mb_strtolower', $t['tags']), true)) continue;
        if (!empty($f['q'])) {
            $hay = mb_strtolower($t['title'] . ' ' . $t['description'] . ' ' . implode(' ', $t['tags']) . ' ' . $t['list']);
            if (!str_contains($hay, mb_strtolower((string) $f['q']))) continue;
        }
        $out[] = $t;
    }
    return $out;
}

function nk_get_task(PDO $db, string $id, bool $withActivity = false): array
{
    $st = $db->prepare('SELECT * FROM tasks WHERE id = ?');
    $st->execute([$id]);
    $r = $st->fetch();
    if (!$r) {
        throw new NkError('No task with that id.', 404);
    }
    $st = $db->prepare('SELECT * FROM tasks WHERE parent_id = ? ORDER BY sort, created_at');
    $st->execute([$id]);
    $subs = array_map('nk_sub_brief', $st->fetchAll());
    $t = nk_task_out($r, $subs, nk_index(nk_lists($db, true)), nk_index(nk_spaces($db)));
    if ($withActivity) {
        $t['desc_blocks'] = ($r['desc_blocks'] ?? '') !== '' ? (json_decode($r['desc_blocks'], true) ?: []) : nk_text_to_blocks($r['description']);
        if ($t['parent_id'] !== '') {
            $ps = $db->prepare('SELECT title FROM tasks WHERE id = ?');
            $ps->execute([$t['parent_id']]);
            $t['parent_title'] = (string) $ps->fetchColumn();
        }
        $st = $db->prepare('SELECT * FROM activity WHERE task_id = ? ORDER BY created_at, rowid');
        $st->execute([$id]);
        $t['activity'] = $st->fetchAll();
    }
    return $t;
}

// Find a task by id, or by a unique title match (for the bot).
function nk_find_task(PDO $db, $ref): array
{
    $ref = trim((string) $ref);
    if ($ref === '') {
        throw new NkError('Say which task (its id or title).');
    }
    $st = $db->prepare('SELECT id FROM tasks WHERE id = ?');
    $st->execute([$ref]);
    if ($st->fetchColumn()) {
        return nk_get_task($db, $ref);
    }
    $all = nk_tasks($db, ['status' => 'all', 'subtasks' => 'include']);
    $exact = array_values(array_filter($all, fn ($t) => mb_strtolower($t['title']) === mb_strtolower($ref)));
    $hits = $exact ?: array_values(array_filter($all, fn ($t) => str_contains(mb_strtolower($t['title']), mb_strtolower($ref))));
    if (count($hits) === 1) {
        return nk_get_task($db, $hits[0]['id']);
    }
    if (count($hits) > 1) {
        throw new NkError('More than one task matches "' . $ref . '": ' . implode('; ', array_map(fn ($t) => $t['title'] . ' (' . $t['id'] . ')', array_slice($hits, 0, 6))) . '. Use the id.');
    }
    throw new NkError("No task matches \"$ref\".", 404);
}

// Shape task fields from a request body. Only keys present in $b are returned.
function nk_shape_task(PDO $db, array $b, bool $creating): array
{
    $o = [];
    if ($creating || array_key_exists('title', $b)) $o['title'] = nk_text($b['title'] ?? '', 200, 'task title', true);
    if (array_key_exists('desc_blocks', $b)) {
        // The description as blocks (rich text); the plain description follows it, for search and Nook Bot.
        $blocks = nk_clean_blocks($b['desc_blocks']);
        $o['desc_blocks'] = json_encode($blocks, JSON_UNESCAPED_UNICODE);
        $o['description'] = mb_substr(nk_blocks_to_text($blocks), 0, 8000);
    } elseif (array_key_exists('description', $b)) {
        $o['description'] = nk_text($b['description'], 8000, 'description');
        $o['desc_blocks'] = '';
    }
    if (array_key_exists('status', $b)) $o['status'] = (string) $b['status']; // checked against the list in create/update
    if (array_key_exists('priority', $b)) $o['priority'] = nk_priority($b['priority']);
    if (array_key_exists('assignee', $b)) $o['assignee'] = nk_person($b['assignee']);
    if (array_key_exists('due', $b)) $o['due'] = nk_date($b['due']);
    if (array_key_exists('platform', $b)) $o['platform'] = nk_text($b['platform'], 40, 'platform');
    if (array_key_exists('est_hours', $b)) {
        $h = $b['est_hours'];
        $o['est_hours'] = ($h === null || $h === '') ? null : max(0, min(999, round((float) $h, 2)));
    }
    if (array_key_exists('tags', $b)) $o['tags'] = json_encode(nk_tags($b['tags']), JSON_UNESCAPED_UNICODE);
    if (array_key_exists('doc_id', $b)) $o['doc_id'] = ($b['doc_id'] ?? '') ?: null;
    if (array_key_exists('cover', $b)) {
        $c = (string) $b['cover'];
        if ($c !== '' && !in_array($c, NK_COVERS, true) && !preg_match('#^uploads/[a-z0-9]+\.(jpg|png|webp|gif)$#', $c)) {
            throw new NkError('Cover must be one of: ' . implode(', ', NK_COVERS) . '.');
        }
        $o['cover'] = $c;
    }
    if (array_key_exists('custom', $b)) {
        // Keyed by field id or field name. Only the fields sent change; an empty value clears one.
        $c = [];
        $fields = nk_fields($db);
        $grew = false;
        foreach ((array) $b['custom'] as $k => $v) {
            $f = nk_find_field($db, $k);
            $val = nk_field_value($f, $v);
            $c[$f['id']] = $val;
            // A new dropdown option or label is added to the field.
            if (in_array($f['type'], ['select', 'labels'], true)) {
                foreach ((array) $val as $x) {
                    if ($x === '' || in_array($x, $f['options'], true)) continue;
                    foreach ($fields as &$ff) {
                        if ($ff['id'] === $f['id'] && !in_array($x, $ff['options'], true)) { $ff['options'][] = $x; $grew = true; }
                    }
                    unset($ff);
                }
            }
        }
        if ($grew) nk_set_setting($db, 'fields', json_encode($fields, JSON_UNESCAPED_UNICODE));
        $o['custom'] = $c;
    }
    if (array_key_exists('sort', $b)) $o['sort'] = (float) $b['sort'];
    if ($creating || array_key_exists('list_id', $b) || array_key_exists('list', $b)) {
        $o['list_id'] = nk_find_list($db, $b['list_id'] ?? $b['list'] ?? '', $b['space'] ?? null)['id'];
    }
    return $o;
}

function nk_create_task(PDO $db, array $b, string $by, bool $log = true): array
{
    $parent = null;
    $pref = (string) ($b['parent_id'] ?? $b['parent'] ?? '');
    if ($pref !== '') {
        // A subtask lives in its parent's list. Subtasks don't have subtasks of their own.
        $parent = nk_find_task($db, $pref);
        if ($parent['parent_id'] !== '') throw new NkError('A subtask can’t have subtasks. Add it to "' . $parent['title'] . '"’s parent instead.');
        $b['list_id'] = $parent['list_id'];
        unset($b['list'], $b['space']);
    }
    $o = nk_shape_task($db, $b, true);
    $o['status'] = isset($o['status']) ? nk_status_in($db, $o['list_id'], $o['status']) : nk_statuses_of($db, $o['list_id'])[0]['id'];
    if ($parent) $o['parent_id'] = $parent['id'];
    if (isset($o['custom'])) $o['custom'] = json_encode((object) array_filter($o['custom'], fn ($v) => $v !== '' && $v !== []), JSON_UNESCAPED_UNICODE);
    $o += ['description' => '', 'priority' => '', 'assignee' => '',
        'due' => null, 'platform' => '', 'est_hours' => null, 'tags' => '[]', 'doc_id' => null, 'cover' => '', 'custom' => '{}'];
    $now = nk_now();
    $o['id'] = nk_uid();
    $o['created_by'] = $by;
    $o['created_at'] = $o['updated_at'] = $now;
    $o['done_at'] = $o['status'] === 'done' ? $now : null;
    if (!isset($o['sort'])) {
        $st = $db->prepare('SELECT COALESCE(MAX(sort), 0) + 1 FROM tasks WHERE list_id = ?');
        $st->execute([$o['list_id']]);
        $o['sort'] = (float) $st->fetchColumn();
    }
    $cols = array_keys($o);
    $db->prepare('INSERT INTO tasks (' . implode(', ', $cols) . ') VALUES (' . implode(', ', array_fill(0, count($cols), '?')) . ')')
        ->execute(array_values($o));
    if (!$parent) {
        foreach ((array) ($b['subtasks'] ?? []) as $s) {
            nk_create_task($db, (is_array($s) ? $s : ['title' => $s]) + ['parent_id' => $o['id']], $by, false);
        }
    }
    nk_add_activity($db, $by, 'event', 'created this task', $o['id']);
    if ($parent && $log) {
        nk_add_activity($db, $by, 'event', 'added subtask "' . $o['title'] . '"', $parent['id']);
        $db->prepare('UPDATE tasks SET updated_at = ? WHERE id = ?')->execute([nk_now(), $parent['id']]);
    }
    return nk_get_task($db, $o['id'], true);
}

function nk_update_task(PDO $db, string $id, array $b, string $by): array
{
    $before = nk_get_task($db, $id);
    $pq = $db->prepare('SELECT desc_blocks FROM tasks WHERE id = ?');
    $pq->execute([$id]);
    $prevDesc = (string) $pq->fetchColumn();
    if ($before['parent_id'] !== '') unset($b['list_id'], $b['list'], $b['space']); // a subtask follows its parent's list
    $o = nk_shape_task($db, $b, false);
    if (!$o) {
        return nk_get_task($db, $id, true);
    }
    $listTo = $o['list_id'] ?? $before['list_id'];
    if (isset($o['status'])) $o['status'] = nk_status_in($db, $listTo, $o['status']);
    elseif ($listTo !== $before['list_id']) $o['status'] = nk_map_status($db, $before['list_id'], $listTo, $before['status']);
    if (isset($o['custom'])) {
        // File fields: keep only files that belong to this task; delete the ones taken off.
        $byId = nk_index(nk_fields($db));
        foreach ($o['custom'] as $fid => $val) {
            if (($byId[$fid]['type'] ?? '') !== 'file') continue;
            $st = $db->prepare('SELECT * FROM files WHERE task_id = ? AND field_id = ?');
            $st->execute([$id, $fid]);
            $rows = nk_index($st->fetchAll());
            $keep = [];
            foreach ($val as $fileId) {
                if (isset($rows[$fileId])) $keep[] = ['id' => $fileId, 'name' => $rows[$fileId]['name'], 'size' => (int) $rows[$fileId]['size'], 'mime' => $rows[$fileId]['mime']];
            }
            foreach ($rows as $rid => $r) {
                if (!in_array($rid, $val, true)) nk_delete_file_row($db, $r);
            }
            $o['custom'][$fid] = $keep;
        }
        $c = array_filter(array_merge((array) $before['custom'], $o['custom']), fn ($v) => $v !== '' && $v !== []);
        $o['custom'] = json_encode((object) $c, JSON_UNESCAPED_UNICODE);
    }
    if (isset($o['status']) && $o['status'] !== $before['status']) {
        $o['done_at'] = $o['status'] === 'done' ? nk_now() : null;
    }
    $o['updated_at'] = nk_now();
    $sets = implode(', ', array_map(fn ($k) => "$k = ?", array_keys($o)));
    $db->prepare("UPDATE tasks SET $sets WHERE id = ?")->execute([...array_values($o), $id]);
    if ($listTo !== $before['list_id']) {
        // Its subtasks move with it.
        $st = $db->prepare('SELECT id, status FROM tasks WHERE parent_id = ?');
        $st->execute([$id]);
        foreach ($st->fetchAll() as $c) {
            $db->prepare('UPDATE tasks SET list_id = ?, status = ?, updated_at = ? WHERE id = ?')
                ->execute([$listTo, nk_map_status($db, $before['list_id'], $listTo, $c['status']), nk_now(), $c['id']]);
        }
    }
    $after = nk_get_task($db, $id);
    if (isset($o['desc_blocks'])) {
        $was = nk_block_mentions(json_decode($prevDesc ?: '[]', true) ?: []);
        foreach (array_diff(nk_block_mentions(json_decode($o['desc_blocks'], true) ?: []), $was) as $p) {
            nk_add_activity($db, $by, 'event', 'mentioned ' . NK_PEOPLE[$p]['name'] . ' in the description', $id);
        }
    }
    foreach (nk_describe_changes($db, $before, $after) as $line) {
        nk_add_activity($db, $by, 'event', $line, $id);
    }
    return nk_get_task($db, $id, true);
}

function nk_describe_changes(PDO $db, array $a, array $b): array
{
    $out = [];
    if ($a['status'] !== $b['status']) $out[] = $b['status'] === 'done' ? 'marked this done' : 'moved this to ' . nk_status_name($db, $b['list_id'], $b['status']);
    if ($a['priority'] !== $b['priority']) $out[] = 'set priority to ' . NK_PRIORITIES[$b['priority']];
    if ($a['assignee'] !== $b['assignee']) $out[] = $b['assignee'] ? 'assigned this to ' . NK_PEOPLE[$b['assignee']]['name'] : 'unassigned this';
    if ($a['due'] !== $b['due']) $out[] = $b['due'] ? 'set the due date to ' . (new DateTimeImmutable($b['due']))->format('D, M j') : 'cleared the due date';
    if ($a['list_id'] !== $b['list_id']) $out[] = 'moved this to ' . $b['list'];
    if ($a['title'] !== $b['title']) $out[] = 'renamed this';
    if ($a['description'] !== $b['description']) $out[] = 'edited the description';
    return $out;
}

function nk_delete_task(PDO $db, string $id): array
{
    $t = nk_get_task($db, $id);
    foreach ($t['subtasks'] as $s) nk_delete_task($db, $s['id']);
    $db->prepare('DELETE FROM tasks WHERE id = ?')->execute([$id]);
    $db->prepare('DELETE FROM activity WHERE task_id = ?')->execute([$id]);
    $st = $db->prepare('SELECT * FROM files WHERE task_id = ?');
    $st->execute([$id]);
    foreach ($st->fetchAll() as $r) nk_delete_file_row($db, $r);
    return ['id' => $id, 'title' => $t['title']];
}

function nk_add_subtask(PDO $db, string $taskId, $title, string $by, bool $log = true): array
{
    $b = is_array($title) ? $title : ['title' => $title];
    nk_create_task($db, $b + ['parent_id' => $taskId], $by, $log);
    return nk_get_task($db, nk_find_task($db, $taskId)['id'], true);
}

// The old subtask calls: title, done (true moves it to the closed status, false to the first) or delete.
// Returns the parent task.
function nk_update_subtask(PDO $db, string $subId, array $b, string $by): array
{
    $s = nk_get_task($db, $subId);
    if ($s['parent_id'] === '') throw new NkError('That task isn’t a subtask.', 404);
    if (!empty($b['delete'])) {
        nk_delete_task($db, $subId);
        nk_add_activity($db, $by, 'event', 'deleted subtask "' . $s['title'] . '"', $s['parent_id']);
        return nk_get_task($db, $s['parent_id'], true);
    }
    $o = array_intersect_key($b, array_flip(['title', 'status', 'priority', 'assignee', 'due', 'custom', 'desc_blocks', 'description', 'tags']));
    if (array_key_exists('done', $b) && (bool) $b['done'] !== ($s['status'] === 'done')) $o['status'] = $b['done'] ? 'done' : nk_statuses_of($db, $s['list_id'])[0]['id'];
    if ($o) nk_update_task($db, $subId, $o, $by);
    if (isset($o['status']) && ($o['status'] === 'done') !== ($s['status'] === 'done')) {
        nk_add_activity($db, $by, 'event', ($o['status'] === 'done' ? 'checked off "' : 'unchecked "') . $s['title'] . '"', $s['parent_id']);
    }
    $db->prepare('UPDATE tasks SET updated_at = ? WHERE id = ?')->execute([nk_now(), $s['parent_id']]);
    return nk_get_task($db, $s['parent_id'], true);
}

// One-time: the old checklist subtasks become tasks with a parent (same ids, same list).
function nk_migrate_subtasks(PDO $db): void
{
    $db->beginTransaction();
    $rows = $db->query('SELECT s.*, t.list_id, t.created_by, t.created_at FROM subtasks s JOIN tasks t ON t.id = s.task_id ORDER BY s.sort, s.rowid')->fetchAll();
    $ins = $db->prepare("INSERT OR IGNORE INTO tasks (id, list_id, title, description, status, priority, assignee, due, platform, est_hours, tags, doc_id, cover, custom, sort,
        created_by, created_at, updated_at, done_at, parent_id) VALUES (?, ?, ?, '', ?, '', '', NULL, '', NULL, '[]', NULL, '', '{}', ?, ?, ?, ?, ?, ?)");
    foreach ($rows as $r) {
        $first = nk_statuses_of($db, $r['list_id'])[0]['id'];
        $ins->execute([$r['id'], $r['list_id'], $r['title'], $r['done'] ? 'done' : $first, (float) $r['sort'], $r['created_by'], $r['created_at'], nk_now(),
            $r['done'] ? nk_now() : null, $r['task_id']]);
    }
    $db->exec('DELETE FROM subtasks');
    nk_set_setting($db, 'subtasks_v2', '1');
    $db->commit();
}

function nk_comment(PDO $db, string $taskId, $text, string $by): array
{
    nk_get_task($db, $taskId);
    nk_add_activity($db, $by, 'comment', nk_text($text, 4000, 'comment', true), $taskId);
    return nk_get_task($db, $taskId, true);
}

// ---------- docs ----------

// Rich text inside a block: bold, italic, underline, strike, inline code, links, line breaks and @mentions.
// Anything else is unwrapped to its text.
function nk_clean_html(string $html): string
{
    if ($html === '' || !str_contains($html, '<') && !str_contains($html, '&')) return $html;
    $doc = new DOMDocument();
    libxml_use_internal_errors(true);
    $doc->loadHTML('<?xml encoding="utf-8"?><div id="r">' . $html . '</div>', LIBXML_NONET);
    libxml_clear_errors();
    $root = $doc->getElementById('r');
    if (!$root) return htmlspecialchars(strip_tags($html), ENT_QUOTES);
    $walk = function (DOMNode $n) use (&$walk): string {
        $out = '';
        foreach ($n->childNodes as $c) {
            if ($c instanceof DOMText) { $out .= htmlspecialchars($c->nodeValue, ENT_QUOTES | ENT_HTML5); continue; }
            if (!$c instanceof DOMElement) continue;
            $tag = strtolower($c->tagName);
            $tag = ['strong' => 'b', 'em' => 'i', 'strike' => 's', 'del' => 's'][$tag] ?? $tag;
            if ($tag === 'br') { $out .= '<br>'; continue; }
            if (in_array($tag, ['script', 'style', 'template', 'iframe', 'object', 'svg'], true)) continue;
            if ($tag === 'span' && str_contains(' ' . $c->getAttribute('class') . ' ', ' mention ')) {
                $p = $c->getAttribute('data-person');
                if (isset(NK_PEOPLE[$p])) $out .= '<span class="mention" data-person="' . $p . '" contenteditable="false">@' . htmlspecialchars(NK_PEOPLE[$p]['name'], ENT_QUOTES) . '</span>';
                continue;
            }
            $inner = $walk($c);
            if (in_array($tag, ['b', 'i', 'u', 's', 'code'], true)) { $out .= $inner === '' ? '' : "<$tag>$inner</$tag>"; continue; }
            if ($tag === 'a') {
                $href = trim($c->getAttribute('href'));
                $out .= preg_match('#^(https?://|mailto:|\#/)#i', $href) ? '<a href="' . htmlspecialchars($href, ENT_QUOTES) . '" target="_blank" rel="noopener">' . $inner . '</a>' : $inner;
                continue;
            }
            $out .= ($tag === 'div' || $tag === 'p') && $out !== '' ? '<br>' . $inner : $inner;
        }
        return $out;
    };
    return preg_replace('#(<br>)+$#', '', $walk($root));
}

function nk_html_text(string $html): string
{
    return html_entity_decode(strip_tags(str_replace('<br>', "\n", $html)), ENT_QUOTES | ENT_HTML5, 'UTF-8');
}

function nk_clean_blocks($blocks): array
{
    $out = [];
    foreach ((array) $blocks as $b) {
        if (!is_array($b)) {
            continue;
        }
        $type = in_array($b['type'] ?? '', NK_BLOCK_TYPES, true) ? $b['type'] : 'text';
        $o = ['id' => preg_match('/^[a-z0-9]{4,20}$/', (string) ($b['id'] ?? '')) ? $b['id'] : nk_uid(), 'type' => $type];
        if (!in_array($type, ['divider', 'image', 'db'], true)) {
            if ($type !== 'code' && isset($b['html']) && $b['html'] !== '') {
                $o['html'] = mb_substr(nk_clean_html((string) $b['html']), 0, 20000);
                $o['text'] = mb_substr(nk_html_text($o['html']), 0, 8000);
                if ($o['html'] === htmlspecialchars($o['text'], ENT_QUOTES | ENT_HTML5)) unset($o['html']);
            } else {
                $o['text'] = mb_substr((string) ($b['text'] ?? ''), 0, $type === 'code' ? 20000 : 8000);
            }
        }
        $indent = (int) ($b['indent'] ?? 0);
        if ($indent > 0) $o['indent'] = min(4, $indent);
        if ($type === 'todo') $o['done'] = !empty($b['done']);
        if ($type === 'task') $o['task_id'] = (string) ($b['task_id'] ?? '');
        if ($type === 'heading') {
            $o['level'] = max(1, min(3, (int) ($b['level'] ?? 1)));
            if (!empty($b['toggle'])) $o['toggle'] = true;
        }
        if ($type === 'toggle' || !empty($o['toggle'])) $o['open'] = !array_key_exists('open', $b) || !empty($b['open']);
        if (in_array($type, ['callout', 'banner'], true)) {
            $c = strtolower((string) ($b['color'] ?? ''));
            $o['color'] = in_array($c, NK_STATUS_COLORS, true) ? $c : ($type === 'banner' ? 'coral' : 'butter');
        }
        if ($type === 'code') $o['lang'] = mb_substr(preg_replace('/[^a-z0-9+#.-]/i', '', (string) ($b['lang'] ?? '')), 0, 20);
        if ($type === 'image') {
            $o['file_id'] = preg_match('/^[a-z0-9]{4,20}$/', (string) ($b['file_id'] ?? '')) ? $b['file_id'] : '';
            $o['caption'] = nk_text($b['caption'] ?? '', 300, 'caption');
            $o['width'] = in_array($b['width'] ?? '', ['small', 'medium', 'full'], true) ? $b['width'] : 'full';
        }
        if ($type === 'db') $o['list_id'] = preg_match('/^[a-z0-9_-]{1,40}$/i', (string) ($b['list_id'] ?? '')) ? $b['list_id'] : '';
        $out[] = $o;
    }
    return array_slice($out, 0, 2000);
}

// People @mentioned in blocks.
function nk_block_mentions(array $blocks): array
{
    $who = [];
    foreach ($blocks as $b) {
        if (preg_match_all('/data-person="([a-z]+)"/', (string) ($b['html'] ?? ''), $m)) foreach ($m[1] as $p) $who[$p] = 1;
    }
    return array_keys($who);
}

// An image put into a doc or a task description. Served behind the lab login, like file fields.
function nk_add_upload(PDO $db, array $file, string $by): array
{
    if (($file['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_OK) throw new NkError("The picture didn't upload. Pictures can be up to 20 MB.");
    if ($file['size'] > 20 * 1024 * 1024) throw new NkError('That picture is over 20 MB.');
    $mime = (new finfo(FILEINFO_MIME_TYPE))->file($file['tmp_name']) ?: '';
    if (!in_array($mime, ['image/jpeg', 'image/png', 'image/gif', 'image/webp'], true)) throw new NkError('Pick a JPG, PNG, GIF or WebP picture.');
    $name = mb_substr(preg_replace('/[\x00-\x1f\/\\\\]+/', '', (string) ($file['name'] ?? 'picture')) ?: 'picture', 0, 120);
    $id = nk_uid();
    if (!move_uploaded_file($file['tmp_name'], nk_files_dir() . '/' . $id)) throw new NkError("Couldn't save the picture on the server.", 500);
    $db->prepare('INSERT INTO files (id, task_id, list_id, field_id, name, mime, size, path, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
        ->execute([$id, '', '', '_img', $name, $mime, (int) $file['size'], $id, $by, nk_now()]);
    return ['id' => $id, 'name' => $name, 'mime' => $mime, 'size' => (int) $file['size']];
}

// Turn plain text (as a bot would write it) into blocks: "# " heading, "- " bullet, "[ ] "/"[x] " to-do,
// "> " callout, "---" divider, anything else a paragraph.
function nk_text_to_blocks(string $text): array
{
    $blocks = [];
    foreach (preg_split('/\r?\n/', $text) as $line) {
        $t = trim($line);
        if ($t === '') continue;
        if ($t === '---') $blocks[] = ['type' => 'divider'];
        elseif (preg_match('/^(#{1,6})\s+(.*)$/', $t, $m)) $blocks[] = ['type' => 'heading', 'text' => $m[2], 'level' => min(3, strlen($m[1]))];
        elseif (preg_match('/^\d+[.)]\s+(.*)$/', $t, $m)) $blocks[] = ['type' => 'number', 'text' => $m[1]];
        elseif (preg_match('/^[-*]\s+\[( |x|X)\]\s+(.*)$/', $t, $m) || preg_match('/^\[( |x|X)\]\s+(.*)$/', $t, $m)) $blocks[] = ['type' => 'todo', 'text' => $m[2], 'done' => strtolower($m[1]) === 'x'];
        elseif (preg_match('/^[-*•]\s+(.*)$/', $t, $m)) $blocks[] = ['type' => 'bullet', 'text' => $m[1]];
        elseif (preg_match('/^>\s*(.*)$/', $t, $m)) $blocks[] = ['type' => 'callout', 'text' => $m[1]];
        else $blocks[] = ['type' => 'text', 'text' => $t];
    }
    return nk_clean_blocks($blocks);
}

function nk_blocks_to_text(array $blocks): string
{
    $lines = [];
    foreach ($blocks as $b) {
        $lines[] = match ($b['type']) {
            'heading' => str_repeat('#', $b['level'] ?? 1) . ' ' . $b['text'], 'bullet' => '- ' . $b['text'], 'number' => '1. ' . $b['text'],
            'toggle' => '▸ ' . $b['text'], 'quote', 'pullquote' => '" ' . $b['text'], 'banner' => '> ' . $b['text'], 'code' => "```\n" . $b['text'] . "\n```",
            'image' => '(picture' . (($b['caption'] ?? '') !== '' ? ': ' . $b['caption'] : '') . ')', 'db' => '(list ' . ($b['list_id'] ?? '') . ')', 'todo' => '[' . (!empty($b['done']) ? 'x' : ' ') . '] ' . $b['text'],
            'callout' => '> ' . $b['text'], 'divider' => '---', 'task' => '(linked task ' . ($b['task_id'] ?? '') . ') ' . $b['text'],
            default => $b['text'] ?? '',
        };
        if (!empty($b['indent']) && $lines) $lines[count($lines) - 1] = str_repeat('  ', $b['indent']) . end($lines);
    }
    return implode("\n", $lines);
}

function nk_doc_out(array $r, bool $full = false): array
{
    $d = ['id' => $r['id'], 'space_id' => $r['space_id'], 'folder_id' => $r['folder_id'] ?? '', 'list_id' => $r['list_id'] ?? '', 'project_id' => $r['project_id'] ?? '', 'title' => $r['title'], 'sort' => (int) $r['sort'],
        'created_by' => $r['created_by'], 'created_at' => $r['created_at'], 'updated_by' => $r['updated_by'], 'updated_at' => $r['updated_at']];
    if ($full) {
        $d['blocks'] = json_decode($r['blocks'], true) ?: [];
    }
    return $d;
}

function nk_docs(PDO $db): array
{
    return array_map('nk_doc_out', $db->query('SELECT * FROM docs ORDER BY space_id IS NOT NULL, sort, title')->fetchAll());
}

function nk_get_doc(PDO $db, string $id, bool $withExtras = false): array
{
    $st = $db->prepare('SELECT * FROM docs WHERE id = ?');
    $st->execute([$id]);
    $r = $st->fetch();
    if (!$r) {
        throw new NkError('No doc with that id.', 404);
    }
    $d = nk_doc_out($r, true);
    if ($withExtras) {
        $st = $db->prepare('SELECT * FROM activity WHERE doc_id = ? ORDER BY created_at DESC, rowid DESC LIMIT 12');
        $st->execute([$id]);
        $d['edits'] = $st->fetchAll();
        $linked = array_filter(array_column(array_filter($d['blocks'], fn ($b) => $b['type'] === 'task'), 'task_id'));
        $d['linked_tasks'] = array_values(array_filter(nk_tasks($db, ['status' => 'all']), fn ($t) => $t['doc_id'] === $id || in_array($t['id'], $linked, true)));
    }
    return $d;
}

function nk_find_doc(PDO $db, $ref): array
{
    $ref = trim((string) $ref);
    $st = $db->prepare('SELECT id FROM docs WHERE id = ?');
    $st->execute([$ref]);
    if ($st->fetchColumn()) {
        return nk_get_doc($db, $ref);
    }
    $hits = array_values(array_filter(nk_docs($db), fn ($d) => str_contains(mb_strtolower($d['title']), mb_strtolower($ref))));
    if (count($hits) === 1) {
        return nk_get_doc($db, $hits[0]['id']);
    }
    throw new NkError($hits ? 'More than one doc matches. Use the id.' : "No doc matches \"$ref\".", $hits ? 400 : 404);
}

function nk_create_doc(PDO $db, array $b, string $by): array
{
    $space = ($b['space_id'] ?? $b['space'] ?? '');
    $folderId = (string) ($b['folder_id'] ?? '');
    $listId = (string) ($b['list_id'] ?? $b['client'] ?? '');
    $projectId = (string) ($b['project_id'] ?? $b['project'] ?? '');
    if ($listId !== '') { $listId = nk_find_list($db, $listId)['id']; $folderId = ''; $projectId = ''; }
    if ($projectId !== '') { $pr = nk_find_project($db, $projectId); $projectId = $pr['id']; $folderId = ''; }
    $spaceId = $listId !== '' ? nk_get_list($db, $listId)['space_id'] : ($projectId !== '' ? $pr['space_id'] : ($folderId !== '' ? nk_get_folder($db, $folderId)['space_id']
        : (($space === '' || $space === 'wiki' || stripos((string) $space, 'wiki') !== false) ? null : nk_find_space($db, $space)['id'])));
    $blocks = isset($b['blocks']) ? nk_clean_blocks($b['blocks']) : nk_text_to_blocks((string) ($b['text'] ?? ''));
    $now = nk_now();
    $id = nk_uid();
    $db->prepare('INSERT INTO docs (id, space_id, folder_id, list_id, project_id, title, blocks, sort, created_by, created_at, updated_by, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
        ->execute([$id, $spaceId, $folderId, $listId, $projectId, nk_text($b['title'] ?? 'Untitled', 160, 'title') ?: 'Untitled', json_encode($blocks, JSON_UNESCAPED_UNICODE),
            (int) $db->query('SELECT COALESCE(MAX(sort),0)+1 FROM docs')->fetchColumn(), $by, $now, $by, $now]);
    nk_add_activity($db, $by, 'event', 'created this doc', null, $id);
    return nk_get_doc($db, $id, true);
}

// Change a doc. blocks replaces the content; append_text adds to the end; title / space_id rename or move.
function nk_update_doc(PDO $db, string $id, array $b, string $by): array
{
    $d = nk_get_doc($db, $id);
    $sets = [];
    $what = [];
    if (array_key_exists('title', $b)) {
        $sets['title'] = nk_text($b['title'], 160, 'title') ?: 'Untitled';
        if ($sets['title'] !== $d['title']) $what[] = 'renamed this doc';
    }
    $pref = (string) ($b['project_id'] ?? $b['project'] ?? '');
    if ($pref !== '') {
        $pr = nk_find_project($db, $pref);
        $sets['project_id'] = $pr['id'];
        $sets['space_id'] = $pr['space_id'];
        $sets['folder_id'] = '';
    } elseif (array_key_exists('folder_id', $b) && (string) $b['folder_id'] !== '') {
        $sets['folder_id'] = (string) $b['folder_id'];
        $sets['space_id'] = nk_get_folder($db, $sets['folder_id'])['space_id'];
        $sets['project_id'] = '';
    } elseif (array_key_exists('space_id', $b) || array_key_exists('folder_id', $b)) {
        $s = (string) ($b['space_id'] ?? $d['space_id'] ?? '');
        $sets['space_id'] = ($s === '' || $s === 'wiki') ? null : nk_find_space($db, $s)['id'];
        $sets['folder_id'] = '';
        $sets['project_id'] = '';
    }
    $blocks = null;
    if (array_key_exists('blocks', $b)) $blocks = nk_clean_blocks($b['blocks']);
    if (array_key_exists('text', $b)) $blocks = nk_text_to_blocks((string) $b['text']);
    if (!empty($b['append_text'])) $blocks = array_merge($blocks ?? $d['blocks'], nk_text_to_blocks((string) $b['append_text']));
    if ($blocks !== null) {
        $sets['blocks'] = json_encode($blocks, JSON_UNESCAPED_UNICODE);
        foreach (array_diff(nk_block_mentions($blocks), nk_block_mentions($d['blocks'])) as $p) $what[] = 'mentioned ' . NK_PEOPLE[$p]['name'];
        // Name the section that changed, like "edited Checklist".
        $section = nk_changed_section($d['blocks'], $blocks);
        $what[] = $section ? 'edited ' . $section : 'edited this doc';
    }
    if (!$sets) {
        return nk_get_doc($db, $id, true);
    }
    $sets['updated_by'] = $by;
    $sets['updated_at'] = nk_now();
    $db->prepare('UPDATE docs SET ' . implode(', ', array_map(fn ($k) => "$k = ?", array_keys($sets))) . ' WHERE id = ?')
        ->execute([...array_values($sets), $id]);
    // Fold repeated edits by the same person within 10 minutes into one line.
    foreach (array_unique($what) as $w) {
        $st = $db->prepare('SELECT id, created_at FROM activity WHERE doc_id = ? ORDER BY created_at DESC, rowid DESC LIMIT 1');
        $st->execute([$id]);
        $last = $st->fetch();
        $lastP = $last ? $db->query('SELECT person, text FROM activity WHERE id = ' . $db->quote($last['id']))->fetch() : null;
        if ($last && $lastP['person'] === $by && $lastP['text'] === $w && strtotime($last['created_at']) > time() - 600) {
            $db->prepare('UPDATE activity SET created_at = ? WHERE id = ?')->execute([nk_now(), $last['id']]);
        } else {
            nk_add_activity($db, $by, 'event', $w, null, $id);
        }
    }
    return nk_get_doc($db, $id, true);
}

function nk_changed_section(array $old, array $new): ?string
{
    $heading = null;
    $max = max(count($old), count($new));
    for ($i = 0; $i < $max; $i++) {
        $n = $new[$i] ?? null;
        $o = $old[$i] ?? null;
        if ($n && $n['type'] === 'heading') $heading = $n['text'];
        $strip = fn ($b) => $b ? [$b['type'], $b['text'] ?? '', $b['done'] ?? null] : null;
        if ($strip($n) !== $strip($o)) {
            return $heading;
        }
    }
    return null;
}

function nk_delete_doc(PDO $db, string $id): array
{
    $d = nk_get_doc($db, $id);
    $db->prepare('DELETE FROM docs WHERE id = ?')->execute([$id]);
    $db->prepare('DELETE FROM activity WHERE doc_id = ?')->execute([$id]);
    $db->prepare('UPDATE tasks SET doc_id = NULL WHERE doc_id = ?')->execute([$id]);
    $db->prepare('UPDATE lists SET doc_id = NULL WHERE doc_id = ?')->execute([$id]);
    return ['id' => $id, 'title' => $d['title']];
}

// ---------- saved views ----------

// Saved views a person can see: the shared ones and their own. scope is '' for Everything, or "list:<id>",
// "project:<id>", "folder:<id>", "space:<id>".
function nk_views(PDO $db, string $me = ''): array
{
    $st = $db->prepare("SELECT * FROM views WHERE owner = '' OR owner = ? ORDER BY sort, rowid");
    $st->execute([$me]);
    return array_map(fn ($r) => ['id' => $r['id'], 'name' => $r['name'], 'filters' => json_decode($r['filters'], true) ?: new stdClass(),
        'pinned' => (bool) $r['pinned'], 'sort' => (int) $r['sort'], 'scope' => $r['scope'], 'owner' => $r['owner']], $st->fetchAll());
}

function nk_clean_filters($f): array
{
    $ok = ['q', 'who', 'space', 'status', 'due', 'priority', 'group', 'list', 'tag'];
    $o = [];
    foreach ((array) $f as $k => $v) {
        if (in_array($k, $ok, true) && is_scalar($v) && (string) $v !== '') $o[$k] = mb_substr((string) $v, 0, 80);
    }
    // Extra rules on any field: [{f: "due" | "cf:<id>" | …, op: "is" | "contains" | …, v: "…"}].
    $field = fn ($v) => is_string($v) && preg_match('/^(cf:)?[A-Za-z0-9_-]{1,44}$/', $v);
    if (!empty($f['rules']) && is_array($f['rules'])) {
        foreach (array_slice($f['rules'], 0, 12) as $r) {
            if (is_array($r) && $field($r['f'] ?? null) && is_string($r['op'] ?? null) && preg_match('/^[a-z_]{1,12}$/', $r['op'])) {
                $o['rules'][] = ['f' => $r['f'], 'op' => $r['op'], 'v' => mb_substr(is_scalar($r['v'] ?? '') ? (string) ($r['v'] ?? '') : '', 0, 80)];
            }
        }
    }
    if (isset($f['sort']['key']) && $field($f['sort']['key'])) $o['sort'] = ['key' => $f['sort']['key'], 'dir' => ($f['sort']['dir'] ?? 1) < 0 ? -1 : 1];
    if (!empty($f['columns']) && is_array($f['columns'])) $o['columns'] = array_values(array_filter(array_slice($f['columns'], 0, 40), $field));
    if (in_array($f['mode'] ?? '', NK_VIEW_MODES, true)) $o['mode'] = $f['mode'];
    if (!empty($f['subs'])) $o['subs'] = true;
    return $o;
}

function nk_save_view(PDO $db, array $b, string $by = ''): array
{
    $id = (string) ($b['id'] ?? '');
    if ($id !== '') {
        $st = $db->prepare('SELECT owner FROM views WHERE id = ?');
        $st->execute([$id]);
        $owner = $st->fetchColumn();
        if ($owner === false) throw new NkError('No view with that id.', 404);
        if ($owner !== '' && $owner !== $by) throw new NkError('That view belongs to someone else.', 403);
        if (!empty($b['delete'])) {
            $db->prepare('DELETE FROM views WHERE id = ?')->execute([$id]);
            return nk_views($db, $by);
        }
        $sets = [];
        if (array_key_exists('name', $b)) $sets['name'] = nk_text($b['name'], 40, 'view name', true);
        if (array_key_exists('filters', $b)) $sets['filters'] = json_encode(nk_clean_filters($b['filters']));
        if (array_key_exists('pinned', $b)) $sets['pinned'] = $b['pinned'] ? 1 : 0;
        if (array_key_exists('private', $b) && $by !== 'bot') $sets['owner'] = $b['private'] ? $by : '';
        if ($sets) {
            $db->prepare('UPDATE views SET ' . implode(', ', array_map(fn ($k) => "$k = ?", array_keys($sets))) . ' WHERE id = ?')
                ->execute([...array_values($sets), $id]);
        }
        return nk_views($db, $by);
    }
    $scope = (string) ($b['scope'] ?? '');
    if ($scope !== '' && !preg_match('/^(list|project|folder|space):[A-Za-z0-9_-]{1,40}$/', $scope)) throw new NkError('scope must be empty (Everything) or like "list:<id>".');
    $db->prepare('INSERT INTO views (id, name, filters, pinned, sort, scope, owner) VALUES (?, ?, ?, ?, ?, ?, ?)')
        ->execute([nk_uid(), nk_text($b['name'] ?? '', 40, 'view name', true), json_encode(nk_clean_filters($b['filters'] ?? [])),
            !empty($b['pinned']) ? 1 : 0, (int) $db->query('SELECT COALESCE(MAX(sort),0)+1 FROM views')->fetchColumn(), $scope,
            !empty($b['private']) && $by !== 'bot' ? $by : '']);
    return nk_views($db, $by);
}

// ---------- overview (for the bot and the Home screen) ----------

function nk_overview(PDO $db): array
{
    $open = nk_tasks($db);
    $today = nk_today();
    $byPerson = [];
    foreach (NK_PEOPLE as $id => $p) {
        $byPerson[$p['name']] = count(array_filter($open, fn ($t) => $t['assignee'] === $id));
    }
    $bySpace = [];
    foreach (nk_spaces($db) as $s) {
        $bySpace[$s['name']] = count(array_filter($open, fn ($t) => $t['space_id'] === $s['id']));
    }
    $slim = fn ($t) => array_intersect_key($t, array_flip(['id', 'title', 'space', 'list', 'status', 'priority', 'assignee', 'due']));
    return [
        'today' => $today,
        'timezone' => NK_TZ,
        'people' => array_values(NK_PEOPLE),
        'open_tasks' => count($open),
        'overdue' => array_values(array_map($slim, array_filter($open, fn ($t) => $t['due'] && $t['due'] < $today))),
        'due_today' => array_values(array_map($slim, array_filter($open, fn ($t) => $t['due'] === $today))),
        'assigned_to_nook_bot' => array_values(array_map($slim, array_filter($open, fn ($t) => $t['assignee'] === 'bot'))),
        'open_by_person' => $byPerson,
        'open_by_space' => $bySpace,
    ];
}

// ---------- uploads (task cover pictures) ----------

function nk_save_upload(array $file): string
{
    if (($file['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_OK) {
        throw new NkError("The picture didn't upload. Try a smaller one (under 5 MB).");
    }
    if ($file['size'] > 5 * 1024 * 1024) {
        throw new NkError('That picture is over 5 MB.');
    }
    $info = @getimagesize($file['tmp_name']);
    $ext = ['image/jpeg' => 'jpg', 'image/png' => 'png', 'image/webp' => 'webp', 'image/gif' => 'gif'][$info['mime'] ?? ''] ?? null;
    if (!$ext) {
        throw new NkError('Use a JPG, PNG, WebP or GIF picture.');
    }
    $dir = dirname(__DIR__) . '/uploads';
    if (!is_dir($dir)) {
        mkdir($dir, 0755, true);
    }
    $name = bin2hex(random_bytes(10)) . '.' . $ext;
    if (!move_uploaded_file($file['tmp_name'], "$dir/$name")) {
        throw new NkError("Couldn't save the picture on the server.", 500);
    }
    return 'uploads/' . $name;
}

// ---------- API key for Nook Bot (stored hashed; shown once) ----------

function nk_make_key(PDO $db): string
{
    $key = 'nk_' . bin2hex(random_bytes(24));
    nk_set_setting($db, 'api_key_hash', hash('sha256', $key));
    nk_set_setting($db, 'api_key_hint', substr($key, 0, 7) . '…' . substr($key, -4));
    nk_set_setting($db, 'api_key_created', nk_now());
    return $key;
}

function nk_key_ok(PDO $db, string $key): bool
{
    $hash = nk_setting($db, 'api_key_hash');
    return $hash !== null && $key !== '' && hash_equals($hash, hash('sha256', $key));
}

function nk_request_key(): string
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

// ---------- who is using the screens ----------

function nk_me(): string
{
    $p = (string) ($_SESSION['nook_person'] ?? 'chachi');
    return isset(NK_PEOPLE[$p]) && $p !== 'bot' ? $p : 'chachi';
}

function nk_set_me(string $p): void
{
    $p = nk_person($p, false);
    if ($p === 'bot') {
        throw new NkError('Pick Chachi or Emily.');
    }
    $_SESSION['nook_person'] = $p;
}

// ---------- sample data (the "Load sample data" button) ----------

function nk_load_sample(PDO $db, string $by): array
{
    $lists = [];
    foreach (nk_lists($db) as $l) {
        $lists[$l['name']] = $l['id'];
    }
    $d = fn (int $n) => nk_add_days(nk_today(), $n);
    $doc = nk_create_doc($db, ['space' => 'marketing', 'title' => 'Holiday bundle launch plan',
        'text' => "# Dates\nCart opens Dec 8, closes Dec 15.\n# Checklist\n[ ] Sales page live\n[ ] 3 launch emails scheduled\n[ ] 6 Reels batched\n> Testimonials for the sales page live in this doc. Add new ones under a heading so Nook Bot can find them."], $by);
    nk_create_doc($db, ['space' => 'marketing', 'title' => 'Brand voice guide', 'text' => "# Voice\nWarm, first person, talks to \"you\".\n# Words we use\n- therapy, practice, families"], $by);
    nk_create_doc($db, ['space' => 'client', 'title' => 'Consult intake checklist', 'text' => "[ ] Intake form received\n[ ] Insurance checked\n[ ] Consult booked"], $by);
    nk_create_doc($db, ['space' => 'ops', 'title' => 'SOP: Monthly bookkeeping', 'text' => "# Steps\n- Reconcile Stripe payouts\n- Categorize expenses\n- Send summary to CPA"], $by);
    nk_update_list($db, $lists['Holiday bundle'], ['note' => 'cart opens Dec 8, closes Dec 15', 'doc_id' => $doc['id']]);
    $rows = [
        ['Design bundle mockups', 'Holiday bundle', 'review', '', 'chachi', -1, ['Shop', 'Batchable'], 'gift', null, []],
        ['Write sales page for Holiday bundle', 'Holiday bundle', 'in_progress', 'high', 'chachi', 0, ['Website', 'Paid'], 'page', 6, ['Headline options', 'Bonus stack', 'FAQ section']],
        ['Schedule launch emails in Flodesk', 'Holiday bundle', 'todo', 'high', 'emily', 1, ['Email'], 'envelope', 3, ['Email 1: cart open', 'Email 2: bonus', 'Email 3: last call']],
        ['Send proposal to discovery-call lead', 'Consult pipeline', 'todo', 'urgent', 'emily', -1, [], '', null, []],
        ['Reconcile November Stripe payouts', 'Finance', 'todo', 'high', 'emily', -3, [], '', null, []],
        ['Reply to giveaway DMs', 'Instagram content', 'todo', 'urgent', 'emily', 0, [], '', null, []],
        ['Answer refund requests', 'Customer support', 'todo', '', 'bot', 0, [], '', null, []],
        ['Prep notes for Thursday consult', 'Active consults', 'in_progress', 'high', 'emily', 1, [], '', null, []],
        ['Fix checkout button on mobile', 'Bugs & fixes', 'in_progress', 'high', 'chachi', 2, [], '', null, []],
        ['Batch 6 Reels for December', 'Instagram content', 'in_progress', '', 'chachi', 2, ['Reels'], 'camera', null, []],
        ['Draft Sunday newsletter', 'Newsletter', 'todo', '', 'bot', 3, [], '', null, []],
        ['Send consult recap and replay link', 'Follow-ups', 'todo', '', 'chachi', 4, [], '', null, []],
        ['Plan Nook v1 build', 'Apps', 'todo', '', 'chachi', 10, [], '', null, []],
        ['Send Q4 estimated taxes to CPA', 'Finance', 'todo', 'high', 'chachi', 12, [], '', null, []],
        ['Renew business license', 'Admin & legal', 'todo', '', 'chachi', 20, [], '', null, []],
    ];
    $made = 0;
    foreach ($rows as [$title, $list, $status, $prio, $who, $due, $tags, $cover, $hours, $subs]) {
        if (!isset($lists[$list])) continue;
        $t = nk_create_task($db, ['title' => $title, 'list_id' => $lists[$list], 'status' => $status, 'priority' => $prio,
            'assignee' => $who, 'due' => $d($due), 'tags' => $tags, 'cover' => $cover, 'est_hours' => $hours, 'subtasks' => $subs,
            'doc_id' => $list === 'Holiday bundle' ? $doc['id'] : null,
            'description' => $title === 'Write sales page for Holiday bundle' ? 'Long-form page. Pull testimonials from the launch doc.' : ''], $by);
        if ($title === 'Write sales page for Holiday bundle') {
            nk_comment($db, $t['id'], 'Can we add the gift-card angle?', 'emily');
            nk_comment($db, $t['id'], 'Drafted 3 headline options in the linked doc.', 'bot');
        }
        $made++;
    }
    return ['tasks' => $made, 'docs' => 4];
}

// ---------- everything the screens need in one call ----------

function nk_boot(PDO $db): array
{
    return [
        'me' => nk_me(),
        'today' => nk_today(),
        'now' => (new DateTimeImmutable('now', nk_tz()))->format(DATE_ATOM),
        'people' => nk_people($db),
        'dash' => nk_dash($db, nk_me()),
        'link_icons' => NK_LINK_ICONS,
        'spaces' => nk_spaces($db),
        'lists' => nk_lists($db),
        'folders' => nk_folders($db),
        'tasks' => nk_tasks($db, ['status' => 'all']),
        'subtasks' => nk_tasks($db, ['status' => 'all', 'subtasks' => 'only']),
        'docs' => nk_docs($db),
        'views' => nk_views($db, nk_me()),
        'projects' => nk_projects($db),
        'field_templates' => nk_field_templates($db),
        'widgets' => json_decode(nk_setting($db, 'widgets', '[]'), true) ?: [],
        'fields' => nk_fields($db),
        'field_names' => nk_field_names($db) ?: new stdClass(),
        'favorites' => nk_favorites($db, nk_me()),
        'seen_at' => json_decode(nk_setting($db, 'seen_at', '{}'), true) ?: new stdClass(),
        'covers' => NK_COVERS,
    ];
}

// Recent activity by other people, newest first (the bell).
function nk_notifications(PDO $db, string $me): array
{
    $st = $db->prepare('SELECT a.*, t.title AS task_title, d.title AS doc_title FROM activity a
        LEFT JOIN tasks t ON t.id = a.task_id LEFT JOIN docs d ON d.id = a.doc_id
        WHERE a.person != ? ORDER BY a.created_at DESC, a.rowid DESC LIMIT 30');
    $st->execute([$me]);
    return $st->fetchAll();
}
