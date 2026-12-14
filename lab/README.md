# lab.emilydiazslp.com

Home for Claude artifacts, docs, and landing pages, served at https://lab.emilydiazslp.com.
Kept separate from the main Astro site in `src/`; nothing here affects `emilydiazslp.com`.

## Where things live

```
lab/
├── index.html        ← subdomain home page (/)
├── admin/            ← password-protected dashboard of everything in the lab (/admin/)
│                       shell.php, ui.css and ui.js are the admin frame (header, sidebar, phone menu)
│                       shared with the apps; admin.css and admin.js are dashboard-only
├── brand/            ← brand design system: colors, fonts, logo, components (/brand/)
├── apps/             ← small PHP apps, e.g. apps/deadlines/ (countdown timers),
│                       apps/links/ (redirects and short links)
├── artifacts/        ← Claude artifacts (one folder per artifact)
├── docs/             ← docs and guides
└── landing-pages/    ← landing pages
```

Plain static files, no build step. A file at `lab/docs/intake-guide/index.html`
is served at `/docs/intake-guide/`.

## Brand

`brand/` holds the design system. Its `README.md` has the rules; link
`/brand/styles.css` from any page to get the colors, fonts and base styles.

## Adding something

1. Create a folder in the right section, e.g. `lab/landing-pages/fall-workshop/`.
2. Put the page in it as `index.html` (plus any images next to it).
3. Give it an ID and a publish date right after `<meta charset>`:
   `<meta name="lab-id" content="LP-004">` and `<meta name="lab-published" content="2026-11-02">` (`LP-` landing pages,
   `DOC-` docs, `ART-` artifacts; next unused number). The dashboard shows it, and it's how you point Claude at a page.
4. Add a link to it in `lab/index.html`. (The dashboard at `/admin/` finds new pages on its own.)
5. Add the Google Analytics tag (`G-JVTDYG6V1B`):
   `.github/scripts/add-ga-tag.sh lab/landing-pages/fall-workshop/index.html`.

## Redirects and short links

Add them at `/apps/links/` (lab login). A link can be a new short address (`/go/cohort`) or an
existing page's address, which it then replaces. They're stored on the server, not in this repo, and
written into a marked block at the top of `lab/.htaccess`. Details: `apps/links/README.md`.

## Publishing

Hosted on Hostinger. Every push to `main` that changes `lab/` runs
`.github/workflows/deploy-lab.yml`, which uploads this folder over FTP. It goes
live about a minute later. Progress shows under the repo's **Actions** tab.

The workflow needs four repository secrets (GitHub → Settings → Secrets and
variables → Actions → New repository secret):

| Secret | Value |
| --- | --- |
| `FTP_SERVER` | FTP host from Hostinger hPanel → Files → FTP Accounts |
| `FTP_USERNAME` | FTP username |
| `FTP_PASSWORD` | FTP password |
| `FTP_SERVER_DIR` | The subdomain's folder, ending in `/`, e.g. `/domains/emilydiazslp.com/public_html/lab/` |
