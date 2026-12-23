<?php
// Christmas Jeopardy pairing. The big gameplay screen makes a room and gets a 4-letter code;
// phones join with the code and read the game from here about once a second.
//   POST api.php?a=create                      → {"code","key"}            a new room; the key stays on the gameplay screen
//   POST api.php?a=host   {code,key,since,state?} → {"rev","actions","players"} save the game (when sent) and collect phone taps
//   GET  api.php?a=state&code=ABCD&rev=3&cid=x → {"rev","now","saved","state"?} what a phone shows; state only when it changed
//   POST api.php?a=act    {code,action}        → {"ok":true}               a tap from a phone (pick a square, got it / pass in a round)
//   POST api.php?a=draw   {code,pad,ops}       → {"ok":true} or {"gone":true}  strokes on the Pictionary whiteboard (see draw.js)
//   GET  api.php?a=drawing&code&pad&at=0       → {"at","ops"}              strokes added since byte `at` of the drawing
// A drawing sits in its own file (CODE.draw) so it never weighs on the game itself. `pad` names one drawing: the gameplay
// screen makes a new one each time a Pictionary question opens, and strokes for an older one are ignored.
// Rooms are small JSON files in data/rooms/ and are deleted two days after their last use.
// No login: the game holds nothing private, and the room code is the only way in.

declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Robots-Tag: noindex, nofollow');

const CJ_DIR = __DIR__ . '/data/rooms';
const CJ_TTL = 2 * 86400;       // seconds a room lives after its last change
const CJ_MAX_ROOMS = 300;
const CJ_MAX_STATE = 30000;     // bytes of game state
const CJ_MAX_DRAWING = 900000;  // bytes in one drawing
const CJ_LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ'; // no I or O: they read as 1 and 0

function cj_out(array $data, int $status = 200): never
{
    http_response_code($status);
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function cj_fail(string $message, int $status = 400): never
{
    cj_out(['error' => $message], $status);
}

function cj_now(): int
{
    return (int) round(microtime(true) * 1000);
}

function cj_code(mixed $value): string
{
    $code = strtoupper(trim((string) $value));
    if (!preg_match('/^[A-HJ-NP-Z]{4}$/', $code)) {
        cj_fail('That code does not look right. It is 4 letters.', 404);
    }
    return $code;
}

function cj_body(): array
{
    $raw = (string) file_get_contents('php://input', false, null, 0, CJ_MAX_STATE + 2001);
    if (strlen($raw) > CJ_MAX_STATE + 2000) {
        cj_fail('That request is too large.', 413);
    }
    $in = json_decode($raw, true);
    if (!is_array($in)) {
        cj_fail('Send JSON.');
    }
    return $in;
}

// Opens a room with a lock held, hands it to $fn and saves it again if $fn sets $dirty.
function cj_room(string $code, callable $fn): mixed
{
    $handle = @fopen(CJ_DIR . '/' . $code . '.json', 'r+');
    if (!$handle) {
        cj_fail('No game with that code. Check the code on the big screen.', 404);
    }
    flock($handle, LOCK_EX);
    $room = json_decode((string) stream_get_contents($handle), true);
    if (!is_array($room)) {
        flock($handle, LOCK_UN);
        fclose($handle);
        cj_fail('No game with that code. Check the code on the big screen.', 404);
    }
    $dirty = false;
    $result = $fn($room, $dirty);
    if ($dirty) {
        ftruncate($handle, 0);
        rewind($handle);
        fwrite($handle, json_encode($room, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES));
        fflush($handle);
    }
    flock($handle, LOCK_UN);
    fclose($handle);
    return $result;
}

function cj_create(): array
{
    if (!is_dir(CJ_DIR) && !@mkdir(CJ_DIR, 0775, true) && !is_dir(CJ_DIR)) {
        cj_fail('The server could not make a room.', 500);
    }
    $rooms = glob(CJ_DIR . '/*.json') ?: [];
    foreach ($rooms as $i => $file) {
        if (time() - (int) @filemtime($file) > CJ_TTL) {
            @unlink($file);
            @unlink(substr($file, 0, -5) . '.draw');
            unset($rooms[$i]);
        }
    }
    if (count($rooms) >= CJ_MAX_ROOMS) {
        cj_fail('Too many games are open right now. Try again later.', 503);
    }
    $key = bin2hex(random_bytes(16));
    for ($try = 0; $try < 40; $try++) {
        $code = '';
        for ($i = 0; $i < 4; $i++) {
            $code .= CJ_LETTERS[random_int(0, strlen(CJ_LETTERS) - 1)];
        }
        $handle = @fopen(CJ_DIR . '/' . $code . '.json', 'x');
        if (!$handle) {
            continue; // that code is taken
        }
        fwrite($handle, json_encode([
            'key' => hash('sha256', $key),
            'rev' => 0,
            'saved' => cj_now(),
            'state' => null,
            'actions' => [],
            'next' => 1,
            'seen' => [],
        ]));
        fclose($handle);
        return ['code' => $code, 'key' => $key];
    }
    cj_fail('The server could not make a room. Try again.', 503);
}

// A tap from a phone, cut down to the few numbers the game reads. Anything else is refused.
function cj_action(mixed $in): array
{
    $in = is_array($in) ? $in : [];
    $int = fn (string $k, int $max): int => max(0, min($max, (int) ($in[$k] ?? 0)));
    return match ((string) ($in['type'] ?? '')) {
        'pick' => ['type' => 'pick', 'c' => $int('c', 20), 't' => $int('t', 20)],
        'round' => ['type' => 'round', 'team' => $int('team', 1), 'pos' => $int('pos', 100), 'got' => !empty($in['got'])],
        default => cj_fail('Unknown tap.'),
    };
}

function cj_pad(mixed $value): string
{
    $pad = (string) $value;
    if (!preg_match('/^[a-z0-9]{4,16}$/', $pad)) {
        cj_fail('Unknown drawing.');
    }
    return $pad;
}

// Strokes from a phone, rebuilt from nothing but short ids and whole numbers in range.
function cj_ops(mixed $in): array
{
    if (!is_array($in) || !$in || count($in) > 60) {
        cj_fail('Unknown drawing.');
    }
    $int = fn (mixed $v, int $max): int => max(0, min($max, (int) (is_numeric($v) ? $v : 0)));
    $ops = [];
    foreach ($in as $op) {
        $id = is_array($op) ? (string) (is_scalar($op[1] ?? null) ? $op[1] : '') : '';
        if (!preg_match('/^[a-z0-9]{1,12}-[0-9]{1,6}$/', $id)) {
            cj_fail('Unknown drawing.');
        }
        if ($op[0] === 'c' || $op[0] === 'u') {
            $ops[] = [$op[0], $id];
            continue;
        }
        $points = array_slice(array_values($op), 5);
        if ($op[0] !== 'p' || !$points || count($points) % 2) {
            cj_fail('Unknown drawing.');
        }
        $ops[] = ['p', $id, $int($op[2] ?? 0, 6), $int($op[3] ?? 0, 2), $int($op[4] ?? 0, 99999),
            ...array_map(fn ($v) => $int($v, 1200), $points)];
    }
    return $ops;
}

function cj_draw(string $code, string $pad, array $ops): array
{
    $handle = fopen(CJ_DIR . '/' . $code . '.draw', 'c+');
    flock($handle, LOCK_EX);
    if (rtrim((string) fgets($handle)) !== $pad) {
        ftruncate($handle, 0);
        rewind($handle);
        fwrite($handle, $pad . "\n");
    }
    fseek($handle, 0, SEEK_END);
    $full = ftell($handle) > CJ_MAX_DRAWING;
    if (!$full) {
        fwrite($handle, implode("\n", array_map('json_encode', $ops)) . "\n");
    }
    fflush($handle);
    flock($handle, LOCK_UN);
    fclose($handle);
    return $full ? ['gone' => true] : ['ok' => true];
}

function cj_drawing(string $code, string $pad, int $at): array
{
    $none = ['at' => 0, 'ops' => []];
    $handle = @fopen(CJ_DIR . '/' . $code . '.draw', 'r');
    if (!$handle) {
        return $none;
    }
    flock($handle, LOCK_SH);
    if (rtrim((string) fgets($handle)) === $pad) {
        if ($at > ftell($handle)) {
            fseek($handle, $at);
        }
        $lines = array_filter(explode("\n", (string) stream_get_contents($handle)));
        $none = ['at' => ftell($handle), 'ops' => array_values(array_filter(array_map(fn ($l) => json_decode($l, true), $lines)))];
    }
    flock($handle, LOCK_UN);
    fclose($handle);
    return $none;
}

$a = (string) ($_GET['a'] ?? '');
$post = ($_SERVER['REQUEST_METHOD'] ?? '') === 'POST';

try {
    if ($a === 'create' && $post) {
        cj_out(cj_create());
    }

    if ($a === 'host' && $post) {
        $in = cj_body();
        $code = cj_code($in['code'] ?? '');
        cj_out(cj_room($code, function (array &$room, bool &$dirty) use ($in): array {
            if (!hash_equals((string) $room['key'], hash('sha256', (string) ($in['key'] ?? '')))) {
                cj_fail('This screen is not the host of that game.', 403);
            }
            $since = (int) ($in['since'] ?? 0);
            $before = count($room['actions']);
            // Taps the host has already handled are done with.
            $room['actions'] = array_values(array_filter($room['actions'], fn ($x) => $x['id'] > $since));
            $dirty = count($room['actions']) !== $before;
            if (array_key_exists('state', $in) && is_array($in['state'])) {
                if (strlen((string) json_encode($in['state'])) > CJ_MAX_STATE) {
                    cj_fail('That game is too large to share.', 413);
                }
                $room['state'] = $in['state'];
                $room['rev']++;
                $room['saved'] = cj_now();
                $dirty = true;
            }
            $now = cj_now();
            $players = count(array_filter($room['seen'], fn ($t) => $now - (int) $t < 12000));
            return ['rev' => $room['rev'], 'actions' => $room['actions'], 'players' => $players];
        }));
    }

    if ($a === 'state' && !$post) {
        $code = cj_code($_GET['code'] ?? '');
        $rev = (int) ($_GET['rev'] ?? -1);
        $cid = substr(preg_replace('/[^a-z0-9]/', '', strtolower((string) ($_GET['cid'] ?? ''))), 0, 16);
        cj_out(cj_room($code, function (array &$room, bool &$dirty) use ($rev, $cid): array {
            $now = cj_now();
            // Note that this phone is here, at most every few seconds so a read is rarely a write.
            if ($cid !== '' && $now - (int) ($room['seen'][$cid] ?? 0) > 4000) {
                $room['seen'] = array_filter($room['seen'], fn ($t) => $now - (int) $t < 60000);
                if (count($room['seen']) < 40) {
                    $room['seen'][$cid] = $now;
                    $dirty = true;
                }
            }
            $out = ['rev' => $room['rev'], 'now' => $now, 'saved' => $room['saved']];
            if ($rev !== $room['rev']) {
                $out['state'] = $room['state'];
            }
            return $out;
        }));
    }

    if ($a === 'act' && $post) {
        $in = cj_body();
        $code = cj_code($in['code'] ?? '');
        $action = cj_action($in['action'] ?? null);
        cj_out(cj_room($code, function (array &$room, bool &$dirty) use ($action): array {
            if (count($room['actions']) >= 30) {
                array_shift($room['actions']);
            }
            $room['actions'][] = ['id' => $room['next']++] + $action;
            $dirty = true;
            return ['ok' => true];
        }));
    }

    if ($a === 'draw' && $post) {
        $in = cj_body();
        $code = cj_code($in['code'] ?? '');
        $pad = cj_pad($in['pad'] ?? '');
        $ops = cj_ops($in['ops'] ?? null);
        cj_out(cj_room($code, fn (array &$room, bool &$dirty): array =>
            ($room['state']['q']['pad'] ?? '') === $pad ? cj_draw($code, $pad, $ops) : ['gone' => true]));
    }

    if ($a === 'drawing' && !$post) {
        cj_out(cj_drawing(cj_code($_GET['code'] ?? ''), cj_pad($_GET['pad'] ?? ''), max(0, (int) ($_GET['at'] ?? 0))));
    }

    cj_fail('Unknown request.', 404);
} catch (Throwable $e) {
    error_log('christmas-jeopardy api: ' . $e->getMessage());
    cj_fail('The server had a problem. The game will try again.', 500);
}
