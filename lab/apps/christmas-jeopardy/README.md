# Christmas Jeopardy

A family Christmas game for two teams, in two screens that pair up: a gameplay screen for the TV and a
player screen for a phone. Six categories across the top, six question types down the side
(Trivia 100, Taboo 200, Bad Description 300, Word Scramble 400, Charades 500, Pictionary 600).

Gameplay screen: `/apps/christmas-jeopardy/` · Player screen: `/apps/christmas-jeopardy/play/`

This is a personal game, so it keeps the look of its Canva deck (kraft paper, brushed white panels,
green and red lettering) instead of the Emily Diaz SLP brand. No login: the 4-letter room code is the way in.

## Running a game

1. Open the gameplay screen on the computer that feeds the TV. Press the corner button (or `F`) for full screen.
2. **Let's play** walks through the rules slides (Categories, How to play, Question types). Arrow keys,
   the space bar or the on-screen arrows move through them. **Skip the rules** goes straight to setup.
3. On the setup screen, name the teams and pair a phone: scan the QR code, or open the player screen
   and type the code. More than one phone can join the same game.
4. **Start the game.** Click a square, or let the player pick one on the phone.

A picked square grows to fill the screen before its question opens, and **Show answer** on a Word Scramble
moves the letters into order. Both are skipped on a device set to reduce motion.

On a question the host can start the timer, add or take off 10 seconds with the buttons beside it (or the `+`
and `-` keys; before a round starts, the change applies to both teams), mark "Elf help" (half points), swap in a different
question, show the answer and then give the points to either team or nobody. Three random Word Scramble
squares are secretly a daily double; that shows when the square opens. The game is saved on the
gameplay computer after every move, so a refresh offers **Resume game**.

**Questions per square.** "One" plays each square once with one of its options picked at random.
"All three" keeps a square open for up to three questions (the dots on a square count what is left).

**Taboo and Bad Description** are all plays, run as a round: each team gets one 40-second turn to get as
many as it can. **Got it!** and **Pass** (on the phone and on the big screen) both go straight to the next
one. Every one a team gets is worth the square's points, and the counts can be corrected before the points
are added. A round starts with its own category's list, then draws on the other categories' lists if it
runs out; an answer that has already come up in the game isn't dealt again unless the bank runs dry.

**Steals.** Trivia, Word Scramble and Pictionary can be stolen (`steal: true` in `questions.js`). When the first team
misses, press **Steal** (or `S`), or wait for the clock to run out and press the button that appears: the other team
gets 10 seconds (`stealSeconds`). A steal is worth the square's full points, even if the first team had used elf help.

**Pictionary.** The player drawing taps to see the answer and a whiteboard opens with it: six colors, an eraser, three
line sizes, undo and clear. It takes fingers or an Apple Pencil (while the pencil is in use, a resting hand is ignored).
The first line starts the clock. The drawing locks when time runs out, on a steal, or when the answer is shown.

**So Not Christmas** has no Taboo: its 200 square is Bad Description and its 300 square is a second trivia
square (`swap` in `questions.js`).

## What the phone shows

| Question type | Gameplay screen | Player screen |
| --- | --- | --- |
| Trivia | the question | the question, never the answer |
| Bad Description | the description, the count and the clock | the description, never the answer |
| Word Scramble | the jumbled letters and hint | the same, never the answer |
| Charades | "One player acts it out" | the thing to act out (tap to see it) |
| Pictionary | the drawing, as it is drawn | the thing to draw and a whiteboard (tap to open it) |
| Taboo | whose turn, the count and the clock | the word and the words you can't say |

## Changing the questions

Everything is in `questions.js`: categories, question types, point values, timer lengths, the rules
text and every question. The top of the file shows the shape of each kind of question. A type with an
empty list shows as an empty square on the board. This repo is public, so the answers are too.

## Files

| File | What it is |
| --- | --- |
| `index.html`, `host.js` | The gameplay screen. It owns the game: board, scores, timer. |
| `finale.js` | The ending: confetti for the winner, then Santa in a sombrero. His line is `santaSays` in `questions.js`. |
| `play/index.html`, `play/player.js` | The player screen. It follows the gameplay screen and sends taps back. |
| `draw.js` | The Pictionary whiteboard, used by both screens. Strokes travel through `api.php` in their own room file. |
| `questions.js` | The game's content (see above). |
| `game.css`, `pattern.svg` | The look, for both screens, and the paper background. |
| `sync.js`, `api.php` | Pairing. The gameplay screen saves the game to a small room file in `data/rooms/`; phones read it about once a second. Rooms are deleted two days after their last use. |
| `vendor/` | Fonts (Mountains of Christmas, Poppins; both SIL Open Font License) and the QR code maker (qrcode-generator, MIT). |
