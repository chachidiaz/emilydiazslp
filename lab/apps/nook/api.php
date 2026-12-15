<?php
// Nook HTTP API. Nook Bot sends the API key (X-Api-Key header or "Authorization: Bearer …"); the screens
// use the lab login session. Routes (also reachable as api.php?route=…):
//
//   GET    /api/overview                    today, open counts, overdue, due today, Nook Bot's tasks
//   GET    /api/spaces                      spaces with their lists
//   POST   /api/spaces                      {name, icon?, color?, kind?: tasks|clients} · PATCH /api/spaces/:id
//                                           {name?, icon?, color?, kind?, board?: {stages, fields}} · DELETE /api/spaces/:id
//   GET    /api/folders · POST /api/folders {space, name} · PATCH /api/folders/:id {name?, default_view?} · DELETE /api/folders/:id
//   GET    /api/projects · POST /api/projects {space, folder_id? | folder?, name} · PATCH /api/projects/:id {name?, folder_id?,
//          space_id?, default_view?} · DELETE /api/projects/:id (its lists move up)
//   POST   /api/lists                       {space, name, folder?, note?, stage?, record?}  (in a client board, a list is a client)
//   PATCH  /api/lists/:id                   {name?, folder?, note?, doc_id?, archived?, hide_everything?, stage?, record?}
//   GET    /api/tasks?status=&list=&space=&who=&priority=&due=&q=&tag=
//   POST   /api/tasks                       {title, list|list_id, status?, priority?, assignee?, due?, tags?, …}
//   GET    /api/tasks/:id                   one task with subtasks and activity
//   PATCH  /api/tasks/:id                   any task field
//   DELETE /api/tasks/:id
//   POST   /api/tasks/:id/subtasks          {title}
//   PATCH  /api/subtasks/:id                {title?, done?, delete?, any task field} (a subtask is a task: PATCH /api/tasks/:id works too)
//   POST   /api/tasks/:id/comments          {text}
//   GET    /api/docs · POST /api/docs       {title, space?, folder_id?, project_id?, list_id?, text? | blocks?}
//   POST   /api/uploads                     multipart "file": a picture for a doc or description (JPG, PNG, GIF, WebP, up to 20 MB)
//   GET    /api/docs/:id · PATCH /api/docs/:id {title?, text? | blocks? | append_text?, space_id?, folder_id?, project_id?} · DELETE /api/docs/:id
//   GET    /api/fields                      custom fields [{id, name, type, options}] and renamed labels
//   GET    /api/views · POST /api/views     {id?, name?, filters?, pinned?, delete?, scope?, private?}
//   GET    /api/files/:id                   download a file from a "File upload" field
//   POST   /api/tasks/:id/files?field=      multipart "file": add a file to a file field
//   POST   /api/lists/:id/files?field=      multipart "file": add a file to a client (its Files, or a file field)
//   Client boards: folders are branches. POST /api/folders {space, name, copy_from?} · PATCH /api/folders/:id {board: {stages, fields}}
//   GET    /api/home?range=7|30|mtd         stats cards, weather, quote
//   GET    /api/notifications
//
// Screens only: GET /api/boot, POST /api/me, POST /api/tasks/:id/cover, GET|POST /api/key,
// GET|POST /api/integrations, POST /api/sample, PUT /api/widgets, POST /api/seen,
// GET|POST /api/dash, PATCH|DELETE /api/dash/:id, PUT /api/dash/order, GET /api/dash/:id/calendar?from=&to=  (home widgets)
// POST|DELETE /api/photo  (your profile photo)
// PUT /api/fields {fields?, names?}, PUT /api/field-templates {templates}, PUT /api/favorites {items: [{type: folder|list|doc, id}]}.

declare(strict_types=1);

require_once __DIR__ . '/lib/core.php';
require_once __DIR__ . '/lib/stats.php';

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Robots-Tag: noindex');

function nk_out(int $status, $body): never
{
    http_response_code($status);
    echo json_encode($body, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
    exit;
}

try {
    $db = nk_db();
    $method = strtoupper($_SERVER['REQUEST_METHOD'] ?? 'GET');
    if ($method === 'POST' && !empty($_SERVER['HTTP_X_HTTP_METHOD_OVERRIDE'])) {
        $method = strtoupper($_SERVER['HTTP_X_HTTP_METHOD_OVERRIDE']); // for hosts that block PATCH/PUT/DELETE
    }
    $route = trim((string) ($_GET['route'] ?? ($_SERVER['PATH_INFO'] ?? '')), '/');
    $parts = $route === '' ? [] : array_map('rawurldecode', explode('/', $route));

    $body = [];
    $isMultipart = str_starts_with((string) ($_SERVER['CONTENT_TYPE'] ?? ''), 'multipart/');
    $raw = $isMultipart ? '' : (file_get_contents('php://input') ?: '');
    if ($raw !== '') {
        $body = json_decode($raw, true);
        if (!is_array($body)) {
            throw new NkError('The request body must be JSON, e.g. {"title": "…"}.');
        }
    }

    // ---- who is calling ----
    $key = nk_request_key();
    if ($key !== '') {
        if (!nk_key_ok($db, $key)) {
            usleep(300000);
            throw new NkError('That API key is not valid. Make a new one on Nook\'s Settings & API screen.', 401);
        }
        $screens = false;
        $by = 'bot';
    } elseif (dl_is_admin()) {
        $screens = true;
        $by = nk_me();
        if ($method !== 'GET' && !hash_equals(dl_csrf(), (string) ($_SERVER['HTTP_X_CSRF'] ?? ''))) {
            throw new NkError('Your session expired. Refresh the page and try again.', 403);
        }
    } else {
        throw new NkError('Send your API key in an X-Api-Key header or as "Authorization: Bearer <key>".', 401);
    }
    $screensOnly = function () use ($screens) {
        if (!$screens) {
            throw new NkError('Only the Nook screens can do that (log in at /apps/nook/).', 403);
        }
    };
    session_write_close(); // don't hold the session lock while we talk to Stripe and friends

    $r0 = $parts[0] ?? '';
    $id = $parts[1] ?? null;
    $sub = $parts[2] ?? null;

    if ($r0 === '' && $method === 'GET') {
        nk_out(200, ['ok' => true, 'app' => 'nook', 'today' => nk_today(), 'mcp' => 'https://' . ($_SERVER['HTTP_HOST'] ?? 'lab.emilydiazslp.com') . '/apps/nook/mcp']);
    }
    if ($r0 === 'boot' && $method === 'GET') {
        $screensOnly();
        nk_out(200, nk_boot($db));
    }
    if ($r0 === 'me' && $method === 'POST') {
        $screensOnly();
        dl_session_start();
        nk_set_me((string) ($body['person'] ?? ''));
        nk_out(200, ['me' => nk_me()]);
    }
    if ($r0 === 'overview' && $method === 'GET') {
        nk_out(200, nk_overview($db));
    }
    if ($r0 === 'spaces' && $method === 'GET') {
        $lists = nk_lists($db);
        nk_out(200, ['spaces' => array_map(fn ($s) => $s + ['lists' => array_values(array_filter($lists, fn ($l) => $l['space_id'] === $s['id']))], nk_spaces($db))]);
    }
    if ($r0 === 'spaces') {
        if ($id === null && $method === 'POST') nk_out(201, ['space' => nk_create_space($db, $body)]);
        if ($id !== null && $method === 'PATCH') nk_out(200, ['space' => nk_update_space($db, $id, $body)]);
        if ($id !== null && $method === 'DELETE') { nk_delete_space($db, $id); nk_out(200, ['deleted' => $id]); }
    }
    if ($r0 === 'folders') {
        if ($id === null && $method === 'GET') nk_out(200, ['folders' => nk_folders($db)]);
        if ($id === null && $method === 'POST') nk_out(201, ['folder' => nk_create_folder($db, $body)]);
        if ($id !== null && $method === 'PATCH') nk_out(200, ['folder' => nk_update_folder($db, $id, $body)]);
        if ($id !== null && $method === 'DELETE') { nk_delete_folder($db, $id); nk_out(200, ['deleted' => $id]); }
    }

    if ($r0 === 'projects') {
        if ($id === null && $method === 'GET') nk_out(200, ['projects' => nk_projects($db)]);
        if ($id === null && $method === 'POST') nk_out(201, ['project' => nk_create_project($db, $body)]);
        if ($id !== null && $method === 'PATCH') nk_out(200, ['project' => nk_update_project($db, $id, $body)]);
        if ($id !== null && $method === 'DELETE') { nk_delete_project($db, $id); nk_out(200, ['deleted' => $id]); }
    }
    if ($r0 === 'files' && $id !== null && $method === 'GET') {
        $f = nk_get_file($db, $id);
        $path = nk_files_dir() . '/' . basename($f['path']);
        if (!is_file($path)) throw new NkError('That file is missing on the server.', 404);
        $inline = preg_match('#^(image/(png|jpeg|gif|webp)|application/pdf)$#', $f['mime']);
        header('Content-Type: ' . ($inline ? $f['mime'] : 'application/octet-stream'));
        header('X-Content-Type-Options: nosniff');
        header("Content-Security-Policy: default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox");
        header('Content-Length: ' . filesize($path));
        header('Content-Disposition: ' . ($inline ? 'inline' : 'attachment') . "; filename*=UTF-8''" . rawurlencode($f['name']));
        header('Cache-Control: private, max-age=3600');
        readfile($path);
        exit;
    }
    if ($r0 === 'field-templates' && $method === 'PUT') {
        $screensOnly();
        nk_out(200, ['field_templates' => nk_save_field_templates($db, $body['templates'] ?? [])]);
    }
    if ($r0 === 'lists') {
        if ($id === null && $method === 'GET') nk_out(200, ['lists' => nk_lists($db)]);
        if ($id === null && $method === 'POST') nk_out(201, ['list' => nk_create_list($db, $body)]);
        if ($id !== null && $sub === null && $method === 'PATCH') nk_out(200, ['list' => nk_update_list($db, $id, $body)]);
        if ($id !== null && $sub === 'files' && $method === 'POST') {
            nk_out(200, ['list' => nk_add_client_file($db, $id, (string) ($_GET['field'] ?? ''), $_FILES['file'] ?? [], $by)]);
        }
    }

    if ($r0 === 'tasks') {
        if ($id === null && $method === 'GET') {
            nk_out(200, ['tasks' => nk_tasks($db, $_GET + ['me' => $by === 'bot' ? 'bot' : $by])]);
        }
        if ($id === null && $method === 'POST') nk_out(201, ['task' => nk_create_task($db, $body, $by)]);
        if ($id !== null && $sub === null && $method === 'GET') nk_out(200, ['task' => nk_get_task($db, $id, true)]);
        if ($id !== null && $sub === null && $method === 'PATCH') nk_out(200, ['task' => nk_update_task($db, $id, $body, $by)]);
        if ($id !== null && $sub === null && $method === 'DELETE') nk_out(200, ['deleted' => nk_delete_task($db, $id)]);
        if ($id !== null && $sub === 'subtasks' && $method === 'POST') nk_out(201, ['task' => nk_add_subtask($db, $id, $body, $by)]);
        if ($id !== null && $sub === 'comments' && $method === 'POST') nk_out(201, ['task' => nk_comment($db, $id, $body['text'] ?? '', $by)]);
        if ($id !== null && $sub === 'files' && $method === 'POST') {
            nk_out(200, ['task' => nk_add_file($db, $id, (string) ($_GET['field'] ?? ''), $_FILES['file'] ?? [], $by)]);
        }
        if ($id !== null && $sub === 'cover' && $method === 'POST') {
            $screensOnly();
            nk_out(200, ['task' => nk_update_task($db, $id, ['cover' => nk_save_upload($_FILES['file'] ?? [])], $by)]);
        }
    }
    if ($r0 === 'subtasks' && $id !== null && $method === 'PATCH') {
        nk_out(200, ['task' => nk_update_subtask($db, $id, $body, $by)]);
    }

    if ($r0 === 'uploads' && $id === null && $method === 'POST') {
        nk_out(201, ['file' => nk_add_upload($db, $_FILES['file'] ?? [], $by)]);
    }
    if ($r0 === 'docs') {
        if ($id === null && $method === 'GET') nk_out(200, ['docs' => nk_docs($db)]);
        if ($id === null && $method === 'POST') nk_out(201, ['doc' => nk_create_doc($db, $body, $by)]);
        if ($id !== null && $method === 'GET') nk_out(200, ['doc' => nk_get_doc($db, $id, true)]);
        if ($id !== null && $method === 'PATCH') nk_out(200, ['doc' => nk_update_doc($db, $id, $body, $by)]);
        if ($id !== null && $method === 'DELETE') nk_out(200, ['deleted' => nk_delete_doc($db, $id)]);
    }

    if ($r0 === 'views') {
        if ($method === 'GET') nk_out(200, ['views' => nk_views($db, $by)]);
        if ($method === 'POST') nk_out(200, ['views' => nk_save_view($db, $body, $by)]);
    }

    if ($r0 === 'home' && $method === 'GET') {
        nk_out(200, ['stats' => nk_stats($db, (string) ($_GET['range'] ?? '30'), !empty($_GET['fresh'])), 'weather' => nk_weather($db), 'quote' => nk_quote($db)]);
    }
    if ($r0 === 'notifications' && $method === 'GET') {
        nk_out(200, ['items' => nk_notifications($db, $by)]);
    }
    if ($r0 === 'seen' && $method === 'POST') {
        $screensOnly();
        $seen = json_decode(nk_setting($db, 'seen_at', '{}'), true) ?: [];
        $seen[$by] = nk_now();
        nk_set_setting($db, 'seen_at', json_encode($seen));
        nk_out(200, ['seen_at' => $seen]);
    }
    if ($r0 === 'fields') {
        if ($method === 'GET') nk_out(200, ['fields' => nk_fields($db), 'field_names' => nk_field_names($db) ?: new stdClass()]);
        if ($method === 'PUT') { $screensOnly(); nk_out(200, nk_save_fields($db, $body)); }
    }
    if ($r0 === 'favorites' && $method === 'PUT') {
        $screensOnly();
        nk_out(200, ['favorites' => nk_save_favorites($db, $by, $body['items'] ?? [])]);
    }
    if ($r0 === 'dash') {
        $screensOnly();
        if ($id === null && $method === 'GET') nk_out(200, ['dash' => nk_dash($db, $by)]);
        if ($id === null && $method === 'POST') nk_out(201, ['widget' => nk_dash_create($db, $body, $by)]);
        if ($id === 'order' && $method === 'PUT') nk_out(200, ['dash' => nk_dash_order($db, (array) ($body['ids'] ?? []), $by)]);
        if ($id !== null && $sub === 'calendar' && $method === 'GET') nk_out(200, nk_dash_calendar($db, $id, $by, (string) ($_GET['from'] ?? ''), (string) ($_GET['to'] ?? '')));
        if ($id !== null && $sub === null && $method === 'PATCH') nk_out(200, ['widget' => nk_dash_update($db, $id, $body, $by)]);
        if ($id !== null && $sub === null && $method === 'DELETE') { nk_dash_delete($db, $id, $by); nk_out(200, ['deleted' => $id]); }
    }
    if ($r0 === 'photo') {
        $screensOnly();
        if ($method === 'POST') nk_out(200, ['people' => nk_set_photo($db, $by, $_FILES['file'] ?? [])]);
        if ($method === 'DELETE') nk_out(200, ['people' => nk_set_photo($db, $by, null)]);
    }
    if ($r0 === 'widgets' && $method === 'PUT') {
        $screensOnly();
        $w = array_values(array_filter(array_map('strval', (array) ($body['widgets'] ?? [])), fn ($v) => preg_match('/^[a-z0-9_]{1,40}$/', $v)));
        nk_set_setting($db, 'widgets', json_encode(array_slice($w, 0, 8)));
        nk_out(200, ['widgets' => $w]);
    }

    if ($r0 === 'key') {
        $screensOnly();
        if ($method === 'GET') {
            nk_out(200, ['hint' => nk_setting($db, 'api_key_hint'), 'created' => nk_setting($db, 'api_key_created')]);
        }
        if ($method === 'POST') {
            nk_out(200, ['key' => nk_make_key($db), 'hint' => nk_setting($db, 'api_key_hint'), 'created' => nk_setting($db, 'api_key_created')]);
        }
    }
    if ($r0 === 'integrations') {
        $screensOnly();
        if ($method === 'GET') nk_out(200, ['integrations' => nk_integrations($db)]);
        if ($method === 'POST') nk_out(200, ['integrations' => nk_save_integration($db, $body)]);
    }
    if ($r0 === 'sample' && $method === 'POST') {
        $screensOnly();
        nk_out(200, nk_load_sample($db, $by));
    }

    throw new NkError("There's no $method /api/$route.", 404);
} catch (NkError $e) {
    nk_out($e->status, ['error' => $e->getMessage()]);
} catch (Throwable $e) {
    error_log('nook api: ' . $e);
    nk_out(500, ['error' => 'Something went wrong on the server. Try again in a moment.']);
}
