# Made positions

These are **not battles against the bot**. Each is a short scripted exchange in the simulator, in a made position
(chosen teams, a fixed script for both sides, a fixed seed), so that one condition arises: Perish Song and its
count, Encore, Wish, a trap, Baton Pass carrying a Substitute, and so on. They exist so the screen can be drawn
and proven on conditions a recorded battle may never show.

- They are in the contract's own form, like the recorded battles one folder up: `lines`, the visitor's `request`s,
  a `choice` marker where the visitor's choice was sent, and an `end`. The replay engine plays them.
- They hold **no thinking**: no chance, no advice from the seat, no breakdown. `describe.shows` says `never` for
  each, and the model's name is "a made position".
- The format is `gen3customgame`, not the random battle: the teams are not ones the generator would deal, levels
  are chosen so the exchange lasts, and filler turns use Splash. The protocol lines of each condition are the
  simulator's own.
- A position that does not end by itself ends with the visitor's forfeit.
- Custom Game is a debugging format; its debug display is switched off, so the other side's HP comes in percent
  and there are no `|debug|` lines, as in a real battle.
- `index.json` lists them. They are kept apart from `../index.json` on purpose: a page that plays recorded battles
  does not get these unless it asks for this index too.

`make.cjs` makes them again from the simulator (each file's `position` names its teams, script and seed).
`node check.mjs` plays every one through the replay engine and holds what comes out to the file.
