# Deslopify UI: AAC & GLP Mini Goal Bank (ART-010)

Page: `lab/artifacts/aac-glp-goal-bank/index.html` (all 3 tabs reviewed).

**9 of 21 patterns found: 6 fixed, 3 kept on purpose.** Body text now passes 4.5:1 everywhere.

## Found and fixed

| # | Pattern | Where | Change |
| --- | --- | --- | --- |
| 2 | Borders around every block | Personalize box, training panel, list card (plus every goal card and the tab control) | Removed the box around the name + filters, the box around the training panel and the box around the list. The list keeps only thin dividers between rows. Goal cards keep their border because they are selectable, and the added state needs it. |
| 3 | Colored script accent | 3 script lines: hero, my list, training | It's Emily's brand type style, so 2 stay (hero "for aac & glp", training "stop second-guessing"). Removed "ready when you are" from the list tab, where it added nothing. |
| 4 | All caps label above every heading | "FREE GOAL BANK · AAC & GLP", "YOUR LIST", "2-HOUR TRAINING", and the uppercase theme name on every list row | Removed the 3 eyebrows. "2 hours" is already in the training copy. Theme names on list rows are now normal case. |
| 7 | Numbers written as words | "Nine goals" (hero, meta description), "Spend two hours" | Now "9 goals" and "Spend 2 hours". |
| 11 | Overstuffed screen | 18 large buttons on the goal bank tab (2 per card, 9 of them filled plum), plus "01 / 02 / 03" number squares | "add to list" is now an outline button that fills plum once added; "copy goal" is a text link. The number squares are gone. |
| 16 | Light text | Muted `#8B7C84` (3.85:1) on theme descriptions, the name field hint, the empty list message and the footer; rose `#C45B8F` (3.9:1) on small "remove" links | Those now use body ink `#5A4A53` (8:1) or plum `#743E5A` (7.9:1). Small links are plum, underlined in blush. |

## Found and kept

| # | Pattern | Why it stays |
| --- | --- | --- |
| 5 | Badges | "30% off" marks a real sale and hides itself when it ends (Dec 17, 7pm CT). The count on the my list tab is real information. I only dropped the uppercase styling on the sale badge. |
| 8 | Long noun title | "Neurodiversity Affirming Mini Goal Bank" is the resource's name from the PDF. The skill says not to rewrite the pitch, so it's your call. A verb-led option: "Write goals that honor how every child communicates." |
| 15 | Same radius on everything | You asked for 6px corners on both cards and buttons, so this is a design decision, not an accident. There are no shadows. |

## Not found

1 colored stripes, 6 monospace, 9 emoji, 10 placeholders (the training mockup is real), 12 labeled metaphors, 13 text demos, 14 glass, 17 idle motion, 18 scroll reveals, 19 unverifiable proof, 20 purple gradients, 21 glow and grids.

## Files changed

- `lab/artifacts/aac-glp-goal-bank/index.html`

## What only you can provide

Nothing is missing. If you have a short real quote from an SLP or parent who used the goal bank or the training, with their name and permission, it would be the strongest addition to the training tab.

## Screenshots

`before.png` / `after.png` (goal bank tab), `before-list.png` / `after-list.png`, `before-training.png` / `after-training.png`, all 1440px wide, in this folder.
