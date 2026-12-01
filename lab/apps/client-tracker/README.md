# Client Tracker

Weekly planner and billing, rebuilt from tools.emilydiazslp.com/client-tracker. Add clients with
an hourly rate, drag out a Monday–Friday week of 15-minute blocks (client time or your own
company), and billing totals update for the week, the month, and every month and year.

Your AI bot reads and changes the same data through an MCP server or an HTTP API.

App: `/apps/client-tracker/` · MCP: `/apps/client-tracker/mcp` · API: `/apps/client-tracker/api/…`
(fallback: `api.php?route=…`)

## What's new compared with the old tracker

- Lives in the lab, behind the lab password. No separate account.
- Click a block to change its client or times, or add a note. Notes are what the bot searches
  when you ask "what did I cover with the Smiths last month?"
- Edit a client's name, rate or notes. Removing a client keeps their past blocks, and they
  still count in billing history (the old tracker dropped them).
- The **import + backup** screen pulls everything from the old tracker in one step (sign in
  with your old email and password), downloads a backup, and restores one.

## Login and key

- The screens use the lab password (same as the deadline timers, Content Studio and `/admin/`).
- The bot sends a key as `Authorization: Bearer <key>` or an `X-Api-Key` header. Make it on the
  **AI connection** screen. It's shown once and stored hashed in the database, never in code.
  For AI apps that only take a URL, `/mcp?key=<key>` works too; treat that link like a password.
- The bot can read everything and add, change and delete clients and blocks. Only the screens
  can replace a whole week, import, export, or make keys.

## Connecting Nova (Claude)

Nova runs on Claude, so the tracker is a custom connector: Claude → Customize → Connectors →
+ Add → Add custom connector. Name "Client Tracker", URL `https://lab.emilydiazslp.com/apps/client-tracker/mcp`,
Authentication "No sign in", Request headers `x-api-key` = your key. Then turn it on in a chat
from + → Connectors. The AI connection screen has these steps with your URL and key filled in,
plus instructions to paste into Nova's project so Nova knows when to use it.

## MCP tools

`tracker_overview`, `list_clients`, `get_client`, `get_week`, `find_blocks`, `billing_report`,
`add_client`, `update_client`, `add_block`, `update_block`, `delete_block`, `copy_block_to_month`.

The server speaks MCP's Streamable HTTP transport, stateless, JSON replies (no event stream).
Setup snippets for Claude Code, Claude Desktop and other apps are on the AI connection screen.

## Rules

- Hours: Monday–Thursday 8 AM–5 PM, Friday 8 AM–3 PM (`CT_HOURS` in `lib/core.php`).
- Everything snaps to 15 minutes; blocks can't overlap.
- Billed amount = hours × the client's **current** rate, so changing a rate changes past totals
  too (same as the old tracker).
- "Today" uses your browser's time zone, saved the first time you open the screens.

## Look and frame

The screens use the lab's shared admin frame (handoffs/lab-apps-admin-design.md): the header,
sidebar, login screen, toast and command palette come from `lab/admin/shell.php`, `ui.css` and
`ui.js`. The sidebar's "Client tracker" section (`<nav id="tabs">`) lists Planner, AI connection and
Import + backup; `app.js` marks the current one. `app.css` only adds the planner, the client list
extras and the code boxes, using `ui.css` tokens. It doesn't load `/brand/styles.css`.

## Files

| File | What it does |
| --- | --- |
| `index.php` | Login and the page, in the shared frame from `lab/admin/shell.php` |
| `app.js`, `app.css` | The planner, AI connection and import + backup screens, drawn from the API |
| `api.php` | The HTTP API (routes listed at the top of the file) |
| `mcp.php` | The MCP server |
| `.htaccess` | Maps `/api/…` to `api.php` and `/mcp` to `mcp.php`, passes the Authorization header through |
| `lib/core.php` | Storage and rules (blocked from the web) |
| `data/` | `tracker.sqlite`, created on first visit. Blocked from the web, never committed, never touched by the FTP deploy |

## Local preview

```bash
php -S 127.0.0.1:8000 -t lab lab/apps/deadlines/lib/dev-router.php
```

Open http://127.0.0.1:8000/apps/client-tracker/. Delete `data/tracker.sqlite` to start over.
Back up `data/tracker.sqlite` from hPanel's File Manager now and then (or use **download backup**).
