# Nook

Tasks, docs and a morning briefing for Chachi and Emily, with Nook Bot connected over MCP.
Spaces (it starts with Marketing Hub, Client Hub, Business Operations and Apps & Website; add as many
as you like, each with its own icon and color). Four levels, as many of each as you like: spaces hold folders,
folders hold projects, projects hold lists. Projects can also sit straight in a space, and lists in a folder or a space.
Docs can live in a folder.

App: `/apps/nook/` · MCP: `/apps/nook/mcp` · API: `/apps/nook/api/…` (fallback: `api.php?route=…`)

## Screens

- **Home**: greeting and clock, a one-line New Braunfels weather pill, then revenue (Stripe), new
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
  into a client board" in a space's … menu). Each client is a card that moves through stages (default
  Lead, Onboarding, Client In Progress, Off Boarding): drag it, or use its … button. A client is a list
  underneath, so its page has its fields (default Package type, Payment option, Start date, End date,
  Notes) above its own tasks, and those tasks show in Everything. "All client tasks" lists every client's
  tasks grouped by client. "Stages & fields" sets each board's own stages and fields (text, number,
  date, dropdown, checkbox, long text); a dropdown can take a new option right from the client's page.
  Client Hub was turned into a client board, and a "Business clients" board was added (one-time setup).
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
  and lists. Click a folder or project icon to open or close it, its name to open its page. Hover a space,
  folder or project for + (new folder, project, list or doc) and … (rename, default view, move, delete).
  Deleting a folder or project moves what was in it up a level. The + beside "Spaces" adds a space. Your account, switch
  account and Settings & API are in the bottom row. The menu button only shows on phones.
- **Spaces, folders, projects and lists**: each has its own page as a list, gallery or Kanban. A space's
  gallery shows its folders, the projects and docs straight in it, and no lists; a folder's gallery shows
  its projects, lists and docs. Drag cards between columns, or use a card's "…" button to change status from
  the keyboard.
- **Task details**: opens in the right panel, or as a full page with the expand button. Title, then the
  list and the list's fields (status and priority among them), subtasks, activity and comments. New tasks start here as a draft.
- **Docs**: folders first (Team wiki plus one per space); open a folder to see its docs, open a doc
  to see only that doc. Search looks across every doc. Type `/` for blocks (heading, to-do, bulleted list,
  callout, divider, link a task), or Markdown shortcuts (`# `, `- `, `[] `, `> `, `---`). Saves as you type.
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

MCP tools: `nook_overview`, `list_spaces` (client boards show stages, fields and each client's stage and values), `list_fields`, `find_tasks`, `get_task`, `create_task`, `update_task`,
`complete_task`, `comment_on_task`, `add_subtask`, `check_subtask`, `delete_task`, `list_docs`,
`read_doc`, `create_doc`, `edit_doc`, `create_project`, `create_list` (`project` to put it in one; on a client board: a client, with `stage` and `fields`), `update_client`. `create_task` and `update_task` take
`custom: {"Field name": value}` (labels take a list); only the fields sent change. `list_spaces` shows
folders, projects and each list's fields.

## HTTP API

Send the key as `X-Api-Key: …` or `Authorization: Bearer …`. JSON in, JSON out; errors come back
as `{"error": "…"}`. Hosts that block PATCH, PUT or DELETE: send POST with `X-HTTP-Method-Override`.

```
GET    /api/overview                    today, open counts, overdue, due today, Nook Bot's tasks
GET    /api/spaces                      spaces with their lists
POST   /api/spaces                      {name, icon?, color?, kind?: "tasks" | "clients"}
PATCH  /api/spaces/:id                  {name?, icon?, color?, kind?, board?: {stages: [{id?, name}], fields: [{id?, name, type, options}]}} · DELETE /api/spaces/:id (only with no open lists)
GET    /api/folders?space=              · POST /api/folders {space, name}
PATCH  /api/folders/:id                 {name?, default_view?} · DELETE /api/folders/:id (what's in it moves up)
GET    /api/projects · POST /api/projects {space, name, folder?}
PATCH  /api/projects/:id                {name?, folder?, space?, default_view?} · DELETE /api/projects/:id (its lists move up)
POST   /api/lists                       {space, name, folder?, project?, fields?, default_view?, note?, stage?, record?}   (on a client board a list is a client;
                                        record is {field id or name: value})
PATCH  /api/lists/:id                   {name?, folder?, project_id?, fields?, default_view?, note?, doc_id?, archived?, hide_everything?, stage?, record?}
GET    /api/fields                      custom fields [{id, name, type, options}] and renamed built-in labels
GET    /api/tasks?status=&list=&space=&who=&priority=&due=&q=&tag=
POST   /api/tasks                       {title, list|list_id, status?, priority?, assignee?, due?, tags?, …}
GET    /api/tasks/:id                   one task with subtasks and activity
PATCH  /api/tasks/:id                   any task field; custom: {"field id or name": value} merges
DELETE /api/tasks/:id
POST   /api/tasks/:id/files?field=      multipart "file" (up to 20 MB) · GET /api/files/:id
PUT    /api/field-templates             [{id?, name, fields}] (screens only)
POST   /api/tasks/:id/subtasks          {title}
PATCH  /api/subtasks/:id                {title?, done?, delete?}
POST   /api/tasks/:id/comments          {text}
GET    /api/docs · POST /api/docs       {title, space?, folder_id?, text? | blocks?}
GET    /api/docs/:id · PATCH /api/docs/:id {title?, text? | blocks? | append_text?} · DELETE /api/docs/:id
GET    /api/views · POST /api/views     {id?, name?, filters?, pinned?, scope?, private?, delete?}
GET    /api/home?range=7|30|mtd         stats cards, weather, quote
GET    /api/notifications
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
- `api.php` HTTP API · `mcp.php` MCP server · `lib/core.php` data · `lib/stats.php` Stripe, Flodesk,
  Instagram, weather, quote
- `data/` SQLite database (not in git, not reachable from the web) · `uploads/` task cover pictures

The design follows the Nook hand-off (Radley and Bricolage Grotesque, maroon, coral, butter and sage),
not the general Emily Diaz SLP palette.
