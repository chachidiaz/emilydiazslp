<?php
// Content Studio HTTP API. Bots call it with their key in an X-Api-Key header; Chachi's
// browser calls it with the lab login session. Routes (also reachable as api.php?route=…):
//
//   GET    /api/posts?status=idea,review&week=2026-W49&source=ig-scout&since=ISO
//   GET    /api/posts/:id
//   POST   /api/posts                    create (agents: status "idea" only)
//   PATCH  /api/posts/:id                edit fields; optional "note"
//   POST   /api/posts/:id/status         {to, by, note}
//   GET    /api/reports · GET /api/reports/:week · PUT /api/reports/:week
//
// Agents can never set approved, scheduled or rejected. See the Agent playbook screen.

declare(strict_types=1);

require_once __DIR__ . '/lib/core.php';

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Robots-Tag: noindex');

function cs_out(int $status, array $body): never
{
    http_response_code($status);
    echo json_encode($body, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT);
    if (!empty($GLOBALS['cs_webhook_queue'])) {
        // Answer the browser first, then notify the webhook, so a slow receiver doesn't slow the app.
        if (function_exists('fastcgi_finish_request')) {
            fastcgi_finish_request();
        } elseif (function_exists('litespeed_finish_request')) {
            litespeed_finish_request();
        }
        ignore_user_abort(true);
        try {
            cs_webhook_flush(cs_db());
        } catch (Throwable $e) {
            error_log('content-studio webhook: ' . $e);
        }
    }
    exit;
}

try {
    $db = cs_db();
    $method = strtoupper($_SERVER['REQUEST_METHOD'] ?? 'GET');
    if ($method === 'POST' && !empty($_SERVER['HTTP_X_HTTP_METHOD_OVERRIDE'])) {
        $method = strtoupper($_SERVER['HTTP_X_HTTP_METHOD_OVERRIDE']); // for hosts that block PATCH/PUT
    }
    $route = trim((string) ($_GET['route'] ?? ($_SERVER['PATH_INFO'] ?? '')), '/');
    $parts = $route === '' ? [] : explode('/', $route);

    $raw = file_get_contents('php://input') ?: '';
    $body = [];
    if ($raw !== '') {
        $body = json_decode($raw, true);
        if (!is_array($body)) {
            throw new CsError('The request body must be JSON, e.g. {"title": "…"}.');
        }
    }

    // ---- who is calling ----
    $key = trim((string) ($_SERVER['HTTP_X_API_KEY'] ?? ''));
    if ($key === '' && preg_match('/^Bearer\s+(\S+)$/i', (string) ($_SERVER['HTTP_AUTHORIZATION'] ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ?? ''), $m)) {
        $key = $m[1];
    }
    if ($key !== '') {
        if (!cs_key_ok($db, $key)) {
            usleep(300000);
            throw new CsError('That API key is not valid. Make a new one on the Agent playbook screen.', 401);
        }
        $actor = cs_actor_name($_SERVER['HTTP_X_AGENT'] ?? $body['by'] ?? $_GET['by'] ?? 'agent');
        if ($actor === 'you') {
            throw new CsError('"you" is reserved for Chachi. Send your bot name in "by" or an X-Agent header.', 403);
        }
    } elseif (dl_is_admin()) {
        $actor = 'you';
        if ($method !== 'GET' && !hash_equals(dl_csrf(), (string) ($_SERVER['HTTP_X_CSRF'] ?? ''))) {
            throw new CsError('Your session expired. Refresh the page and try again.', 403);
        }
    } else {
        throw new CsError('Send your API key in an X-Api-Key header.', 401);
    }
    $owner = $actor === 'you';
    $ownerOnly = function () use ($owner) {
        if (!$owner) {
            throw new CsError('Only Chachi can do that.', 403);
        }
    };

    $r0 = $parts[0] ?? '';
    $id = isset($parts[1]) ? rawurldecode($parts[1]) : null;
    $sub = $parts[2] ?? null;

    if ($r0 === '' && $method === 'GET') {
        cs_out(200, ['ok' => true, 'actor' => $actor, 'statuses' => CS_STATUSES, 'agentsCannotSet' => CS_OWNER_ONLY]);
    }

    if ($r0 === 'posts') {
        if ($id === null && $method === 'GET') {
            cs_out(200, ['posts' => cs_list_posts($db, $_GET)]);
        }
        if ($id === null && $method === 'POST') {
            cs_out(201, ['post' => cs_create_post($db, $body, $actor)]);
        }
        if ($id !== null && $sub === null && $method === 'GET') {
            $p = cs_get_post($db, $id) ?? throw new CsError('No post with id "' . $id . '".', 404);
            cs_out(200, ['post' => $p]);
        }
        if ($id !== null && $sub === null && $method === 'PATCH') {
            cs_out(200, ['post' => cs_patch_post($db, $id, $body, $actor)]);
        }
        if ($id !== null && $sub === 'status' && $method === 'POST') {
            cs_out(200, ['post' => cs_set_status($db, $id, $body, $actor)]);
        }
        if ($id !== null && $sub === null && $method === 'DELETE') {
            $ownerOnly();
            $db->prepare('DELETE FROM posts WHERE id = ?')->execute([$id]);
            cs_out(200, ['deleted' => $id]);
        }
    }

    if ($r0 === 'reports') {
        if ($id === null && $method === 'GET') {
            cs_out(200, ['reports' => cs_list_reports($db)]);
        }
        if ($id !== null && $method === 'GET') {
            $r = cs_get_report($db, $id) ?? throw new CsError('No report for ' . $id . '.', 404);
            cs_out(200, ['report' => $r]);
        }
        if ($id !== null && ($method === 'PUT' || $method === 'POST')) {
            cs_out(200, ['report' => cs_put_report($db, $id, $body, $actor)]);
        }
        if ($id !== null && $method === 'DELETE') {
            $ownerOnly();
            $db->prepare('DELETE FROM reports WHERE week = ?')->execute([$id]);
            cs_out(200, ['deleted' => $id]);
        }
    }

    // ---- Chachi only ----
    if ($r0 === 'webhook') {
        $ownerOnly();
        if ($id === null && $method === 'GET') {
            cs_out(200, ['webhook' => cs_webhook_settings($db)]);
        }
        if ($id === null && ($method === 'PUT' || $method === 'POST')) {
            cs_out(200, ['webhook' => cs_webhook_save($db, $body)]);
        }
        if ($id === 'test' && $method === 'POST') {
            $cfg = cs_webhook_settings($db);
            if ($cfg['url'] === '') {
                throw new CsError('Add a webhook URL first.');
            }
            $sample = ['id' => 'test-post', 'title' => 'Test from Content Studio', 'status' => 'needs_revision',
                'feedback' => [['at' => cs_now(), 'by' => 'you', 'kind' => 'revision', 'text' => 'This is a test. Nothing to change.']]];
            $result = cs_webhook_send($db, $cfg, 'test', ['from' => 'idea', 'to' => 'needs_revision', 'note' => 'This is a test. Nothing to change.', 'by' => 'you', 'post' => $sample, 'test' => true]);
            cs_out(200, ['result' => $result]);
        }
    }
    if ($r0 === 'key') {
        $ownerOnly();
        if ($method === 'GET') {
            cs_out(200, ['hasKey' => cs_setting($db, 'api_key_hash') !== null, 'hint' => cs_setting($db, 'api_key_hint'), 'created' => cs_setting($db, 'api_key_created')]);
        }
        if ($method === 'POST') {
            cs_out(201, ['key' => cs_make_key($db), 'hint' => cs_setting($db, 'api_key_hint')]);
        }
    }

    throw new CsError("No such endpoint: $method /api/$route", 404);
} catch (CsError $e) {
    cs_out($e->status, ['error' => $e->getMessage()]);
} catch (Throwable $e) {
    error_log('content-studio: ' . $e);
    cs_out(500, ['error' => 'Something went wrong on the server. Try again in a moment.']);
}
