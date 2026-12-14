<?php
// Public endpoint the question page posts to. Takes form fields, answers JSON. Sends no email.

declare(strict_types=1);

require_once __DIR__ . '/lib/core.php';

header('Content-Type: application/json; charset=utf-8');
header('X-Robots-Tag: noindex, nofollow');
header('Cache-Control: no-store');

function qs_reply(int $code, array $body): never
{
    http_response_code($code);
    echo json_encode($body);
    exit;
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    qs_reply(405, ['ok' => false, 'error' => 'Send your question with POST.']);
}

// Honeypot: a hidden field people never see. Bots fill it; pretend it worked.
if (trim((string) ($_POST['website'] ?? '')) !== '') {
    qs_reply(200, ['ok' => true]);
}

[$row, $error] = qs_clean($_POST);
if ($error) {
    qs_reply(422, ['ok' => false, 'error' => $error]);
}

try {
    qs_save($row);
} catch (Throwable $e) {
    error_log('question save failed: ' . $e->getMessage());
    qs_reply(500, ['ok' => false, 'error' => 'Something went wrong saving your question. Please try again.']);
}

qs_reply(200, ['ok' => true]);
