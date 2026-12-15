<?php
// Nook: live numbers for Home. Stripe revenue, Flodesk new subscribers, Instagram new followers,
// weather for New Braunfels, TX and a daily quote. Keys are pasted on the Settings & API screen and
// stored in data/nook.sqlite (never sent back to the browser). Results are cached so Home loads fast
// and the services aren't asked more than once every 30 minutes.

declare(strict_types=1);

require_once __DIR__ . '/core.php';

const NK_INTEGRATIONS = [
    'stripe' => ['name' => 'Stripe', 'fields' => ['stripe_key' => 'Organization key (sk_org_…), or a restricted key (rk_live_…) with read access to charges', 'stripe_account' => 'Account IDs (acct_…), with an organization key: list every account to add up, separated by commas', 'stripe_extra_keys' => 'Extra keys for accounts the organization key can’t read (rk_live_… made inside each account), separated by commas']],
    'flodesk' => ['name' => 'Flodesk', 'fields' => ['flodesk_key' => 'API key (Flodesk → Integrations → API keys)']],
    'instagram' => ['name' => 'Instagram', 'fields' => ['ig_token' => 'Long-lived access token (Instagram Graph API)', 'ig_user_id' => 'Instagram business account ID']],
];
const NK_WEATHER = ['place' => 'New Braunfels, TX', 'lat' => 29.703, 'lon' => -98.1245];

function nk_http(string $url, array $headers = [], int $timeout = 12): array
{
    $ch = curl_init($url);
    curl_setopt_array($ch, [
        CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => $timeout, CURLOPT_CONNECTTIMEOUT => 6,
        CURLOPT_HTTPHEADER => array_merge(['Accept: application/json', 'User-Agent: Nook/1.0'], $headers),
    ]);
    $body = curl_exec($ch);
    $code = (int) curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
    $err = curl_error($ch);
    curl_close($ch);
    if ($body === false) {
        throw new NkError("Couldn't reach the service ($err).", 502);
    }
    $json = json_decode((string) $body, true);
    if ($code >= 400) {
        $msg = $json['error']['message'] ?? $json['message'] ?? ('HTTP ' . $code);
        throw new NkError(is_string($msg) ? $msg : 'HTTP ' . $code, $code === 401 || $code === 403 ? 401 : 502);
    }
    return is_array($json) ? $json : [];
}

// The period a range covers, and the one before it (for "vs last 30 days").
function nk_range(string $range): array
{
    $tz = nk_tz();
    $now = new DateTimeImmutable('now', $tz);
    $todayStart = $now->setTime(0, 0);
    if ($range === 'mtd') {
        $start = $todayStart->modify('first day of this month');
        $days = (int) $now->format('j');
        $prevStart = $start->modify('-1 month');
        $prevEnd = $prevStart->modify('+' . $days . ' days');
    } else {
        $days = $range === '7' ? 7 : 30;
        $start = $todayStart->modify('-' . ($days - 1) . ' days');
        $prevStart = $start->modify('-' . $days . ' days');
        $prevEnd = $start;
    }
    return ['start' => $start, 'end' => $now, 'days' => $days, 'prev_start' => $prevStart, 'prev_end' => $prevEnd];
}

// One number per day across the range, from [timestamp => amount] pairs.
function nk_daily(array $points, DateTimeImmutable $start, int $days): array
{
    $series = array_fill(0, $days, 0.0);
    $base = $start->getTimestamp();
    foreach ($points as [$ts, $v]) {
        $i = (int) floor(($ts - $base) / 86400);
        if ($i >= 0 && $i < $days) $series[$i] += $v;
    }
    return array_map(fn ($v) => round($v, 2), $series);
}

// Fields a connection works without (Stripe's account ID is only for organization keys).
const NK_OPTIONAL_FIELDS = ['stripe_account', 'stripe_extra_keys'];
// Shown as typed in Settings rather than masked: IDs, not secrets.
const NK_PLAIN_FIELDS = ['ig_user_id', 'stripe_account'];

// Org keys need an API version on every request; pinning one keeps the charge fields stable for all keys.
const NK_STRIPE_VERSION = '2024-06-20';
const NK_STRIPE_ACCOUNT_RE = '/^acct_[A-Za-z0-9]+(\/acct_[A-Za-z0-9]+)?$/';

// "acct_1, acct_2/acct_3" → ['acct_1', 'acct_2/acct_3']. A slash means platform/connected account.
function nk_stripe_accounts(string $list): array
{
    $ids = preg_split('/[\s,;]+/', trim($list), -1, PREG_SPLIT_NO_EMPTY);
    return array_values(array_unique($ids));
}

// Revenue for one Stripe account (or the key's own account when $account is '').
function nk_stripe_one(string $key, array $r, string $account, bool $named = false): array
{
    $headers = ['Authorization: Bearer ' . $key, 'Stripe-Version: ' . NK_STRIPE_VERSION];
    if ($account !== '') {
        // Organization keys must name the account they're asking about.
        $headers[] = 'Stripe-Context: ' . $account;
    }
    $fetch = function (DateTimeImmutable $from, DateTimeImmutable $to) use ($headers) {
        $out = [];
        $after = null;
        for ($page = 0; $page < 20; $page++) {
            $q = http_build_query(['limit' => 100, 'created[gte]' => $from->getTimestamp(), 'created[lt]' => $to->getTimestamp()] + ($after ? ['starting_after' => $after] : []));
            $res = nk_http('https://api.stripe.com/v1/charges?' . $q, $headers);
            foreach ($res['data'] ?? [] as $c) {
                if (($c['status'] ?? '') === 'succeeded' && !empty($c['paid'])) {
                    $out[] = [(int) $c['created'], (($c['amount'] ?? 0) - ($c['amount_refunded'] ?? 0)) / 100, strtoupper($c['currency'] ?? 'usd')];
                }
                $after = $c['id'];
            }
            if (empty($res['has_more'])) break;
        }
        return $out;
    };
    $name = '';
    if ($account !== '' || $named) {
        try { // The account's name for the breakdown; a key without account access just shows the ID.
            $a = nk_http('https://api.stripe.com/v1/account', $headers);
            $name = (string) ($a['settings']['dashboard']['display_name'] ?? '') ?: (string) ($a['business_profile']['name'] ?? '');
        } catch (Throwable $e) {
        }
    }
    return ['name' => $name ?: ($account !== '' ? basename($account) : 'Stripe'), 'now' => $fetch($r['start'], $r['end']), 'prev' => $fetch($r['prev_start'], $r['prev_end'])];
}

// "rk_live_a, rk_live_b" → ['rk_live_a', 'rk_live_b'].
function nk_stripe_keys(string $list): array
{
    return array_values(array_unique(preg_split('/[\s,;]+/', trim($list), -1, PREG_SPLIT_NO_EMPTY)));
}

// Revenue across every listed account (an organization key), or the key's own account, plus any accounts
// read with their own keys (ones the organization key can't reach, e.g. controlled by an outside platform).
function nk_stripe(string $key, array $r, string $accountList = '', string $extraKeys = ''): array
{
    $accounts = nk_stripe_accounts($accountList) ?: [''];
    $extras = nk_stripe_keys($extraKeys);
    $jobs = [];
    foreach ($accounts as $acct) $jobs[] = [$key, $acct, $acct, count($extras) > 0];
    foreach ($extras as $k) $jobs[] = [$k, '', 'Key …' . substr($k, -4), true];
    $now = $prev = $parts = $failed = [];
    foreach ($jobs as [$jobKey, $acct, $label, $named]) {
        try {
            $one = nk_stripe_one($jobKey, $r, $acct, $named);
        } catch (NkError $e) {
            $failed[] = ['name' => $label ?: 'Main key', 'error' => $e->getMessage()];
            continue;
        }
        array_push($now, ...$one['now']);
        array_push($prev, ...$one['prev']);
        $byCur = [];
        foreach ($one['now'] as $c) $byCur[$c[2]] = ($byCur[$c[2]] ?? 0) + $c[1];
        $parts[] = ['name' => $one['name'], 'totals' => $byCur ?: ['USD' => 0]];
    }
    if (!$parts) {
        $f = $failed[0];
        throw new NkError(count($jobs) > 1 ? $f['name'] . ': ' . $f['error'] : $f['error']);
    }
    // Stripe doesn't convert between currencies, so the big number is the main currency and the rest are listed.
    $totals = [];
    foreach ($now as $c) $totals[$c[2]] = ($totals[$c[2]] ?? 0) + $c[1];
    arsort($totals);
    $cur = array_key_first($totals) ?? 'USD';
    $inCur = fn ($rows) => array_values(array_filter($rows, fn ($c) => $c[2] === $cur));
    $sum = array_sum(array_column($inCur($now), 1));
    $prevSum = array_sum(array_column($inCur($prev), 1));
    $change = $prevSum > 0 ? round(($sum - $prevSum) / $prevSum * 100) : null;
    $out = [
        'value' => round($sum, 2), 'format' => 'money', 'currency' => $cur,
        'detail' => count($now) . ' orders' . ($change !== null ? ' · ' . ($change >= 0 ? '▲ ' : '▼ ') . abs($change) . '% vs last ' . $r['days'] . ' days' : ''),
        'series' => nk_daily(array_map(fn ($c) => [$c[0], $c[1]], $inCur($now)), $r['start'], $r['days']),
    ];
    $others = $totals;
    unset($others[$cur]);
    if ($others) $out['other_currencies'] = array_map(fn ($v) => round($v, 2), $others);
    if (count($jobs) > 1 || $failed) {
        $out['breakdown'] = array_map(fn ($p) => ['name' => $p['name'], 'totals' => array_map(fn ($v) => round($v, 2), $p['totals'])], $parts);
        $out['failed'] = $failed;
    }
    return $out;
}

function nk_flodesk(string $key, array $r): array
{
    $auth = ['Authorization: Basic ' . base64_encode($key . ':')];
    $points = [];
    $total = null;
    for ($page = 1; $page <= 40; $page++) {
        $res = nk_http('https://api.flodesk.com/v1/subscribers?' . http_build_query(['per_page' => 100, 'page' => $page]), $auth);
        $total ??= $res['meta']['total_items'] ?? null;
        $rows = $res['data'] ?? [];
        $older = false;
        foreach ($rows as $s) {
            $ts = strtotime((string) ($s['created_at'] ?? ''));
            if (!$ts) continue;
            if ($ts >= $r['start']->getTimestamp()) {
                if (($s['status'] ?? 'active') === 'active') $points[] = [$ts, 1];
            } else {
                $older = true;
            }
        }
        $pages = $res['meta']['total_pages'] ?? null;
        if (!$rows || ($pages !== null && $page >= $pages) || ($older && $page > 1)) break;
    }
    return [
        'value' => count($points), 'format' => 'plus',
        'detail' => $total !== null ? number_format((int) $total) . ' subscribers in all' : 'new active subscribers',
        'series' => nk_daily($points, $r['start'], $r['days']),
    ];
}

function nk_instagram(string $token, string $user, array $r): array
{
    $base = 'https://graph.facebook.com/v21.0/' . rawurlencode($user);
    $acct = nk_http($base . '?' . http_build_query(['fields' => 'followers_count', 'access_token' => $token]));
    $since = max($r['start']->getTimestamp(), time() - 29 * 86400); // follower_count only goes back 30 days
    $points = [];
    $ins = nk_http($base . '/insights?' . http_build_query(['metric' => 'follower_count', 'period' => 'day', 'since' => $since, 'until' => time(), 'access_token' => $token]));
    foreach ($ins['data'][0]['values'] ?? [] as $v) {
        $points[] = [strtotime($v['end_time']) - 86400, (float) $v['value']];
    }
    $reach = null;
    try {
        $rr = nk_http($base . '/insights?' . http_build_query(['metric' => 'reach', 'period' => 'day', 'metric_type' => 'total_value', 'since' => $since, 'until' => time(), 'access_token' => $token]));
        $reach = $rr['data'][0]['total_value']['value'] ?? array_sum(array_column($rr['data'][0]['values'] ?? [], 'value'));
    } catch (NkError) {
    }
    $gain = array_sum(array_column($points, 1));
    $detail = number_format((int) ($acct['followers_count'] ?? 0)) . ' followers';
    if ($reach) $detail = ($reach >= 1000 ? round($reach / 1000, 1) . 'k' : $reach) . ' reach · ' . $detail;
    return ['value' => (int) $gain, 'format' => 'plus', 'detail' => $detail, 'series' => nk_daily($points, $r['start'], $r['days'])];
}

// All three cards for a range: "7", "30" or "mtd". A card without a key says so instead of a number.
function nk_stats(PDO $db, string $range, bool $fresh = false): array
{
    $range = in_array($range, ['7', '30', 'mtd'], true) ? $range : '30';
    $cacheKey = 'stats_cache_' . $range;
    $cached = json_decode(nk_setting($db, $cacheKey, 'null') ?? 'null', true);
    if (!$fresh && $cached && ($cached['at'] ?? 0) > time() - 1800) {
        return $cached['cards'];
    }
    $r = nk_range($range);
    $cards = [];
    $jobs = [
        'stripe' => fn () => nk_stripe((string) nk_setting($db, 'stripe_key'), $r, (string) nk_setting($db, 'stripe_account', ''), (string) nk_setting($db, 'stripe_extra_keys', '')),
        'flodesk' => fn () => nk_flodesk((string) nk_setting($db, 'flodesk_key'), $r),
        'instagram' => fn () => nk_instagram((string) nk_setting($db, 'ig_token'), (string) nk_setting($db, 'ig_user_id'), $r),
    ];
    foreach ($jobs as $id => $job) {
        $need = array_diff(array_keys(NK_INTEGRATIONS[$id]['fields']), NK_OPTIONAL_FIELDS);
        $connected = !array_filter($need, fn ($k) => (string) nk_setting($db, $k, '') === '');
        if (!$connected) {
            $cards[$id] = ['connected' => false];
            continue;
        }
        try {
            $cards[$id] = ['connected' => true] + $job();
        } catch (Throwable $e) {
            $cards[$id] = ['connected' => true, 'error' => $e instanceof NkError ? $e->getMessage() : 'Something went wrong.'];
            if (!$e instanceof NkError) error_log('nook stats ' . $id . ': ' . $e);
        }
    }
    $cards['range'] = $range;
    $cards['updated_at'] = nk_now();
    nk_set_setting($db, $cacheKey, json_encode(['at' => time(), 'cards' => $cards]));
    return $cards;
}

function nk_weather(PDO $db): array
{
    $cached = json_decode(nk_setting($db, 'weather_cache2', 'null') ?? 'null', true);
    if ($cached && ($cached['at'] ?? 0) > time() - 1800) {
        return $cached['data'];
    }
    try {
        $res = nk_http('https://api.open-meteo.com/v1/forecast?' . http_build_query([
            'latitude' => NK_WEATHER['lat'], 'longitude' => NK_WEATHER['lon'], 'current' => 'temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,is_day',
            'daily' => 'temperature_2m_max,temperature_2m_min', 'temperature_unit' => 'fahrenheit', 'timezone' => NK_TZ, 'forecast_days' => 1,
        ]), [], 8);
        $temp = (int) round($res['current']['temperature_2m'] ?? 0);
        $code = (int) ($res['current']['weather_code'] ?? 0);
        $hum = (int) round($res['current']['relative_humidity_2m'] ?? 0);
        $kind = nk_weather_kind($code, $temp, $hum);
        $data = ['place' => NK_WEATHER['place'], 'temp' => $temp, 'sky' => nk_sky($code), 'kind' => $kind, 'label' => NK_WEATHER_KINDS[$kind],
            'feels' => (int) round($res['current']['apparent_temperature'] ?? $temp), 'humidity' => $hum, 'day' => (int) ($res['current']['is_day'] ?? 1) === 1,
            'high' => (int) round($res['daily']['temperature_2m_max'][0] ?? 0), 'low' => (int) round($res['daily']['temperature_2m_min'][0] ?? 0)];
    } catch (Throwable) {
        return $cached['data'] ?? ['place' => NK_WEATHER['place'], 'error' => "Weather isn't available right now."];
    }
    nk_set_setting($db, 'weather_cache2', json_encode(['at' => time(), 'data' => $data]));
    return $data;
}

// The picture and words for the weather right now (temperatures in °F).
const NK_WEATHER_KINDS = ['sunny' => 'Sunny', 'hot_sunny' => 'Hot and sunny', 'cold_sunny' => 'Cold and sunny', 'overcast' => 'Overcast',
    'cold_overcast' => 'Cold and overcast', 'humid' => 'Humid', 'raining' => 'Raining', 'storm' => 'Stormy', 'snow' => 'Snowing', 'cold' => 'Cold'];
function nk_weather_kind(int $code, int $temp, int $humidity): string
{
    if ($code >= 95) return 'storm';
    if (($code >= 71 && $code <= 77) || $code === 85 || $code === 86) return 'snow';
    if ($code >= 51 && $code <= 82) return 'raining';
    if ($code >= 3) return $temp < 50 ? 'cold_overcast' : 'overcast';
    if ($temp >= 90) return 'hot_sunny';
    if ($temp < 50) return 'cold_sunny';
    if ($humidity >= 75 && $temp >= 75) return 'humid';
    return 'sunny';
}

function nk_sky(int $code): string
{
    return match (true) {
        $code === 0 => 'Sunny', $code <= 2 => 'Partly cloudy', $code === 3 => 'Cloudy', $code <= 48 => 'Foggy',
        $code <= 57 => 'Drizzle', $code <= 67 => 'Rain', $code <= 77 => 'Snow', $code <= 82 => 'Showers', default => 'Storms',
    };
}

function nk_quote(PDO $db): array
{
    $today = nk_today();
    $cached = json_decode(nk_setting($db, 'quote_cache', 'null') ?? 'null', true);
    if ($cached && ($cached['day'] ?? '') === $today) {
        return $cached['data'];
    }
    $fallback = ['text' => 'Well done is better than well said.', 'author' => 'Benjamin Franklin', 'via' => ''];
    try {
        $res = nk_http('https://zenquotes.io/api/today', [], 8);
        $data = isset($res[0]['q']) ? ['text' => $res[0]['q'], 'author' => $res[0]['a'] ?? '', 'via' => 'ZenQuotes'] : $fallback;
    } catch (Throwable) {
        $data = $cached['data'] ?? $fallback;
    }
    nk_set_setting($db, 'quote_cache', json_encode(['day' => $today, 'data' => $data]));
    return $data;
}

// What Settings shows about each connection: connected or not, and a masked hint. Never the key.
function nk_integrations(PDO $db): array
{
    $out = [];
    foreach (NK_INTEGRATIONS as $id => $i) {
        $fields = [];
        foreach ($i['fields'] as $k => $label) {
            $v = (string) nk_setting($db, $k, '');
            $fields[] = ['key' => $k, 'label' => $label, 'set' => $v !== '', 'optional' => in_array($k, NK_OPTIONAL_FIELDS, true), 'plain' => in_array($k, NK_PLAIN_FIELDS, true), 'hint' => $v === '' ? '' : (in_array($k, NK_PLAIN_FIELDS, true) ? $v : implode(', ', array_map(fn ($x) => substr($x, 0, 4) . '…' . substr($x, -4), $k === 'stripe_extra_keys' ? nk_stripe_keys($v) : [$v])))];
        }
        $out[] = ['id' => $id, 'name' => $i['name'], 'fields' => $fields, 'connected' => !array_filter($fields, fn ($f) => !$f['set'] && !$f['optional'])];
    }
    return $out;
}

function nk_save_integration(PDO $db, array $b): array
{
    $id = (string) ($b['id'] ?? '');
    if (!isset(NK_INTEGRATIONS[$id])) {
        throw new NkError('Unknown connection.');
    }
    foreach (array_keys(NK_INTEGRATIONS[$id]['fields']) as $k) {
        if (!empty($b['disconnect'])) {
            nk_set_setting($db, $k, null);
        } elseif (isset($b[$k]) && trim((string) $b[$k]) !== '') {
            $v = trim((string) $b[$k]);
            if (in_array($k, NK_OPTIONAL_FIELDS, true) && $v === '-') {
                $v = null; // "-" clears an optional field
            } elseif ($k === 'stripe_extra_keys') {
                $keys = nk_stripe_keys($v);
                foreach ($keys as $x) {
                    if (!preg_match('/^(rk|sk)_(live|test)_[A-Za-z0-9]+$/', $x)) {
                        throw new NkError('Each extra key should start with rk_live_ (a restricted key made inside that account). An organization key (sk_org_…) goes in the first box.');
                    }
                }
                $v = implode(', ', $keys);
            } elseif ($k === 'stripe_account') {
                $ids = nk_stripe_accounts($v);
                foreach ($ids as $id) {
                    if (!preg_match(NK_STRIPE_ACCOUNT_RE, $id)) {
                        throw new NkError("“{$id}” isn't a Stripe account ID. Each one starts with acct_ (a connected account is written platform/connected, e.g. acct_1…/acct_2…).");
                    }
                }
                $v = implode(', ', $ids);
            }
            nk_set_setting($db, $k, $v);
        }
    }
    foreach (['7', '30', 'mtd'] as $r) {
        nk_set_setting($db, 'stats_cache_' . $r, null);
    }
    return nk_integrations($db);
}
