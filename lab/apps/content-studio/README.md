# Content Studio

Social media workflow shared by Chachi and the MausBot bots. Bots suggest ideas, file weekly
data reports and draft posts over an HTTP API; Chachi approves, revises, rejects and signs off
in the screens.

App: `/apps/content-studio/` · API: `/apps/content-studio/api/` (fallback: `api.php?route=…`)

## Design and shared files

The screens use the lab's shared admin frame, like the dashboard at `/admin/`:

- `/admin/shell.php`: `<head>`, header, sidebar (with a "Content studio" section), toast, login screen
- `/admin/ui.css`: colors, type, buttons, chips, pills, stat cards and cards
- `/admin/ui.js`: toast (`LabUI.showToast`), menus, the phone menu, the ⌘K palette

`app.css` only adds what the frame doesn't have (status and pillar dots, idea cards, calendar,
pipeline, drawer). It doesn't load `/brand/styles.css`. There's no dark mode.

## Login and key

- The screens use the lab password (same as the deadline timers and `/admin/`).
- Bots send a key in an `X-Api-Key` header and their name in `X-Agent`. Make the key on the
  **Agent playbook** screen. It's shown once and stored hashed in the database, never in code.
  Put it in a `CONTENT_STUDIO_KEY` environment variable on the MausBot computer.
- Bots can't set `approved`, `scheduled`, `rejected` or `needs_revision`, can only create
  `idea` posts, and can only mark `scheduled` posts `posted`.

## Webhook

Set on the Agent playbook screen. When Chachi moves a post to a chosen status (default: sent back
for revision), the app POSTs the post and her note as JSON to that https URL, signed with
`X-Studio-Signature: sha256=<HMAC-SHA256 of the body>` using the secret shown there. Bots' own
moves never trigger it. The last delivery's result shows on the screen. Code: `lib/webhook.php`.

## Files

| File | What it does |
| --- | --- |
| `index.php` | Login and the page frame (via `/admin/shell.php`); keeps the Google Analytics tag |
| `app.js`, `app.css` | The six screens and the post drawer, drawn from the API |
| `api.php` | The HTTP API (routes listed at the top of the file) |
| `.htaccess` | Maps `/api/…` to `api.php` |
| `lib/core.php` | Storage and status rules (blocked from the web) |
| `data/` | `studio.sqlite`, created on first visit. Blocked from the web, never committed, never touched by the FTP deploy |

## Local preview

```bash
php -S 127.0.0.1:8000 -t lab lab/apps/deadlines/lib/dev-router.php
```

Open http://127.0.0.1:8000/apps/content-studio/. Delete `data/studio.sqlite` to start over.
