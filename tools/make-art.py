#!/usr/bin/env python3
"""make-art.py SOURCES.json OUT : the page's pictures and cries, made from public sources at pinned commits.

Every picture and every cry the page shows or plays is made here from a public repository at the full commit id
that SOURCES.json names, by one rule each, so that the same command gives the same bytes again:

  pictures  github.com/smogon/sprites, src/sprites/gen3/*.png. For each species the battle screen names
            (screen/data.js), a front and a back, and the substitute's doll: the drawing trimmed to what is drawn,
            set on a clear 96 x 96 canvas (a front centred; a back standing on the line 80 px down; the doll
            untrimmed and centred both ways), each colour
            channel cut to its five bits (v & 0xF8), saved as an RGBA PNG. Where the repository has the picture
            from several games, the one from Ruby and Sapphire is taken, else Emerald's, else the first by name.
            Shiny pictures are not used.
  cries     github.com/PokeAPI/cries, cries/pokemon/legacy/N.ogg, N the species' number in Pokémon Showdown's
            data/pokedex.ts at the commit named (a form cries as its species does). Each is made an MP3 by ffmpeg:
            one channel, 22,050 Hz, 48 kbit/s, libmp3lame, no tags and no Xing header.

  OUT/sprites/gen3/NAME.png  OUT/sprites/gen3-back/NAME.png  OUT/cries/NAME.mp3
  OUT/MADE-FROM.txt   each file made, the source's path it was made from, and the commit
  OUT/SHA256SUMS      of every file made

Needs git, Python 3 with Pillow, and ffmpeg (--ffmpeg PATH, or on the path). The bytes of a PNG depend on Pillow's
and zlib's versions and those of an MP3 on ffmpeg's build: SOURCES.json records the ones used, and a run with others
says so (and stops, unless --any-tools). Nothing is written outside OUT and --work (default OUT/../.art-work).
  --names FILE     the screen's data.js (default: ../screen/data.js beside this tool's folder)
  --compare DIR    after making: how many files are byte for byte those under DIR, and which are not
"""
import argparse, collections, hashlib, json, os, re, shutil, subprocess, sys, zlib

ap = argparse.ArgumentParser(); ap.add_argument('sources'); ap.add_argument('out')
ap.add_argument('--work'); ap.add_argument('--ffmpeg'); ap.add_argument('--names'); ap.add_argument('--compare'); ap.add_argument('--any-tools', action='store_true')
A = ap.parse_args()
import PIL
from PIL import Image

S = json.load(open(A.sources)); OUT = os.path.abspath(A.out); WORK = os.path.abspath(A.work or os.path.join(OUT, '..', '.art-work'))
HERE = os.path.dirname(os.path.abspath(__file__)); NAMES = A.names or os.path.join(HERE, '..', 'screen', 'data.js')
FF = A.ffmpeg or shutil.which('ffmpeg')
def stop(why): print('make-art: ' + why, file=sys.stderr); sys.exit(1)
def run(*cmd, **kw): return subprocess.run(cmd, check=True, stdout=subprocess.PIPE, stderr=subprocess.PIPE, **kw).stdout
def sha(path):
    h = hashlib.sha256()
    with open(path, 'rb') as f:
        for part in iter(lambda: f.read(1 << 20), b''): h.update(part)
    return h.hexdigest()
for k in ('sprites', 'cries', 'showdown'):
    if not re.fullmatch(r'[0-9a-f]{40}', str(S.get(k, {}).get('commit', ''))): stop(f'{k}: SOURCES.json must name a full commit id (40 hex characters), not a branch or a short id')
    if not re.fullmatch(r'https://github\.com/[A-Za-z0-9._-]+/[A-Za-z0-9._-]+', str(S[k].get('repository', ''))): stop(f'{k}: the repository must be an https://github.com/OWNER/NAME address')
if not FF or not os.path.exists(FF): stop('no ffmpeg (give --ffmpeg PATH)')

# ---- the tools: the ones the recorded bytes were made with, or said
tools = { 'pillow': PIL.__version__, 'zlib': zlib.ZLIB_RUNTIME_VERSION, 'ffmpeg': run(FF, '-version').decode().split('\n')[0].strip(), 'ffmpegSha256': sha(FF) }
want = S.get('tools') or {}; other = [f'{k}: this run has {tools[k]!r}, the record {want[k]!r}' for k in tools if k in want and want[k] != tools[k]]
if other and not A.any_tools: stop('other tools than the recorded ones, so other bytes may come (--any-tools to go on):\n  ' + '\n  '.join(other))

# ---- each source at its commit: only the files needed are fetched
def source(key, patterns):
    d = os.path.join(WORK, key); url, commit = S[key]['repository'], S[key]['commit']
    if not os.path.isdir(os.path.join(d, '.git')):
        os.makedirs(d, exist_ok=True); run('git', 'init', '-q', d); run('git', '-C', d, 'remote', 'add', 'origin', url)
        run('git', '-C', d, 'config', 'remote.origin.promisor', 'true'); run('git', '-C', d, 'config', 'remote.origin.partialclonefilter', 'blob:none')
    if run('git', '-C', d, 'remote', 'get-url', 'origin').decode().strip() != url: stop(f'{key}: {d} is a checkout of another repository')
    have = subprocess.run(['git', '-C', d, 'cat-file', '-e', commit + '^{commit}'], stderr=subprocess.DEVNULL).returncode == 0
    if not have: run('git', '-C', d, 'fetch', '-q', '--depth', '1', '--filter=blob:none', 'origin', commit)
    run('git', '-C', d, 'sparse-checkout', 'set', '--no-cone', *patterns); run('git', '-C', d, 'checkout', '-q', '--detach', commit)
    if run('git', '-C', d, 'rev-parse', 'HEAD').decode().strip() != commit: stop(f'{key}: the checkout is not at {commit}')
    if run('git', '-C', d, 'status', '--porcelain').decode().strip(): stop(f'{key}: the checkout has changed files')
    return d
SPR = os.path.join(source('sprites', ['/src/sprites/gen3/*.png']), 'src', 'sprites', 'gen3')
CRY = os.path.join(source('cries', ['/cries/pokemon/legacy/*.ogg']), 'cries', 'pokemon', 'legacy')
DEX = open(os.path.join(source('showdown', ['/data/pokedex.ts']), 'data', 'pokedex.ts'), encoding='utf8').read()

# ---- the names the screen uses, and each one's number
text = open(NAMES, encoding='utf8').read(); m = re.search(r'^export const SPECIES = (\{.*\});?\s*$', text, re.M)
if not m: stop(f'no SPECIES in {NAMES}')
names = sorted(set(v[1] for v in json.loads(m.group(1)).values()))
if not names or any(not re.fullmatch(r'[a-z0-9]+(-[a-z0-9]+)*', n) for n in names): stop('a species name in the screen\'s data is not a plain file name')
number = { k: int(v) for k, v in re.findall(r'^\t([a-z0-9]+): \{\n\t\tnum: (-?\d+),', DEX, re.M) }

# ---- pictures
pat = re.compile(r'^s(?P<sp>[^-]+(?:-(?!o|b-|g)[a-z]+)?)(?:-o(?P<form>[a-z0-9]+))?(?P<back>-b)?-g(?P<games>[rfel]+)(?P<shiny>-s)?\.png$')
index = collections.defaultdict(list)
for f in sorted(os.listdir(SPR)):
    k = pat.match(f)
    if k and not k['shiny']: index[(re.sub(r'[^a-z0-9]', '', k['sp']) + ('-' + k['form'] if k['form'] else ''), bool(k['back']))].append((k['games'], f))
def pick(cands):   # Ruby and Sapphire's, else Emerald's, else the first by name
    return next((f for g, f in cands if 'r' in g), None) or next((f for g, f in cands if 'e' in g), None) or cands[0][1]
def picture(path, back, doll=False):   # the doll: its source's whole canvas, untrimmed, centred both ways
    im = Image.open(path).convert('RGBA'); box = im.getchannel('A').getbbox()
    if not box: stop(f'{path}: nothing is drawn in it')
    c = im if doll else im.crop(box); w, h = c.size
    back = back and not doll
    if w > 96 or h > 96 or (back and h > 80): stop(f'{path}: the drawing is {w} x {h}, too large for the canvas')
    cut = Image.new('RGBA', (w, h)); cut.putdata([((r & 0xF8, g & 0xF8, b & 0xF8, 255) if a else (0, 0, 0, 0)) for r, g, b, a in c.getdata()])
    out = Image.new('RGBA', (96, 96), (0, 0, 0, 0)); out.paste(cut, ((96 - w + 1) // 2, 80 - h if back else (96 - h + 1) // 2)); return out
made = []; lacking = []
for back in (False, True):
    d = os.path.join(OUT, 'sprites', 'gen3-back' if back else 'gen3'); os.makedirs(d, exist_ok=True)
    for n in names + ['substitute']:
        f = ('xsubstitute-b.png' if back else 'xsubstitute.png') if n == 'substitute' else (pick(index[(n, back)]) if index.get((n, back)) else None)
        if not f or not os.path.exists(os.path.join(SPR, f)): lacking.append(f"{'gen3-back' if back else 'gen3'}/{n}.png"); continue
        p = os.path.join(d, n + '.png'); picture(os.path.join(SPR, f), back, doll=n == 'substitute').save(p, 'PNG', optimize=True)
        made.append((os.path.relpath(p, OUT), f'src/sprites/gen3/{f}', 'sprites'))

# ---- cries
d = os.path.join(OUT, 'cries'); os.makedirs(d, exist_ok=True)
for n in names:
    num = number.get(n.replace('-', '')); src = os.path.join(CRY, f'{num}.ogg') if num and num > 0 else None
    if not src or not os.path.exists(src): lacking.append(f'cries/{n}.mp3'); continue
    p = os.path.join(d, n + '.mp3')
    run(FF, '-hide_banner', '-loglevel', 'error', '-y', '-i', src, '-map_metadata', '-1', '-ac', '1', '-ar', '22050', '-c:a', 'libmp3lame', '-b:a', '48k', '-id3v2_version', '0', '-write_xing', '0', p, stdin=subprocess.DEVNULL)
    made.append((os.path.relpath(p, OUT), f'cries/pokemon/legacy/{num}.ogg', 'cries'))

# ---- what was made, from what
made.sort()
with open(os.path.join(OUT, 'MADE-FROM.txt'), 'w', encoding='utf8') as fh:
    for k in ('sprites', 'cries', 'showdown'): fh.write(f"# {k}: {S[k]['repository']} at {S[k]['commit']}\n")
    for p, src, k in made: fh.write(f'{p} <- {k}:{src}\n')
with open(os.path.join(OUT, 'SHA256SUMS'), 'w') as fh:
    for p, _, _ in made: fh.write(f'{sha(os.path.join(OUT, p))}  {p}\n')
size = sum(os.path.getsize(os.path.join(OUT, p)) for p, _, _ in made)
count = collections.Counter(p.split('/')[-2] for p, _, _ in made)
print(f"made {len(made)} files, {size} bytes: fronts {count['gen3']}, backs {count['gen3-back']}, cries {count['cries']}; names {len(names)}")
print('the sources lack: ' + (', '.join(lacking) if lacking else 'nothing'))
print('tools: ' + json.dumps(tools) + ('' if not other else '  (NOT the recorded ones)'))
print('SHA256SUMS: ' + sha(os.path.join(OUT, 'SHA256SUMS')))
if A.compare:
    same = 0; differ = []; absent = []
    for p, _, _ in made:
        q = os.path.join(A.compare, p)
        if not os.path.exists(q): absent.append(p)
        elif open(q, 'rb').read() == open(os.path.join(OUT, p), 'rb').read(): same += 1
        else: differ.append(p)
    kinds = collections.Counter(p.split('/')[-2] for p in differ)
    print(f'against {A.compare}: {same} byte for byte the same, {len(differ)} differ {dict(kinds)}, {len(absent)} not there; first that differ: {differ[:6]}')
sys.exit(1 if lacking else 0)
