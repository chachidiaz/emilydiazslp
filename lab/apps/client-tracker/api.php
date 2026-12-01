<?php
// Client Tracker HTTP API. Bots send the API key (X-Api-Key header or "Authorization: Bearer …");
// the screens use the lab login session. Routes (also reachable as api.php?route=…):
//
//   GET    /api/overview                       today, this week/month/year, clients, today's schedule
//   GET    /api/clients                        all clients (removed ones have "removed": true)
//   POST   /api/clients                        {name, rate, notes?}
//   GET    /api/clients/:idOrName              one client: totals, by month, recent + upcoming sessions
//   PATCH  /api/clients/:id                    {name?, rate?, notes?, removed?}
//   DELETE /api/clients/:id                    removes the client (blocks and history stay)
//   GET    /api/weeks/:date                    the week containing that date, day by day
//   GET    /api/blocks?from=&to=&week=&client=&kind=
//   POST   /api/blocks                         {date, start?, dur? | end?, kind, client, note?}
//   GET    /api/blocks/:id · PATCH /api/blocks/:id · DELETE /api/blocks/:id
//   POST   /api/blocks/:id/copy-month          {dryRun?}  copy to every same weekday that month
//   GET    /api/billing?from=&to=&client=      billed totals by client, month and year
//
// Screens only: GET /api/data, PUT /api/weeks/:date, GET /api/export, POST /api/import,
// GET|POST /api/key, PUT /api/settings.

declare(strict_types=1);

require_once __DIR__ . '/lib/core.php';

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Robots-Tag: noindex');

function ct_out(int $status, array $body): never
{
    http_response_code($status);
    echo json_encode($body, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT);
    exit;
}

try {
    $db = ct_db();
    $method = strtoupper($_SERVER['REQUEST_METHOD'] ?? 'GET');
    if ($method === 'POST' && !empty($_SERVER['HTTP_X_HTTP_METHOD_OVERRIDE'])) {
        $method = strtoupper($_SERVER['HTTP_X_HTTP_METHOD_OVERRIDE']); // for hosts that block PATCH/PUT/DELETE
    }
    $route = trim((string) ($_GET['route'] ?? ($_SERVER['PATH_INFO'] ?? '')), '/');
    $parts = $route === '' ? [] : array_map('rawurldecode', explode('/', $route));

    $raw = file_get_contents('php://input') ?: '';
    $body = [];
    if ($raw !== '') {
        $body = json_decode($raw, true);
        if (!is_array($body)) {
            throw new CtError('The request body must be JSON, e.g. {"name": "…"}.');
        }
    }

    // ---- who is calling ----
    $key = ct_request_key();
    if ($key !== '') {
        if (!ct_key_ok($db, $key)) {
            usleep(300000);
            throw new CtError('That API key is not valid. Make a new one on the "AI connection" screen.', 401);
        }
        $owner = false;
    } elseif (dl_is_admin()) {
        $owner = true;
        if ($method !== 'GET' && !hash_equals(dl_csrf(), (string) ($_SERVER['HTTP_X_CSRF'] ?? ''))) {
            throw new CtError('Your session expired. Refresh the page and try again.', 403);
        }
    } else {
        throw new CtError('Send your API key in an X-Api-Key header or as "Authorization: Bearer <key>".', 401);
    }
    $ownerOnly = function () use ($owner) {
        if (!$owner) {
            throw new CtError('Only the screens can do that (log in at /apps/client-tracker/).', 403);
        }
    };

    $r0 = $parts[0] ?? '';
    $id = $parts[1] ?? null;
    $sub = $parts[2] ?? null;

    if ($r0 === '' && $method === 'GET') {
        ct_out(200, ['ok' => true, 'app' => 'client-tracker', 'today' => ct_today($db), 'mcp' => 'https://' . ($_SERVER['HTTP_HOST'] ?? 'lab.emilydiazslp.com') . '/apps/client-tracker/mcp']);
    }
    if ($r0 === 'overview' && $method === 'GET') {
        ct_out(200, ct_overview($db));
    }

    if ($r0 === 'clients') {
        if ($id === null && $method === 'GET') {
            ct_out(200, ['clients' => ct_clients($db, empty($_GET['active']))]);
        }
        if ($id === null && $method === 'POST') {
            ct_out(201, ['client' => ct_create_client($db, $body)]);
        }
        if ($id !== null && $sub === null && $method === 'GET') {
            ct_out(200, ct_client_report($db, $id));
        }
        if ($id !== null && $sub === null && $method === 'PATCH') {
            ct_out(200, ['client' => ct_update_client($db, ct_find_client($db, $id)['id'], $body)]);
        }
        if ($id !== null && $sub === null && $method === 'DELETE') {
            ct_out(200, ['client' => ct_update_client($db, ct_find_client($db, $id)['id'], ['removed' => true])]);
        }
        if ($id !== null && $sub === 'restore' && $method === 'POST') {
            ct_out(200, ['client' => ct_update_client($db, ct_find_client($db, $id)['id'], ['removed' => false])]);
        }
    }

    if ($r0 === 'weeks' && $id !== null) {
        if ($method === 'GET') {
            ct_out(200, ct_week($db, $id));
        }
        if ($method === 'PUT') {
            $ownerOnly();
            ct_out(200, ct_put_week($db, $id, (array) ($body['blocks'] ?? [])));
        }
    }

    if ($r0 === 'blocks') {
        if ($id === null && $method === 'GET') {
            $blocks = ct_blocks($db, $_GET);
            ct_out(200, ['totals' => ct_totals($blocks), 'blocks' => $blocks]);
        }
        if ($id === null && $method === 'POST') {
            ct_out(201, ['block' => ct_add_block($db, $body)]);
        }
        if ($id !== null && $sub === null && $method === 'GET') {
            ct_out(200, ['block' => ct_get_block($db, $id) ?? throw new CtError('No block with id "' . $id . '".', 404)]);
        }
        if ($id !== null && $sub === null && $method === 'PATCH') {
            ct_out(200, ['block' => ct_update_block($db, $id, $body)]);
        }
        if ($id !== null && $sub === null && $method === 'DELETE') {
            ct_out(200, ['deleted' => ct_delete_block($db, $id)]);
        }
        if ($id !== null && $sub === 'copy-month' && $method === 'POST') {
            ct_out(200, ct_copy_to_month($db, $id, !empty($body['dryRun'])));
        }
    }

    if ($r0 === 'billing' && $method === 'GET') {
        ct_out(200, ct_billing($db, $_GET));
    }

    // ---- screens only ----
    if ($r0 === 'data' && $method === 'GET') {
        $ownerOnly();
        $hours = [];
        foreach (CT_HOURS as $d => [$o, $c]) {
            $hours[$d] = ['start' => $o, 'end' => $c];
        }
        ct_out(200, ['clients' => ct_clients($db), 'blocks' => ct_blocks($db), 'hours' => $hours, 'today' => ct_today($db),
            'timezone' => ct_tz($db)->getName(), 'imported' => ct_setting($db, 'last_import')]);
    }
    if ($r0 === 'export' && $method === 'GET') {
        $ownerOnly();
        header('Content-Disposition: attachment; filename="client-tracker-' . ct_today($db) . '.json"');
        ct_out(200, ct_export($db));
    }
    if ($r0 === 'import' && $method === 'POST') {
        $ownerOnly();
        ct_out(200, ['imported' => ct_import($db, $body)]);
    }
    if ($r0 === 'settings' && $method === 'PUT') {
        $ownerOnly();
        if (isset($body['timezone'])) {
            try {
                new DateTimeZone((string) $body['timezone']);
            } catch (Throwable) {
                throw new CtError('Unknown time zone.');
            }
            ct_set_setting($db, 'timezone', (string) $body['timezone']);
        }
        ct_out(200, ['timezone' => ct_tz($db)->getName()]);
    }
    if ($r0 === 'key') {
        $ownerOnly();
        if ($method === 'GET') {
            ct_out(200, ['hasKey' => ct_setting($db, 'api_key_hash') !== null, 'hint' => ct_setting($db, 'api_key_hint'), 'created' => ct_setting($db, 'api_key_created')]);
        }
        if ($method === 'POST') {
            ct_out(201, ['key' => ct_make_key($db), 'hint' => ct_setting($db, 'api_key_hint')]);
        }
    }

    throw new CtError("No such endpoint: $method /api/$route", 404);
} catch (CtError $e) {
    ct_out($e->status, ['error' => $e->getMessage()]);
} catch (Throwable $e) {
    error_log('client-tracker: ' . $e);
    ct_out(500, ['error' => 'Something went wrong on the server. Try again in a moment.']);
}
