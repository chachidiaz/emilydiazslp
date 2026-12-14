# Links

Short links and redirects for lab.emilydiazslp.com, with click counts. Add, edit and delete them at
`/apps/links/` (same password as the lab dashboard). A change works as soon as you save it; no deploy.

- **New short link:** `/go/cohort` → `https://emilydiazslp.com/cohort-live`.
- **Retire a page:** use the page's own address, e.g. `/landing-pages/aac-cohort-call-1`. The link
  wins over the page (the row says "Replaces a page"). Delete the link and the page shows again.
- With or without a trailing slash both work. Query strings carry over (`?utm_source=email`).
- **Temporary** (302) is the default: you can point it somewhere else later. **Permanent** (301) is
  remembered by browsers, so use it only for moves that won't change.
- Addresses under `/admin/`, `/apps/` and `/brand/` can't be used.

## How it works

1. The list is `data/links.json` on the server: blocked from the web, never committed, never touched by
   the FTP deploy.
2. Every save rewrites the block between `# BEGIN Lab links` and `# END Lab links` at the top of
   `lab/.htaccess` (anything else in that file is kept). Each link becomes
   `RewriteRule ^path/?$ /apps/links/go.php?lk=<id> [L,QSA]`.
3. `go.php` counts the click (skipping bots and link previews) and redirects.
4. After each deploy, the workflow calls `sync.php`, which rewrites the block in case an upload replaced
   `lab/.htaccess`. On its very first run it also adds any starting links in `LK_SEED` (`lib/core.php`; empty now).
   If the screen ever says the rules are out of date, press **Fix it**.

## Files

| File | What it does |
| --- | --- |
| `index.php`, `app.js`, `app.css` | The screen, inside the shared admin frame (`/admin/shell.php`) |
| `go.php` | Public: counts the click and redirects |
| `sync.php` | Public and harmless: rewrites the `.htaccess` block from the saved list |
| `lib/core.php` | Storage, checks and the `.htaccess` writer (blocked from the web) |
| `data/` | `links.json`, created on first run |

## Local preview

```bash
php -S 127.0.0.1:8000 -t lab lab/apps/deadlines/lib/dev-router.php
```

The dev router stands in for `.htaccess`, so saved links redirect locally too. Delete
`data/links.json` (and `lab/.htaccess`) to start over.
