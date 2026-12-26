# Credits

What this page shows and plays, where each thing came from, and whose it is. This file states sources and
owners. It grants no permission and claims none.

## Pokémon

Pokémon, the names of the Pokémon, their moves, items and abilities, their pictures and their cries are the
property of The Pokémon Company, Nintendo and Game Freak. This page is not affiliated with them, and is not
endorsed or sponsored by them.

## The pictures

786 pictures: a front and a back view of each of 392 Pokémon and forms, and of the substitute doll.

- **Source:** "Pokémon Sprites", which calls itself "The Smogon / Pokémon Showdown! sprite repository":
  https://github.com/smogon/sprites at commit `9519e66d5cf998fe4453144cf5119c28113234a2`, folder
  `src/sprites/gen3` (where the games' pictures differ, the one from Ruby and Sapphire, else Emerald's).
- **What was done to them:** each drawing was trimmed to what is drawn, set on a clear 96 x 96 canvas, and each
  colour channel cut to its five bits. No drawing was changed.
- **What the source says of them** (its `README.md`): "The sprites themselves are property of Nintendo / Game
  Freak / The Pokémon Company". Its code is under the MIT License; no code of it is used here.

## The cries

392 recordings, one for each Pokémon and form.

- **Source:** "PokéAPI Cries": https://github.com/PokeAPI/cries at commit
  `b3a9044bb839b5e3152aaa536c7b463a0fcf0140`, folder `cries/pokemon/legacy`. Its `README.md` says where its cries
  were downloaded from.
- **What was done to them:** each was encoded again as an MP3 of one channel at 22,050 Hz and 48 kbit/s, with no
  tags. Nothing else was changed.
- **What the source says of them** (its `LICENSE`): "All audio files contents within are Copyright The Pokémon
  Company", and that the repository is distributed under CC0 1.0 Universal.

Which file here was made from which file there is listed in `art/MADE-FROM.txt`; the commits and the tools are
in `art/sources.json`, and `tools/make-art.py` makes them again.

## The music

Fifteen recordings of the battle music of Pokémon games, one of them played in a battle when sound and music are
on. They are the games' own: the property of The Pokémon Company, Nintendo and Game Freak, and of the music's
composers. They are not this page's.

- **Source:** Pokémon Showdown's audio address, `https://play.pokemonshowdown.com/audio/`, as its client plays
  them, fetched on 14 December 2026. Showdown's client repository does not hold them (its README says `/audio/` is
  not included), so there is no commit to name: each file is held to the sha256 it had that day: the
  page's build is given that list with the site's other pieces, and refuses a file that differs.
- **What was done to them:** nothing. The files are served as they came.
- **What the source says of them:** Showdown's repositories state no licence for them.
- **The fifteen**, by Showdown's own names for them, which say the games they are from (Diamond, Pearl and
  Platinum; HeartGold and SoulSilver; Black and White; Black 2 and White 2; X and Y; Omega Ruby and Alpha
  Sapphire; Sun and Moon):
  `dpp-trainer`, `dpp-rival`, `hgss-johto-trainer`, `hgss-kanto-trainer`,
  `bw-trainer`, `bw-rival`, `bw-subway-trainer`, `bw2-kanto-gym-leader`,
  `bw2-rival`, `xy-trainer`, `xy-rival`, `oras-trainer`,
  `oras-rival`, `sm-trainer`, `sm-rival`.

Which track plays in a battle, where it loops and how loud it is follow Showdown's client, as the list served
with the page says (`sprites/music/music.json`).

## Drawn and made for this page

The places a battle stands in, the marker for Spikes, and every other mark on the screen are drawn by the page's
own code. The sound effects are made in the page from oscillators and filtered noise. No picture file and no
recording stands behind any of them. (The music is apart from this: see above.)

## The simulator and its data

- **Pokémon Showdown:** https://github.com/smogon/pokemon-showdown at commit
  `f76228a1354b5d0f307ca2d16101294ad3a2308b`, under the MIT License, copyright (c) 2011-2026 Guangcong Luo and
  other contributors.
- **What is used:** its battle simulator, built by its own build and packed into one file, runs every battle on
  this page. The tables of species, moves, items and abilities the page shows, and the sets of the Gen 3 random
  battle format of April 2026, are read from its data at that commit.
- **Its licence's text**, as its repository has it at that commit, is served with the page in `licenses.txt`.

## Python and the network's runtime

- **Pyodide** 0.28.2 (https://github.com/pyodide/pyodide), under the Mozilla Public License 2.0. It brings
  CPython 3.13.2 (the Python Software Foundation License) and NumPy 2.2.5 (the BSD 3-Clause License).
- **ONNX Runtime Web** 1.31.1 (https://github.com/microsoft/onnxruntime), under the MIT License.
- **Their licences' texts** (Pyodide's, CPython's, NumPy's and ONNX Runtime's), each as its project's repository
  has it at the commit behind that version, are served with the page in `licenses.txt`.

## The model

- **PokeZero `gen3-rb-2026-04-v5-10m`**, by Scott Fitzgerald: https://huggingface.co/scottfitz/pokezero at commit
  `5462b7d83dab17d3ba30c6573bb314a91bf7d04a`, under CC BY-NC 4.0 as its card says. The page's build takes the
  network's file, its tables and its reader from there, and the page serves them itself.
- **PokeZero `gen3-rb-2026-04-v5-47m-175m`**, by Scott Fitzgerald: a larger network from the same place,
  https://huggingface.co/scottfitz/pokezero at commit `0a45b33a985e1ce46f21318e05906a5a7357143c`, under CC BY-NC 4.0
  as its card says. Where a site's build offers it beside the first, the build takes its file, its inputs file
  and its tables' contract from there, and the page serves them itself to a visitor who asks for it.
- **The Python that reads a battle for it:** https://github.com/sfitzgerald-x1/pokezero at commit
  `05b894539059c602e92d3a83f5d5cb37ac8e2056`, under the MIT License, copyright (c) 2026 Scott Fitzgerald. That
  licence is packed with it.

## This page

Copyright 2026 Scott Fitzgerald.

Required Notice: Copyright Scott Fitzgerald (https://scottfitzgerald.ai)

The page's own code (the screen, the engines and the build), and the drawings and sounds made for it, are under the
PolyForm Noncommercial License 1.0.0 (https://polyformproject.org/licenses/noncommercial/1.0.0): you may use, change
and share them for noncommercial purposes. The terms are served with the page in `license.txt`. Commercial licences
are available from the author on request through https://scottfitzgerald.ai.

What this site keeps: `kept.txt`.
