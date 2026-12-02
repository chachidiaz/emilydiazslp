<?php
// Single-admin login for the dashboard. The password is set on first visit and stored hashed.

declare(strict_types=1);

require_once __DIR__ . '/core.php';

const DL_MAX_FAILED_LOGINS = 10;
const DL_LOCKOUT_SECONDS = 900;

function dl_session_start(): void
{
    if (session_status() === PHP_SESSION_ACTIVE) {
        return;
    }
    session_name('dl_admin');
    // Path "/" so one login covers the deadline timers app and the lab dashboard at /admin.
    session_set_cookie_params([
        'lifetime' => 0,
        'path' => '/',
        'secure' => dl_is_https(),
        'httponly' => true,
        'samesite' => 'Lax',
    ]);
    session_start();
}

function dl_is_admin(): bool
{
    // Only resume a session the browser already has; never start one for public visitors.
    if (session_status() !== PHP_SESSION_ACTIVE && empty($_COOKIE['dl_admin'])) {
        return false;
    }
    dl_session_start();
    return !empty($_SESSION['dl_admin']);
}

function dl_has_password(): bool
{
    return dl_setting('admin_hash') !== null;
}

// Forgot-password reset: create data/reset-password.txt in hPanel's File Manager and the
// next visit to /apps/deadlines/ asks for a new password. Only someone with hosting access can
// make that file, and it's deleted as soon as the new password is saved. No data is lost.
const DL_RESET_FILE = __DIR__ . '/../data/reset-password.txt';

function dl_reset_requested(): bool
{
    return is_file(DL_RESET_FILE);
}

// Removes the reset file. False if it couldn't be deleted, so the reset stays closed.
function dl_finish_reset(): bool
{
    return !is_file(DL_RESET_FILE) || (@unlink(DL_RESET_FILE) && !is_file(DL_RESET_FILE));
}

function dl_set_password(string $password): void
{
    dl_clear_reset_token();
    dl_set_setting('admin_hash', password_hash($password, PASSWORD_DEFAULT));
    dl_set_setting('failed_logins', '0');
    dl_set_setting('locked_until', '0');
}

function dl_login(string $password): bool|string
{
    $lockedUntil = (int) dl_setting('locked_until', '0');
    if ($lockedUntil > time()) {
        return 'Too many tries. Wait ' . (int) ceil(($lockedUntil - time()) / 60) . ' minutes and try again.';
    }
    if (password_verify($password, (string) dl_setting('admin_hash'))) {
        dl_set_setting('failed_logins', '0');
        session_regenerate_id(true);
        $_SESSION['dl_admin'] = true;
        return true;
    }
    $failed = (int) dl_setting('failed_logins', '0') + 1;
    dl_set_setting('failed_logins', (string) $failed);
    if ($failed >= DL_MAX_FAILED_LOGINS) {
        dl_set_setting('failed_logins', '0');
        dl_set_setting('locked_until', (string) (time() + DL_LOCKOUT_SECONDS));
    }
    usleep(400000);
    return false;
}

function dl_logout(): void
{
    $_SESSION = [];
    session_destroy();
}

function dl_csrf(): string
{
    if (empty($_SESSION['csrf'])) {
        $_SESSION['csrf'] = dl_random();
    }
    return $_SESSION['csrf'];
}

function dl_check_csrf(): void
{
    if (!hash_equals(dl_csrf(), (string) ($_POST['csrf'] ?? ''))) {
        http_response_code(400);
        exit('Your session expired. Go back, refresh the page and try again.');
    }
}

// ---------- forgot password by email ----------
// The recovery address comes from the Settings page, or else from lib/recovery-email.php, which
// the deploy workflow writes from the LAB_ADMIN_EMAIL GitHub secret (the repo is public, so the
// address is never committed). A reset link is good for 30 minutes and works once.

const DL_RESET_LINK_MINUTES = 30;
const DL_RESET_EMAIL_GAP_SECONDS = 120;

function dl_recovery_email(): ?string
{
    $saved = dl_normalize_email(dl_setting('recovery_email'));
    if ($saved) {
        return $saved;
    }
    $file = __DIR__ . '/recovery-email.php';
    return is_file($file) ? dl_normalize_email((string) (include $file)) : null;
}

// "c••••@example.com", so the page can say where the link went without showing the address.
function dl_mask_email(string $email): string
{
    [$user, $domain] = explode('@', $email, 2);
    return mb_substr($user, 0, 1) . str_repeat('•', max(3, mb_strlen($user) - 1)) . '@' . $domain;
}

function dl_site_url(): string
{
    $host = preg_replace('/[^a-z0-9.\-:]/i', '', (string) ($_SERVER['HTTP_HOST'] ?? 'lab.emilydiazslp.com'));
    return (dl_is_https() ? 'https://' : 'http://') . $host;
}

// Emails a reset link to the recovery address. Returns null on success, or a message to show.
function dl_send_reset_email(): ?string
{
    $to = dl_recovery_email();
    if (!$to) {
        return 'No recovery email is set up yet. Use the File Manager steps below this time, then add one in Settings.';
    }
    $last = (int) dl_setting('reset_email_sent_at', '0');
    if (time() - $last < DL_RESET_EMAIL_GAP_SECONDS) {
        return 'A link was just sent. Check your inbox and spam folder, or try again in two minutes.';
    }
    $token = dl_random(32);
    dl_set_setting('reset_token_hash', hash('sha256', $token));
    dl_set_setting('reset_token_expires', (string) (time() + DL_RESET_LINK_MINUTES * 60));
    dl_set_setting('reset_email_sent_at', (string) time());

    $link = dl_site_url() . '/apps/deadlines/?p=reset&token=' . rawurlencode($token);
    $body = "Someone asked to reset the password for the Emily Diaz SLP lab admin.\r\n\r\n"
        . "Choose a new password here (the link works once, for " . DL_RESET_LINK_MINUTES . " minutes):\r\n"
        . $link . "\r\n\r\n"
        . "If this wasn't you, ignore this email. Your password stays the same.\r\n";
    $domain = preg_replace('/^(www|lab)\./', '', (string) parse_url(dl_site_url(), PHP_URL_HOST)) ?: 'emilydiazslp.com';
    $from = 'no-reply@' . $domain;
    $headers = [
        'From' => 'Emily Diaz SLP Lab <' . $from . '>',
        'Content-Type' => 'text/plain; charset=UTF-8',
        'X-Auto-Response-Suppress' => 'All',
    ];
    if (!@mail($to, 'Reset your lab admin password', $body, $headers, '-f' . $from)) {
        dl_set_setting('reset_email_sent_at', '0');
        return 'The server couldn\'t send the email. Use the File Manager steps below instead.';
    }
    return null;
}

function dl_reset_token_valid(string $token): bool
{
    $hash = (string) dl_setting('reset_token_hash', '');
    return $token !== '' && $hash !== ''
        && (int) dl_setting('reset_token_expires', '0') > time()
        && hash_equals($hash, hash('sha256', $token));
}

function dl_clear_reset_token(): void
{
    dl_set_setting('reset_token_hash', '');
    dl_set_setting('reset_token_expires', '0');
}

// The backup reset: steps for making data/reset-password.txt in Hostinger's File Manager.
function dl_file_reset_steps(): string
{
    return '<ol><li>Log in to Hostinger and open hPanel → File Manager for lab.emilydiazslp.com.</li>'
        . '<li>Go to <code>apps/deadlines/data/</code> and create a new file named <code>reset-password.txt</code> (it can be empty).</li>'
        . '<li>Open <a href="/apps/deadlines/">/apps/deadlines/</a> and choose a new password. The file is deleted for you, and nothing else changes.</li></ol>';
}

// "Forgot your password?" under every login form: email link first, File Manager as the backup.
function forgot_password_help(): string
{
    return '<details class="forgot"><summary>Forgot your password?</summary>'
        . '<p><a href="/apps/deadlines/?p=forgot">Email me a reset link</a></p>'
        . '<p>No access to that email? Use Hostinger instead:</p>'
        . dl_file_reset_steps()
        . '</details>';
}
