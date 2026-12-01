<?php
// Client Tracker MCP server (Model Context Protocol, Streamable HTTP transport, stateless).
// URL: https://lab.emilydiazslp.com/apps/client-tracker/mcp
// Auth: the same API key as the HTTP API, as "Authorization: Bearer <key>", an X-Api-Key
// header, or ?key=<key> on the URL for AI apps that only take a URL.
// Every tool calls the same functions as the screens (lib/core.php).

declare(strict_types=1);

require_once __DIR__ . '/lib/core.php';

const CT_MCP_VERSIONS = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'];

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
if ($method === 'GET' || $method === 'DELETE') {
    header('Allow: POST');
    mcp_send(405, mcp_error(null, -32000, 'This MCP server answers POST requests only (no event stream, no sessions).'));
}
if ($method !== 'POST') {
    mcp_send(405, mcp_error(null, -32000, 'Use POST.'));
}

$db = ct_db();
if (!ct_key_ok($db, ct_request_key())) {
    usleep(300000);
    header('WWW-Authenticate: Bearer realm="client-tracker"');
    mcp_send(401, mcp_error(null, -32001, 'Missing or wrong API key. Make one on the "AI connection" screen of the Client Tracker.'));
}

$msg = json_decode(file_get_contents('php://input') ?: '', true);
if (!is_array($msg)) {
    mcp_send(400, mcp_error(null, -32700, 'Parse error: the body must be JSON-RPC 2.0.'));
}

// ---------- tools ----------

function mcp_tools(): array
{
    $date = ['type' => 'string', 'description' => 'A date, YYYY-MM-DD'];
    $time = ['type' => ['string', 'integer'], 'description' => 'Clock time like "9:30 AM" or "14:00", or minutes after midnight (570 = 9:30 AM). Snaps to 15 minutes.'];
    $client = ['type' => 'string', 'description' => 'Client name (or part of it) or client id'];
    $ro = ['readOnlyHint' => true, 'openWorldHint' => false];
    $rw = ['readOnlyHint' => false, 'destructiveHint' => false, 'openWorldHint' => false];
    return [
        ['name' => 'tracker_overview', 'title' => 'Tracker overview',
            'description' => "Start here. Today's date and schedule, this week's/month's/year's billed totals and hours, the client list with hourly rates, billing by month this year and by year all-time.",
            'inputSchema' => ['type' => 'object', 'properties' => new stdClass()], 'annotations' => $ro],
        ['name' => 'list_clients', 'title' => 'List clients',
            'description' => 'All clients with hourly rate, rate per 15 minutes and notes. Removed clients are included with removed=true unless active_only is set.',
            'inputSchema' => ['type' => 'object', 'properties' => ['active_only' => ['type' => 'boolean']]], 'annotations' => $ro],
        ['name' => 'get_client', 'title' => 'Client details and history',
            'description' => 'Everything about one client: rate, notes, all-time hours and billed amount, billed by month and year, first/last session, the 15 most recent and next 15 upcoming sessions.',
            'inputSchema' => ['type' => 'object', 'properties' => ['client' => $client], 'required' => ['client']], 'annotations' => $ro],
        ['name' => 'get_week', 'title' => 'Get a week',
            'description' => 'The Monday–Friday plan for the week containing a date: every block per day with client, times, amount and note, plus day and week totals. Omit date for this week.',
            'inputSchema' => ['type' => 'object', 'properties' => ['date' => $date]], 'annotations' => $ro],
        ['name' => 'find_blocks', 'title' => 'Find sessions',
            'description' => 'List calendar blocks (sessions) between two dates, optionally for one client or kind. Use it to answer "when did I last see X", "how many hours did I do for X in March", etc.',
            'inputSchema' => ['type' => 'object', 'properties' => [
                'from' => $date, 'to' => $date, 'client' => $client,
                'kind' => ['type' => 'string', 'enum' => CT_KINDS, 'description' => 'client = billable client time, company = time on your own company'],
            ]], 'annotations' => $ro],
        ['name' => 'billing_report', 'title' => 'Billing report',
            'description' => 'Billed totals and hours between two dates (inclusive; omit both for all time), broken down by client, by month and by year. Amount = hours × the client\'s current hourly rate.',
            'inputSchema' => ['type' => 'object', 'properties' => ['from' => $date, 'to' => $date, 'client' => $client]], 'annotations' => $ro],
        ['name' => 'add_client', 'title' => 'Add a client',
            'description' => 'Add a client you bill, with an hourly rate in dollars.',
            'inputSchema' => ['type' => 'object', 'properties' => [
                'name' => ['type' => 'string'], 'rate' => ['type' => 'number', 'description' => 'Hourly rate in dollars'], 'notes' => ['type' => 'string'],
            ], 'required' => ['name', 'rate']], 'annotations' => $rw],
        ['name' => 'update_client', 'title' => 'Update a client',
            'description' => 'Change a client\'s name, hourly rate or notes, or remove/restore them (removed=true hides them from new bookings; their history stays). Changing the rate changes billed amounts everywhere, past weeks included.',
            'inputSchema' => ['type' => 'object', 'properties' => [
                'client' => $client, 'name' => ['type' => 'string'], 'rate' => ['type' => 'number'], 'notes' => ['type' => 'string'], 'removed' => ['type' => 'boolean'],
            ], 'required' => ['client']], 'annotations' => $rw + ['idempotentHint' => true]],
        ['name' => 'add_block', 'title' => 'Plan a block',
            'description' => 'Put a block on the calendar for a weekday. kind "client" needs a client; "company" is time on your own company. Leave start out to use the first free slot of the day (up to an hour). Hours: Mon–Thu 8 AM–5 PM, Fri 8 AM–3 PM. Blocks can\'t overlap.',
            'inputSchema' => ['type' => 'object', 'properties' => [
                'date' => $date, 'kind' => ['type' => 'string', 'enum' => CT_KINDS], 'client' => $client, 'start' => $time,
                'duration' => ['type' => 'integer', 'description' => 'Minutes, multiple of 15 (default 60)'], 'end' => $time,
                'note' => ['type' => 'string', 'description' => 'Optional note, e.g. what the session covered'],
            ], 'required' => ['date', 'kind']], 'annotations' => $rw],
        ['name' => 'update_block', 'title' => 'Change a block',
            'description' => 'Move, resize, reassign or add a note to a block by id (ids come from get_week or find_blocks). Only send what changes.',
            'inputSchema' => ['type' => 'object', 'properties' => [
                'id' => ['type' => 'string'], 'date' => $date, 'start' => $time, 'duration' => ['type' => 'integer'], 'end' => $time,
                'kind' => ['type' => 'string', 'enum' => CT_KINDS], 'client' => $client, 'note' => ['type' => 'string'],
            ], 'required' => ['id']], 'annotations' => $rw + ['idempotentHint' => true]],
        ['name' => 'delete_block', 'title' => 'Delete a block',
            'description' => 'Delete one calendar block by id. Confirm with the person first.',
            'inputSchema' => ['type' => 'object', 'properties' => ['id' => ['type' => 'string']], 'required' => ['id']],
            'annotations' => ['readOnlyHint' => false, 'destructiveHint' => true, 'openWorldHint' => false]],
        ['name' => 'copy_block_to_month', 'title' => 'Repeat a block for the month',
            'description' => 'Copy a block to every other same weekday in its calendar month, skipping days already booked at that time. Call with dry_run=true first and show the dates.',
            'inputSchema' => ['type' => 'object', 'properties' => ['id' => ['type' => 'string'], 'dry_run' => ['type' => 'boolean']], 'required' => ['id']], 'annotations' => $rw],
    ];
}

function mcp_call(PDO $db, string $name, array $a): array
{
    $pick = fn(array $keys) => array_filter(array_intersect_key($a, array_flip($keys)), fn($v) => $v !== null && $v !== '');
    return match ($name) {
        'tracker_overview' => ct_overview($db),
        'list_clients' => ['clients' => ct_clients($db, empty($a['active_only']))],
        'get_client' => ct_client_report($db, $a['client'] ?? ''),
        'get_week' => ct_week($db, ($a['date'] ?? '') ?: ct_today($db)),
        'find_blocks' => (function () use ($db, $pick) {
            $blocks = ct_blocks($db, $pick(['from', 'to', 'client', 'kind']));
            $more = count($blocks) > 300;
            return ['totals' => ct_totals($blocks), 'blocks' => array_slice($blocks, -300)]
                + ($more ? ['note' => 'Showing the latest 300 blocks. Narrow from/to to see older ones.'] : []);
        })(),
        'billing_report' => ct_billing($db, $pick(['from', 'to', 'client'])),
        'add_client' => ['client' => ct_create_client($db, $a)],
        'update_client' => ['client' => ct_update_client($db, ct_find_client($db, $a['client'] ?? '')['id'], $pick(['name', 'rate', 'notes', 'removed']) + (isset($a['removed']) ? ['removed' => $a['removed']] : []))],
        'add_block' => ['block' => ct_add_block($db, $a)],
        'update_block' => ['block' => ct_update_block($db, (string) ($a['id'] ?? ''), $pick(['date', 'start', 'duration', 'end', 'kind', 'client', 'note']) + (array_key_exists('note', $a) ? ['note' => (string) $a['note']] : []))],
        'delete_block' => ['deleted' => ct_delete_block($db, (string) ($a['id'] ?? ''))],
        'copy_block_to_month' => ct_copy_to_month($db, (string) ($a['id'] ?? ''), !empty($a['dry_run'])),
        default => throw new CtError("Unknown tool \"$name\".", 404),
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
    $ok = fn($result) => ['jsonrpc' => '2.0', 'id' => $id, 'result' => $result];

    switch ($m['method']) {
        case 'initialize':
            $asked = (string) ($p['protocolVersion'] ?? '');
            return $ok([
                'protocolVersion' => in_array($asked, CT_MCP_VERSIONS, true) ? $asked : CT_MCP_VERSIONS[1],
                'capabilities' => ['tools' => ['listChanged' => false]],
                'serverInfo' => ['name' => 'client-tracker', 'title' => 'Emily Diaz SLP Client Tracker', 'version' => '1.0.0'],
                'instructions' => 'Client Tracker: clients with hourly rates, and a Monday–Friday calendar of 15-minute-snapped blocks, each either billable client time or time on the company. '
                    . 'Call tracker_overview first for today\'s date, totals and the client list. Use get_client for one client\'s history, find_blocks or get_week for sessions, billing_report for money. '
                    . 'Billed amount = hours × the client\'s current hourly rate. Ask before deleting anything.',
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
            } catch (CtError $e) {
                return $ok(['content' => [['type' => 'text', 'text' => $e->getMessage()]], 'isError' => true]);
            } catch (Throwable $e) {
                error_log('client-tracker mcp: ' . $e);
                return $ok(['content' => [['type' => 'text', 'text' => 'Something went wrong on the server. Try again in a moment.']], 'isError' => true]);
            }
        case 'resources/list':
            return $ok(['resources' => []]);
        case 'prompts/list':
            return $ok(['prompts' => []]);
        default:
            if ($isNotification || str_starts_with((string) $m['method'], 'notifications/')) {
                return null; // notifications get no reply
            }
            return mcp_error($id, -32601, 'Method not found: ' . $m['method']);
    }
}

if (array_is_list($msg)) { // batch (2025-03-26 and older)
    $replies = array_values(array_filter(array_map(fn($m) => mcp_handle($db, $m), $msg)));
    $replies ? mcp_send(200, $replies) : mcp_send(202);
}
$reply = mcp_handle($db, $msg);
$reply === null ? mcp_send(202) : mcp_send(200, $reply);
