# Christmas Jeopardy

A family Christmas game for two teams, in two screens that pair up: a gameplay screen for the TV and a
player screen for a phone. Six categories across the top, six question types down the side
(Trivia 100, Taboo 200, Bad Description 300, Word Scramble 400, Charades 500, Reverse Charades 600).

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

On a question the host can start the timer, mark "Elf help" (half points), swap in a different
question, show the answer and then give the points to either team or nobody. A few squares are
secretly worth double or are an all play; that shows when the square opens. The game is saved on the
gameplay computer after every move, so a refresh offers **Resume game**.

**Questions per square.** "One" plays each square once with one of its options picked at random.
"All three" keeps a square open until every option has been played (the dots on a square count what is left).

**Taboo** is always an all play and runs as a round: each team gets a turn of up to 10 words against
the clock. The word and its forbidden words show only on the phone, which has **Got it!** and **Pass**
buttons (the host has the same buttons on the big screen). The team with more words wins the square.
The words are split evenly between the teams, so a square with 20 words gives each team 10.

## What the phone shows

| Question type | Gameplay screen | Player screen |
| --- | --- | --- |
| Trivia, Bad Description | the question | the question |
| Word Scramble | the jumbled letters and hint | the same |
| Charades | "One player acts it out" | the thing to act out (tap to see it) |
| Reverse Charades | "The whole team acts it out" | the thing to act out, for the team (tap to see it) |
| Taboo | whose turn, the count and the clock | the word and the words you can't say |

## Changing the questions

Everything is in `questions.js`: categories, question types, point values, timer lengths, the rules
text and every question. The top of the file shows the shape of each kind of question. A type with an
empty list shows as an empty square on the board. This repo is public, so the answers are too.

## Files

| File | What it is |
| --- | --- |
| `index.html`, `host.js` | The gameplay screen. It owns the game: board, scores, timer. |
| `play/index.html`, `play/player.js` | The player screen. It follows the gameplay screen and sends taps back. |
| `questions.js` | The game's content (see above). |
| `game.css`, `pattern.svg` | The look, for both screens, and the paper background. |
| `sync.js`, `api.php` | Pairing. The gameplay screen saves the game to a small room file in `data/rooms/`; phones read it about once a second. Rooms are deleted two days after their last use. |
| `vendor/` | Fonts (Mountains of Christmas, Poppins; both SIL Open Font License) and the QR code maker (qrcode-generator, MIT). |
