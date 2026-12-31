# Notes for Claude

## Brand

Everything made for Emily Diaz SLP (documents, landing pages, apps, tools, artifacts)
uses the brand design system in `lab/brand/`. Load the `emily-diaz-slp-design` skill
(`.claude/skills/emily-diaz-slp-design/SKILL.md`) and read `lab/brand/README.md` before
designing or writing copy.

## lab.emilydiazslp.com

`lab/` holds Claude artifacts, docs, and landing pages for lab.emilydiazslp.com (see `lab/README.md`).

- Work on drafts in your session branch.
- When the user says to **publish**, commit the change, merge it into `main`, and push `main`.
  `.github/workflows/deploy-lab.yml` then uploads `lab/` to Hostinger over FTP.
- Add a link to every new page in `lab/index.html`.
- Give every new page in `lab/landing-pages/`, `lab/docs/` and `lab/artifacts/` an ID right after
  `<meta charset>`: `<meta name="lab-id" content="LP-004">`, followed by the date it goes live,
  `<meta name="lab-published" content="2026-11-02">` (the dashboard's Published column). Prefixes: `LP-` landing pages, `DOC-` docs,
  `ART-` artifacts. Use the next unused number (`grep -rho --include='*.htm*' 'lab-id" content="[A-Z]*-[0-9]*' lab`).
  When the user names an ID (e.g. "edit LP-002"), find the page with that grep. Fixed IDs: APP-001 deadline
  timers app (`lab/apps/deadlines/`), APP-002 its demo funnel, BR-001 design system, BR-002 website UI kit,
  BR-003 service page template (all under `lab/brand/`), plus the lab dashboard at `lab/admin/`.
- Give every new page in `lab/` the Google Analytics tag (`G-JVTDYG6V1B`): run
  `.github/scripts/add-ga-tag.sh <page.html>`, which puts it just before `</head>`. Older pages only
  have it where the user asked (LP-001, LP-006, LP-007, LP-008); don't add it to the rest unless asked.
- Redirects and short links are managed in the Links app (`lab/apps/links/`, at `/apps/links/`), stored on the
  server. Don't hand-write redirect rules in `lab/.htaccess`; the app owns the `# BEGIN Lab links` block there.
- The play lab (`lab/apps/play-lab/`, flag football play designer and sideline play caller) is a personal coaching
  tool: it keeps its own chalkboard look, not the brand. It runs offline from the iPad Home Screen; `index.html` is the
  whole app, and the deploy workflow stamps `sw.js` so devices pick up changes. Details: `lab/apps/play-lab/README.md`.
- Christmas Jeopardy (`lab/apps/christmas-jeopardy/`) is a personal family game: it keeps the look of its Canva deck
  (kraft paper, brushed white panels, green and red lettering), not the brand. The gameplay screen (`index.html`) and the
  phone player screen (`play/`) pair through `api.php` with a 4-letter code. Questions live in `questions.js`.
  Details: `lab/apps/christmas-jeopardy/README.md`.
- This repo is public: anything committed is visible on GitHub even before it is published.
