# Nook

Tasks, docs and a morning briefing for Chachi and Emily, with Nook Bot connected over MCP.
Spaces (it starts with Marketing Hub, Client Hub, Business Operations and Apps & Website; add as many
as you like, each with its own icon and color). Four levels, as many of each as you like: spaces hold folders,
folders hold projects, projects hold lists. Projects can also sit straight in a space, and lists in a folder or a space.
Docs can live in a folder or a project (a project's + or New button, or "Move to" in a doc's … menu).

App: `/apps/nook/` · MCP: `/apps/nook/mcp` · API: `/apps/nook/api/…` (fallback: `api.php?route=…`)

## Screens

- **Home widgets**: each person builds their own grid at the top of Home with **Add widget**. Widgets sit
  on four columns; drag the corner (or use the size list in the widget's menu, or the arrow keys on the
  corner) to make one cover 1 to 4 columns and 1 to 3 rows. The kinds: **event countdown** (name, date,
  optional time, days / days-hours-minutes / plus seconds, your own icon or a photo behind it),
  **Pomodoro timer** (focus and break minutes, a ring that runs down, the break starts by itself, keeps
  running across a refresh), **calendar** (paste a Google Calendar "secret address in iCal format"; day,
  week or month; read-only, the address stays on the server and is cached for 10 minutes), **quick note**
  (a sticky note in six colors, saved to the database as you type), **app or link** (big icon or your own
  picture, to a lab app or any site), **large date** (weekday, date, time) and **weather** (condition icon,
  temperature, high and low; shows `img/weather/<kind>.jpg` behind it, a watercolor painting per kind; kinds: sunny,
  hot_sunny, cold_sunny, overcast, cold_overcast, humid, raining, storm, snow, cold).
- **Profile photo and dark mode**: click your name at the bottom of the sidebar to upload or remove a
  profile photo (it replaces your initial everywhere) or switch person. The moon button next to it turns
  dark mode on and off; the choice is remembered in that browser. All colors for both themes are in
  `tokens.css`.
- **Home**: greeting and clock, then your widgets, then revenue (Stripe), new
  subscribers (Flodesk) and new followers (Instagram) as three short cards for 7 days, 30 days or
  month to date. Below that, one task list (yours, the other person's, or everyone's) grouped
  Overdue, Today and Next 7 days, with an "Add task" row under Today.
  The right panel lists what the rest of the team has coming up, the saved views pinned to Home and
  the daily quote.
- **Everything**: every task from every space, one line per task. Saved views as tabs; Filter, Group,
  the list, gallery and Kanban switch and Save view sit on the tab row. The avatars in the header
  filter to one person. "Add task" rows appear under the Today and Next 7 days groups (and under
  each group when grouping by status or assignee). The right panel only opens for a task.
  Filter has "Add filter" rules on any field (built-in or custom); Group and Sort work on any field
  too, and a saved view keeps its rules, grouping and sort. Lists hidden from Everything (list "…"
  menu) are left out here and in pinned view counts; "N lists hidden" in the header shows them again.
- **Client boards**: a space can be a client board (pick "Client board" when making a space, or "Turn
  into a client board" in a space's … menu). A client board holds **branches**, one per area of the business
  (Client Hub starts with "Private practice" and "Business clients"); add as many as you like with "New branch"
  (blank, or copying another branch's stages and fields). Each branch has its own stages (default Lead,
  Onboarding, Client In Progress, Off Boarding) and its own client fields, set in "Stages & fields".
  A branch's page has two tabs: Pipeline (client cards moving through its stages; drag them or use a card's …)
  and All tasks (every task of every client in that branch, grouped by client); it remembers the last tab.
  The client board's own page lists its branches with a count per stage, plus "All client tasks".
  A client is a list underneath, so its tasks show in Everything. Its page has Details (the branch's fields,
  any type a task field can be, plus "Add field"; each field's … menu renames it, edits options, changes the
  type, moves it or deletes it), a large Notes area, Files (upload any number, up to 20 MB each) and Docs (docs
  made for that client). "Move to another branch" in a client's … menu moves it (it lands in the first stage).
  A branch with open clients can't be deleted. One-time setup: the old "Business clients" space became a
  branch of Client Hub, and Client Hub's existing clients went into "Private practice".
- **Fields**: each list has its own set of fields (the list's `fields` layout), shown in the same order on
  every task in it. In a task, "Add field" picks a field from the library or makes a new one (text, paragraph,
  number, money, URL, email, dropdown, labels, person, date, file upload, location, checkbox); each field's
  … menu renames it, edits its options, changes its type, moves it, removes it from the list or deletes it
  everywhere. Built-in fields (status, priority, assignee, …) can be removed from a list too.
  The field library (Fields button, Settings & API) holds every custom field once, so "Package" on two lists
  is the same field and lines up in Everything. Templates save a list's fields and apply them to other lists
  (or a new list). Stored as settings `fields`, `field_names` and `field_templates`.
- **Views**: a list, project, folder, space or Everything has a view bar: Filter, Group, Sort, Columns
  (show or hide any field as a column), Subtasks (show every task's subtasks as rows; the caret on a row
  opens just that one) and Save view. A saved view keeps its filters, grouping, sort, columns and layout,
  and is either for "Me and Emily" or "Just me" (a lock icon). Each list, project, folder and space has a
  default view (list, gallery or Kanban) in its … menu.
- **Files**: file-upload fields store files in `data/files/` (up to 20 MB each), served only behind the lab
  login at `/api/files/:id`.
- **Favorites**: star a list (list header), a doc (doc header), a project or a folder ("…" menu). Each
  person has their own; they show above Spaces in the sidebar.
- **Sidebar**: search, Home, Everything, Docs, then Spaces, as a tree of folders, projects (layers icon)
  and lists (a client board shows its branches, then their clients). A space's color (a brand color, or any
  custom color from the space's settings) colors every icon in that space. Drag the sidebar's right edge to
  make it as wide as you like (200px at the narrowest); double-click the edge to reset it, or focus it and use the
  arrow keys. The width is remembered on that browser. Click a folder or project icon to open or close it, its name to open its page. Hover a space,
  folder or project for + (new folder, project, list or doc) and … (rename, default view, move, delete).
  Deleting a folder or project moves what was in it up a level. The + beside "Spaces" adds a space. Your account, switch
  account and Settings & API are in the bottom row. The menu button only shows on phones.
- **Spaces, folders, projects and lists**: each has its own page as a list, gallery or Kanban. A space's
  gallery shows its folders, the projects and docs straight in it, and no lists; a folder's gallery shows
  its projects, lists and docs. Drag cards between columns, or use a card's "…" button to change status from
  the keyboard.
- **Task details**: opens in the right panel, or as a full page with the expand button. Title, the
  description, the list's fields (a full-width card on the full page), subtasks, activity and comments.
  New tasks start here as a draft.
- **Description**: the same block editor as Docs. Type `/` for blocks: text, headings 1 to 3, bulleted,
  numbered and check lists, toggle lists and toggle headings, quote, pull quote, callout and banner (with
  colors), code, divider, image (upload, paste or drop), database (a live table of a list's tasks) and a
  task link. Select text for bold, italic, underline, strikethrough, inline code and links. Type `@` to
  mention Chachi, Emily or Nook Bot (it shows in the task's activity). Tab indents; the handle on the
  left of a block turns it into another kind, moves, duplicates or deletes it.
- **Statuses**: every list has its own, in order (default To do, In progress, Review, Done). Edit them
  from the list's "…" menu, any status menu, or the board: rename, recolor, reorder, add, delete. The
  last one closes a task; it can be renamed but stays (its id is always `done`). Tasks in a deleted
  status move to the first one. Views that mix lists match statuses by name.
- **Subtasks** are tasks with a parent: same list, same fields (status, assignee, due date, priority,
  custom fields, description). Set the quick ones on the row, or open the subtask for everything.
- **Docs**: folders first (Team wiki plus one per space); open a folder to see its docs, open a doc
  to see only that doc. Search looks across every doc. Type `/` for blocks (heading, to-do, bulleted list,
  callout, divider, link a task), or Markdown shortcuts (`# `, `- `, `[] `, `> `, `---`). Saves as you type.
- **Cards**: no drop shadows anywhere; cards, menus and dialogs have a 1px border and a light warm fill.
- **Settings & API**: who you are (Chachi or Emily), the Nook Bot key and connection steps, and keys
  for Stripe, Flodesk and Instagram.

## Signing in

Nook uses the lab login (the same password as the dashboard). After logging in you pick Chachi or
Emily; "switch account" in the sidebar swaps between them. Comments and changes are signed with
that name. Anything done with the API key shows up as **Nook Bot**.

## Connecting Nook Bot (Claude, Nova)

1. Settings & API → Make a key. Copy it; it's only shown once.
2. In Claude: Customize → Connectors → Add custom connector. URL `https://lab.emilydiazslp.com/apps/nook/mcp`,
   no sign in, request header `x-api-key: <your key>`.
3. Ask "What's on my plate in Nook today?"

MCP tools: `nook_overview`, `list_spaces` (client boards show each branch's stages and fields, and each client's branch, stage and values), `list_fields`, `find_tasks`, `get_task`, `create_task`, `update_task`,
`complete_task`, `comment_on_task`, `add_subtask`, `check_subtask`, `delete_task`, `list_docs`,
`read_doc`, `create_doc` (`project` puts it inside one), `edit_doc`, `create_project`, `create_list` (`project` to put it in one; on a client board: a client, with `branch`, `stage` and `fields`), `update_client` (`branch` moves it), `create_branch` (`copy_from` copies another branch's stages and fields). `create_task` and `update_task` take
`custom: {"Field name": value}` (labels take a list); only the fields sent change. `list_spaces` shows
folders, projects and each list's fields.

## HTTP API

Send the key as `X-Api-Key: …` or `Authorization: Bearer …`. JSON in, JSON out; errors come back
as `{"error": "…"}`. Hosts that block PATCH, PUT or DELETE: send POST with `X-HTTP-Method-Override`.

```
GET    /api/overview                    today, open counts, overdue, due today, Nook Bot's tasks
GET    /api/spaces                      spaces with their lists
POST   /api/spaces                      {name, icon?, color? (brand name or "#rrggbb"), kind?: "tasks" | "clients"}
PATCH  /api/spaces/:id                  {name?, icon?, color?, kind?} · DELETE /api/spaces/:id (only with no open lists)
GET    /api/folders?space=              · POST /api/folders {space, name, copy_from?, board?}   (on a client board a folder is a branch)
PATCH  /api/folders/:id                 {name?, default_view?, board?: {stages: [{id?, name}], fields: [{id?, name, type, options}]}}
                                        DELETE /api/folders/:id (what's in it moves up; a branch must have no open clients)
GET    /api/projects · POST /api/projects {space, name, folder?}
PATCH  /api/projects/:id                {name?, folder?, space?, default_view?} · DELETE /api/projects/:id (its lists move up)
POST   /api/lists                       {space, name, folder?, project?, fields?, default_view?, note?, branch?, stage?, record?}
                                        (on a client board a list is a client; record is {field id or name: value})
PATCH  /api/lists/:id                   {name?, folder?, project_id?, fields?, default_view?, note?, doc_id?, archived?, hide_everything?, branch?, stage?, record?}
POST   /api/lists/:id/files?field=      a client's file: multipart "file" (up to 20 MB); no field = the Files box
GET    /api/fields                      custom fields [{id, name, type, options}] and renamed built-in labels
GET    /api/tasks?status=&list=&space=&who=&priority=&due=&q=&tag=
POST   /api/tasks                       {title, list|list_id, status? (the list's status, by name or id), priority?, assignee?,
                                        due?, tags?, description? | desc_blocks?, parent_id? (makes a subtask), subtasks?, …}
GET    /api/tasks/:id                   one task with subtasks, desc_blocks and activity (also works for a subtask)
PATCH  /api/tasks/:id                   any task field; custom: {"field id or name": value} merges
DELETE /api/tasks/:id
POST   /api/tasks/:id/files?field=      multipart "file" (up to 20 MB) · GET /api/files/:id
PUT    /api/field-templates             [{id?, name, fields}] (screens only)
POST   /api/tasks/:id/subtasks          {title, status?, assignee?, due?, priority?, custom?, …} (any task field)
PATCH  /api/subtasks/:id                {title?, done?, delete?, or any task field}; both return the parent
PATCH  /api/lists/:id                   {statuses: [{id?, name, color}]} sets the list's statuses (keep id "done", last)
POST   /api/uploads                     multipart "file": a picture for an image block; returns {file: {id}}
POST   /api/tasks/:id/comments          {text}
GET    /api/docs · POST /api/docs       {title, space?, folder_id?, project_id? (inside a project), list_id? (a client's doc), text? | blocks?}
GET    /api/docs/:id · PATCH /api/docs/:id {title?, text? | blocks? | append_text?, space_id?, folder_id?, project_id?} · DELETE /api/docs/:id
GET    /api/views · POST /api/views     {id?, name?, filters?, pinned?, scope?, private?, delete?}
GET    /api/home?range=7|30|mtd         stats cards, weather, quote
GET    /api/notifications
GET    /api/dash · POST /api/dash       {type, title?, config?, w?, h?}  (home widgets; screens only, each person has their own)
PATCH  /api/dash/:id · DELETE /api/dash/:id · PUT /api/dash/order {ids} · GET /api/dash/:id/calendar?from=&to=
POST   /api/photo (multipart "file") · DELETE /api/photo   your profile photo
```

Docs as plain text use `# heading`, `- bullet`, `[ ] to-do` / `[x] done`, `> callout` and `---`.

## Home's numbers

- **Stripe**: a restricted key with read access to charges. Revenue is succeeded charges minus refunds.
  With an organization key (`sk_org_…`), list the account IDs to add up, separated by commas
  (`acct_1…, acct_2…`; a connected account under a platform is written `acct_platform/acct_connected`).
  Nook asks Stripe about each one (as the `Stripe-Context` header) and shows the total plus a line per
  account. Stripe doesn't convert currencies, so other currencies are listed beside the main total.
  Stripe has no documented way for an organization key to list its own accounts, so they're typed in.
  Type `-` in that box to clear it.
  An account controlled by a platform outside the organization can't be read with the organization key.
  If you can make a restricted key inside that account (Charges: Read), paste it into "Extra keys"; Nook
  reads that account with its own key and adds it to the total. Several extra keys are separated by commas.
- **Flodesk**: an API key (Flodesk → Integrations → API keys). Counts new subscribers.
- **Instagram**: a long-lived Instagram Graph API token and the Instagram business account ID.
- Weather (Open-Meteo) and the quote (ZenQuotes) need no key. Numbers are cached for 30 minutes;
  "Refresh now" on a card fetches them again.

Keys are stored on the server in `data/nook.sqlite` and never sent back to the browser.

## Files

- `index.php` page shell and lab login · `app.js`, `app.css`, `tokens.css` the screens
- `api.php` HTTP API · `mcp.php` MCP server · `lib/core.php` data · `lib/dash.php` home widgets, calendar
  feed, profile photos · `lib/stats.php` Stripe, Flodesk, Instagram, weather, quote
- `data/` SQLite database (not in git, not reachable from the web) · `uploads/` task cover pictures and profile photos

The design follows the Nook hand-off (Radley and Bricolage Grotesque, maroon, coral, butter and sage),
not the general Emily Diaz SLP palette.
