# A long recorded battle

`limit-tie.json` is one real battle against the network, recorded by `../record.js` as the five beside this folder
were, and kept apart from them because of its size (3.4 MB, most of it the thousand requests). It is for a
development page: no page of the game loads it, and `../index.json` does not list it.

It is the battle that cannot end by play. Both sixes hold a Wobbuffet. The visitor's first Pokemon is held in by the
network's Wobbuffet and falls at turn 5; the visitor's own Wobbuffet comes in, and from turn 6 each holds the other
in by Shadow Tag and neither can wear the other down. The simulator warns from 500 turns before its limit
(`|bigerror|You will auto-tie if the battle doesn't end in N turns (on turn 1000).`, 24 times, the last saying
`0 turns`), then says `|message|It is turn 1000. You have hit the turn limit!` and ends the battle as a tie.

- The visitor's hand was fixed (`player: { kind: 'script', open: [...] }`): the five listed choices, then the first
  move allowed, and at the forced switch the last of the bench.
- Its `breakdown` was made by the browser engine from the battle's own record: 1,001 entries, of which 942 are
  choices with one option (`state: 'only'`); in the other 59 the visitor played the network's pick once.
- `check.mjs` plays it through the replay engine and holds what comes out to the file.
