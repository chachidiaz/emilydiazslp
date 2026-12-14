<?php
// Cohort call questions: storage and checks. Questions are saved in data/questions.sqlite on the
// server (blocked from the web, never committed, never touched by the FTP deploy).

declare(strict_types=1);

const QS_NAME_MAX = 120;
const QS_QUESTION_MAX = 4000;
const QS_CALL_MAX = 80;

function qs_db(): PDO
{
    static $db = null;
    if ($db) {
        return $db;
    }
    $dir = dirname(__DIR__) . '/data';
    if (!is_dir($dir)) {
        mkdir($dir, 0755, true);
    }
    $db = new PDO('sqlite:' . $dir . '/questions.sqlite');
    $db->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
    $db->setAttribute(PDO::ATTR_DEFAULT_FETCH_MODE, PDO::FETCH_ASSOC);
    $db->exec('PRAGMA busy_timeout = 5000');
    $db->exec(<<<SQL
CREATE TABLE IF NOT EXISTS questions (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  question TEXT NOT NULL,
  call TEXT NOT NULL DEFAULT '',   -- from ?call= on the link, e.g. "jan-15"; '' when the link had none
  answered_at INTEGER,             -- set when marked answered on the admin screen
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS questions_created ON questions (created_at);
SQL);
    return $db;
}

function qs_text(mixed $v, int $max, bool $multiline = false): string
{
    $v = is_string($v) ? str_replace("\r\n", "\n", $v) : '';
    $v = $multiline ? trim($v) : trim(preg_replace('/\s+/u', ' ', $v));
    return mb_substr($v, 0, $max);
}

// A call tag from the link: lowercase letters, digits and dashes, e.g. "jan-15" or "call-3".
function qs_call(mixed $v): string
{
    $v = is_string($v) ? strtolower(trim($v)) : '';
    $v = trim(preg_replace('/[^a-z0-9]+/', '-', $v), '-');
    return substr($v, 0, QS_CALL_MAX);
}

// Cleans one submission. Returns [row, error message or null].
function qs_clean(array $input): array
{
    $row = [
        'name' => qs_text($input['name'] ?? null, QS_NAME_MAX),
        'email' => strtolower(qs_text($input['email'] ?? null, 254)),
        'question' => qs_text($input['question'] ?? null, QS_QUESTION_MAX, true),
        'call' => qs_call($input['call'] ?? null),
    ];
    if ($row['name'] === '') {
        return [$row, 'Add your name first.'];
    }
    if (!filter_var($row['email'], FILTER_VALIDATE_EMAIL)) {
        return [$row, 'That email doesn\'t look right. Check it and try again.'];
    }
    if ($row['question'] === '') {
        return [$row, 'Write your question first.'];
    }
    return [$row, null];
}

function qs_save(array $row): void
{
    qs_db()->prepare('INSERT INTO questions (name, email, question, call, created_at) VALUES (?, ?, ?, ?, ?)')
        ->execute([$row['name'], $row['email'], $row['question'], $row['call'], time()]);
}

// $status: 'open', 'answered' or 'all'. $call: a call tag, or null for every call.
function qs_list(string $status = 'all', ?string $call = null): array
{
    $where = [];
    $args = [];
    if ($status === 'open') {
        $where[] = 'answered_at IS NULL';
    } elseif ($status === 'answered') {
        $where[] = 'answered_at IS NOT NULL';
    }
    if ($call !== null) {
        $where[] = 'call = ?';
        $args[] = $call;
    }
    $st = qs_db()->prepare('SELECT * FROM questions' . ($where ? ' WHERE ' . implode(' AND ', $where) : '') . ' ORDER BY created_at DESC, id DESC');
    $st->execute($args);
    return $st->fetchAll();
}

// Every call tag in use, newest question first, with counts: [tag => count].
function qs_calls(): array
{
    $rows = qs_db()->query("SELECT call, COUNT(*) n, MAX(created_at) last FROM questions WHERE call <> '' GROUP BY call ORDER BY last DESC")->fetchAll();
    return array_column($rows, 'n', 'call');
}

// How many questions are open, answered and in all, for one call or (null) every call.
function qs_counts(?string $call = null): array
{
    $st = qs_db()->prepare('SELECT COUNT(*) total, SUM(answered_at IS NULL) open FROM questions' . ($call !== null ? ' WHERE call = ?' : ''));
    $st->execute($call !== null ? [$call] : []);
    $r = $st->fetch();
    return ['all' => (int) $r['total'], 'open' => (int) $r['open'], 'answered' => (int) $r['total'] - (int) $r['open']];
}

function qs_set_answered(int $id, bool $answered): void
{
    qs_db()->prepare('UPDATE questions SET answered_at = ? WHERE id = ?')->execute([$answered ? time() : null, $id]);
}

function qs_delete(int $id): void
{
    qs_db()->prepare('DELETE FROM questions WHERE id = ?')->execute([$id]);
}
