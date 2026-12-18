# PokeZero, played in the browser

A page for playing a Gen 3 random battle against PokeZero, a neural network. Type a name, press Play.

The whole battle runs on the visitor's own device: the simulator (Pokémon Showdown's), the bot's Python (under
Pyodide) and the network (ONNX Runtime Web). No server plays a turn. A small host deals each battle's seeds, plays
every finished game again with the same simulator before keeping it, and gives the board.

The network is published at https://huggingface.co/scottfitz/pokezero. What this page shows and plays of other
people's work, and whose it is, is in [`CREDITS.md`](CREDITS.md).

## What is here

- `local/`: the page. It says the size of the network's file before fetching anything, fetches it once, checks it
  against its sha256, keeps it on the device, and then plays.
- `screen/`: the battle screen: the scene, the two sides, the choices, the board. It knows nothing of where a
  battle comes from; it stands on the contract below. Its own README says how it is laid out and proven.
- `engine/`: what a battle screen stands on.
  - `README.md`: the contract between a battle screen and whatever plays the battle: one stream of events (the
    Showdown protocol's own lines, the visitor's requests, what the bot thought, the end), and three calls back.
  - `browser-engine.js`, `bot-worker.js`, `deal-worker.js`, `bot/browser_bot.py`: that contract with no server in
    the battle: the simulator, the bot and the network in the visitor's browser.
  - `model-loader.js`: fetches the network's file from the place one manifest names, refuses it unless its size
    and sha256 are the manifest's, and keeps it in the device's cache under its sha256.
  - `outbox.js`, `in-hand.js`, `board.js`: a finished game kept until the host has it; a battle in hand kept
    across a reload; the board's answer.
  - `replay-engine.js`, `fixtures/`: the same contract over recorded battles, for building and proving a screen.
- `art/`: the pictures and the cries, as files, with the list of their checksums (`SHA256SUMS`), which file was
  made from which (`MADE-FROM.txt`) and the commits and tools they were made with (`sources.json`).
- `tools/`: making the page into plain files a static host can serve.
  - `build-page.mjs`: lays the page out under one folder with everything it fetches: the page, the engines and
    the screen from here; Pyodide and ONNX Runtime Web from npm by `package-lock.json`; the simulator from Pokémon
    Showdown at a pinned commit; the bot's Python from its public repository at a pinned commit; the network's
    file and its tables from where they are published, each by its sha256; the pictures and the cries from
    `art/`, each by its checksum. Its header says what it takes and what it refuses.
  - `pack-simulator.mjs`: a built Showdown checkout as one file, the same bytes wherever it is packed.
  - `zip.mjs`: a plain zip writer, the same bytes for the same files.
  - `make-art.py`: makes `art/` again from the public sources at the commits `art/sources.json` names.
  - `make-licenses.mjs`: fetches `licenses/` again, each text from its project's repository at the commit
    `licenses/sources.json` names.
- `licenses/`: the licence texts of other people's software that the page serves (Pokémon Showdown, Pyodide,
  CPython, NumPy, ONNX Runtime), each the project's own file at the version used, with where each was taken
  and its checksum (`sources.json`). The page serves them as one file, `licenses.txt`.
- `CREDITS.md`: sources and owners. The page serves it as `credits.txt`.
- `LICENSE.md`: the terms of the page's own code. The page serves it as `license.txt`.
- `KEPT.md`: what is kept of a game and of a visitor, in plain words. The page serves it as `kept.txt`; the
  credits' last line names it, and nothing on the screen points to it.

## Building it

The header of `tools/build-page.mjs` says how the page is built: what its one file of settings holds, where each
thing comes from, and what is refused. The build needs git, Node, npm and tar, and the network for what it
fetches: npm, GitHub and Hugging Face, each at a pinned version or commit. Everything it takes is refused unless
it is the file named.

A site that serves the page needs two things that are not in this repository: somewhere to serve the built files,
and a host of its own that deals each battle's seeds, takes finished games and gives the board. The header of
`tools/build-page.mjs` names the three addresses the page asks such a host at, and `engine/README.md` says what a
deal and a board hold. No such host is published here.

## What a name is, and what is kept

A name is not an account: whoever types a name plays under that name. What the host keeps of a game and of a
visitor, and what it does not, is in [`KEPT.md`](KEPT.md).

## Licence and credits

Copyright 2026 Scott Fitzgerald.

Required Notice: Copyright Scott Fitzgerald (https://scottfitzgerald.ai)

The page's code, and the drawings and sounds made for it, are under the PolyForm Noncommercial License 1.0.0: you may use, change and share them for noncommercial purposes. The terms are in [LICENSE.md](LICENSE.md). Commercial licences are available from the author on request: get in touch through https://scottfitzgerald.ai.

The simulator, the Python runtime, the network, the pictures, the cries and the music are other people's work or carry their own terms. The sources and their terms are in [CREDITS.md](CREDITS.md).
