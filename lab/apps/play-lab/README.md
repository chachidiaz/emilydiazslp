# Play lab

Flag football play designer and sideline play caller for a 6 v 6 team. Design plays, see them against
four defenses, keep a playbook, call plays during a game and grade each one into a game log.
Built to run on an iPad from the Home Screen, with or without service.

The Game plan tab holds the roster, game dates and a substitution chart for each game, offense and defense (four ten-minute
blocks, six positions) with each player's share of the game. Like plays, it is stored on the device and in
the server's `data/` folder (`settings/gameplan`), never in this repository.

App: `/apps/play-lab/` · Connect a device: `/apps/play-lab/connect.php` · Sync: `/apps/play-lab/api.php`

This is a personal coaching tool, so it keeps its own chalkboard look instead of the Emily Diaz SLP brand.
Only the "connect this device" screen uses the lab's login frame.

## How it stays working with no service

- **The app itself**: `sw.js` keeps a copy of every file the app needs on the device (the page, fonts,
  the PDF maker, the 3D library). After the first visit the app opens with no service at all.
- **Your data**: plays, sequences, the game log and your defense line-ups are saved on the device
  first (`sync.js`). Each change also goes on a waiting list.
- **Uploading**: the waiting list is sent to the server when service returns, when you come back to
  the app, and every few seconds while it is open. The pill in the header shows where things stand:
  "Saved to server", "No service · 3 to upload", or "Connect to your server".
- An iPad cannot upload while the app is closed. Open the app once you have service and it catches up.
- If two devices change the same play while apart, the change made last wins.

## Putting it on the iPad

1. Open `https://lab.emilydiazslp.com/apps/play-lab/` in Safari.
2. Share → **Add to Home Screen**. Open it from the Home Screen from now on (the Home Screen app keeps
   its own data, separate from Safari).
3. Tap **Connect to your server**, log in with the lab password and press **Connect this device**.
   That is once per device; the device gets its own key and never asks again.

`connect.php` lists the connected devices and can disconnect one (a lost iPad, say). A disconnected
device keeps its copy but can no longer upload or download.

## Files

| File | What it is |
| --- | --- |
| `index.html` | The whole app: design board, simulator, playbook, play caller, print sheets. |
| `sync.js` | Saves on the device first, then trades changes with `api.php`. |
| `sw.js` | Offline worker. `VERSION` must change whenever `index.html`, `sync.js` or a `vendor/` or `icons/` file changes, or devices keep the old copy. |
| `manifest.webmanifest`, `icons/` | Home Screen name and icon. |
| `vendor/` | jsPDF 2.5.1 and three.js r128 (MIT), Barlow and Big Shoulders Display (SIL Open Font License), served from here so nothing depends on another site. |
| `api.php`, `lib/core.php` | Sync endpoint and storage (`data/playlab.sqlite`, made on first use, never in the repo). |
| `connect.php` | Lab login, then gives the device its key. |

## Moving data in

Put a file at `data/import.json` shaped like
`{"docs":[{"k":"plays/abc","v":{…},"t":1700000000000}]}` (collections: `plays`, `sequences`, `calls`,
`settings`). The next sync from any device takes it in and renames the file.

## Local preview

`php -S 127.0.0.1:8000 -t lab lab/apps/deadlines/lib/dev-router.php`, then open
`http://127.0.0.1:8000/apps/play-lab/`.
