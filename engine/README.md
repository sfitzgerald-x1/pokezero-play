# engine

A battle screen talks to an **engine** and to nothing else. The screen knows nothing of sockets, simulators or
models; an engine knows nothing of pictures. Any engine that keeps this contract can sit under any screen.

- An engine over a host's own Showdown server, with a bot on it, keeps the same contract. This repository holds
  none; where the contract says what a server engine does, it says so for whoever writes one.
- `replay-engine.js` and `fixtures/`: the contract with no server and no bot: recorded battles played back. For
  building and testing a screen.
- `browser-engine.js`, `bot-worker.js` and `bot/browser_bot.py`: the contract with no server in the battle: the
  simulator, the bot and the network in one worker of the visitor's browser.
- `model-loader.js`: for an engine that runs in the visitor's own browser, the fetching, checking and keeping of the
  network's file. (Where the page is not a secure context it computes the checksum itself and keeps the file in
  IndexedDB; on a secure page nothing of that runs.)
- `in-hand.js`: round any engine: the battle the visitor is in survives the page being loaded again.

## The contract

```ts
interface Engine {
  describe(): Promise<{
    kind: 'server' | 'browser' | 'replay';
    contract?: number;                               // this contract's number: 2 since the kind 'seat'; absent means 1
    format: string;                                  // "gen3randombattle"
    model: { name: string };                         // the board's name for the model
    // when each kind of thinking is given: as it is made; once the choice it is about is locked ('seat' only);
    // only in the record at the end; never
    shows: Record<ThinkingKind, 'live' | 'locked' | 'after' | 'never'>;
  }>;
  // Bring it to the point where a battle can start. An engine that must download something does it here.
  ready(onProgress?: (p: { what: string; done: number; total: number }) => void): Promise<void>;
  // Start one battle, or go back into this name's unfinished one.
  start(opts: { name: string; seed?: string; line?: string }): Promise<Battle>;   // line: see "Several models"
}

interface Battle {
  id: string;                           // the same for the life of a battle, also when it is brought back; another for the next
  name: string;                         // the visitor's name as the engine has it
  resumed: boolean;                     // true: an unfinished battle; its events begin again from its first line
  chosen?: boolean;                     // true: a choice of the visitor's has been taken in it (see "A dealt team")
  note?: string;                        // a line the engine wants said once ("Your battle was brought back.")
  events: AsyncIterable<BattleEvent>;   // strictly in order; finishes after "end" or "failed"
  choose(choice: string, rqid: number): void;   // Showdown's own choice text: "move 2", "switch 4"
  controls?(told: { rqid: number, shown: boolean, at: number }): void;   // optional: the screen's word that this
                                        // request's buttons are on show and can be pressed, or are covered again
                                        // (`at`: Date.now(); the browser engine does not use it: it takes the
                                        // time itself, on the one clock it counts his thinks by, since a wall
                                        // clock steps when a laptop wakes). It reads his rhythm from it ('paced').
  forfeit(): void;
  close(): void;                        // the screen is gone
}

type BattleEvent =
  | { type: 'lines'; lines: string[] }
  | { type: 'request'; rqid: number; request: object }
  | { type: 'refused'; rqid: number; message: string }
  | { type: 'thinking'; kind: ThinkingKind; turn: number; decision: number; data: object }
  | { type: 'end'; winner: 'visitor' | 'bot' | 'tie'; reason: 'normal' | 'forfeit'; record: GameRecord }
  | { type: 'failed'; message: string; resumable: boolean }
  | { type: 'left' };                   // only from an engine whose describe().leave is true: see "A dealt team"

type ThinkingKind = 'chance' | 'policy' | 'seat' | 'beliefs' | 'time';

interface GameRecord {
  v: 1;
  format: string;
  model: { name: string };
  simulator: string | null;   // the simulator's commit (the mechanics pin); null when a server keeps it
  version?: { label: string; commit: string; sets_sha256: string };   // what it was played on (see Versions)
  mechanics?: string;         // the mechanics pin, a field of its own: the commit the battle's rules are of
  seed: string | null;        // with inputLog, replays the battle; null when a server keeps them
  inputLog: string[] | null;
  thinking: object[];         // every thinking event of the battle, including any held back until now
  result: { winner: string; turns: number };
}
```

### A dealt team (optional: `engine.deal`)

The browser engine can say which six a name will play before anything but the simulator is on the device (1.8 MB;
on the test machine the first deal took 0.45 s, later ones nothing). A screen finds it by `typeof engine.deal ===
'function'`. The server engine has it when started with `deal: true`: a server deals when a battle begins, so the
battle is begun on the server when the six are asked for (see "On a server" below).

    deal({ name })  ->  { id, team, started, chosen, seeds: 'issued' | 'own' | 'host', games? }

- `games` (a whole number, given only where the host says it; the in-browser engine with a host that deals): how
  many games **this name** has on the host's board, on the model's line of training, as the board counts a name.
  It is the name's count, never a person's: a stranger who types a name that has games is told the same number.
  It is as it was when these six were dealt (kept on the device with the deal).
- A name the engine will not deal under: `deal` throws an error of code `'name'`, with `why`: `'letter'` (no letter
  or digit in it) or `'network'` (the network's own name). The browser engine can say so before anything is asked:

      cleanName(text)  ->  { name, why }     name: the name a battle would be dealt under ('' when it is not one);
                                             why: '' | 'letter' | 'network'

  A name is the name as a board shows it, by the same rule as the host that keeps the board (so the page and the
  board never disagree about one): letters, digits and single spaces, at most 18. An accented letter keeps its
  letter ("Zoë" is dealt as "Zoe"); anything else is dropped. The network's own name is refused however it is
  accented.

  A screen that asks for a name before the first deal (`askName`, the screen's README) reads it, and asks nothing
  of a host for a name that would be refused.

- `team` is the visitor's first request's `side.pokemon`: the six in order, each with ident, details, condition,
  stats, moves, item and ability. `id` is the battle's id.
- `start({ name })` then plays exactly that battle, and so does a reload: the seeds are kept on the device by name
  from the deal until that battle ends.
- Two facts are kept apart. ENTERED (`started`): the visitor has pressed Play on that battle (`start()` was called)
  and has not left it since. A screen that finds `started: true` goes straight into the battle and does not show
  the six again: after a reload he is back in it at the turn he was on, at its first turn if he had not chosen yet.
  CHOSEN (`chosen`, and `battle.chosen` on what `start()` returns): a choice of his has been taken in it; from then
  giving up is a loss. Before it, on an engine with `leave`, giving up is "Leave" (below), which also unsets
  ENTERED: a reload after it shows the six.
- There is no dealing again. The same name has the same six until that battle is finished or given up; another
  name has another deal. A battle started without a deal is kept as its name's deal the same way.
- `seeds` says whose the seeds are: the host's (`issued`: the engine's `deals` option names an address that gives
  a name its seeds, and gives the same ones back while that battle is unfinished) or drawn in the browser (`own`).
  Only a battle from issued seeds can later be counted on a board. A start with no deal before it is dealt the
  same way. The address is asked with `POST { name, model }` and answers `{ seeds: { battle, p1, p2 } }`; a host
  gives a name the same seeds again until a game played from them has been filed, so a device that has forgotten
  its deal is dealt the same six.
- What a browser cannot enforce: the deal is kept in the browser. Clearing the site's data, a private window or
  another browser forgets it; with seeds drawn here the next visit is then dealt afresh.
- Giving up before a choice of his has been taken gives up nothing, on an engine started with `leave: true`
  (`describe().leave`): `forfeit()` then ends the events with `{ type: 'left' }`, no `end` and no record; the deal
  stands, and `deal()` and `start()` give that same battle again from its first line. Once a choice has been taken,
  giving up is a loss as ever. A choice the simulator refused is not a choice. Without `leave` nothing changes: a
  screen that does not know the event is never sent it.
- Gen 3 has no team preview: the bot's lead is in the battle's opening lines, not in the deal.
- On a server (`serverEngine({ deal: true })`): `deal()` begins the battle on the server under that name, or goes
  back into the one the name has unfinished, and holds it; `team` is the `side.pokemon` of the request the visitor
  stands at; `seeds` is `'host'` (the server keeps them). `start()` under the same name hands that battle over
  from its first line, with nothing begun twice. The same name has the same six until that battle ends: a reload,
  another tab or another device under that name is put back into it. Asking under another name lets the first
  battle go: it stays on the server, unplayed, and the server closes it after 40 minutes with no result (it is
  never on a board). So every deal costs the server a battle room and the bot its first decision, even if nobody
  plays. With `leave: true` giving up before a choice has been taken ends the events with `{ type: 'left' }` and
  leaves the battle on the server as it stands. A battle the server has closed for standing too long ends its
  events with `failed`, `resumable: false`. A dealt battle closed that way before `start()` (the six stood on a
  first screen for 40 minutes) cannot be handed over: `start()` begins another and says so in the battle's `note`
  ("The battle you were dealt was left too long. This is a new one."); its six are not the six that were shown.
- A page should remember a name as soon as six are dealt under it (not only when a battle starts), so that a
  reload shows the same name and the same six. Both pages here do.
- `deal()` refused because the name is in use: where the page's own note says a battle is in hand under that
  name, the error is the same as `start()`'s (`code: 'busy'`, "This battle is open in another tab, or on another
  device…"), not a name to pick again.

### Several models (optional: `engine.models`, `engine.fetchModel`, `engine.removeModel`)

A browser engine given a shelf of models (`models` in its options: `modelShelf(entries, …)` of `model-loader.js`)
offers them by lineage. Each lineage is one entry at its latest checkpoint; a newer checkpoint of a lineage takes
the older one's place on the device once it has been fetched and verified, and another lineage's file is never
touched. A screen finds these by `typeof engine.models === 'function'`.

    models()  ->  [{ id, name, checkpoint: { model, games }, bytes, sha256, where: 'device' | 'server', state,
                     parameters, score, meta, from?, has? }]
    fetchModel(id, { onProgress({ received, total }), signal })  ->  { kept }
    removeModel(id)
    noted(id, 'told' | 'seen')  ->  true | false
    start({ name, line })        deal({ name, line })

- `id` is the lineage's; `name` is its name; `checkpoint.model` is the board's name for the checkpoint and `games`
  how many games of self-play it was trained on. An entry carries facts and no describing sentence:
  `parameters` (a number); `score: { against: 'Foul Play', wins, games, rate, measured?, by? }`, its score against
  Foul Play on the meta it trained on (`measured` is the day it was measured and `by` whose measurement, each
  only where the host says; `rate` is to four places; `wins` is `null` where only
  the score itself is published, a draw counting half); and `meta: { format, date,
  commit }`, the date of the Showdown commit whose sets it trained on. Each is `null` while it is not known: a
  screen shows that as missing, never as a number. A server engine with `models` in its options lists what its
  host's server plays the same way (`where: 'server'`, no `bytes`, `state` or `from`: nothing is downloaded). `from` is where the file comes from, in words that are true
  for the host ("this site"); a host with nothing true to say leaves it out.
- `state`: `kept` (the latest checkpoint is on this device), `newer` (an earlier checkpoint is, named by `has`: a
  newer one is out), `absent`. Listing fetches nothing and reads no file.
- `fetchModel` fetches the latest, refuses it unless its size and sha256 are the entry's, and keeps it; it rejects
  with a `code`: `unreachable`, `size`, `checksum`, or `aborted` (the caller's signal). A fetch that is cut keeps
  nothing and begins again from the start. `kept: false` means it arrived but the device would not keep it: it
  plays this visit and is fetched again the next.
- An error's `message` is for the visitor's eyes, so it never holds a full address: the page's own can carry
  something private in its path, and a screen that shows a failure is photographed and passed on. A file is named
  by its path under the page (`local/bot/pokezero.zip`), or by its name alone when it lies elsewhere; the uncut
  words go to the console (`plainWords` in `model-loader.js`, which `EngineError` and `ModelError` both pass
  their message through, as a battle's `refused` and `failed` events do).
- WHAT IS NEW SINCE THIS DEVICE'S LAST VISIT. An entry of `models()` may carry `news: 'line'` (a lineage this device
  has not been shown) or `news: 'checkpoint'` (a newer checkpoint of a lineage whose earlier file it holds: `state`
  is then `'newer'`), and with it `told: true` once the notice was put away. `noted(id, 'told')` says the notice
  was put away (it is not to be said again; a mark may stay); `noted(id, 'seen')` says he has looked (the list
  opened, the notice followed): nothing more is told of that checkpoint. `fetchModel(id)` counts as 'seen' too.
  Both answer `true` once it is kept and `false` where it is not (he is then told once more at the next visit).
  The engine keeps one record for it on the device, the lineages and checkpoints it has shown, and sends it
  nowhere. A FIRST VISIT is shown everything listed and told nothing. A device that was here before the record
  existed counts as shown the first listed lineage and any other it carries a sign of (a file or kept parts of
  it, a deal or a battle on it), and is told of the rest; the page says it was here with `before: true` in the
  engine's options, read before it keeps anything at that load. Where a browser keeps nothing, nothing is told.
  `describe()` says `news: true` where the engine tells this at all (the record can be kept on this device): a
  screen that sees it lets the notice speak of a newer checkpoint and brings no panel up unasked for one.
- `removeModel` forgets every checkpoint of that lineage. The lineage of a battle that is not over is not removed:
  it rejects with `EngineError` `playing` (the battle could not be played on), and nothing is forgotten.
- `line` in `deal` and in `start` says which lineage is wanted; left out, the one last played, else the first with
  a file on the device, else the first listed. Each answers `line`: the deal's, the lineage its six are for; the
  battle's, the lineage it is played on. A BATTLE THAT IS NOT OVER KEEPS THE LINEAGE IT BEGAN WITH, whatever is
  asked for: its `deal` (`started: true`) and its `start` answer that lineage, and a screen shows that network
  for it. Choosing another network takes effect with the next battle, and asks for none of its file until then.
  A deal is the name's: the same six whichever lineage asks; `games` is the name's count on the lineage asked.
  A lineage's entry may name a bot folder of its own (`bot`, found from the page's folder): its inputs file
  and its tables.
- THE NOTE OF TRYING. A network may be more than a device can hold: the browser then ends the page while the
  network is brought up, and no code of the page's hears of it. So before any lineage but the first listed is
  brought up, the engine keeps a note on the device, and takes it away at that network's first answer: the worker
  runs the network once as it brings it up, so a battle brought back after a reload needs no choice of the visitor's
  for the note to go. A `start`
  that finds the note does not try that lineage: the first listed plays, and the battle carries
  `fell: { from, why: 'device', lost? }` beside its `line`. A screen then puts the visitor's choice back to `line` and
  says so once. The lineage is tried again only when the visitor has chosen it anew (a `deal` or `start` asked
  for another lineage, then for that one again), or asked for it with `fetchModel`. A battle in hand on a
  lineage that fell cannot be played on by another network: it is given up, and `fell.lost` is true where the
  visitor had chosen in it. The engine says no `note` for it: the words are the screen's.
  A failure the page lives to tell (a file that would not load, a worker that said why) is an `EngineError` as
  before, and leaves no note. While only an earlier checkpoint is kept, that one plays (and the record of the
  game names it) until the newer has been fetched. The six of a deal do not depend on the lineage.
- `describe().model` is `{ name, sha256, line }` of what would play now; read it at each start.
- A record's `model` carries the same three, so a board can file a game under its lineage and checkpoint.

### Versions (contract 3)

A game is played on one **version**: one sets file and team generator (at a Showdown commit) under one mechanics
pin (a Showdown commit, a field of its own). The host keeps a registry of them and says which one a deal is of; a
screen needs to know none of this to play, and an engine whose host names no versions leaves every field below out.

    version: { label, date, format, sets: { commit, sha256 }, mechanics: { commit } }

- `label` is the host's short name for it (`v06`, say); `date` is the day of the commit
  the sets are of; `sets.sha256` is the sha256 of that commit's sets file.
- `deal({ name, version })` and `start({ name, version })`: `version` is a label, asked for; it is given only where
  the model is offered on it, and refused otherwise (`EngineError` with `code: 'version'`). With none asked the
  host gives the model's default. A name's deal keeps its version: asking again does not change it.
- `deal()`'s result and the battle carry `version`; `describe()` gives `version` (the default) and, in the browser,
  `versions` (those the model is offered on); a model's entry in `models()` has `version` (the default's label) and
  `versions` (each with `reads`: the version whose tables the model reads, and `note` where that is another one).
  `meta`, which a screen prints, is now read by the host from the default version.
- The record of a game names `version` (label, commit, sets sha256) and `mechanics`.
- **In the browser** the version names its packed simulator (`simulator: { file, sha256, bytes }`). The engine
  fetches it, uses it only if its size and sha256 are the version's, keeps it on the device by that sha256 (as the
  model's file is kept), and runs nothing else. It also compares what the model's own contract names (its Showdown
  revision and the hash of its sets source) with the version whose tables the host says it reads, and starts
  nothing if they differ. A battle kept on the device names its version; one kept before versions names its
  simulator's commit and is taken as the version whose mechanics commit that is.
- **On a server** the engine asks the host (`deals`) which version a name's battle is on and which socket is that
  version's server; the host remembers it with the name.
- **The version given to the bot, per battle.** The tables a bot reads (its sets, its belief source, its
  calculator's) belong to a version, and a battle names the version whose tables its bot is to read: its own, or the
  one the host says the model reads in its place (`reads`). It is configuration, never an input of the network. In
  the browser the worker holds tables by label (those the model's own contract matches, by digest) and each battle
  is begun with its label; on a server the bot is told each battle's version by the host and holds tables by label
  the same way. With one set of tables the label selects that set and nothing else. A label that is not held is
  refused and the battle is not played: no engine falls back to the tables it happens to have. `start()` and
  `deal()` with a version the model is not offered on reject with `code: 'version'`.
- An engine of contract 2 (an old tab) files a record with no `version`; the host reads it by the same rule.

### The board (optional: `engine.board`)

An engine whose host keeps a board has `board({ line, rows })`, for a sheet a screen can open at any time. It is a
plain request beside the battle and never touches it (proved on a server: asked 105 times inside one battle, which
went to its end with every estimate; the slowest answer took 15 ms). A screen finds it by `typeof engine.board ===
'function'`; it rejects with `code: 'board'` when the host has none or does not answer.

A board belongs to a LINEAGE: one line of training. A newer checkpoint of a lineage takes the older one's place on
the page; the board stays, each row says which checkpoint it was played against, and `checkpoints` says where each
began, so a chart of the win rate over time can mark the change.

    board({ line, rows, name })   line:  a lineage's id (default: that of the model the host is running)
                               rows:  'all' (default) or 'server' (only the games played on the server)
                               name:  one name's games (see `player`)
    -> { v: 2, line, rows,
         lines:       [{ id, latest: { model, games }, games, wins, losses, ties }],   every lineage that has games
         checkpoints: [{ model, games, from, to, played, wins }],  this lineage's, in the order they came; `games`
                                                                is what the checkpoint was trained on (or null)
         games, wins, losses, ties,                             this lineage's; a win is a VISITOR's win
         players: [{ name, games, wins, losses, ties, last }],  the first twenty, most wins first
         recent:  [{ at, name, result, turns, end, engine, model, seeds }],   newest first, 200 at most; result
                                                                'win' | 'loss' | 'tie' is the visitor's; end
                                                                'normal' | 'forfeit'; engine 'server' | 'browser';
                                                                model is the checkpoint it was played against;
                                                                seeds, on a browser row, 'issued' (the host dealt
                                                                it) or 'own'; null on a server row
         player:  { name, games, wins, losses, ties },          only when `name` was asked: `recent` then holds
                                                                that name's games alone, and this counts ALL of
                                                                them in the lineage; the name is as last filed;
                                                                games 0 when there is none
         rolling: [{ at, n, rate, net, ties }],                            oldest first, a point a game: the visitors' share of
                                                                wins over the last n (20 at most) games up to it
         days:    [{ day, games, wins }] }

A name is matched by its letters and digits, in any case, and only whole: "Ada L." and "adal" are one name, and
"Ada" does not find "Adal". Names are not accounts: anyone may play under any name.

- A game played in a browser is a row only after the host has played it again from its seeds with its own copy of
  the model, and every move of the bot's and the result agreed. Such a row has `engine: 'browser'`. What that cannot
  show is whether the visitor chose unaided: the seeds are on the device and the bot draws nothing at random, so a
  battle can be played forward in private. A sheet that shows these rows should say, in a few words, that they are
  replayed, not watched.
- Names are typed by visitors: at most 18 plain characters, but draw them as text, never as markup.
- A host may check less than that. Its answer then says so in `check`: `'legal'` means each row is a game the host
  played again with the simulator alone, from seeds it had dealt, and found legal and ended as kept; it did NOT ask
  a model of its own whether the bot's moves were the model's (a host that cannot run the model is such a
  host). No `check`, or `'model'`, is the full check above. A sheet over a `'legal'` board must
  not say its rows are the network's play proven; it should say, in a few words, that games are sent by the
  visitor's browser and checked for being legal games. Such a host's rows also carry `id`, the row's own id.
- `engine/fixtures/board.json` is an answer in this shape with made-up games (96 games, a quarter of them marked
  as played in a browser, and a change of checkpoint two thirds of the way through, from a made one called `older`); the replay engine gives it (`replayEngine({ board })`, an object or an address) and
  counts again for `rows: 'server'`.

### The breakdown (optional: `engine.breakdown`)

After a battle's end, how each choice the visitor locked compares with the network's own first choice from his
seat, with the dice taken out. An engine offers it where `describe().shows.breakdown` is `true` (a page's option;
it needs `shows.seat`, since it is made from what the seat's copy said). Nothing a battle does changes, and nothing
kept or filed changes: it is worked out from the end event's `record`, in the visitor's browser.

```js
const { events, stop } = engine.breakdown(end.record);
for await (const e of events) { /* choices, then entry (k of n), then done | failed | stopped */ }
```

- `{ type: 'choices', n, choices }` comes first and at once, with no working out: what the record itself says of
  each locked choice, in order: `{ rqid, turn, decision, forced, only, his: { kind, name }, pick: { kind, name },
  matched, before }`. `rqid`, `turn` and `decision` are the `seat` event's for that choice; `forced` is a forced
  switch; `only: true` (given only where it is so) says the choice had **one option**: a lone Struggle, a move he
  was locked into while held in, a turn of recharging, the last Pokemon sent in. There was nothing to weigh there,
  so nothing is worked out for it: a screen that counts his choices counts those without `only`, and says of an
  `only` turn that it was his only move;
  `pick` is the network's first choice from his seat; `matched` is whether he played it; `before` is his chance at
  that request **as the network sees it from his seat** (the `seat` event's `chance`). It is not the `chance` event
  of that turn, which is the bot's own estimate made with the bot's team in view: the two differ by 3 points in the
  middle and by 17 for one choice in ten. A screen that draws a line of his chance beside a breakdown draws it from
  these.
- `{ type: 'entry', k, n, entry }` once for each choice, in order, as each is worked out: the first after about a
  second, the rest one by one over some tens of seconds (measured: 1.5 to 3 s a choice in a browser where one
  decision of the bot takes 0.3 s; the most for a player who rarely plays the pick). An entry is the choice's head as above, and:
  - `state`: `'only'` for a choice with one option: its entry comes at once, with the head, `only: true`,
    `grade: null` and `after`, and no figure, band, luck or mark (a turn's luck is not said where he had no choice);
    else `'done'`, or `'could-not'` with `why` (`'record'`: the record does not say what he played there;
    `'refused'` or `'pick-refused'`: the simulator would not take the option again, or would not take the pick;
    `'stuck'`). A could-not entry has the head and `grade` (`'matched'` where he played the pick) and nothing else.
    It is not tried again: the same battle gives the same breakdown.
  - `expected: { his, pick }`: his chance after that turn (at his next request, from his seat; 1 or 0 where the
    turn ends the battle), averaged over the dice, for what he played and for the pick. `band: { his, pick }`: how
    far each may be from its true mean (a 95% half-width). `pick` is absent where he matched.
  - `worth`: `expected.his - expected.pick`, both played out on the same dice, and `within`, its 95% half-width.
    Both 0 where he matched.
  - `after`: what his chance became (the next `before`; 1 or 0 at the end; `null` for the last choice before he
    gave up, and where the record lacks the next choice's figure). `luck`: `after - expected.his`. `lucky`: the luck is 10 points or more either way.
  - `marks`: what the real turn held, each `{ kind, side, what? }` with `side` `'you'` or `'them'`: `crit` and
    `miss` (whose move it was), `knockout` (whose Pokémon fell), `effect` (a secondary effect of a damaging move,
    or an ability's; whose move; `what`: `brn`, `par`, `frz`, `psn`, `tox`, `slp`, `flinch`), `lost` (a turn lost;
    whose Pokémon; `what`: `par`, `slp`, `frz`, `confusion`), `tie` (equally fast at the same priority; who went
    first). A damage roll has no mark. Marks say what the turn held, not what moved the figure: a turn can be
    lucky with no mark, and hold a mark with no luck.
  - `grade`: `'matched'`; `'below'` where `worth` is 10 points or more under the pick with its whole band beyond 5;
    `'above'` likewise over; else `null`. The words for them are the screen's. `samples`: how many dice were tried.
- Then one of: `{ type: 'done', summary }` with `summary: { n, matched, below, above, none, only, couldNot, lucky }` (`only`: the one-option choices, in `n` and in no other count)
  (`none`: worked out, no grade; `lucky`: the three largest luck turns as `{ rqid, turn, luck, marks }`);
  `{ type: 'failed', code }` (`'off'`: not offered; `'record'`: not a record this engine can work through;
  `'version'`: played on a version this page does not hold; `'error'`); `{ type: 'stopped', why }`.
- **It never costs a battle.** It does not start while a battle is being played (`stopped`, `why: 'battle'`), and
  a battle that starts stops it at once (`'battle'`); a model being fetched stops it, and so does an engine that is
  not up and not starting (`'model'`); `stop()` stops it
  (`'asked'`). While the page is hidden it waits, and goes on from where it was when the page is seen again: the
  stream only pauses. One at a time: asking for another stops the first (`'asked'`).
- **How it is made.** For each choice, from the true state of the battle at that request (the seeds and inputs
  play it again): his option, and the pick where it differs, each played one turn on in the simulator with new
  dice, the same dice for both, the other side playing what it really played (the bot decides before it sees his
  choice and plays its first choice, so its move is the same whatever he picks; where the turn knocks its Pokémon
  out, its forced switch is asked of the network from its seat). Then his chance at his next request from his
  seat. At least eight dice, then four more at a time until both figures are known to within 2 points, 32 at most;
  where they are not, the band says so. The dice come from the battle's own seeds.
- **What it is not.** The judge is the same network, looking one turn ahead, and it knows the other side's move,
  which he could not. `'below'` means that look disagrees strongly with his choice; it is not a proven mistake, and
  a plan that pays three turns later reads as worse. For a player as strong as the network, differing from its
  pick came out above as often as below. No figure here is a measure of skill.
- A battle brought back after a reload has its whole breakdown: the record holds every choice. (One choice can be
  missing from it: the one whose `seat` event was still held when the page was reloaded. It has no entry, and `n`
  counts the choices the record holds.) After a reload at the end of a battle the end comes back from what the
  device kept, and so does its breakdown, worked out again from the record: the same figures, at the same cost.
  It is asked for before the engine is up again, and waits for it; the engine is never started for a breakdown.

## What each event means

- **lines**: Pokémon Showdown protocol lines for the visitor's side, in order, exactly as a player's client
  receives them: the visitor's own HP exact (`|-damage|p1a: Skarmory|137/215`), the other side's as a player is
  shown it, in percent (`|-damage|p2a: Banette|64/100`). Every line of the battle is there from its first, so a
  history of the battle, with each hit's damage, can be kept from these alone. **Battle protocol only**: what a
  server adds to a battle's room (joins and leaves, chat, the title, the timer's lines, a `|player|` line repeated
  when a connection returns) is dropped by the engine. `|player|` comes once for each side, before `|start`.
  `|message|` and `|bigerror|` (the turn-limit warnings) are kept.
- **request**: what the visitor may do now. It is Showdown's own request object, unchanged. `rqid` goes back with
  the choice. What is in it:
  - `side.id` (`p1` or `p2`: which side the visitor is), `side.name`, and `side.pokemon`: all six of the visitor's
    Pokémon in their current order, each with `ident`, `details` (species, level, gender), `condition` (exact HP and
    status, `"0 fnt"` when fainted), `active`, `stats`, `moves` (the four move ids), `baseAbility`, `item`.
  - `active[0]` when a move is to be chosen: `moves` (each with `move`, `id`, `pp`, `maxpp`, `target`, `disabled`),
    and `trapped` or `maybeTrapped` when switching is, or may be, impossible.
  - `forceSwitch` when a switch is to be chosen; `wait` when nothing is.
  - Not in it: the PP of benched Pokémon's moves (a screen remembers it from when each was last active).
- **refused**: the choice was not legal. The same request stands.
- **thinking**: something the bot thought. `chance` is the visitor's chance as the network sees it:
  `data: { chance, band }`, each between 0 and 1, `band` the 10th and 90th percent or null.
  `policy` is what the bot could do at one of its decisions and how it rated each:
  `data: { options: [{ kind: 'move' | 'switch', name, p }], chose, forced }`. `options` are its legal actions by
  name (its moves, then its switches), `p` the network's probability for each (they sum to 1), `chose` the index of
  the one it played, `forced` true at a forced switch. The bot plays the option with the highest `p`; where the
  simulator refused a switch and it played its best move, `refused` is the switch's index. `turn` and `decision`
  are those of the `chance` event of the same decision. These name the bot's unrevealed moves and Pokémon, so they
  are only ever given with `shows.policy: 'after'`, and then only inside `end.record.thinking`, never as events
  during the battle.
- **thinking, kind `seat`** (contract 2): what the network would have played **from the visitor's seat**, at one of
  the visitor's own decisions. A second copy of the bot sits in the visitor's seat. It is fed the visitor's own
  stream (these `lines` and `request`s) and nothing else: never the bot's team, the bot's requests, or the seed. It
  decides at every request of the visitor's, forced switches included, as the bot does at its own, and then goes on
  with what the visitor really played.
  `data: { rqid, options: [{ kind: 'move' | 'switch', name, p, choice }], top, played, forced, chance, band }`.
  `rqid` is the request it is about. `options` are what the visitor could do there, by name, with the network's
  probability for each (they sum to 1) and Showdown's own choice text (`"move 2"`, `"switch 4"`, as `choose()`
  takes it). `top` is the index of the one it would have played (the highest `p`: it plays greedily). `played` is
  the index of the visitor's own choice, or null if it is none of them. `forced` is true at a forced switch.
  `chance` and `band` are the visitor's chance as the network sees it from the visitor's seat: not the same number
  as the kind `chance`, which is the bot's own estimate, made with the bot's team in view. `turn` is the turn of
  the request; `decision` counts the copy's decisions in the battle from 1 (a number is skipped where a request was
  never locked).
  **When it is given.** Never before the choice for that request is **locked**: accepted by the simulator, with
  lines of the battle out after it. A refused choice locks nothing, and a request replaced by another before any
  line came is never given. With `shows.seat: 'locked'` the event arrives then, at any moment after those lines
  (it may come after the next request: `rqid` says which decision it belongs to). With `'after'` nothing arrives
  during the battle. Either way `end.record.thinking` holds every one. After a resume the ones given before are
  given again, the same.
- **end**: the battle is over. Nothing follows it.
- **failed**: the engine cannot go on. `resumable` says whether `start` under the same name will find the battle.

## Rules

1. **Order.** A request never arrives before the lines it follows. `end` is the last event.
2. **The engine does the withholding.** What may not be shown yet is not sent yet; it comes inside `end`'s record.
   A screen never holds a secret, and never has to hide one.
3. **A thinking event belongs to its battle** by arriving on that battle's own stream, and to nobody else's.
4. **One battle at a time** for each engine. `start` after `end` is a new battle.
5. **No clock.** An engine does not time the visitor out.
6. **Resuming.** `start` under a name with an unfinished battle goes back into it: `resumed` is true and the events
   begin again from the battle's first line.
7. **A battle's `id` is its own for its whole life.** The same battle brought back (a reconnect, a reload, a tab
   closed and opened) has the id it had; the next battle has another. A screen may derive from it anything that
   must stay the same while a battle lasts. The server engine gives the server's room; the browser engine makes it
   from the battle's seeds, which it keeps with the inputs; the replay engine gives the fixture's id, so the same
   recording played twice has the same id.

8. **The contract's number.** `describe().contract` is 2 where the engine knows the kind `seat`. A kind a screen
   does not know is passed over: a screen written for 1 plays a battle of 2 to its end, and an engine of 1 gives a
   screen of 2 nothing of the kind. `GameRecord.v` stays 1: its `thinking` is a list of the same events.

## A battle in hand

A page loaded again goes straight back to the battle the visitor was in: no name page, no press. `in-hand.js` does
the part of that which is the same for every engine.

- `keeping(engine, { key })` is the engine with a note kept on the device (local storage, under `key`): the name
  and id of the battle in hand; and, once that battle is over, its events, so that its end can be shown again.
- `inHand(key)` reads the note as a page loads: `{ name, id, over }` or null. With one, the page mounts its battle
  screen at once, under that name. A page should read it before its first paint, so that its name page is never
  drawn (the two pages here do, with a line of script in their HTML).
- The first `start()` after a load gives the battle back. An unfinished one is the engine's to resume (rule 6). A
  finished one comes from the kept events, as a resumed battle does: `resumed: true`, its events from the first line
  to `end`, the record included; nothing is asked of the engine, and `ready()` does not wait for it. Every later
  `start()` is the engine's own: Play again is a new battle.
- `leave()`: the visitor left the battle screen (the board, the name page). Nothing is in hand after it.
- If the note says a battle was under way and the engine starts another (the server no longer has it; the device's
  record could not be played again), `note` says so: "The last battle could not be brought back. This is a new one."
  A battle never goes without a word.
- What cannot come back: a battle on a device that keeps nothing (storage refused, a private window closed, site
  data cleared). On a server the battle is still there, and the name page's button goes back into it; in the
  browser engine it lived in that tab alone.
- `browser-engine.js` also exports `keptBattle(key)`: the engine's own record of an unfinished battle, for a battle
  begun before a page kept a note. `serverEngine().pending(name)` asks the server the same thing.

## The replay engine and the fixtures

`replayEngine({ fixtures, pace, think, lenient, auto, seat, board })`. `fixtures` are the recorded battles, as objects or as
addresses to fetch. `fixtures/index.json` lists them: id, file, title, turns, and what each covers.

A fixture is one real battle against the bot, from the visitor's seat, as this contract's own events in the order
they arrived, with a `{ type: 'choice', choice, rqid }` marker wherever the visitor's choice was sent. It holds what
a player in that seat sees and what the page already shows of the bot's thinking (the chance and its band), and
what the network would have played from that seat (the kind `seat`), and nothing else.

No person played any of them. Each was played on the browser engine from fixed seeds, against the published
network, with a rule in the visitor's seat: a seeded chooser that picks among what each request allows and, once,
first sends a choice the engine refuses. A fixture names its `seeds` and its `player`, and `fixtures/record.js`
makes it again from them, byte for byte (the simulator's time stamps are set to made times). In `win` the chooser
happened to win.

- The engine gives the events as a live engine would and stops at each answered request for `choose()`.
- The recorded choice goes on. Any other comes back as `refused`, with a message that names the recorded one. With
  `lenient: true` it goes on with the recorded choice anyway and says so in a `|message|` line.
- Where the recording holds a choice the server refused, the first choice sent at that request, whatever it is, is
  answered with the recorded refusal.
- `battle.recorded()` (not part of the contract) is the recorded choice for the open request, or null.
- `battle.cut()` (not part of the contract) cuts the connection, as a server's can be: the battle gives `failed`
  with `resumable: true`, and the next `start()` goes back into it as rule 6 says (`resumed: true`, the lines so
  far as one event, the bot's thinking so far, then the request that stood). For a proof of what a screen says then.
- `start({ fixture })` picks one by id or by its place; otherwise each `start()` plays the next. `forfeit()` ends the
  battle there as the bot's win. `auto: ms` plays the recorded choices by itself.
- `loss-odds` was recorded with `shows.policy: 'after'`: its end record holds the bot's options at each decision
  (`policy` entries). The others were recorded with `policy: 'never'` and have none.
- Every fixture holds real `seat` events (since contract 2): the copy the browser engine runs, fed that fixture's own
  lines and requests and nothing else, deciding at every request. Each stands in the recording right after the
  lines that followed its choice, and the end record holds them all; `describe()` says the contract the recording was made under (`contract: 3`, with no
  version named) and `shows.seat: 'locked'`. `seat: 'after'` gives none during the battle (the record still holds them), `seat:
  'never'` none at all, and `shows.seat` says which. With `lenient: true`, `played` is the choice the screen really
  sent. A move's `name` is the request's own text, so a Hidden Power reads "Hidden Power Fire 70": a screen that
  wants its own label for it goes by `choice`.
- Each fixture holds its `breakdown` (`{ entries, summary }`), made by the browser engine from that battle's own
  record; `replayEngine`'s `breakdown(record)` gives it as a live engine does (the choices at once, an entry every
  `breakdownPace` ms, 400 unless given, then the summary), and a battle that starts stops it. `breakdown: false`
  offers none. In them: every grade, a lucky turn that is also graded below (`win`, turn 26), forced switches,
  and these marks: `crit`, `miss`, `knockout`, a flinch, a turn lost to paralysis, a `tie`.
- Not in any fixture: a multi-hit move, two forced switches in a row, a hazard, a tie.
- One long recorded battle is kept apart, in `fixtures/long/` (its own `index.json`, `README.md` and `check.mjs`;
  3.4 MB; `fixtures/index.json` does not list it and no page of the game loads it): 1,000 turns to the simulator's
  turn limit, a tie, with the simulator's warnings from 500 turns before it and a breakdown of 1,001 entries of
  which 942 are one-option choices. A development page gives it to `replayEngine({ fixtures: [it] })`.

## The browser engine

`browserEngine(options)`: the battle is played in the visitor's browser. `bot-worker.js` is one worker that holds

- the **simulator** (Pokémon Showdown's own build in one file, which the host provides; it defines `PSSim`);
- the **bot's reader, encoder and calculator**: PokeZero's own Python, unchanged, under Pyodide, put together by
  `bot/browser_bot.py` with no JAX and no Node. That file also holds the bot's serving rules: it allows a switch on
  a turn where it may be trapped, and if the simulator refuses, picks the best move of the same decision;
- the **network**: an ONNX file run by ONNX Runtime Web. The page hands the worker its bytes (`options.model`, a
  function; the page's model loader as a rule), so the worker never knows where the file came from.

What the host provides, each at an address the options name: Pyodide with numpy (`pyodide`), ONNX Runtime Web
(`ort`), the simulator (`sim`), and the bot's folder (`bot`): `pokezero.zip` (the package), `data.zip` (the model's
contract and category list, the calculator's tables, the dex and the random-battle sets as the package reads
them), `browser_bot.py`, and `net.json` (the graph's inputs and outputs).

- `ready(onProgress)` is where everything is fetched and started: the network first (`{ what: 'the network',
  done, total }` in bytes), then Python, the bot, the network's session, the simulator.
- `start({ name, seeds })`: the visitor is `p1`. The name goes into the battle's own lines, so `| , [ ]` and line
  breaks are taken out of it and it is cut to 18 characters. `seeds` (`{ battle, p1, p2 }`) plays a known battle:
  the same seeds and the same choices give the same lines, because the bot is greedy and draws nothing.
- `shows.policy` is `'after'` unless the options say `'never'`: the record of a finished game then holds a
  `policy` entry for each of the bot's decisions beside its `chance` entry.
- `shows.seat` is `'never'` unless the options say `'locked'` or `'after'`. With either, a second copy of the bot
  runs in the worker as the visitor (`p1`), fed `p1`'s stream alone. It thinks while the visitor chooses, after the
  bot's own decision for the turn, and what it finds is held in the worker until the choice is locked. What has
  been given out is kept with the unfinished battle on the device; what is still held is not. After a reload the
  copy is rebuilt from the lines alone, with nothing run again but the request that stands. (Everything is on the
  visitor's device here, the network included: the withholding is for the screen's sake, not a secret kept.)
- `shows.breakdown` is `false` unless the options say `shows: { breakdown: true }` and the seat's copy is on. The
  breakdown is worked out in the same worker after the end, one asking of the network at a time, letting the
  worker's other work in before each; `options.breakdown` (`{ band, cap, least }`) is for tests. It adds about
  10 MB to the worker's memory, once.
- `shows.breakdownEarly` is `false` unless the options say `shows: { breakdownEarly: true }` (or `'paced'`, below)
  and the breakdown is on. With it the worker works out each locked choice's samples in the background DURING the battle, oldest first,
  and the breakdown asked for at the end finds them there. Nothing is shown sooner, and `engine.breakdown` and its
  stream do not change: entries already worked out simply arrive together. It is the same code on the same dice,
  so the figures are those of a breakdown worked out after the end. A choice's samples need only its own turn, so
  they can begin when the choice is locked; its "after", luck and marks need the next locked choice or the end, and
  are filled in then, as before. The background asks the network only while the worker is idle (the bot's decision
  and the seat's advice for the open request both done), and looks again before every asking. An asking under way
  is not interrupted: a press that lands during one waits for that one asking, and is then taken at once. A player
  who presses faster than it works leaves it behind; what is not done at the end is worked out then. While the page
  is hidden it waits. What it has worked out is kept in the worker's memory only, with the battle it belongs to:
  nothing is written to the device and nothing is sent. So a reload loses it: after a reload in mid-battle the
  choices so far are worked out again in the background, and after a reload at the end the whole breakdown is.
  `'paced'` is the same with two short moments left to a press, each only for a rhythm that has SHOWN itself
  hurried, and each over the moment he is slower. Otherwise it works whenever the engine is idle: while a turn is
  shown, and while his choice is open and he thinks. (1) He pressed at once: if his last press came within 0.7 s of
  its request (he skips the turn's showing), no asking is begun in the first 0.7 s of the next request. (2) He
  presses as soon as his buttons are up: if his last three presses each came within a second of their buttons
  coming up, no asking is begun while the buttons are up and have been for less than a second; the screen says when
  they come up and when they are covered (`battle.controls`, below); where a screen says nothing, the request's
  own time stands in. An asking under way is never interrupted: a press that lands during one waits for that one.
  (The rule before this tried to foretell his press from his last twelve and to stop in good time. A person's
  thinking varies too much for that: it expected every press at once and began nothing. Measured 22 Dec with a
  player whose thinks vary between 2 and 40 s: 11 of 24 choices ready at the end under that rule; under this one
  every choice in every game, also with the browser held to two cores, and 4 of his 311 presses met an asking and
  waited for it (0.22 s the longest, on two cores). Even players, 1.5 s a think or 0.3 s after the buttons: every
  choice ready but for the fastest on two cores; from none to 13 presses in 100 held in a pair of games, about 5 in
  100 over all, up to about 0.2 s each. A player who skips every turn and presses at once: about one press in ten
  waits up to 0.2 s, no more often than under the rule before (such waits occur with the background switched off
  too), and his choices are worked out at the end.)
  `engine.stats()` says of the game just played (`breakdown.game`): `presses` and how many of them `met` an asking
  of the background's, and at the end how many `choices` had their samples `there` already. They count from when
  the page was last loaded. A page may show them to a tester; they are no part of a game's record. (A page that
  measures may file them with its own readings; this repository's page files no readings at all.)
- `shows.breakdownKeep` is `false` unless the options say `shows: { breakdownKeep: true }` and the breakdown is on.
  With it the breakdown's results are KEPT ON THE DEVICE FOR THE MOST RECENT GAME, so that a reload does not lose
  them: one note in local storage (`keepBreakdown`, `'pz-browser-breakdown'` unless given). During a battle it holds
  each choice's samples as they are worked out; once a breakdown is whole it holds the entries. After a reload at
  the end `engine.breakdown` gives the kept entries at once, with nothing worked out and nothing waited for; after
  a reload in mid-battle the worker takes back the samples it had and works out only what is missing. The note is
  held to the game it was made for: the battle's seeds, the options asked (the tables and the simulator's version
  among them), the model's checksum, the breakdown's own version (`BDV`, raised whenever its rule or dice change),
  each choice's samples to every input before its round and the round's own inputs, and the whole breakdown to all
  the battle's inputs. What does not match is dropped and worked out afresh, never shown; so is a kept
  breakdown with an entry that is not as the engine makes one (a damaged store), whole. It is replaced when the
  next battle starts, dropped after seven days, and removed by `engine.forgetBreakdown()` (a page calls it when the
  visitor leaves the battle screen, and with its "forget"). A store that is full or refused keeps nothing and says
  nothing. The note is sent nowhere and is no part of a game's record.
- The bot decides while the visitor is still choosing: its estimate arrives as a `thinking` event soon after each
  request, and a turn plays out as soon as the visitor's choice is in.
- `end.record` holds the seeds and every input (`inputLog`, as the simulator's own stream takes them), the model's
  name and sha256, and every estimate. Played again with the same simulator it gives the same battle. Nothing is
  sent anywhere by the engine; what a page does with the record is the page's business.
- One tab at a time. The kept battle is one record on the device, so the first tab holds a lock (Web Locks) while
  it lives; in a second, `ready()` and `start()` fail with code `busy` ("PokeZero is open in another tab of this
  browser…"), and it can be tried again once the first is closed.
- One battle at a time. An unfinished battle is kept on the device as what rebuilds it: its seeds and every input
  so far, in local storage (`options.keep` names the key; `''` keeps nothing). After a reload, or a tab closed and
  opened again, `start()` under the same name rebuilds it before anything is shown: the visitor's choices are fed
  back and the bot decides again at each of its own, and it must choose exactly what the record says it chose. The
  battle then arrives as a resumed one does on a server (`resumed: true`): the lines so far as one event, every
  estimate, then the request that stands. If the record cannot be replayed exactly (another model or simulator),
  nothing of it is shown, it is dropped, a new battle starts, and `note` says that the last one could not be
  brought back. A finished or forfeited battle is cleared; so is
  one kept under another name.
- `battle.note`, when there is one, is a line the engine wants said once: that the battle was brought back, or
  that the last one could not be.
- The bot's hidden team is in the visitor's browser. Nothing here hides it from someone who looks.
- If the bot cannot decide (an error in its Python), the battle says so in a `|message|` line and the simulator's
  default move stands in for that decision.
- Threads: the network takes about a tenth of a decision's time, so one thread is enough and the page needs no
  cross-origin isolation.
- Also there, outside the contract: `replay(game)` (a recorded game's lines through the bot, for proving it against
  the Python bot's own records), `stats()` (time per decision), `stop()`.

## Checked

`replay-engine.js` has a test that plays
every fixture back and compares what comes out with the recording, event for event. `model-loader.js` has one
against a public file on Hugging Face. `browser-engine.js` has two, both in a headless browser: the contract test
(whole battles, a refused choice, a forfeit, the same seeds twice, and each record played again in Node with the
server's own simulator: the same lines), and a replay of the Python bot's recorded games through `replay()`,
which must give the recorded choice at every decision. Those tests are not in this repository.
