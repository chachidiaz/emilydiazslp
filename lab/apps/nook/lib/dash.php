<?php
// Home dashboard widgets, each person's own: countdown, pomodoro, calendar, quick notes, app link, big date, weather.
// Also profile photos. A widget is {id, type, title, config, w, h}: w and h are how many grid cells it spans.

declare(strict_types=1);

const NK_DASH_TYPES = ['countdown' => 'Event countdown', 'pomodoro' => 'Pomodoro timer', 'calendar' => 'Calendar', 'notes' => 'Quick note',
    'quicklink' => 'App link', 'bigdate' => 'Large date', 'weather' => 'Weather'];
const NK_DASH_SIZE = ['countdown' => [2, 1], 'pomodoro' => [1, 2], 'calendar' => [2, 2], 'notes' => [1, 1], 'quicklink' => [1, 1], 'bigdate' => [2, 1], 'weather' => [2, 2]];
const NK_NOTE_COLORS = ['butter', 'coral', 'sage', 'mauve', 'tan', 'neutral'];
const NK_LINK_ICONS = ['globe', 'link', 'star', 'heart', 'chart', 'cal', 'mail', 'chat', 'camera', 'book', 'briefcase', 'gift', 'megaphone', 'people', 'home', 'spark', 'doc', 'folder'];

function nk_dash_migrate(PDO $db): void
{
    $db->exec("CREATE TABLE IF NOT EXISTS dash_widgets (id TEXT PRIMARY KEY, person TEXT NOT NULL, type TEXT NOT NULL, title TEXT NOT NULL DEFAULT '',
        config TEXT NOT NULL DEFAULT '{}', w INTEGER NOT NULL DEFAULT 1, h INTEGER NOT NULL DEFAULT 1, sort INTEGER NOT NULL DEFAULT 0, created_at TEXT, updated_at TEXT)");
    $db->exec("CREATE TABLE IF NOT EXISTS notes (id TEXT PRIMARY KEY, widget_id TEXT NOT NULL, person TEXT NOT NULL, text TEXT NOT NULL DEFAULT '', updated_at TEXT)");
}

// People, with the profile photo each one uploaded.
function nk_people(PDO $db): array
{
    $out = [];
    foreach (NK_PEOPLE as $id => $p) {
        $photo = (string) nk_setting($db, 'photo_' . $id, '');
        $out[] = $p + ['photo' => $photo !== '' && is_file(dirname(__DIR__) . '/' . $photo) ? $photo : ''];
    }
    return $out;
}

function nk_set_photo(PDO $db, string $person, ?array $file): array
{
    $old = (string) nk_setting($db, 'photo_' . $person, '');
    $new = $file === null ? null : nk_save_upload($file);
    nk_set_setting($db, 'photo_' . $person, $new);
    if ($old !== '' && preg_match('#^uploads/[a-f0-9]+\.(jpg|png|webp|gif)$#', $old)) @unlink(dirname(__DIR__) . '/' . $old);
    return nk_people($db);
}

function nk_dash_image(PDO $db, $v): string
{
    $v = (string) $v;
    if ($v === '') return '';
    $st = $db->prepare("SELECT id FROM files WHERE id = ? AND field_id = '_img'");
    $st->execute([$v]);
    if (!$st->fetchColumn()) throw new NkError('That picture isn’t in Nook. Upload it again.');
    return $v;
}

// Keep only what each kind of widget understands. $old is the saved config, so a part that isn't sent stays.
function nk_dash_config(PDO $db, string $type, array $in, array $old = []): array
{
    $c = $old;
    $has = fn (string $k) => array_key_exists($k, $in);
    switch ($type) {
        case 'countdown':
            if ($has('at')) {
                $at = (string) $in['at'];
                if (!preg_match('/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2})?$/', $at)) throw new NkError('Pick the date to count down to.');
                $c['at'] = strlen($at) === 10 ? $at . 'T00:00' : $at;
            }
            if ($has('show')) $c['show'] = in_array($in['show'], ['d', 'dhm', 'dhms'], true) ? $in['show'] : 'd';
            if ($has('image')) $c['image'] = nk_dash_image($db, $in['image']);
            if ($has('fit')) $c['fit'] = $in['fit'] === 'photo' ? 'photo' : 'icon';
            $c += ['at' => '', 'show' => 'd', 'image' => '', 'fit' => 'icon'];
            break;
        case 'pomodoro':
            if ($has('focus')) $c['focus'] = max(1, min(180, (int) $in['focus']));
            if ($has('break')) $c['break'] = max(1, min(60, (int) $in['break']));
            $c += ['focus' => 25, 'break' => 5];
            break;
        case 'calendar':
            if ($has('ical')) {
                $u = trim((string) $in['ical']);
                if ($u !== '') {
                    $u = preg_replace('#^webcal://#i', 'https://', $u);
                    if (!preg_match('#^https://[a-z0-9.-]+/\S{1,900}$#i', $u)) throw new NkError('Paste the calendar’s secret address. It starts with https:// and ends in .ics.');
                }
                $c['ical'] = $u;
            }
            if ($has('view')) $c['view'] = in_array($in['view'], ['day', 'week', 'month'], true) ? $in['view'] : 'week';
            $c += ['ical' => '', 'view' => 'week'];
            break;
        case 'notes':
            if ($has('color')) $c['color'] = in_array($in['color'], NK_NOTE_COLORS, true) ? $in['color'] : 'butter';
            $c += ['color' => 'butter'];
            break;
        case 'quicklink':
            if ($has('url')) {
                $u = trim((string) $in['url']);
                if ($u !== '' && !preg_match('#^(https?://|/)[^\s<>"]{1,900}$#i', $u)) {
                    if (preg_match('#^[a-z0-9.-]+\.[a-z]{2,}(/\S*)?$#i', $u)) $u = 'https://' . $u;
                    else throw new NkError('A link starts with https:// (or / for a page in the lab).');
                }
                $c['url'] = $u;
            }
            if ($has('icon')) $c['icon'] = in_array($in['icon'], NK_LINK_ICONS, true) ? $in['icon'] : 'globe';
            if ($has('image')) $c['image'] = nk_dash_image($db, $in['image']);
            if ($has('color')) $c['color'] = in_array($in['color'], NK_NOTE_COLORS, true) || in_array($in['color'], ['maroon'], true) ? $in['color'] : 'coral';
            $c += ['url' => '', 'icon' => 'globe', 'image' => '', 'color' => 'coral'];
            break;
        case 'bigdate':
            if ($has('seconds')) $c['seconds'] = !empty($in['seconds']);
            if ($has('h24')) $c['h24'] = !empty($in['h24']);
            $c += ['seconds' => false, 'h24' => false];
            break;
        default:
            $c = [];
    }
    return $c;
}

function nk_dash_out(PDO $db, array $r): array
{
    $c = json_decode((string) $r['config'], true) ?: [];
    if ($r['type'] === 'calendar') { $c['has_ical'] = ($c['ical'] ?? '') !== ''; unset($c['ical']); } // the address is a secret: it never goes back to the page
    if ($r['type'] === 'notes') {
        $st = $db->prepare('SELECT text FROM notes WHERE widget_id = ?');
        $st->execute([$r['id']]);
        $c['text'] = (string) ($st->fetchColumn() ?: '');
    }
    return ['id' => $r['id'], 'type' => $r['type'], 'title' => $r['title'], 'config' => $c ?: new stdClass(), 'w' => (int) $r['w'], 'h' => (int) $r['h']];
}

function nk_dash(PDO $db, string $person): array
{
    $st = $db->prepare('SELECT * FROM dash_widgets WHERE person = ? ORDER BY sort, created_at');
    $st->execute([$person]);
    return array_map(fn ($r) => nk_dash_out($db, $r), $st->fetchAll());
}

function nk_dash_row(PDO $db, string $id, string $person): array
{
    $st = $db->prepare('SELECT * FROM dash_widgets WHERE id = ? AND person = ?');
    $st->execute([$id, $person]);
    $r = $st->fetch();
    if (!$r) throw new NkError('That widget isn’t on your dashboard.', 404);
    return $r;
}

function nk_dash_span($v, int $max, int $default): int
{
    return $v === null ? $default : max(1, min($max, (int) $v));
}

function nk_dash_create(PDO $db, array $b, string $person): array
{
    $type = (string) ($b['type'] ?? '');
    if (!isset(NK_DASH_TYPES[$type])) throw new NkError('Pick a kind of widget: ' . implode(', ', array_keys(NK_DASH_TYPES)) . '.');
    $n = (int) $db->query('SELECT COUNT(*) FROM dash_widgets WHERE person = ' . $db->quote($person))->fetchColumn();
    if ($n >= 24) throw new NkError('A dashboard holds up to 24 widgets. Remove one first.');
    $id = nk_uid();
    $cfg = nk_dash_config($db, $type, (array) ($b['config'] ?? []));
    [$w, $h] = NK_DASH_SIZE[$type];
    $db->prepare('INSERT INTO dash_widgets (id, person, type, title, config, w, h, sort, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
        ->execute([$id, $person, $type, nk_text($b['title'] ?? '', 80, 'name'), json_encode($cfg), nk_dash_span($b['w'] ?? null, 4, $w), nk_dash_span($b['h'] ?? null, 3, $h), $n, nk_now(), nk_now()]);
    if ($type === 'notes') nk_dash_note($db, $id, $person, (string) (($b['config'] ?? [])['text'] ?? ''));
    return nk_dash_out($db, nk_dash_row($db, $id, $person));
}

function nk_dash_note(PDO $db, string $id, string $person, string $text): void
{
    $text = mb_substr(str_replace("\r", '', $text), 0, 8000);
    $db->prepare('INSERT INTO notes (id, widget_id, person, text, updated_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET text = excluded.text, updated_at = excluded.updated_at')
        ->execute([$id, $id, $person, $text, nk_now()]);
}

function nk_dash_update(PDO $db, string $id, array $b, string $person): array
{
    $r = nk_dash_row($db, $id, $person);
    $cfg = json_decode((string) $r['config'], true) ?: [];
    if (isset($b['config']) && is_array($b['config'])) {
        $cfg = nk_dash_config($db, $r['type'], $b['config'], $cfg);
        if ($r['type'] === 'notes' && array_key_exists('text', $b['config'])) nk_dash_note($db, $id, $person, (string) $b['config']['text']);
        if ($r['type'] === 'calendar' && array_key_exists('ical', $b['config'])) @unlink(nk_ics_cache($id));
    }
    $db->prepare('UPDATE dash_widgets SET title = ?, config = ?, w = ?, h = ?, updated_at = ? WHERE id = ?')->execute([
        array_key_exists('title', $b) ? nk_text($b['title'], 80, 'name') : $r['title'], json_encode($cfg),
        nk_dash_span($b['w'] ?? null, 4, (int) $r['w']), nk_dash_span($b['h'] ?? null, 3, (int) $r['h']), nk_now(), $id]);
    return nk_dash_out($db, nk_dash_row($db, $id, $person));
}

function nk_dash_delete(PDO $db, string $id, string $person): void
{
    nk_dash_row($db, $id, $person);
    $db->prepare('DELETE FROM dash_widgets WHERE id = ?')->execute([$id]);
    $db->prepare('DELETE FROM notes WHERE widget_id = ?')->execute([$id]);
    @unlink(nk_ics_cache($id));
}

function nk_dash_order(PDO $db, array $ids, string $person): array
{
    $st = $db->prepare('UPDATE dash_widgets SET sort = ? WHERE id = ? AND person = ?');
    foreach (array_values(array_slice($ids, 0, 40)) as $i => $id) $st->execute([$i, (string) $id, $person]);
    return nk_dash($db, $person);
}

// ---------- calendar: read a private iCal address (Google Calendar's "secret address in iCal format") ----------

function nk_ics_cache(string $widgetId): string
{
    $dir = dirname(__DIR__) . '/data/cache';
    if (!is_dir($dir)) @mkdir($dir, 0755, true);
    return $dir . '/ical_' . preg_replace('/[^a-z0-9]/i', '', $widgetId) . '.ics';
}

function nk_ics_fetch(string $url, string $cacheFile): string
{
    if (is_file($cacheFile) && filemtime($cacheFile) > time() - 600) return (string) file_get_contents($cacheFile);
    $host = (string) parse_url($url, PHP_URL_HOST);
    $ips = $host !== '' ? (gethostbynamel($host) ?: []) : [];
    foreach ($ips as $ip) {
        if (!filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_NO_PRIV_RANGE | FILTER_FLAG_NO_RES_RANGE)) $ips = [];
    }
    if (!$ips) throw new NkError('That calendar address can’t be reached.', 502);
    $ch = curl_init($url);
    curl_setopt_array($ch, [CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 12, CURLOPT_CONNECTTIMEOUT => 6, CURLOPT_FOLLOWLOCATION => false,
        CURLOPT_PROTOCOLS => CURLPROTO_HTTPS, CURLOPT_HTTPHEADER => ['Accept: text/calendar', 'User-Agent: Nook/1.0'], CURLOPT_MAXFILESIZE => 6 * 1024 * 1024]);
    $body = curl_exec($ch);
    $code = (int) curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
    curl_close($ch);
    if ($body === false || $code !== 200 || !str_contains((string) $body, 'BEGIN:VCALENDAR')) {
        if (is_file($cacheFile)) return (string) file_get_contents($cacheFile);
        throw new NkError($code === 404 || $code === 403 ? 'Google says that calendar address isn’t valid any more. Paste a new one.' : 'The calendar didn’t answer. Try again in a minute.', 502);
    }
    @file_put_contents($cacheFile, $body);
    return (string) $body;
}

function nk_ics_time(string $value, string $params, DateTimeZone $tz): ?array
{
    $value = trim($value);
    if (preg_match('/^(\d{4})(\d{2})(\d{2})$/', $value, $m)) {
        return [new DateTimeImmutable("$m[1]-$m[2]-$m[3] 00:00", $tz), true];
    }
    if (!preg_match('/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})(Z?)$/', $value, $m)) return null;
    $zone = $tz;
    if ($m[7] === 'Z') $zone = new DateTimeZone('UTC');
    elseif (preg_match('/TZID=([^;:]+)/', $params, $z)) { try { $zone = new DateTimeZone(trim($z[1], '"')); } catch (Throwable) { $zone = $tz; } }
    return [(new DateTimeImmutable("$m[1]-$m[2]-$m[3] $m[4]:$m[5]:$m[6]", $zone))->setTimezone($tz), false];
}

// Events between two moments, with repeating events expanded (daily, weekly, monthly, yearly).
function nk_ics_events(string $ics, DateTimeImmutable $from, DateTimeImmutable $to): array
{
    $tz = nk_tz();
    $lines = preg_split('/\r?\n/', preg_replace('/\r?\n[ \t]/', '', $ics));
    $events = [];
    $cur = null;
    foreach ($lines as $line) {
        if ($line === 'BEGIN:VEVENT') { $cur = ['exdate' => []]; continue; }
        if ($line === 'END:VEVENT') { if ($cur) $events[] = $cur; $cur = null; continue; }
        if ($cur === null || !preg_match('/^([A-Z-]+)((?:;[^:]*)?):(.*)$/s', $line, $m)) continue;
        [, $name, $params, $val] = $m;
        $txt = fn ($s) => trim(str_replace(['\\n', '\\N', '\\,', '\\;', '\\\\'], ["\n", "\n", ',', ';', '\\'], $s));
        switch ($name) {
            case 'SUMMARY': $cur['title'] = $txt($val); break;
            case 'LOCATION': $cur['location'] = $txt($val); break;
            case 'UID': $cur['uid'] = $val; break;
            case 'STATUS': $cur['status'] = strtoupper(trim($val)); break;
            case 'RRULE': $cur['rrule'] = $val; break;
            case 'DTSTART': $cur['start'] = nk_ics_time($val, $params, $tz); break;
            case 'DTEND': $cur['end'] = nk_ics_time($val, $params, $tz); break;
            case 'RECURRENCE-ID': $cur['rid'] = nk_ics_time($val, $params, $tz); break;
            case 'EXDATE': foreach (explode(',', $val) as $x) { $t = nk_ics_time($x, $params, $tz); if ($t) $cur['exdate'][] = $t[0]->getTimestamp(); } break;
        }
    }
    // An edited single occurrence replaces the one its series would produce.
    $moved = [];
    foreach ($events as $e) if (!empty($e['rid']) && !empty($e['uid'])) $moved[$e['uid']][] = $e['rid'][0]->getTimestamp();
    $out = [];
    $add = function (array $e, DateTimeImmutable $s, int $len, bool $allDay) use (&$out, $from, $to) {
        $end = $s->modify("+$len seconds");
        if ($end <= $from || $s >= $to) return;
        $out[] = ['title' => ($e['title'] ?? '') !== '' ? mb_substr($e['title'], 0, 200) : 'Busy', 'start' => $s->format('Y-m-d\TH:i'), 'end' => $end->format('Y-m-d\TH:i'),
            'all_day' => $allDay, 'location' => mb_substr((string) ($e['location'] ?? ''), 0, 200)];
    };
    foreach ($events as $e) {
        if (empty($e['start']) || ($e['status'] ?? '') === 'CANCELLED') continue;
        [$s, $allDay] = $e['start'];
        $len = !empty($e['end']) ? max(0, $e['end'][0]->getTimestamp() - $s->getTimestamp()) : ($allDay ? 86400 : 3600);
        if (empty($e['rrule']) || !empty($e['rid'])) { $add($e, $s, $len, $allDay); continue; }
        $r = [];
        foreach (explode(';', $e['rrule']) as $p) { [$k, $v] = array_pad(explode('=', $p, 2), 2, ''); $r[strtoupper($k)] = $v; }
        $freq = $r['FREQ'] ?? '';
        $step = max(1, (int) ($r['INTERVAL'] ?? 1));
        $count = isset($r['COUNT']) ? (int) $r['COUNT'] : PHP_INT_MAX;
        $until = isset($r['UNTIL']) ? (nk_ics_time($r['UNTIL'], '', $tz)[0] ?? null) : null;
        if ($until && strlen($r['UNTIL']) === 8) $until = $until->modify('+1 day');
        $days = ['MO' => 1, 'TU' => 2, 'WE' => 3, 'TH' => 4, 'FR' => 5, 'SA' => 6, 'SU' => 7];
        $byday = array_values(array_filter(array_map(fn ($d) => preg_match('/^([+-]?\d)?(MO|TU|WE|TH|FR|SA|SU)$/', trim($d), $m) ? [(int) ($m[1] ?: 0), $m[2]] : null, explode(',', $r['BYDAY'] ?? ''))));
        $skip = array_flip(array_merge($e['exdate'], $moved[$e['uid'] ?? ''] ?? []));
        $made = 0;
        $emit = function (DateTimeImmutable $d) use (&$made, $count, $until, $skip, $add, $e, $len, $allDay, $s, $to) {
            if ($d < $s || $made >= $count || ($until && $d > $until) || $d >= $to) return $d < $s;
            $made++;
            if (!isset($skip[$d->getTimestamp()])) $add($e, $d, $len, $allDay);
            return true;
        };
        $time = $s->format('H:i:s');
        $i0 = 0; // a long-running series with no count: skip straight to just before the window
        if ($count === PHP_INT_MAX && ($freq === 'DAILY' || $freq === 'WEEKLY') && $from > $s) {
            $unit = ($freq === 'DAILY' ? 86400 : 604800) * $step;
            $i0 = max(0, intdiv($from->getTimestamp() - $s->getTimestamp(), $unit) - 1) * $step;
        }
        for ($i = $i0, $guard = 0; $guard < 3000 && $made < $count; $i += $step, $guard++) {
            if ($freq === 'DAILY') $slots = [$s->modify("+$i days")];
            elseif ($freq === 'WEEKLY') {
                $week = $s->modify('monday this week')->modify("+$i weeks");
                $wd = $byday ? array_map(fn ($b) => $days[$b[1]], $byday) : [(int) $s->format('N')];
                sort($wd);
                $slots = array_map(fn ($n) => $week->modify('+' . ($n - 1) . ' days')->modify($time), $wd);
            } elseif ($freq === 'MONTHLY') {
                $month = $s->modify('first day of this month')->modify("+$i months");
                if ($byday && $byday[0][0] !== 0) {
                    $names = ['MO' => 'monday', 'TU' => 'tuesday', 'WE' => 'wednesday', 'TH' => 'thursday', 'FR' => 'friday', 'SA' => 'saturday', 'SU' => 'sunday'];
                    $ord = [1 => 'first', 2 => 'second', 3 => 'third', 4 => 'fourth', 5 => 'fifth', -1 => 'last'][$byday[0][0]] ?? 'first';
                    $slots = [$month->modify($ord . ' ' . $names[$byday[0][1]] . ' of this month')->modify($time)];
                } else {
                    $dom = (int) $s->format('j');
                    $slots = $dom <= (int) $month->format('t') ? [$month->setDate((int) $month->format('Y'), (int) $month->format('n'), $dom)->modify($time)] : [];
                }
            } elseif ($freq === 'YEARLY') $slots = [$s->modify("+$i years")];
            else break;
            $past = false;
            foreach ($slots as $d) { if ($emit($d) === false) $past = true; }
            if ($past || ($slots && $slots[0] >= $to) || ($until && $slots && $slots[0] > $until)) break;
        }
    }
    usort($out, fn ($a, $b) => [substr($a['start'], 0, 10), $a['all_day'] ? 0 : 1, $a['start']] <=> [substr($b['start'], 0, 10), $b['all_day'] ? 0 : 1, $b['start']]);
    return array_slice($out, 0, 400);
}

function nk_dash_calendar(PDO $db, string $id, string $person, string $from, string $to): array
{
    $r = nk_dash_row($db, $id, $person);
    if ($r['type'] !== 'calendar') throw new NkError('That widget isn’t a calendar.', 400);
    $url = (string) ((json_decode((string) $r['config'], true) ?: [])['ical'] ?? '');
    if ($url === '') return ['connected' => false, 'events' => []];
    $tz = nk_tz();
    $ok = fn ($d) => preg_match('/^\d{4}-\d{2}-\d{2}$/', $d);
    $f = new DateTimeImmutable(($ok($from) ? $from : nk_today()) . ' 00:00', $tz);
    $t = new DateTimeImmutable(($ok($to) ? $to : $f->format('Y-m-d')) . ' 00:00', $tz);
    if ($t <= $f || $t > $f->modify('+62 days')) $t = $f->modify('+42 days');
    return ['connected' => true, 'from' => $f->format('Y-m-d'), 'to' => $t->format('Y-m-d'), 'events' => nk_ics_events(nk_ics_fetch($url, nk_ics_cache($id)), $f, $t)];
}
