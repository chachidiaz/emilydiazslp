# Cohort questions

Questions sent in for the live cohort calls. Saved on Hostinger; no emails go out and nothing goes to a third party.

- **The page:** `/landing-pages/cohort-questions/` (LP-017). Name, email and question.
- **The questions:** `/apps/questions/` (same password as the lab dashboard). Newest first, with Open / Answered / All,
  a filter by call, **Mark answered**, delete, and a spreadsheet download.
- **A short address:** add one in the Links app, e.g. `/ask` → `https://lab.emilydiazslp.com/landing-pages/cohort-questions/`.
  Query strings carry over, so `/ask?call=jan-15` works too.

## From a reminder email

```
https://lab.emilydiazslp.com/landing-pages/cohort-questions/?call=jan-15&name={{ subscriber.first_name }}&email={{ subscriber.email }}
```

All three are optional. `call` tags each question with that call so you can filter by it (letters, numbers and dashes).
`name` and `email` fill in the form for them; a merge tag that didn't fill in (a test send) is ignored.
Someone can send as many questions as they like; each one is its own row.

## Files

| File | What it does |
| --- | --- |
| `submit.php` | Public endpoint the page posts to (honeypot against bots) |
| `index.php`, `app.css`, `app.js` | The admin screen, inside the shared admin frame (`/admin/shell.php`) |
| `lib/core.php` | Storage and checks. Blocked from the web |
| `data/` | `questions.sqlite`, created on the first question. Blocked from the web, never committed, not touched by the FTP deploy |
