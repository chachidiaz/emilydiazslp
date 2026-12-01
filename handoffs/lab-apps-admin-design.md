# Handoff: move the lab apps to the admin design

**Goal:** make every app in `lab/apps/` look and feel like the lab dashboard at `lab/admin/`
(published Dec 1, 2026). The dashboard copies the Campus admin: warm paper background, a light
sidebar, serif page titles, white cards with hairline borders, uppercase tracked labels, pill filters,
and plum buttons. Once every app shares that frame, moving between the dashboard and an app should
feel like staying in one product.

**How to use this file:** do Phase 1 first, in its own session. Then do one app per session
(Phase 2), pasting that app's prompt from the end of this file. Publish after each one so you can
check it live.

The reference implementation is `lab/admin/index.php`, `admin.css` and `admin.js`. When this file
and the code disagree, the code wins.

---

## 1. Design spec

### Colors

| Token | Value | Used for |
| --- | --- | --- |
| `--paper` | `#f9f7f4` | Page, header and sidebar background |
| `--surface` | `#ffffff` | Cards, tables, inputs, secondary buttons |
| `--tint` | `#f2eee9` | Active sidebar item, ghost-button hover, neutral pills |
| `--hover` | `#faf8f5` | Table row and nav hover |
| `--line` | `#ece6df` | Card borders, table row dividers, header and sidebar dividers |
| `--line-strong` | `#e0d9d1` | Input, chip and secondary-button borders |
| `--ink` | `#1f1b1d` | Headings, body text, the active filter chip |
| `--ink-2` | `#6b6468` | Secondary text, nav items, eyebrows |
| `--ink-3` | `#9c9599` | Placeholders, counts inside chips |
| `--accent` | `#743e5a` (brand plum) | Primary buttons, links, focus ring |
| `--accent-hover` | `#4a2739` | Primary button hover |
| `--pink` | `#f6d9e7` (brand blush-100) | "Admin" pill, avatar, status pills, icon medallions, bulk bar |
| `--berry` | `#c45b8f` (brand rose) | Alert pills (outline), notification dot |

No gradients. Shadows only on things that float (menus, modals, toasts, a lifted app card on hover).
Cards use a 1px `--line` border instead of a shadow.

### Type

- **Titles:** Newsreader 400 (Google Fonts, `opsz` axis). Page title 44/52px, section title 30/36px,
  card title 22/28px, big numbers in stat cards 52/56px.
- **Everything else:** Inter 400/500/600. Body 15/22px. Nav items 17px. Table cells 17px for the main
  text and 13px for the secondary line.
- **Eyebrows and labels** (stat labels, table headers, sidebar section labels): 12–14px, weight 500,
  uppercase, `letter-spacing: .1em–.12em`.
- Button and nav labels use sentence case ("New folder", "Log out"), as Campus does, not the
  marketing site's lowercase labels.

Font link (already in `lab/admin/index.php`):

```html
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&amp;family=Newsreader:opsz,wght@6..72,400;6..72,500&amp;display=swap">
```

### Shape and spacing

- Radii: controls and buttons 10px, cards 16px, modals 20px, chips and pills fully rounded.
  Status pills are 10px-rounded rectangles, not full pills.
- Header 88px tall (68px on phones). Sidebar 296px (240px under 1280px; hidden at 760px and below).
- Content padding: 48px top, 60px left, 48px right. Gaps between page blocks: 36px.
- Card inner padding: 26–30px horizontally.
- Tables: 58px header row, 88px body rows, `--line` dividers, no zebra striping.

### Motion

180ms `cubic-bezier(.22,.61,.36,1)` for color, border and background. Buttons press to
`scale(.98)`. App cards lift 3px on hover. Respect `prefers-reduced-motion` (already in `admin.css`).

---

## 2. The page frame

Every screen in every app uses the same frame:

```
┌──────────────────────────────────────────────────────────────────────┐
│ [Emily Diaz logo] (Admin)        [search ⌘K] 🔔  View lab site  (ED) │  header, sticky
├──────────────┬───────────────────────────────────────────────────────┤
│ MANAGE       │  Page title (serif)                   [Primary action] │
│  Dashboard   │  One-line description                                  │
│  Landing pgs │                                                        │
│  Docs        │  [stat] [stat] [stat]          ← optional              │
│  Artifacts   │                                                        │
│  Apps     ●  │  [search…] (All) (Filter) (Filter)       [Dropdown ▾]  │
│              │  ┌──────────────────────────────────────────────────┐  │
│ DEADLINE     │  │ COLUMN   COLUMN   COLUMN   STATUS                │  │
│ TIMERS       │  │ row …                                            │  │
│  Campaigns ● │  └──────────────────────────────────────────────────┘  │
│  Demo funnel │  Showing 1–7 of 40                   [Previous] [Next] │
│  Settings    │                                                        │
│ ──────────── │                                                        │
│  Log out     │                                                        │
└──────────────┴───────────────────────────────────────────────────────┘
```

- **Sidebar, top section ("MANAGE"):** the same five links as the dashboard. "Apps" is highlighted
  while you're inside any app, so you always know how to get back.
- **Sidebar, app section:** a second label with the app's name (e.g. "DEADLINE TIMERS") listing that
  app's own screens. This replaces each app's current top nav, tabs or rail.
- **Header:** identical on every screen. The search opens the dashboard's "Jump to" palette when
  that's available; in an app it can link to `/admin/` until Phase 1's shared palette exists.
- **Bottom of the sidebar:** Log out.

---

## 3. Components

All of these exist in `lab/admin/admin.css`. Use the class names as they are.

| Component | Classes | Notes |
| --- | --- | --- |
| Page title block | `.page-head` > `div` > `h1.h-page` + `p.muted`, then an optional `.btn.btn-primary` | One primary button per screen, top right |
| Stat cards | `.stats` > `a.card.stat` > `.eyebrow` + `.stat-num` | 3–4 per row; link each to the screen it counts |
| Section title | `h2.h-section` inside `.block` (`.block-head` for title + link) | |
| Card | `.card` | White, 1px border, 16px radius |
| Card list with header | `.card.recent` > `.recent-head` + `ul.recent-list` + `a.recent-all` | The dashboard's "Recently added" cards |
| Gallery tile | `ul.app-grid` > `li` > `a.card.app-card` > `.app-art` + `.app-body` | Icon medallion over a tinted band, serif name, blurb, "Open →" |
| Filter chips | `.chips` > `button.chip[aria-pressed]` with `span.n` count | Active chip is solid ink (black) |
| Dropdown filter | `label.chip.chip-select` > `select` + `.chip-caret` | Sits at the right end of the filter row |
| Search field | `label.input` > `input[type=search]` | 44px, no icon inside list filters |
| Table | `section.dt-wrap[data-table]` > `.card.dt.tbl-wrap` > `table.tbl` | Header row uppercase; `.col-check`, `.col-actions` columns |
| Pagination | `.dt-foot` > `[data-showing]` + `.pager` with "Previous" / "Next" `.btn-secondary` | |
| Status pills | `.pill.pill-live` (pink), `.pill.pill-hidden` (neutral), `.pill.pill-alert` (rose outline) | Map each app's statuses onto these three. Content Studio's eight colored statuses: see its notes |
| Buttons | `.btn` + `.btn-primary` / `.btn-secondary` / `.btn-ghost` / `.btn-danger`; sizes `.btn-sm`, `.icon-btn` | |
| Form field | `label.field` > `.field-label` + `.input` > `input` / `select`; `.textarea` | |
| Menus | `.menu[role=menu]` > `[role=menuitem]` | Positioned by `admin.js` |
| Dialogs | `dialog.modal` > `.modal-body` > `h2.h-card` … `.modal-actions` | |
| Toast | `.toast` | Bottom-left, ink background |
| Empty state | `.card.empty-card` > `p.muted` (+ optional link) | Explain what will show up and how to add it |
| Attention list | `.card.attn` > `.attn-head` + `.attn-row`s | For "needs you" items in an app |
| Login | `.login-body` > `.card.login-card` > `.login-brand` (logo + Admin pill), `h1.h-page`, field, button, forgot-password help | One login screen for the whole lab |

Icons are inline Lucide outline SVGs from the `icon()` helper in `lab/admin/index.php`
(20px in the nav, 16px in buttons, 28px in gallery tiles).

---

## 4. Phase 1: share the frame (do this first)

Right now the frame lives only inside `lab/admin/`. Before touching any app, pull it out so every
app includes the same files and fixes happen in one place.

1. **`lab/admin/ui.css`:** move everything from `admin.css` except dashboard-only rules
   (the stats, recent and app grids can stay shared; they're useful in apps too).
   `admin.css` becomes a thin file that imports or follows `ui.css`.
2. **`lab/admin/shell.php`:** PHP helpers that print the shared parts:
   - `lab_head(string $title, array $extraCss = [])`: doctype, meta tags (`robots noindex`),
     fonts, `/admin/ui.css`, plus the app's own stylesheet.
   - `lab_shell_open(string $activeTop, ?array $app = null)`: header + sidebar + opening `<main>`.
     `$app` is `['name' => 'Deadline timers', 'items' => [[label, href, icon, active], …]]`.
   - `lab_shell_close()`: closes `<main>`, the toast and the shared script.
   - `lab_login_screen(string $appName)`: the login card. It posts to the app's own URL, which
     already handles `action=login` using `apps/deadlines/lib/auth.php`.
   - Move `icon()` here so apps can use the same icons.
3. **`lab/admin/ui.js`:** the generic behavior from `admin.js` (menus, dialogs, toast, the account
   menu, ⌘K/`/` shortcuts, copy buttons). The dashboard-only parts (table filters, bulk actions,
   row menu) stay in `admin.js`.
4. **Phone navigation:** at 760px and below the sidebar is hidden and there's currently no way to
   reach it. Add a menu button in the header that opens the sidebar as a left drawer
   (`<dialog>` or an `aria-expanded` toggle). This fixes the dashboard on phones too.
5. **The `/brand/styles.css` clash:** the apps load the marketing brand stylesheet, which sets
   Poppins, the cream background and heading colors on bare elements. When an app moves to the new
   frame, stop loading `/brand/styles.css` on its admin screens and replace any brand tokens it
   uses (`--plum-700`, `--space-5`, `--radius-lg`, …) with `ui.css` tokens. Do a search for
   `var(--` in the app's CSS to find them.
6. Rebuild `lab/admin/index.php` on top of the shared files and check that nothing about the
   dashboard changed.

Don't publish Phase 1 until the dashboard looks identical before and after.

---

## 5. Phase 2: app by app

Suggested order: Surveys (smallest) → Deadline timers → Client tracker → Content studio.
The Carousel designer is a separate case (see below).

### Surveys: `lab/apps/surveys/` (1 screen)

- **Today:** `index.php` shows results for one survey, with inline `<style>`, a "← lab dashboard"
  link and the brand stylesheet.
- **Sidebar section "SURVEYS":** one item per survey (each survey's results), so you can switch
  between them.
- **Page head:** survey title as `h1.h-page`, "N responses · open the survey" as the description,
  and "Download spreadsheet" as the primary button.
- **Stats row:** Responses, Questions, Last response (date).
- **Results:** one `.card` per question. Card title in `h2.h-card`, the bar chart kept, bars in
  `--accent` (top pick) and `--pink`/`--berry` (others), track in `--tint`. Written answers as a
  divided list like `.recent-list`.
- **Don't touch:** `submit.php` and the public survey pages in `lab/landing-pages/`.

### Deadline timers: `lab/apps/deadlines/` (APP-001)

- **Today:** `index.php` (≈1,000 lines) renders campaigns, campaign detail, timer, person and settings
  screens with `admin.css` and a top nav.
- **Sidebar section "DEADLINE TIMERS":** Campaigns (`?`), Demo funnel (`demo/`), Settings
  (`?p=settings`). Campaign, timer and person screens highlight Campaigns.
- **Campaigns list:** use the `.app-grid` tile style for campaign cards, or a `.dt-wrap` table
  (Name, Mode, Deadline, Visitors, Status) with chips All / Live / Ended / Archived. A table is
  better past ~8 campaigns.
- **Campaign detail:** stats row (Visitors, Views this week, Timers, Deadline), then cards for
  timers and recent people. "New timer" is the primary button.
- **Forms (campaign, timer, settings):** `.field` + `.input`, 2-column `.pair` on desktop. Radio
  cards: white with a `--line-strong` border, selected = `--accent` border + `--pink` background.
- **Keep:** the `.db-warning` banner (restyle as a full-width rose bar under the header) and the
  `[data-copy]` and `form[data-confirm]` behavior.
- **Don't touch:** `timer.js` (it runs on public landing pages), `api.php`, and `demo/` (APP-002,
  the public demo funnel). The login and password-reset flow in `lib/auth.php` stays as is; only
  its screens get restyled.

### Client tracker: `lab/apps/client-tracker/`

- **Today:** `index.php` prints a top bar with tabs (`#planner`, `#ai`, `#backup`); `app.js`
  renders everything into `<main id="main">` and marks the active tab via `#tabs a`.
- **Sidebar section "CLIENT TRACKER":** Planner, AI connection, Import + backup. Give that `<nav>`
  `id="tabs"` and keep the hash links, so `app.js` line ~145 keeps setting `aria-current` with no
  JS change.
- **Planner:** it needs width. On this screen hide the stats row and let the week grid use the full
  content width; keep the 15-minute block colors (client vs. your company), but move the grid
  lines to `--line` and the day headers to the uppercase label style.
- **Billing totals:** stat cards (This week, This month, This year) above the planner.
- **Keep:** the Google Analytics tag that's already in `index.php`, `api.php` and `mcp.php`
  unchanged.

### Content studio: `lab/apps/content-studio/`

- **Today:** its own left rail (`.rail`), screens rendered by `app.js` into `#main`, a right-hand
  drawer for the post you're editing, and a dark-mode toggle.
- **Sidebar section "CONTENT STUDIO":** Today (with the `#nav-badge` count as a `.nav-count`),
  Weekly ideas, Calendar, Pipeline, Data reports, Agent playbook. Keep `id="nav"` on that `<nav>`
  and `id="nav-badge"` on the badge, so `app.js` keeps working.
- **Connection status** (`#conn`): a small line at the bottom of the sidebar above Log out.
- **Statuses:** it has eight colored statuses and four pillar colors. Keep them as small colored
  dots inside neutral `.pill-hidden` pills (dot + label), rather than eight background colors.
  "Needs review" can use `.pill-alert`.
- **Drawer:** restyle as a right-side panel: white, `--line` left border, `--shadow-pop`, 20px
  radius on the left corners.
- **Dark mode:** the new frame has no dark mode. Either drop the toggle (simplest) or add dark
  values for the `ui.css` tokens to the shared file so the whole lab gets one. Decide before
  starting.
- **Keep:** `api.php`, `webhook.php` and the GA tag unchanged.

### Carousel designer: `lab/apps/carousel-maker/`

This one is different: it's a static page for **The Six Figure SLP** brand (its own logo, DM Sans,
Made Tommy font), it has no login, and its slides must stay in that brand. Options:

1. **Leave it as is** (recommended): it's a different brand's tool and the dashboard already links
   to it from the Apps gallery.
2. **Wrap only the editor chrome** (header, step tabs, buttons) in the admin frame, and leave the
   slide canvas and its fonts untouched. This means adding the login, since the frame implies it.

---

## 6. Done means

For each app, before saying it's finished:

- [ ] Every admin screen uses the shared header and sidebar; "Apps" plus the app's own item are
      highlighted.
- [ ] Page titles are Newsreader; everything else is Inter. No Poppins, no `/brand/styles.css` on
      admin screens.
- [ ] No gradients, no colored left borders, no pill-shaped primary buttons (10px radius).
- [ ] Logged-out visitors get the shared login screen and can't see data.
- [ ] Every existing action still works: run through each form and button once.
- [ ] Public parts are unchanged (timer.js on landing pages, survey pages, the demo funnel).
- [ ] Screenshots checked at 1440px and 390px wide; the phone layout has a working menu.
- [ ] `php -l` passes for every changed PHP file and `node --check` for every changed JS file.
- [ ] The app's README mentions the new shared files it depends on.

Testing locally: copy `lab/` to a scratch folder, run `php -S 127.0.0.1:8765 -t <copy>`, set a
password once with
`php -r 'require "apps/deadlines/lib/auth.php"; dl_set_password("testpass123");'` from inside the
copy, and screenshot with Playwright. Don't create test data inside the repo's `lab/` folder.

---

## 7. Prompts to paste

Start a new Claude Code session on this repo for each step and paste one of these.

**Phase 1**

> Read `handoffs/lab-apps-admin-design.md` and do Phase 1: pull the lab dashboard's frame into
> shared files (`lab/admin/ui.css`, `shell.php`, `ui.js`), add the phone menu, and rebuild the
> dashboard on top of them without changing how it looks. Screenshot before and after at 1440px
> and 390px. Don't publish until I've seen the screenshots.

**Surveys**

> Read `handoffs/lab-apps-admin-design.md` and move the Surveys app to the admin design
> (section "Surveys"), using the shared frame from Phase 1. Show me screenshots before publishing.

**Deadline timers**

> Read `handoffs/lab-apps-admin-design.md` and move the Deadline timers app (APP-001) to the admin
> design (section "Deadline timers"), using the shared frame. Don't change `timer.js`, `api.php` or
> the demo funnel. Show me screenshots of every screen before publishing.

**Client tracker**

> Read `handoffs/lab-apps-admin-design.md` and move the Client tracker to the admin design
> (section "Client tracker"), using the shared frame. Keep the planner full width. Show me
> screenshots before publishing.

**Content studio**

> Read `handoffs/lab-apps-admin-design.md` and move Content Studio to the admin design (section
> "Content studio"), using the shared frame. For dark mode: [drop it / add it to the whole lab].
> Show me screenshots before publishing.
