<?php
// Nook MCP server (Model Context Protocol, Streamable HTTP transport, stateless).
// URL: https://lab.emilydiazslp.com/apps/nook/mcp
// Auth: the API key from Settings & API, as "Authorization: Bearer <key>", an X-Api-Key header,
// or ?key=<key> on the URL for AI apps that only take a URL.
// Every change the bot makes is recorded as "Nook Bot" in the task or doc's activity.

declare(strict_types=1);

require_once __DIR__ . '/lib/core.php';

const NK_MCP_VERSIONS = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'];

header('Cache-Control: no-store');
header('X-Robots-Tag: noindex');

function mcp_send(int $status, $body = null): never
{
    http_response_code($status);
    if ($body !== null) {
        header('Content-Type: application/json; charset=utf-8');
        echo json_encode($body, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
    }
    exit;
}

function mcp_error($id, int $code, string $message): array
{
    return ['jsonrpc' => '2.0', 'id' => $id, 'error' => ['code' => $code, 'message' => $message]];
}

$method = strtoupper($_SERVER['REQUEST_METHOD'] ?? 'GET');
if ($method === 'OPTIONS') {
    mcp_send(204);
}
if ($method !== 'POST') {
    header('Allow: POST');
    mcp_send(405, mcp_error(null, -32000, 'This MCP server answers POST requests only (no event stream, no sessions).'));
}

$db = nk_db();
if (!nk_key_ok($db, nk_request_key())) {
    usleep(300000);
    mcp_send(401, mcp_error(null, -32001, 'Missing or wrong API key. Make one on Nook\'s Settings & API screen.'));
}

$msg = json_decode(file_get_contents('php://input') ?: '', true);
if (!is_array($msg)) {
    mcp_send(400, mcp_error(null, -32700, 'Parse error: the body must be JSON-RPC 2.0.'));
}

function mcp_tools(): array
{
    $task = ['type' => 'string', 'description' => 'Task id, or its exact or partial title if that matches only one task'];
    $date = ['type' => 'string', 'description' => 'YYYY-MM-DD, "today", "tomorrow", or empty to clear'];
    $status = ['type' => 'string', 'description' => 'One of the list\'s statuses, by name (list_spaces shows each list\'s statuses). Every list has a closed status, "done".'];
    $prio = ['type' => 'string', 'enum' => ['urgent', 'high', 'none']];
    $person = ['type' => 'string', 'enum' => ['chachi', 'emily', 'bot', 'none'], 'description' => 'bot = Nook Bot (you)'];
    $doc = ['type' => 'string', 'description' => 'Doc id, or part of its title if that matches only one doc'];
    $space = ['type' => 'string', 'description' => 'Space name or id: Marketing Hub (marketing), Client Hub (client), Business Operations (ops), Apps & Website (apps)'];
    $ro = ['readOnlyHint' => true, 'openWorldHint' => false];
    $rw = ['readOnlyHint' => false, 'destructiveHint' => false, 'openWorldHint' => false];
    $taskFields = [
        'title' => ['type' => 'string'], 'description' => ['type' => 'string'], 'status' => $status, 'priority' => $prio,
        'assignee' => $person, 'due' => $date, 'platform' => ['type' => 'string'], 'est_hours' => ['type' => 'number'],
        'tags' => ['type' => 'array', 'items' => ['type' => 'string']], 'doc' => $doc,
        'list' => ['type' => 'string', 'description' => 'List name or id (moves the task when updating)'], 'space' => $space,
        'custom' => ['type' => 'object', 'additionalProperties' => ['type' => ['string', 'number', 'boolean', 'array']],
            'description' => 'Custom field values by field name, e.g. {"Price": 40, "Channels": ["IG", "Email"]}. list_fields shows the fields and their types; labels take a list; file fields can only be uploaded in Nook. An empty string clears one.'],
    ];
    return [
        ['name' => 'nook_overview', 'title' => 'Nook overview',
            'description' => "Start here. Today's date, open task counts by person and space, what's overdue, what's due today, and the tasks assigned to Nook Bot (you).",
            'inputSchema' => ['type' => 'object', 'properties' => new stdClass()], 'annotations' => $ro],
        ['name' => 'list_spaces', 'title' => 'Spaces and lists',
            'description' => 'The spaces with their folders, projects and lists, with ids. Spaces hold folders, folders hold projects, projects hold lists (a project or list can also sit straight in a space or folder). Tasks live in lists; each list shows the fields named in its "fields". A space with kind "clients" is a client board: its folders are branches (like "Private practice" or "Business clients"), each with its own stages and client fields, and each list in a branch is a client with a stage and field values (package, payment option, dates, notes…); its tasks are that client\'s tasks.',
            'inputSchema' => ['type' => 'object', 'properties' => new stdClass()], 'annotations' => $ro],
        ['name' => 'list_fields', 'title' => 'Custom fields',
            'description' => 'The library of custom task fields (name, type, options) shared by every list, and any built-in fields Chachi or Emily renamed. Types: text, paragraph, number, money, url, email, select (one option; a new value adds an option), labels (several), person (chachi, emily, bot), date (YYYY-MM-DD), file, location, checkbox.',
            'inputSchema' => ['type' => 'object', 'properties' => new stdClass()], 'annotations' => $ro],
        ['name' => 'find_tasks', 'title' => 'Find tasks',
            'description' => 'List tasks. Defaults to open tasks (not done). Filter by status, assignee, space, list, priority, due window or text.',
            'inputSchema' => ['type' => 'object', 'properties' => [
                'status' => ['type' => 'string', 'description' => '"open" (not done, the default), "all", "done", or a status name like "In progress".'],
                'assignee' => $person, 'space' => $space, 'list' => ['type' => 'string', 'description' => 'List name or id'],
                'priority' => ['type' => 'string', 'enum' => ['urgent', 'high', 'urgent_high', 'none']],
                'due' => ['type' => 'string', 'enum' => ['overdue', 'today', 'week', 'later', 'none']],
                'q' => ['type' => 'string', 'description' => 'Text to look for in title, description, tags or list name'],
                'tag' => ['type' => 'string'],
            ]], 'annotations' => $ro],
        ['name' => 'get_task', 'title' => 'Get a task',
            'description' => 'One task with its description, fields, subtasks and the full activity (events and comments).',
            'inputSchema' => ['type' => 'object', 'properties' => ['task' => $task], 'required' => ['task']], 'annotations' => $ro],
        ['name' => 'create_task', 'title' => 'Create a task',
            'description' => 'Add a task to a list. Give subtasks as a list of titles if it has steps. Subtasks are tasks too: each has the same fields as a task in that list (get_task lists them; update_task changes one by its id).',
            'inputSchema' => ['type' => 'object', 'properties' => $taskFields + ['subtasks' => ['type' => 'array', 'items' => ['type' => 'string']]], 'required' => ['title', 'list']],
            'annotations' => $rw],
        ['name' => 'update_task', 'title' => 'Update a task',
            'description' => 'Change any task field: status, priority, assignee, due date, title, description, tags, list, linked doc. Only send what changes.',
            'inputSchema' => ['type' => 'object', 'properties' => ['task' => $task] + $taskFields, 'required' => ['task']],
            'annotations' => $rw + ['idempotentHint' => true]],
        ['name' => 'complete_task', 'title' => 'Mark a task done',
            'description' => 'Mark a task Done. Add a short comment saying what you did when it helps.',
            'inputSchema' => ['type' => 'object', 'properties' => ['task' => $task, 'comment' => ['type' => 'string']], 'required' => ['task']],
            'annotations' => $rw + ['idempotentHint' => true]],
        ['name' => 'comment_on_task', 'title' => 'Comment on a task',
            'description' => "Add a comment to a task's activity, signed Nook Bot. Use it to report progress or ask Chachi or Emily a question.",
            'inputSchema' => ['type' => 'object', 'properties' => ['task' => $task, 'text' => ['type' => 'string']], 'required' => ['task', 'text']],
            'annotations' => $rw],
        ['name' => 'add_subtask', 'title' => 'Add a subtask',
            'description' => 'Add a subtask to a task. A subtask has the same fields as its parent task (status, assignee, due, custom fields...).',
            'inputSchema' => ['type' => 'object', 'properties' => ['task' => $task] + $taskFields, 'required' => ['task', 'title']],
            'annotations' => $rw],
        ['name' => 'check_subtask', 'title' => 'Check or uncheck a subtask',
            'description' => 'Tick a subtask done (or undo it). Subtask ids come from get_task.',
            'inputSchema' => ['type' => 'object', 'properties' => ['subtask_id' => ['type' => 'string'], 'done' => ['type' => 'boolean']], 'required' => ['subtask_id', 'done']],
            'annotations' => $rw + ['idempotentHint' => true]],
        ['name' => 'delete_task', 'title' => 'Delete a task',
            'description' => 'Delete a task with its subtasks and activity. Confirm with the person first; prefer complete_task.',
            'inputSchema' => ['type' => 'object', 'properties' => ['task' => $task], 'required' => ['task']],
            'annotations' => ['readOnlyHint' => false, 'destructiveHint' => true, 'openWorldHint' => false]],
        ['name' => 'list_docs', 'title' => 'List docs',
            'description' => 'All docs (wikis, SOPs, plans) with their space and who edited them last.',
            'inputSchema' => ['type' => 'object', 'properties' => new stdClass()], 'annotations' => $ro],
        ['name' => 'read_doc', 'title' => 'Read a doc',
            'description' => 'A doc as plain text: "# " headings, "- " bullets, "[ ]"/"[x]" to-dos, "> " callouts, "---" dividers. Also its linked tasks.',
            'inputSchema' => ['type' => 'object', 'properties' => ['doc' => $doc], 'required' => ['doc']], 'annotations' => $ro],
        ['name' => 'create_doc', 'title' => 'Create a doc',
            'description' => 'Write a new doc in a space (or the team wiki when space is omitted), or inside a project (project: its name or id). Use the same plain-text format read_doc returns.',
            'inputSchema' => ['type' => 'object', 'properties' => ['title' => ['type' => 'string'], 'space' => $space, 'project' => ['type' => 'string', 'description' => 'A project name or id; the doc goes inside it.'], 'text' => ['type' => 'string']], 'required' => ['title']],
            'annotations' => $rw],
        ['name' => 'edit_doc', 'title' => 'Edit a doc',
            'description' => 'Change a doc. append_text adds to the end (safest). text replaces the whole doc, so read it first and keep what should stay. title renames it.',
            'inputSchema' => ['type' => 'object', 'properties' => ['doc' => $doc, 'title' => ['type' => 'string'], 'append_text' => ['type' => 'string'], 'text' => ['type' => 'string']], 'required' => ['doc']],
            'annotations' => $rw],
        ['name' => 'create_list', 'title' => 'Create a list or client',
            'description' => 'Add a list to a space, optionally in a folder (like "Launches") or a project, with a short note. In a client board this adds a client: give branch, stage and fields too.',
            'inputSchema' => ['type' => 'object', 'properties' => ['space' => $space, 'name' => ['type' => 'string'], 'folder' => ['type' => 'string'],
                'project' => ['type' => 'string', 'description' => 'Project name or id; sets the space and folder for you'], 'note' => ['type' => 'string'],
                'branch' => ['type' => 'string', 'description' => 'Client boards only: branch name, e.g. Private practice'],
                'stage' => ['type' => 'string', 'description' => 'Client boards only: stage name, e.g. Lead'],
                'fields' => ['type' => 'object', 'description' => 'Client boards only: field values by field name, e.g. {"Package type": "VIP", "Start date": "2027-01-10"}']], 'required' => ['space', 'name']],
            'annotations' => $rw],
        ['name' => 'create_project', 'title' => 'Create a project',
            'description' => 'Add a project (a group of lists) to a space, optionally inside a folder.',
            'inputSchema' => ['type' => 'object', 'properties' => ['space' => $space, 'folder' => ['type' => 'string', 'description' => 'Folder name in that space'],
                'name' => ['type' => 'string']], 'required' => ['space', 'name']],
            'annotations' => $rw],
        ['name' => 'create_branch', 'title' => 'Create a branch on a client board',
            'description' => 'Add a branch (an area of the business, like "Private practice") to a client board. It starts with the stages Lead, Onboarding, Client In Progress, Off Boarding and the default client fields, or a copy of another branch\'s.',
            'inputSchema' => ['type' => 'object', 'properties' => ['space' => ['type' => 'string', 'description' => 'The client board, e.g. Client Hub'], 'name' => ['type' => 'string'],
                'copy_from' => ['type' => 'string', 'description' => 'Optional: name of a branch whose stages and fields to copy']], 'required' => ['space', 'name']]],
        ['name' => 'update_client', 'title' => 'Update a client',
            'description' => 'Move a client to another stage of its branch (or to another branch), or change its field values. Only send what changes; an empty string clears a field.',
            'inputSchema' => ['type' => 'object', 'properties' => ['client' => ['type' => 'string', 'description' => 'Client (list) name or id'], 'space' => $space,
                'stage' => ['type' => 'string'], 'branch' => ['type' => 'string'], 'fields' => ['type' => 'object']], 'required' => ['client']],
            'annotations' => $rw + ['idempotentHint' => true]],
    ];
}

function mcp_task_fields(PDO $db, array $a): array
{
    $o = array_intersect_key($a, array_flip(['title', 'description', 'status', 'priority', 'assignee', 'due', 'platform', 'est_hours', 'tags', 'list', 'space', 'custom']));
    if (array_key_exists('doc', $a)) {
        $o['doc_id'] = ($a['doc'] ?? '') === '' ? null : nk_find_doc($db, $a['doc'])['id'];
    }
    return $o;
}

// A list as the bot sees it; on a client board, with its stage and field values by name.
function mcp_client(array $l, array $s): array
{
    $o = ['id' => $l['id'], 'name' => $l['name'], 'folder' => $l['folder'], 'note' => $l['note']];
    if ($s['kind'] !== 'clients') return $o + ['project_id' => $l['project_id'] ?? '', 'statuses' => array_column($l['statuses'], 'name'), 'fields' => mcp_layout($l)];
    $br = nk_branch_of_list(nk_db(), $l);
    if (!$br) return ['id' => $l['id'], 'name' => $l['name'], 'branch' => ''];
    $stages = array_column($br['board']['stages'], 'name', 'id');
    $names = array_column($br['board']['fields'], 'name', 'id') + ['_files' => 'Files'];
    $rec = [];
    foreach ((array) $l['record'] as $k => $v) {
        if (isset($names[$k])) $rec[$names[$k]] = is_array($v) && isset($v[0]['id']) ? array_column($v, 'name') : $v;
    }
    return ['id' => $l['id'], 'name' => $l['name'], 'branch' => $br['name'], 'note' => $l['note'], 'stage' => $stages[$l['stage']] ?? '', 'fields' => (object) $rec];
}

// A list's field layout by name.
function mcp_layout(array $l): array
{
    static $names = null, $renamed = [];
    if ($names === null) {
        $db = nk_db();
        $names = array_column(nk_fields($db), 'name', 'id');
        $renamed = nk_field_names($db);
    }
    $out = [];
    foreach ((array) ($l['fields'] ?? []) as $k) {
        if (str_starts_with($k, 'cf:')) { if (isset($names[substr($k, 3)])) $out[] = $names[substr($k, 3)]; }
        else $out[] = $renamed[$k] ?? NK_BUILTIN_FIELDS[$k] ?? $k;
    }
    return $out;
}

// A task with its custom values keyed by field name instead of id.
function mcp_named(array $t, PDO $db): array
{
    $names = array_column(nk_fields($db), 'name', 'id');
    $c = [];
    foreach ((array) $t['custom'] as $k => $v) {
        if (isset($names[$k])) $c[$names[$k]] = $v;
    }
    $t['custom'] = (object) $c;
    return $t;
}

function mcp_doc_text(PDO $db, array $d): array
{
    $full = nk_get_doc($db, $d['id'], true);
    return ['id' => $full['id'], 'title' => $full['title'], 'space_id' => $full['space_id'] ?? 'wiki',
        'updated_by' => $full['updated_by'], 'updated_at' => $full['updated_at'], 'text' => nk_blocks_to_text($full['blocks']),
        'linked_tasks' => array_map(fn ($t) => ['id' => $t['id'], 'title' => $t['title'], 'status' => $t['status']], $full['linked_tasks'])];
}

function mcp_call(PDO $db, string $name, array $a): array
{
    $bot = 'bot';
    return match ($name) {
        'nook_overview' => nk_overview($db),
        'list_spaces' => ['spaces' => array_map(fn ($s) => ['id' => $s['id'], 'name' => $s['name'], 'kind' => $s['kind']]
            + ($s['kind'] === 'clients' ? ['branches' => array_map(fn ($br) => ['id' => $br['id'], 'name' => $br['name'], 'stages' => array_column($br['board']['stages'], 'name'),
                'fields' => array_map(fn ($f) => array_diff_key($f, ['id' => 1]), $br['board']['fields'])], nk_branches($db, $s['id']))] : [])
            + ($s['kind'] === 'clients' ? [] : ['folders' => array_values(array_map(fn ($f) => ['id' => $f['id'], 'name' => $f['name']], array_filter(nk_folders($db), fn ($f) => $f['space_id'] === $s['id'])))])
            + ['projects' => array_values(array_map(fn ($p) => ['id' => $p['id'], 'name' => $p['name'], 'folder_id' => $p['folder_id']], array_filter(nk_projects($db), fn ($p) => $p['space_id'] === $s['id'])))]
            + ['lists' => array_values(array_map(fn ($l) => mcp_client($l, $s), array_filter(nk_lists($db), fn ($l) => $l['space_id'] === $s['id'])))], nk_spaces($db))],
        'update_client' => (function () use ($db, $a) {
            $l = nk_find_list($db, $a['client'] ?? '', $a['space'] ?? null);
            $s = nk_get_space($db, $l['space_id']);
            if ($s['kind'] !== 'clients') throw new NkError("{$l['name']} is a list in {$s['name']}, not a client on a client board.");
            $b = array_intersect_key($a, ['stage' => 1, 'branch' => 1]) + (isset($a['fields']) ? ['record' => (array) $a['fields']] : []);
            return ['client' => mcp_client(nk_update_list($db, $l['id'], $b), nk_get_space($db, $s['id']))];
        })(),
        'find_tasks' => (function () use ($db, $a) {
            $f = array_intersect_key($a, array_flip(['status', 'priority', 'due', 'q', 'tag']));
            if (!empty($a['assignee'])) $f['who'] = $a['assignee'] === 'none' ? 'none' : nk_person($a['assignee']);
            if (!empty($a['space'])) $f['space'] = nk_find_space($db, $a['space'])['id'];
            if (!empty($a['list'])) $f['list'] = nk_find_list($db, $a['list'])['id'];
            $tasks = nk_tasks($db, $f);
            return ['count' => count($tasks), 'tasks' => array_map(fn ($t) => array_diff_key($t, array_flip(['sort', 'cover', 'custom'])), array_slice($tasks, 0, 200))];
        })(),
        'list_fields' => ['fields' => array_map(fn ($f) => array_diff_key($f, ['id' => 1]), nk_fields($db)),
            'renamed' => array_map(fn ($k, $v) => ['field' => $k, 'default' => NK_BUILTIN_FIELDS[$k], 'shown_as' => $v], array_keys(nk_field_names($db)), nk_field_names($db))],
        'get_task' => mcp_named(nk_get_task($db, nk_find_task($db, $a['task'] ?? '')['id'], true), $db),
        'create_task' => ['task' => mcp_named(nk_create_task($db, mcp_task_fields($db, $a) + ['subtasks' => (array) ($a['subtasks'] ?? [])], $bot), $db)],
        'update_task' => ['task' => mcp_named(nk_update_task($db, nk_find_task($db, $a['task'] ?? '')['id'], mcp_task_fields($db, $a), $bot), $db)],
        'complete_task' => (function () use ($db, $a, $bot) {
            $id = nk_find_task($db, $a['task'] ?? '')['id'];
            if (!empty($a['comment'])) nk_comment($db, $id, $a['comment'], $bot);
            return ['task' => nk_update_task($db, $id, ['status' => 'done'], $bot)];
        })(),
        'comment_on_task' => ['task' => nk_comment($db, nk_find_task($db, $a['task'] ?? '')['id'], $a['text'] ?? '', $bot)],
        'add_subtask' => ['task' => mcp_named(nk_add_subtask($db, nk_find_task($db, $a['task'] ?? '')['id'], array_diff_key(mcp_task_fields($db, $a), ['list' => 1, 'space' => 1]), $bot), $db)],
        'check_subtask' => ['task' => nk_update_subtask($db, (string) ($a['subtask_id'] ?? ''), ['done' => !empty($a['done'])], $bot)],
        'delete_task' => ['deleted' => nk_delete_task($db, nk_find_task($db, $a['task'] ?? '')['id'])],
        'list_docs' => ['docs' => nk_docs($db)],
        'read_doc' => mcp_doc_text($db, nk_find_doc($db, $a['doc'] ?? '')),
        'create_doc' => mcp_doc_text($db, nk_create_doc($db, ['title' => $a['title'] ?? '', 'space' => $a['space'] ?? '', 'project' => $a['project'] ?? '', 'text' => $a['text'] ?? ''], $bot)),
        'edit_doc' => mcp_doc_text($db, nk_update_doc($db, nk_find_doc($db, $a['doc'] ?? '')['id'], array_intersect_key($a, array_flip(['title', 'append_text', 'text'])), $bot)),
        'create_project' => ['project' => nk_create_project($db, $a)],
        'create_branch' => (function () use ($db, $a) {
            $s = nk_find_space($db, $a['space'] ?? '');
            if ($s['kind'] !== 'clients') throw new NkError("{$s['name']} isn't a client board.");
            $copy = !empty($a['copy_from']) ? nk_branch_for($db, $s, $a['copy_from'])['id'] : '';
            $br = nk_create_folder($db, ['space_id' => $s['id'], 'name' => $a['name'] ?? '', 'copy_from' => $copy]);
            return ['branch' => ['id' => $br['id'], 'name' => $br['name'], 'stages' => array_column($br['board']['stages'], 'name'), 'fields' => array_column($br['board']['fields'], 'name')]];
        })(),
        'create_list' => (function () use ($db, $a) {
            $l = nk_create_list($db, $a + (isset($a['fields']) ? ['record' => (array) $a['fields']] : []));
            return ['list' => mcp_client($l, nk_get_space($db, $l['space_id']))];
        })(),
        default => throw new NkError("Unknown tool \"$name\".", 404),
    };
}

function mcp_handle(PDO $db, $m): ?array
{
    if (!is_array($m) || ($m['jsonrpc'] ?? '') !== '2.0' || !isset($m['method'])) {
        return mcp_error($m['id'] ?? null, -32600, 'Invalid request.');
    }
    $id = $m['id'] ?? null;
    $isNotification = !array_key_exists('id', $m);
    $p = is_array($m['params'] ?? null) ? $m['params'] : [];
    $ok = fn ($result) => ['jsonrpc' => '2.0', 'id' => $id, 'result' => $result];

    switch ($m['method']) {
        case 'initialize':
            $asked = (string) ($p['protocolVersion'] ?? '');
            return $ok([
                'protocolVersion' => in_array($asked, NK_MCP_VERSIONS, true) ? $asked : NK_MCP_VERSIONS[1],
                'capabilities' => ['tools' => ['listChanged' => false]],
                'serverInfo' => ['name' => 'nook', 'title' => 'Nook (Emily Diaz SLP workspace)', 'version' => '1.0.0'],
                'instructions' => 'Nook is Chachi and Emily\'s private workspace: tasks in lists inside four spaces, plus docs. You are Nook Bot; '
                    . 'everything you change is shown as Nook Bot. Call nook_overview first. Work on tasks assigned to "bot", comment on a task to report '
                    . 'what you did, and move it to review when a person should check it. Ask before deleting anything.',
            ]);
        case 'ping':
            return $ok(new stdClass());
        case 'tools/list':
            return $ok(['tools' => mcp_tools()]);
        case 'tools/call':
            $name = (string) ($p['name'] ?? '');
            $args = is_array($p['arguments'] ?? null) ? $p['arguments'] : [];
            if (!in_array($name, array_column(mcp_tools(), 'name'), true)) {
                return mcp_error($id, -32602, "Unknown tool \"$name\".");
            }
            try {
                $data = mcp_call($db, $name, $args);
                return $ok([
                    'content' => [['type' => 'text', 'text' => json_encode($data, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT)]],
                    'structuredContent' => $data,
                    'isError' => false,
                ]);
            } catch (NkError $e) {
                return $ok(['content' => [['type' => 'text', 'text' => $e->getMessage()]], 'isError' => true]);
            } catch (Throwable $e) {
                error_log('nook mcp: ' . $e);
                return $ok(['content' => [['type' => 'text', 'text' => 'Something went wrong on the server. Try again in a moment.']], 'isError' => true]);
            }
        case 'resources/list':
            return $ok(['resources' => []]);
        case 'prompts/list':
            return $ok(['prompts' => []]);
        default:
            if ($isNotification || str_starts_with((string) $m['method'], 'notifications/')) {
                return null;
            }
            return mcp_error($id, -32601, 'Method not found: ' . $m['method']);
    }
}

if (array_is_list($msg)) {
    $replies = array_values(array_filter(array_map(fn ($m) => mcp_handle($db, $m), $msg)));
    $replies ? mcp_send(200, $replies) : mcp_send(202);
}
$reply = mcp_handle($db, $msg);
$reply === null ? mcp_send(202) : mcp_send(200, $reply);
