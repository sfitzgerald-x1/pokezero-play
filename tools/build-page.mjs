// build-page.mjs SITE.json OUT : the page that plays in the visitor's browser, as plain files a static host can serve.
//
//   node tools/build-page.mjs site.json out/
//
// OUT is made new, and holds one folder (the path in `base`) with the page in it. Everything the page fetches is in
// that folder, so the host needs nothing but to serve files, and a host of its own for deals, finished games and
// the board (`host`, below: the three addresses it is asked at).
//
// What goes in, and where each thing comes from:
//   this repository        local/ (the page), engine/ (the engines, the bot's glue), screen/ (the battle screen)
//   npm, by tools/package-lock.json
//                          Pyodide and ONNX Runtime Web: the few files of each that the page loads
//   Pyodide's own host     the numpy wheel, by the sha256 Pyodide's own lock file gives for it
//   smogon/pokemon-showdown, at each version's commit
//                          the simulator, built there by its own build and packed into one file
//                          (tools/pack-simulator.mjs); refused unless its sha256 is the one SITE.json names
//   sfitzgerald-x1/pokezero, at the commit `bot.package` names
//                          the bot's Python: that repository's src/pokezero, every .py and .json file as it is
//                          there but the package's start-up file, which is emptied (it imports the whole of the
//                          research code; a decision needs a few dozen of its modules), with the repository's
//                          LICENSE beside them. Packed here into bot/pokezero.zip (tools/zip.mjs).
//   this repository, art/  the pictures and the cries, as files, each held to art/SHA256SUMS (made from public
//                          sources at pinned commits by tools/make-art.py; see CREDITS.md, served as credits.txt)
//   this repository, licenses/
//                          the licence texts of Showdown, Pyodide, CPython, NumPy and ONNX Runtime, each the
//                          project's own file at the version used (tools/make-licenses.mjs), held to
//                          licenses/sources.json and to the versions this build takes; served as licenses.txt
//   this repository        CREDITS.md, KEPT.md and LICENSE.md, served as credits.txt, kept.txt and license.txt
//   `pieces`               what is in no repository: the network's file, its inputs file and the bot's tables.
//                          A folder, or an https address the files are under (with a bearer
//                          token from the environment variable PIECES_TOKEN if it is set). Each is refused unless
//                          its size and sha256 are the ones SITE.json names. One piece may name a place of its own
//                          (`from` on its entry: a folder or an https address; no token is sent there).
//                          The tables are five files, taken one by one and packed here into bot/data.zip. Their
//                          contract (contract.json) names the network's file and each of the other four by sha256:
//                          the build refuses tables that are not that contract's, or a contract of another network.
//
// The network's file is cut into parts (`model.parts`: "none", or the most bytes a part may have) for a host that
// takes no file as large as the whole; the page joins them and checks the whole by its sha256 (engine/model-loader.js).
//
// SITE.json:
//   { "base": "/pokezero/", "canonical": "https://…/pokezero/", "title": "PokeZero",
//     "host": "https://…/",                         deals at host + "deals", games at "games", the board at "board"
//     "bodyEnd": "file.html",                       optional: put at the end of the page's body (beside SITE.json)
//     "index": false,                               true: the page may be indexed by search engines
//     "home": "https://…/" or { "href": "https://…/", "label": "…", "row": "…" },   optional: where the wordmark goes
//     "about": "https://…/",                        optional: a page about the project, linked beside the credits
//     "pieces": "/a/folder" or "https://…/",
//     "model": { "id": "g", "name": "PokeZero", "checkpoint": "g165", "games": 165000000, "score": {…} | null,
//                "file": "g165.onnx", "sha256": "…", "bytes": 42288924, "parts": 20971520,
//                "source": null }                    or a source for the page to fetch it from instead of this site
//                                                    ({ "kind": "huggingface", … }): then no part is made
//                "public": { "title": "…", "name": "…", "url": "https://…" } }   optional, each part optional: what a
//                                                    visitor reads where the checkpoint's id stood, its public name,
//                                                    and where it is published. The id stays the id in every record.
//     "bot": { "net.json": { "sha256": "…", "bytes": 1 },
//              "tables": { "contract.json": { "sha256": "…", "bytes": 1 }, "vocabulary.json": {…},
//                          "calc-tables.npz": {…}, "dex.json": {…}, "randbat-source.json": {…} },
//              "package": { "repository": "https://github.com/sfitzgerald-x1/pokezero.git", "commit": "…" } },
//     "others": [{ …as "model"…, "net.json": { "sha256": "…", "bytes": 1 }, "contract.json": { "sha256": "…", "bytes": 1 } }],
//                                                    optional: further networks offered beside "model", each a
//                                                    lineage of its own (an id and a checkpoint of its own), in the
//                                                    order a visitor is shown them, after "model", which is the one
//                                                    a new visitor plays. Each has its own inputs file and its own
//                                                    tables' contract; the other four tables are "bot.tables"'s,
//                                                    which its contract must name too. A "from" on one is where
//                                                    its three files are. Nothing of one is fetched by a visitor
//                                                    who has not asked for it.
//     "versions": [{ "label": "v06", "date": "2026-04-16", "format": "gen3randombattle",
//                    "sets": { "commit": "…", "sha256": "…" }, "mechanics": { "commit": "…" },
//                    "simulator": { "sha256": "…", "bytes": 1 },
//                    "tables": { "source_hash": "…", "vocabulary_sha256": "…" } }],
//     "version": "v06",                              the one a deal gets unless another is asked for
//     "shows": { "seat": "locked" } }
//   --showdown LABEL=DIR   on a person's own machine: an already built checkout for that version, instead of a fetch
//   --pokezero DIR         on a person's own machine: a checkout of the bot's repository at that commit, instead of a
//                          fetch (what is packed is the commit's own files, whatever the folder's files say)
//
// Needs Node 22 or newer, git, npm and tar. It stops with a failing exit code, and no OUT, if anything is not as named.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { inflateRawSync } from 'node:zlib';
import { zip } from './zip.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url)), ROOT = path.dirname(HERE);
const SHOWDOWN = 'https://github.com/smogon/pokemon-showdown.git';
// The one place the bot's Python comes from. SITE.json must name it too, letter for letter.
const POKEZERO = 'https://github.com/sfitzgerald-x1/pokezero.git';
// The bot's tables, in the order they are packed. The first is their contract.
const TABLES = ['contract.json', 'vocabulary.json', 'calc-tables.npz', 'dex.json', 'randbat-source.json'];
// What stands in place of the package's start-up file (src/pokezero/__init__.py).
const START_UP = '"""pokezero, for the browser: the package with its start-up imports left out. Modules are imported by name."""\n';
const refuse = (why) => { throw new Error(why); };
const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');
const HEX64 = /^[0-9a-f]{64}$/, HEX40 = /^[0-9a-f]{40}$/, PLAIN = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;
const run = (command, args, cwd) => {
	const r = spawnSync(command, args, { cwd, stdio: ['ignore', 'inherit', 'inherit'], env: { ...process.env, GIT_TERMINAL_PROMPT: '0' } });
	if (r.error) refuse(`${command} could not start (${r.error.message})`);
	if (r.status !== 0) refuse(`${command} ${args.join(' ')} failed (exit ${r.status})`);
};
const read = (command, args, cwd) => {
	const r = spawnSync(command, args, { cwd, encoding: 'utf8', maxBuffer: 64 << 20 });
	if (r.error || r.status !== 0) refuse(`${command} ${args.join(' ')} failed`);
	return r.stdout.trim();
};

const [siteFile, outArg, ...flags] = process.argv.slice(2);
if (!siteFile || !outArg) { console.error('usage: node tools/build-page.mjs SITE.json OUT [--showdown LABEL=DIR] [--pokezero DIR]'); process.exit(2); }
const OUT = path.resolve(outArg), WORK = OUT + '.work';
const given = Object.fromEntries(flags.map((f, i) => (f === '--showdown' && flags[i + 1] ? flags[i + 1].split('=') : null)).filter(Boolean));
const givenPackage = flags.includes('--pokezero') ? flags[flags.indexOf('--pokezero') + 1] || '' : '';

// One piece that is in no repository: from the folder or the address, held to its size and sha256.
async function piece(site, file, want, what) {
	if (!PLAIN.test(file)) refuse(`${what}: "${file}" is not a plain file name`);
	if (!want || !HEX64.test(want.sha256 || '') || /^0+$/.test(want.sha256) || !Number.isSafeInteger(want.bytes) || want.bytes <= 0) refuse(`${what}: its sha256 and size are not set`);
	let bytes;
	// its own place if its entry names one (`from`), else the site's `pieces`. The token goes to the site's place only.
	const own = want.from !== undefined, base = own ? want.from : site.pieces;
	if (typeof base !== 'string' || !base) refuse(`${what}: where ${file} is is not said (neither its own "from" nor "pieces")`);
	if (/^https:\/\//.test(base)) {
		const r = await fetch(new URL(file, base), { headers: !own && process.env.PIECES_TOKEN ? { authorization: 'Bearer ' + process.env.PIECES_TOKEN } : {}, redirect: 'follow' });
		if (!r.ok) refuse(`${what}: ${new URL(file, base).host} answered ${r.status}`);
		bytes = Buffer.from(await r.arrayBuffer());
	} else {
		const from = path.join(path.resolve(path.dirname(siteFile), base), file);
		if (!existsSync(from)) refuse(`${what}: ${file} is not in ${own ? 'the folder its entry names' : 'the pieces folder'}`);
		bytes = readFileSync(from);
	}
	if (bytes.length !== want.bytes) refuse(`${what}: ${file} is ${bytes.length} bytes, not the ${want.bytes} named`);
	if (sha256(bytes) !== want.sha256) refuse(`${what}: ${file} is not the file named (its sha256 differs)`);
	return bytes;
}

async function build() {
	const site = JSON.parse(readFileSync(siteFile, 'utf8'));
	// ---- what was asked for, checked before anything is fetched
	if (typeof site.base !== 'string' || !/^\/([A-Za-z0-9._~-]+\/)+$/.test(site.base)) refuse('"base" must be a path that begins and ends with "/", like /pokezero/');
	let canonical, host;
	try { canonical = new URL(site.canonical); host = new URL(site.host); } catch { refuse('"canonical" and "host" must be whole addresses'); }
	if (canonical.pathname !== site.base || canonical.search || canonical.hash) refuse(`"canonical" must be the page's own address, ending in ${site.base}`);
	if (!host.pathname.endsWith('/') || host.search || host.hash) refuse('"host" must be an address ending in "/"');
	if (typeof site.pieces !== 'string') refuse('"pieces" must be a folder or an https address (or empty, when every piece names its own "from")');
	// A network as the site names it: `what` is how a refusal names it ("model", "others[0]"). Gives back what a
	// visitor reads of it.
	const shownOf = (m, what) => {
		if (!PLAIN.test(m.id || '') || !PLAIN.test(m.checkpoint || '') || typeof m.name !== 'string' || !PLAIN.test(m.file || '')) refuse(`"${what}" must have id, name, checkpoint and file`);
		// What a visitor reads of the checkpoint besides its id (the id stays the id in every record): each part optional.
		const pub = m.public === undefined ? {} : m.public;
		if (!pub || typeof pub !== 'object' || Array.isArray(pub) || Object.keys(pub).some((k) => !['title', 'name', 'url'].includes(k))) refuse(`"${what}.public" may have title, name and url, and nothing else`);
		if (pub.title !== undefined && (typeof pub.title !== 'string' || !pub.title.trim() || pub.title.length > 40 || /[<>&"\u0000-\u001f\u007f]/.test(pub.title))) refuse(`"${what}.public.title" must be a short line of plain text (40 characters at most)`);
		if (pub.name !== undefined && !PLAIN.test(pub.name)) refuse(`"${what}.public.name" must be a plain name`);
		if (pub.url !== undefined) { let u; try { u = new URL(pub.url); } catch { u = null; } if (!u || u.protocol !== 'https:' || u.href !== pub.url || u.username || u.password || u.search || u.hash) refuse(`"${what}.public.url" must be a plain https address`); }
		return pub;
	};
	const m = site.model || {}, pub = shownOf(m, 'model');
	// Further networks offered beside it (optional), each a lineage of its own, told as `model` is and with its own
	// inputs file and its own tables' contract.
	const others = site.others === undefined ? [] : site.others;
	if (!Array.isArray(others)) refuse('"others" must be a list of networks');
	const shown = others.map((x, i) => {
		if (!x || typeof x !== 'object' || Array.isArray(x)) refuse(`"others[${i}]" must be a network, told as "model" is`);
		const its = shownOf(x, `others[${i}]`);
		if (!HEX64.test(x.sha256 || '') || /^0+$/.test(x.sha256)) refuse(`others[${i}]: the network's file: its sha256 is not set`);
		for (const f of ['net.json', 'contract.json']) if (!x[f] || typeof x[f] !== 'object' || Array.isArray(x[f])) refuse(`"others[${i}]" must name its own ${f}, with its sha256 and size`);
		return its;
	});
	{ const ids = [m.id, ...others.map((x) => x.id)], checkpoints = [m.checkpoint, ...others.map((x) => x.checkpoint)];
		if (new Set(ids).size !== ids.length || new Set(checkpoints).size !== checkpoints.length) refuse('each network must have an id and a checkpoint of its own'); }
	// Two links out of the page, each optional (no option, no link): "home", where the page's wordmark goes, and
	// "about", a page about the project. Each a plain https address; "home" may also say the link's name and its words.
	const plainAddress = (v) => { let u; try { u = new URL(v); } catch { u = null; } return typeof v === 'string' && !!u && u.protocol === 'https:' && u.href === v && !u.username && !u.password && !u.search && !u.hash; };
	const shortLine = (v) => typeof v === 'string' && !!v.trim() && v.length <= 40 && !/[<>&"\u0000-\u001f\u007f]/.test(v);
	let home;
	if (site.home !== undefined) {
		const h = typeof site.home === 'string' ? { href: site.home } : site.home;
		if (!h || typeof h !== 'object' || Array.isArray(h) || Object.keys(h).some((k) => !['href', 'label', 'row'].includes(k)) || !plainAddress(h.href)) refuse('"home" must be a plain https address, or { href, label, row } with such an address');
		for (const k of ['label', 'row']) if (h[k] !== undefined && !shortLine(h[k])) refuse(`"home.${k}" must be a short line of plain text (40 characters at most)`);
		home = typeof site.home === 'string' ? site.home : { href: h.href, ...(h.label !== undefined ? { label: h.label } : {}), ...(h.row !== undefined ? { row: h.row } : {}) };
	}
	if (site.about !== undefined && !plainAddress(site.about)) refuse('"about" must be a plain https address');
	const bot = site.bot || {};
	if (Object.keys(bot).sort().join() !== 'net.json,package,tables') refuse('"bot" must name exactly net.json, tables and package');
	if (!bot.tables || typeof bot.tables !== 'object' || Object.keys(bot.tables).sort().join() !== TABLES.slice().sort().join()) refuse(`"bot.tables" must name exactly ${TABLES.join(', ')}`);
	const pack = bot.package || {};
	if (Object.keys(pack).sort().join() !== 'commit,repository' || pack.repository !== POKEZERO) refuse(`"bot.package" must be { "repository": "${POKEZERO}", "commit": … } and nothing else`);
	if (!HEX40.test(pack.commit || '') || /^0+$/.test(pack.commit)) refuse('"bot.package.commit" must be a whole commit id of that repository, 40 hex digits (a branch or a tag can move; a commit cannot)');
	if (!HEX64.test(m.sha256 || '') || /^0+$/.test(m.sha256)) refuse('the network\'s file: its sha256 is not set');
	const versions = site.versions;
	if (!Array.isArray(versions) || !versions.length) refuse('"versions" must list at least one version');
	for (const v of versions) {
		if (!/^v\d\d$/.test(v.label) || !HEX40.test(v.mechanics?.commit || '') || !HEX40.test(v.sets?.commit || '') || !HEX64.test(v.sets?.sha256 || '') || !HEX64.test(v.simulator?.sha256 || '') || !Number.isSafeInteger(v.simulator?.bytes)) refuse(`version ${v.label}: label, commits, the sets file's sha256 and the simulator's sha256 and size must be given`);
		if (v.sets.commit !== v.mechanics.commit) refuse(`version ${v.label}: its sets and its mechanics are at different commits, which this build does not make`);
	}
	if (!versions.some((v) => v.label === site.version)) refuse('"version" must be one of the versions');
	const bodyEnd = site.bodyEnd ? readFileSync(path.resolve(path.dirname(siteFile), site.bodyEnd), 'utf8').trim() : '';

	rmSync(WORK, { recursive: true, force: true });
	const P = path.join(WORK, 'site', ...site.base.split('/').filter(Boolean)), L = path.join(P, 'local');
	mkdirSync(L, { recursive: true });

	// ---- this repository: the page, the engines, the screen
	for (const f of ['local.js', 'extras.js', 'local.css']) cpSync(path.join(ROOT, 'local', f), path.join(L, f));
	mkdirSync(path.join(P, 'engine'));
	for (const f of readdirSync(path.join(ROOT, 'engine')).sort()) if (f.endsWith('.js')) cpSync(path.join(ROOT, 'engine', f), path.join(P, 'engine', f));
	cpSync(path.join(ROOT, 'screen'), path.join(P, 'screen'), { recursive: true });
	rmSync(path.join(P, 'screen', 'dev'), { recursive: true, force: true });
	for (const f of ['package.json', 'README.md']) rmSync(path.join(P, 'screen', f), { force: true });
	// The page answers at the folder's own address; its files are in local/ (it finds them from its script's address).
	let page = readFileSync(path.join(ROOT, 'local', 'index.html'), 'utf8');
	const once = (text, what) => { if (page.split(text).length !== 2) refuse(`local/index.html does not have ${what} exactly once`); };
	once('<meta charset="utf-8">', 'its charset line'); once('<meta name="robots" content="noindex">', 'its robots line'); once('</html>', 'its end'); once('<title>', 'a title');
	page = page.replace('<meta charset="utf-8">', `<meta charset="utf-8">\n<base href="local/">\n<link rel="canonical" href="${site.canonical}" />`);
	if (site.index === true) page = page.replace('<meta name="robots" content="noindex">\n', '');
	if (site.title) page = page.replace(/<title>[^<]*<\/title>/, `<title>${String(site.title).replace(/[<>&]/g, '')}</title>`);
	if (bodyEnd) page = page.replace('</html>', bodyEnd + '\n</html>');
	writeFileSync(path.join(P, 'index.html'), page);

	// ---- npm, by the lockfile beside this script: the files of Pyodide and ONNX Runtime Web that the page loads
	const NPM = path.join(WORK, 'npm'); mkdirSync(NPM);
	for (const f of ['package.json', 'package-lock.json']) cpSync(path.join(HERE, f), path.join(NPM, f));
	run('npm', ['ci', '--no-audit', '--no-fund', '--ignore-scripts'], NPM);
	mkdirSync(path.join(L, 'py')); mkdirSync(path.join(L, 'ort'));
	for (const f of ['pyodide.js', 'pyodide.asm.js', 'pyodide.asm.wasm', 'python_stdlib.zip', 'pyodide-lock.json']) cpSync(path.join(NPM, 'node_modules', 'pyodide', f), path.join(L, 'py', f));
	for (const f of ['ort.wasm.min.js', 'ort-wasm-simd-threaded.mjs', 'ort-wasm-simd-threaded.wasm']) cpSync(path.join(NPM, 'node_modules', 'onnxruntime-web', 'dist', f), path.join(L, 'ort', f));
	// numpy: the wheel Pyodide's own lock file names, from Pyodide's own host, held to that file's sha256
	const lock = JSON.parse(readFileSync(path.join(L, 'py', 'pyodide-lock.json'), 'utf8')), numpy = lock.packages?.numpy, pyVersion = JSON.parse(readFileSync(path.join(NPM, 'node_modules', 'pyodide', 'package.json'), 'utf8')).version;
	if (!numpy || !PLAIN.test(numpy.file_name.replace(/_/g, '-')) || !HEX64.test(numpy.sha256) || (numpy.depends || []).length) refuse('Pyodide\'s lock file does not name a numpy wheel that stands alone');
	{
		const local = !site.pieces || /^https:\/\//.test(site.pieces) ? '' : path.join(path.resolve(path.dirname(siteFile), site.pieces), numpy.file_name);
		let wheel;
		if (local && existsSync(local)) wheel = readFileSync(local); // (a pieces folder may hold it, for a build with no way out to Pyodide's host)
		else { const r = await fetch(`https://cdn.jsdelivr.net/pyodide/v${pyVersion}/full/${numpy.file_name}`); if (!r.ok) refuse(`the numpy wheel: Pyodide's host answered ${r.status}`); wheel = Buffer.from(await r.arrayBuffer()); }
		if (sha256(wheel) !== numpy.sha256) refuse('the numpy wheel is not the one Pyodide\'s lock file names');
		writeFileSync(path.join(L, 'py', numpy.file_name), wheel);
	}

	// ---- the simulator of each version: Showdown at that commit, built by its own build, packed, held to its sha256
	const showdownSays = {}; // each version's commit -> the LICENSE file of that checkout
	for (const v of versions) {
		let src = given[v.label];
		if (!src) {
			src = path.join(WORK, 'showdown-' + v.label);
			run('git', ['init', '-q', src]);
			run('git', ['-C', src, 'fetch', '-q', '--depth', '1', '--', SHOWDOWN, v.mechanics.commit]);
			run('git', ['-C', src, '-c', 'advice.detachedHead=false', 'checkout', '-q', '--detach', 'FETCH_HEAD']);
			run('npm', ['ci', '--no-audit', '--no-fund'], src);
			run(process.execPath, ['build'], src);
		}
		if (read('git', ['-C', src, 'rev-parse', 'HEAD']) !== v.mechanics.commit) refuse(`version ${v.label}: the checkout is not at ${v.mechanics.commit}`);
		if (sha256(readFileSync(path.join(src, 'data', 'random-battles', 'gen3', 'sets.json'))) !== v.sets.sha256) refuse(`version ${v.label}: the checkout's Gen 3 sets file is not the one named`);
		showdownSays[v.label] = existsSync(path.join(src, 'LICENSE')) ? readFileSync(path.join(src, 'LICENSE')) : null;
		const to = path.join(L, 'sim', v.label); mkdirSync(to, { recursive: true });
		run(process.execPath, [path.join(HERE, 'pack-simulator.mjs'), src, path.join(to, 'ps-sim.js'), v.mechanics.commit]);
		const packed = readFileSync(path.join(to, 'ps-sim.js'));
		if (packed.length !== v.simulator.bytes || sha256(packed) !== v.simulator.sha256) refuse(`version ${v.label}: the packed simulator is ${packed.length} bytes, sha256 ${sha256(packed)}, not the one named`);
	}

	// ---- the pieces that are in no repository
	mkdirSync(path.join(L, 'bot'));
	writeFileSync(path.join(L, 'bot', 'net.json'), await piece(site, 'net.json', bot['net.json'], 'the network\'s inputs file'));
	// The tables, one by one, each held to its size and sha256; then to their own contract, which must be THIS
	// network's: the page's bot would refuse them in the visitor's browser otherwise, and a build that can only be
	// refused there is not made.
	const tables = [];
	for (const f of TABLES) tables.push({ name: f, bytes: await piece(site, f, bot.tables[f], 'the bot\'s tables') });
	let contract;
	try { contract = JSON.parse(tables[0].bytes.toString('utf8')); } catch { refuse('the bot\'s tables: contract.json cannot be read'); }
	const named = contract && contract.tables_sha256;
	if (!named || typeof named !== 'object' || Object.keys(named).sort().join() !== TABLES.slice(1).sort().join()) refuse(`the bot's tables: contract.json does not name exactly ${TABLES.slice(1).join(', ')}`);
	for (const t of tables.slice(1)) if (named[t.name] !== sha256(t.bytes)) refuse(`the bot's tables: ${t.name} is not the file contract.json names`);
	if (contract.network_sha256 !== m.sha256) refuse('the bot\'s tables are not this network\'s: contract.json names another network file');
	writeFileSync(path.join(L, 'bot', 'data.zip'), zip(tables));
	// The bot's Python: the public repository at the one commit named (git checks what arrives against the commit's own
	// hash). What is packed is read from the commit itself, not from the folder's files.
	let code = givenPackage;
	if (!code) {
		code = path.join(WORK, 'pokezero');
		run('git', ['init', '-q', code]);
		run('git', ['-C', code, 'fetch', '-q', '--depth', '1', '--', POKEZERO, pack.commit]);
		run('git', ['-C', code, '-c', 'advice.detachedHead=false', 'checkout', '-q', '--detach', 'FETCH_HEAD']);
	}
	if (read('git', ['-C', code, 'rev-parse', 'HEAD']) !== pack.commit) refuse(`the bot's package: the checkout is not at ${pack.commit}`);
	const listed = read('git', ['-C', code, 'ls-tree', '-r', '--full-tree', 'HEAD', '--', 'src/pokezero', 'LICENSE']).split('\n').filter(Boolean).map((line) => { const [meta, file] = line.split('\t'); const [mode, kind] = meta.split(' '); return { mode, kind, file }; });
	if (!listed.some((e) => e.file === 'LICENSE' && e.kind === 'blob' && e.mode.startsWith('100'))) refuse('the bot\'s package: that commit has no LICENSE file');
	const wanted = listed.filter((e) => e.file.startsWith('src/pokezero/') && /\.(py|json)$/.test(e.file));
	if (!wanted.some((e) => e.file === 'src/pokezero/__init__.py')) refuse('the bot\'s package: that commit has no src/pokezero/__init__.py');
	for (const e of wanted) if (e.kind !== 'blob' || !e.mode.startsWith('100')) refuse(`the bot's package: ${e.file} is not a plain file in that commit`);
	const tar = path.join(WORK, 'pokezero.tar'), tree = path.join(WORK, 'pokezero-tree'); mkdirSync(tree);
	run('git', ['-C', code, 'archive', '--format=tar', '-o', tar, 'HEAD', '--', 'src/pokezero', 'LICENSE']);
	run('tar', ['-xf', tar, '-C', tree, '--no-same-owner', '--no-same-permissions']);
	const packed = wanted.map((e) => e.file).sort().map((file) => ({ name: file.slice('src/'.length), bytes: file === 'src/pokezero/__init__.py' ? Buffer.from(START_UP) : readFileSync(path.join(tree, file)) }));
	packed.push({ name: 'pokezero/LICENSE', bytes: readFileSync(path.join(tree, 'LICENSE')) });
	writeFileSync(path.join(L, 'bot', 'pokezero.zip'), zip(packed));
	cpSync(path.join(ROOT, 'engine', 'bot', 'browser_bot.py'), path.join(L, 'bot', 'browser_bot.py'));
	// ---- a further network's bot folder: its own inputs file, and its own contract over the same four tables (it
	// must name each of them, and its own network's file: the page's bot would refuse them in the visitor's browser
	// otherwise). The bot's code is the same files.
	const folderOf = (x) => `bot-${x.checkpoint}`;
	for (const [i, x] of others.entries()) {
		const dir = path.join(L, folderOf(x)), own = (f) => ({ ...x[f], ...(x[f].from === undefined && x.from !== undefined ? { from: x.from } : {}) });
		mkdirSync(dir);
		writeFileSync(path.join(dir, 'net.json'), await piece(site, 'net.json', own('net.json'), `others[${i}]: the network's inputs file`));
		const its = await piece(site, 'contract.json', own('contract.json'), `others[${i}]: its tables' contract`);
		let said; try { said = JSON.parse(its.toString('utf8')); } catch { refuse(`others[${i}]: its contract.json cannot be read`); }
		const names = said && said.tables_sha256;
		if (!names || typeof names !== 'object' || Object.keys(names).sort().join() !== TABLES.slice(1).sort().join()) refuse(`others[${i}]: its contract.json does not name exactly ${TABLES.slice(1).join(', ')}`);
		for (const t of tables.slice(1)) if (names[t.name] !== sha256(t.bytes)) refuse(`others[${i}]: its contract names another ${t.name} than the one this build carries`);
		if (said.network_sha256 !== x.sha256) refuse(`others[${i}]: its contract names another network file`);
		writeFileSync(path.join(dir, 'data.zip'), zip([{ name: TABLES[0], bytes: its }, ...tables.slice(1)]));
		for (const f of ['pokezero.zip', 'browser_bot.py']) cpSync(path.join(L, 'bot', f), path.join(dir, f));
	}
	// ---- the pictures and the cries: this repository's own files (art/), each held to art/SHA256SUMS. They are
	// made from public sources at pinned commits by tools/make-art.py (art/sources.json, art/MADE-FROM.txt); this
	// build makes nothing, it copies what the list names and refuses a file the list does not name.
	if (site.sprites !== undefined || site.cries !== undefined) refuse('"sprites" and "cries" are no pieces: the pictures and the cries are this repository\'s own files (art/)');
	const ART = path.join(ROOT, 'art'), sums = path.join(ART, 'SHA256SUMS');
	if (!existsSync(sums)) refuse('this repository has no art/SHA256SUMS (the pictures and the cries are its own files)');
	const art = readFileSync(sums, 'utf8').split('\n').filter(Boolean).map((line) => { const m = /^([0-9a-f]{64})  (sprites\/gen3(?:-back)?\/[a-z0-9-]+\.png|cries\/[a-z0-9-]+\.mp3)$/.exec(line); if (!m) refuse(`art/SHA256SUMS: "${line.slice(0, 90)}" names no picture and no cry`); return { sum: m[1], file: m[2] }; });
	if (new Set(art.map((a) => a.file)).size !== art.length) refuse('art/SHA256SUMS names a file twice');
	const artNamed = new Set(art.map((a) => a.file)), within = (dir) => readdirSync(path.join(ART, dir), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? within(`${dir}/${e.name}`) : [{ file: `${dir}/${e.name}`, plain: e.isFile() }]));
	for (const dir of ['sprites', 'cries']) for (const e of existsSync(path.join(ART, dir)) ? within(dir) : []) if (!e.plain || !artNamed.has(e.file)) refuse(`art/${e.file} is not in art/SHA256SUMS: the page takes no picture and no cry the list does not name`);
	let sprites = 0, cries = 0;
	for (const a of art) {
		const from = path.join(ART, a.file); if (!existsSync(from)) refuse(`art/${a.file} is in art/SHA256SUMS and not in the repository`);
		const bytes = readFileSync(from); if (sha256(bytes) !== a.sum) refuse(`art/${a.file} is not the file art/SHA256SUMS names`);
		const to = path.join(P, 'sprites', a.file.startsWith('cries/') ? a.file : a.file.slice('sprites/'.length));
		mkdirSync(path.dirname(to), { recursive: true }); writeFileSync(to, bytes); if (a.file.startsWith('cries/')) cries += 1; else sprites += 1;
	}
	if (!sprites || !cries) refuse('art/SHA256SUMS names no picture, or no cry');
	// ---- the credits: whose each thing is and where it came from, served as the page's own file
	// (it names the commit of each source and the version of each library: one that names another than this build
	// used would say what is not so, so the build holds it to them)
	const credits = path.join(ROOT, 'CREDITS.md'); if (!existsSync(credits)) refuse('this repository has no CREDITS.md');
	const said = readFileSync(credits, 'utf8'), made = JSON.parse(readFileSync(path.join(ART, 'sources.json'), 'utf8'));
	const ortVersion = JSON.parse(readFileSync(path.join(NPM, 'node_modules', 'onnxruntime-web', 'package.json'), 'utf8')).version;
	for (const [what, value, shown] of [['the pictures\' commit', made.sprites?.commit], ['the cries\' commit', made.cries?.commit], ['the bot\'s Python\'s commit', pack.commit], ...versions.map((v) => [`Showdown's commit for ${v.label}`, v.mechanics.commit]), ['Pyodide\'s version', `Pyodide** ${pyVersion} `, pyVersion], ['ONNX Runtime Web\'s version', `ONNX Runtime Web** ${ortVersion} `, ortVersion]]) {
		if (typeof value !== 'string' || !value || !said.includes(value)) refuse(`CREDITS.md does not name ${what} this build uses (${shown || value})`);
	}
	// ---- the music, if the site names any: the list is the site's own file; each track is a piece, fetched one after
	// another and held to its size and sha256. (What a public build may carry is its guard's to say, not this script's.)
	let musicAt = '';
	if (site.music) {
		const mu = site.music, list = JSON.parse(readFileSync(mu.list, 'utf8'));
		if (!Array.isArray(list.sets) || list.sets.length !== 1 || list.sets[0].id !== mu.set || !Array.isArray(list.tracks)) refuse(`the list of music must hold the one set "${mu.set}" and its tracks`);
		const files = list.tracks.map((t) => (t && t.set === mu.set && typeof t.file === 'string' && t.file.startsWith(mu.set + '/') ? t.file.slice(mu.set.length + 1) : refuse('the list of music has a track that is not a file of its set\'s folder')));
		if (new Set(files).size !== files.length || files.slice().sort().join() !== Object.keys(mu.tracks).sort().join() || list.sets[0].count !== files.length) refuse('the list of music and "music.tracks" do not name the same files');
		for (const t of list.tracks) {
			const file = t.file.slice(mu.set.length + 1), want = mu.tracks[file];
			if (t.bytes !== want.bytes) refuse(`the music's ${file}: the list says ${t.bytes} bytes and "music.tracks" ${want.bytes}`);
			if (!said.includes('`' + t.name + '`')) refuse(`CREDITS.md does not name the track ${t.name} this build carries`);
			const to = path.join(P, 'sprites', 'music', mu.set, file); mkdirSync(path.dirname(to), { recursive: true });
			writeFileSync(to, await piece(site, file, want, 'the music'));
		}
		writeFileSync(path.join(P, 'sprites', 'music', 'music.json'), JSON.stringify(list));
		musicAt = '../sprites/music/music.json';
	}
	writeFileSync(path.join(P, 'credits.txt'), said);
	// ---- the licences of other people's work that this page serves: each project's own text, taken from the project
	// at the version this build uses (licenses/, made by tools/make-licenses.mjs), served as ONE file beside the
	// credits. A text that is missing, is not the bytes licenses/sources.json names, or is of another version than this
	// build uses is refused; and where the build has the project's own file in hand (Showdown's checkout, the numpy
	// wheel) the text must be that file, byte for byte.
	{
		const LIC = path.join(ROOT, 'licenses'); if (!existsSync(path.join(LIC, 'sources.json'))) refuse('this repository has no licenses/sources.json');
		const texts = JSON.parse(readFileSync(path.join(LIC, 'sources.json'), 'utf8')).texts, WANT = ['pokemon-showdown', 'pyodide', 'cpython', 'numpy', 'onnxruntime'];
		if (!Array.isArray(texts) || texts.map((t) => t && t.id).join() !== WANT.join()) refuse(`licenses/sources.json must name exactly these texts, in this order: ${WANT.join(', ')}`);
		const of = Object.fromEntries(texts.map((t) => [t.id, t])), body = {};
		for (const t of texts) {
			if (!/^[a-z0-9-]+\.txt$/.test(t.file || '') || !HEX64.test(t.sha256 || '') || !/^[0-9a-f]{40}$/.test(t.commit || '') || !/^https:\/\/github\.com\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(t.repository || '')) refuse(`licenses/sources.json: the entry for ${t.id} does not name a file, its sha256, a repository and a whole commit id`);
			if (!existsSync(path.join(LIC, t.file))) refuse(`the licence text of ${t.name} (licenses/${t.file}) is missing`);
			body[t.id] = readFileSync(path.join(LIC, t.file));
			if (body[t.id].length !== t.bytes || sha256(body[t.id]) !== t.sha256) refuse(`the licence text of ${t.name} (licenses/${t.file}) is not the one licenses/sources.json names`);
		}
		for (const [id, uses, what] of [['pyodide', pyVersion, 'Pyodide'], ['cpython', lock.info?.python, 'the Python that Pyodide brings'], ['numpy', numpy.version, 'the numpy wheel'], ['onnxruntime', ortVersion, 'ONNX Runtime Web']]) {
			if (typeof uses !== 'string' || !uses || of[id].version !== uses) refuse(`licenses/sources.json gives the licence of ${of[id].name} ${of[id].version}, and this build uses ${what} at ${uses}`);
		}
		if (!versions.some((v) => v.mechanics.commit === of['pokemon-showdown'].commit)) refuse(`licenses/sources.json gives Showdown's licence at ${of['pokemon-showdown'].commit}, which is the commit of no version this build packs`);
		for (const v of versions) if (!showdownSays[v.label] || !showdownSays[v.label].equals(body['pokemon-showdown'])) refuse(`version ${v.label}: the LICENSE file of Showdown's checkout is not the text in licenses/${of['pokemon-showdown'].file}`);
		// the numpy wheel's own licence: one member of a zip, found by its central directory
		const wheel = readFileSync(path.join(L, 'py', numpy.file_name)), member = `numpy-${numpy.version}.dist-info/LICENSE.txt`;
		const inWheel = (() => {
			let end = wheel.length - 22; while (end >= 0 && wheel.readUInt32LE(end) !== 0x06054b50) end -= 1;
			if (end < 0) return null;
			let at = wheel.readUInt32LE(end + 16);
			for (let i = wheel.readUInt16LE(end + 10); i > 0 && wheel.readUInt32LE(at) === 0x02014b50; i -= 1) {
				const n = wheel.readUInt16LE(at + 28), name = wheel.toString('utf8', at + 46, at + 46 + n);
				if (name === member) {
					const method = wheel.readUInt16LE(at + 10), size = wheel.readUInt32LE(at + 20), head = wheel.readUInt32LE(at + 42);
					const data = head + 30 + wheel.readUInt16LE(head + 26) + wheel.readUInt16LE(head + 28), packed = wheel.subarray(data, data + size);
					return method === 0 ? packed : method === 8 ? inflateRawSync(packed) : null;
				}
				at += 46 + n + wheel.readUInt16LE(at + 30) + wheel.readUInt16LE(at + 32);
			}
			return null;
		})();
		if (!inWheel || !inWheel.equals(body.numpy)) refuse(`the numpy wheel's own licence (${member}) is not the text in licenses/${of.numpy.file}`);
		if (!said.includes('`licenses.txt`')) refuse('CREDITS.md does not point to licenses.txt, where the licences this build serves are');
		const rule = '='.repeat(100) + '\n';
		let out = 'Licences of other people\'s work that this page serves\n\n'
			+ 'Each text below is the project\'s own file, as it stands in the project\'s repository at the commit named, which\n'
			+ 'is the version this page uses. Nothing in a text is changed. What each thing is and whose it is: credits.txt.\n'
			+ 'The pictures, the cries and the music are not software and no licence is given for them here: credits.txt\n'
			+ 'says whose they are.\n\n';
		for (const t of texts) {
			out += rule + `${t.name}${t.version ? ' ' + t.version : ''}: ${t.used}\n${t.license}\n${t.repository} at commit ${t.commit}, file ${t.path}\n(${t.bytes} bytes, sha256 ${t.sha256})\n` + rule + '\n';
			const text = body[t.id].toString('utf8'); out += text + (text.endsWith('\n') ? '' : '\n') + '\n';
		}
		writeFileSync(path.join(P, 'licenses.txt'), out);
	}
	// ---- what is kept of a game and of a visitor, in plain words, served beside the credits
	const kept = path.join(ROOT, 'KEPT.md'); if (!existsSync(kept)) refuse('this repository has no KEPT.md');
	writeFileSync(path.join(P, 'kept.txt'), readFileSync(kept));
	// ---- the terms of the page's own code, served beside the credits as they stand in this repository; the credits
	// served with the page must carry the notice those terms ask to travel with every copy, and point to them
	const terms = path.join(ROOT, 'LICENSE.md'); if (!existsSync(terms)) refuse('this repository has no LICENSE.md');
	if (!/^Required Notice: \S/m.test(said) || !said.includes('`license.txt`')) refuse('CREDITS.md does not carry a "Required Notice:" line, or does not point to license.txt');
	writeFileSync(path.join(P, 'license.txt'), readFileSync(terms));

	// ---- the network's file: in parts on this site, or named for the page to fetch from elsewhere
	const placeFile = async (m, what) => {
	let source = m.source || null, parts = 0;
	if (!source) {
		const bytes = await piece(site, m.file, m, 'the network\'s file'), most = m.parts === 'none' ? bytes.length : m.parts;
		if (!Number.isSafeInteger(most) || most < (1 << 20)) refuse(`"${what}.parts" must be "none" or the most bytes a part may have (a megabyte or more)`);
		const dir = path.join(L, 'model', m.checkpoint); mkdirSync(dir, { recursive: true });
		const list = [];
		for (let at = 0; at < bytes.length; at += most) { const file = 'part-' + String(list.length).padStart(2, '0'), cut = bytes.subarray(at, Math.min(bytes.length, at + most)); writeFileSync(path.join(dir, file), cut); list.push({ file, bytes: cut.length }); }
		source = { kind: 'parts', path: `model/${m.checkpoint}/`, parts: list }; parts = list.length;
	} else if (!HEX64.test(m.sha256 || '') || !Number.isSafeInteger(m.bytes)) refuse(`${what}: the network's file: its sha256 and size are not set`);
	return { source, parts };
	};
	const { source, parts } = await placeFile(m, 'model');

	// ---- what the page is told (local/options.json)
	const view = (v) => ({ label: v.label, date: v.date || null, format: v.format || 'gen3randombattle', sets: { commit: v.sets.commit, sha256: v.sets.sha256 }, mechanics: { commit: v.mechanics.commit },
		simulator: { file: `sim/${v.label}/ps-sim.js`, sha256: v.simulator.sha256, bytes: v.simulator.bytes }, tables: v.tables ? { source_hash: v.tables.source_hash, vocabulary_sha256: v.tables.vocabulary_sha256 } : null, reads: v.label, note: null });
	const chosen = versions.find((v) => v.label === site.version);
	const entryOf = (m, pub, source) => ({ id: m.id, name: m.name, checkpoint: { model: m.checkpoint, games: m.games ?? null, ...pub }, source, sha256: m.sha256, bytes: m.bytes, from: source.kind === 'huggingface' ? 'Hugging Face' : 'this site',
		parameters: m.parameters ?? null, score: m.score || null, meta: { format: chosen.format || 'gen3randombattle', date: chosen.date || null, commit: chosen.sets.commit }, replaces: m.replaces || [],
		version: chosen.label, versions: versions.map(view) });
	const entry = entryOf(m, pub, source), more = [];
	// (a further network: its file placed as the first one's is, and its entry says its bot folder, beside the page's own)
	for (const [i, x] of others.entries()) more.push({ ...entryOf(x, shown[i], (await placeFile(x, `others[${i}]`)).source), bot: folderOf(x) + '/' });
	const options = { pieces: { pyodide: 'py/', ort: 'ort/', sim: `sim/${chosen.label}/ps-sim.js`, bot: 'bot/' }, simulator: chosen.mechanics.commit, threads: 1,
		deals: new URL('deals', host).href, results: new URL('games', host).href, board: new URL('board', host).href, filing: 'game',
		shows: site.shows || {}, screen: '../screen/', sprites: '../sprites/', cries: '../sprites/cries/', fx: false, ...(musicAt ? { music: musicAt } : {}), first: true, leave: true,
		credits: '../credits.txt', // served by this build: a screen that shows a link to the credits is given its address (no option, no link)
		...(home !== undefined ? { home } : {}), ...(site.about !== undefined ? { about: site.about } : {}), // the two links out, where the site names them
		checked: true, // this page's host plays each game again and counts only a legal one: the board says so
		device: true, // the browser's key goes with each game this page sends (local/extras.js; the host's README says what it is)
		// the commit this page was built from, if the site says it: it goes with each game the page sends (local/extras.js)
		...(/^[0-9a-f]{7,40}$/.test(site.build || '') ? { build: site.build } : {}),
		models: [entry, ...more], version: view(chosen), versions: versions.map(view) };
	writeFileSync(path.join(L, 'options.json'), JSON.stringify(options));
	// Nothing here is a document of another kind than it says, and no address this page was at is sent on.
	writeFileSync(path.join(WORK, 'site', '_headers'), `${site.base}*\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: no-referrer\n`);

	// ---- what was made, counted
	let files = 0, total = 0, largest = ['', 0];
	const walk = (dir) => { for (const e of readdirSync(dir, { withFileTypes: true })) { const f = path.join(dir, e.name); if (e.isDirectory()) walk(f); else { const s = statSync(f).size; files += 1; total += s; if (s > largest[1]) largest = [path.relative(path.join(WORK, 'site'), f), s]; } } };
	walk(path.join(WORK, 'site'));
	rmSync(OUT, { recursive: true, force: true });
	renameSync(path.join(WORK, 'site'), OUT);
	rmSync(WORK, { recursive: true, force: true });
	return { base: site.base, files, bytes: total, largest: { file: largest[0], bytes: largest[1] }, model: { checkpoint: m.checkpoint, from: source.kind, parts }, others: more.map((e) => ({ checkpoint: e.checkpoint.model, from: e.source.kind, parts: e.source.kind === 'parts' ? e.source.parts.length : 0 })), bot: { package: { commit: pack.commit, files: packed.length }, tables: tables.length }, versions: versions.map((v) => v.label), sprites, cries, pyodide: pyVersion };
}

try { console.log(JSON.stringify(await build())); }
catch (e) { rmSync(WORK, { recursive: true, force: true }); rmSync(OUT, { recursive: true, force: true }); console.error('build-page stopped: ' + (e && e.message ? e.message : e)); process.exit(1); }
