// local.js: the page that plays the bot in the visitor's own browser.
// It says how big the network's file is before fetching anything, fetches it once (checked, kept on the device),
// starts the engine, and hands a battle screen the engine. Where no battle screen is installed beside it
// (options.screen), a plain panel stands in.
import { loadModel, isModelCached, describeModel, forgetModels, modelShelf } from '../engine/model-loader.js';
import { browserEngine, keptBattle } from '../engine/browser-engine.js';
import { keeping, inHand } from '../engine/in-hand.js';
import { outbox } from '../engine/outbox.js';
import { noting, deviceKey } from './extras.js';

const $ = (id) => document.getElementById(id);
const show = (id, on = true) => { $(id).hidden = !on; };
const mb = (bytes) => (bytes / 1e6).toFixed(bytes < 1e7 ? 1 : 0);
// (the page's own folder, from this script's address and not the document's: a host may answer with this page at
// another address than its folder, by a <base> in the document, and everything is still found)
const here = new URL('.', import.meta.url);
const options = await (await fetch(new URL('options.json', here), { cache: 'no-store' })).json();
const manifest = options.manifest || null, about = manifest ? describeModel(manifest) : null; // (a page with a list of models has no single manifest)
const loaderOptions = { hub: options.hub || undefined, base: here.href };
let engine = null, stage = null, lastBattle = null;
// A battle in hand: the page goes straight back into it when it is loaded again, with no name box and no press.
// HAND is this page's note of it (engine/in-hand.js); the engine's own record of an unfinished battle counts too,
// so a battle begun before this page kept a note comes back the same way.
const HAND = 'pz-in-hand-local';
const hand = () => inHand(HAND) || keptBattle();
const remember = (name) => { try { localStorage.setItem('pz-name', name); } catch { /* a browser that keeps nothing: he is a guest again next time, under another name */ } };
const remembered = () => { try { return localStorage.getItem('pz-name') || ''; } catch { return ''; } };
// The name is asked for ONCE, before the first six is dealt: where the name kept here is one this page made ("Guest"
// and digits; four on a device from before there were eight) and this device was never asked. ASKED is the note
// that it was. A name he typed is never asked for again. A BROWSER THAT WILL NOT KEEP THE NOTE (storage refused) IS
// NOT ASKED AT ALL: it would be asked at every visit, so he goes on as the guest, as before there was a panel, and
// the bar's name box is there for whoever wants a name. So wherever the panel is shown, it is shown once.
const ASKED = 'pz-name-asked', MADE = /^Guest \d{4}(\d{4})?$/;
const wasAsked = () => { try { return localStorage.getItem(ASKED) === '1'; } catch { return false; } };
const nowAsked = (name) => { remember(name); try { localStorage.setItem(ASKED, '1'); } catch { /* refused just now: canKeep() below says so at the next visit */ } };
// Will this browser keep a note? Read by writing the kept name over itself (no key of its own): a browser that
// refuses storage, or has no name kept because it could not keep one, says no.
// Whether this device held something of the page's own BEFORE this load (a name, or the note that it was asked for
// one): read here, before anything is written, for the engine's notice of a network that is new since the last visit.
const hereBefore = (() => { try { return localStorage.getItem('pz-name') !== null || localStorage.getItem(ASKED) !== null; } catch { return false; } })();
const canKeep = () => { try { const v = localStorage.getItem('pz-name'); if (v == null) return false; localStorage.setItem('pz-name', v); return true; } catch { return false; } };
const handOff = () => document.documentElement.classList.remove('pz-hand'); // (set before the first paint by index.html)
window.pzLocal = { get engine() { return engine; }, get battle() { return lastBattle; } }; // for tests: engine.stats() is the time a decision takes; battle is the id of the one last started

// ---- the network's file: said first, fetched on a press, kept on the device
let haveModel = null; // what was last found (looking again reads the whole file and checks it)
async function kept(look = false) {
	const have = haveModel === null || look ? (haveModel = await isModelCached(manifest)) : haveModel;
	const older = have ? null : await earlier();
	$('kept').textContent = have ? `The model is kept on this device (${about.megabytes} MB).` : older ? 'An earlier model is kept on this device.' : 'The model is not on this device.';
	$('forget').disabled = !have && !older;
	return have;
}
// An earlier checkpoint of this network that is still on the device (the manifest lists the ones it takes the place
// of): then the page says a newer one is out. Nothing is fetched to find out, and nothing is removed: the earlier
// file goes only once the newer one has been fetched, checked and kept.
let heldEarlier; // undefined: not looked yet
async function earlier() {
	if (heldEarlier !== undefined) return heldEarlier;
	heldEarlier = null;
	for (const r of Array.isArray(manifest.replaces) ? manifest.replaces : []) {
		try { if (await isModelCached({ name: String(r.model), source: manifest.source, sha256: r.sha256, bytes: r.bytes })) { heldEarlier = r; break; } } catch { /* not a whole entry: passed over */ }
	}
	return heldEarlier;
}
async function begin() {
	if (options.first && Array.isArray(options.models)) return first();
	try { localStorage.removeItem('pz-first-local'); } catch { /* kept nowhere */ }
	show('testing', !!options.testing);
	// The network's file comes from an address on the computer this page is served from ("localhost"). From any other
	// device that name means the device itself, and the download would only hang: say so and stop.
	const hubHost = options.hub ? new URL(options.hub).hostname : '', local = (h) => h === 'localhost' || h === '127.0.0.1' || h === '[::1]';
	if (hubHost && local(hubHost) && !local(location.hostname) && !(await kept(true))) {
		handOff();
		$('get-line').textContent = 'This page works only on the computer it is served from, where the network\u2019s file is. On this device, use the main page.';
		show('get'); $('get-button').hidden = true; show('testing', false);
		return;
	}
	const have = await kept(), mine = hand();
	if (have && mine) return play(mine.name); // a battle in hand: its own screen, which says what is loading
	handOff();
	if (have) return load();
	const from = options.hub ? new URL(options.hub).host + ' (standing in for huggingface.co)' : about.from;
	$('get-line').textContent = (await earlier())
		? `A newer model is out: a ${about.megabytes} MB download from ${from}. It takes the place of the one on this device.`
		: `The model is a ${about.megabytes} MB download from ${from}. It is kept on this device.`;
	show('get');
}
$('get-button').onclick = () => { show('get', false); load(); };

// The engine, made once. Under it every finished game is filed with the host; over it the battle in hand is kept
// (so a finished battle shown again after a reload is not filed a second time).
function make() {
	return engine ||= keeping(recording(measuring(browserEngine({ before: hereBefore,
		worker: new URL('../engine/bot-worker.js', here).href, pyodide: new URL(options.pieces.pyodide, here).href, ort: new URL(options.pieces.ort, here).href,
		sim: new URL(options.pieces.sim, here).href, bot: new URL(options.pieces.bot, here).href, threads: options.threads || 1,
		modelInfo: { name: manifest.name, sha256: manifest.sha256 }, simulator: options.simulator || null, version: options.version || null, versions: options.versions || null, simBase: here.href, shows: options.shows || {}, board: options.board ? new URL(options.board, here).href : '', deals: options.deals ? new URL(options.deals, here).href : '',
		model: async (progress) => { const got = await loadModel(manifest, { ...loaderOptions, onProgress: progress }); haveModel = got.kept; measure.model = { from: got.from, kept: got.kept }; return got.bytes; },
	}))), { key: HAND });
}

// ---- measuring (options.measure, for trying the page on one device): how this device copes, in small print under the
// battle, and filed with each game: the time to ready, the time the network takes over a move, and the memory the
// browser will tell (the page's script heap where it gives one, and Python's).
const measure = { on: !!options.measure, readyMs: null, model: null, moves: null, scriptMB: null, pythonMB: null, version: (options.version || {}).label || null };
const secs = (ms) => (ms === null || ms === undefined ? '?' : (ms / 1000).toFixed(ms < 995 ? 2 : 1));
// One line that fits a phone's width: "ready 5.5s · move 0.17s (7) · mem 10+50 MB · kept · v06" (the last: the version
// the battle is played on, as the host names it). The memory is what a browser
// will tell a page: its script heap (where it gives one) and Python's heap. It is not all the tab uses.
function paint() {
	if (!measure.on) return;
	const m = measure.moves, mem = measure.pythonMB === null ? null : measure.scriptMB === null ? `mem ${measure.pythonMB} MB` : `mem ${measure.scriptMB}+${measure.pythonMB} MB`;
	$('measure').textContent = [`ready ${secs(measure.readyMs)}s`, m && m.n ? `move ${secs(m.median)}s (${m.n})` : 'move ?', mem, measure.model ? (measure.model.from === 'cache' ? 'on device' : measure.model.kept ? 'kept' : 'not kept') : null, measure.version, measure.bd ? `bd ${measure.bd.met}/${measure.bd.presses} ${measure.bd.there}/${measure.bd.choices}` : null].filter(Boolean).join(' \u00b7 ');
	show('measure');
}
const device = () => (measure.on ? { readyMs: measure.readyMs, model: measure.model, version: measure.version, moveMs: measure.moves, scriptMB: measure.scriptMB, pythonMB: measure.pythonMB, deviceMemoryGB: navigator.deviceMemory || null, cores: navigator.hardwareConcurrency || null,
	window: `${innerWidth}x${innerHeight}@${devicePixelRatio}`, secure: !!globalThis.isSecureContext, agent: String(navigator.userAgent).slice(0, 160) } : undefined);
function measuring(inner) {
	if (!measure.on) return inner;
	let began = 0;
	const note = async () => {
		try { const st = await inner.stats(); measure.moves = { n: st.decisions, median: st.ms.all.median, p95: st.ms.all.p95, worst: st.ms.all.worst }; measure.pythonMB = Math.round(st.wasmBytes / 1048576); } catch { /* the engine is gone */ }
		measure.scriptMB = performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : null; paint();
	};
	// (the breakdown worked out during the battle: of the game just played, how many presses met an asking of the
	// background's, and how many choices were there at the end. On the readings line as "bd met/presses there/choices",
	// and in the console; a page that does not measure says neither. They go with no game and to no board.)
	const fared = async () => { try { const g = ((await inner.stats()).breakdown || {}).game; if (g && g.choices !== null) { measure.bd = g; console.info(`breakdown: presses that met an asking ${g.met} of ${g.presses}; choices there at the end ${g.there} of ${g.choices}`); paint(); } } catch { /* the engine is gone */ } };
	const watched = (run) => (run && run.events ? { ...run, events: (async function* () { for await (const e of run.events) { yield e; if (e.type === 'done' && !(e.timings && e.timings.kept)) fared(); } })() } : run);
	return { ...inner,
		...(typeof inner.breakdown === 'function' ? { breakdown: (record, more) => watched(inner.breakdown(record, more)) } : {}),
		ready(onProgress) { const first = !began; if (first) began = performance.now(); const up = inner.ready(onProgress); if (first) up.then(() => { measure.readyMs = Math.round(performance.now() - began); paint(); }, () => { began = 0; }); return up; },
		async start(args) {
			const battle = await inner.start(args), events = battle.events;
			const passed = (async function* () { for await (const event of events) { if (event.type === 'end') await note(); else if (event.type === 'request') note(); yield event; } })();
			return { ...battle, events: passed };
		} };
}

async function load() {
	show('load'); show('name', false);
	const line = $('load-line'), bar = $('load-bar');
	const started = performance.now();
	make();
	try {
		await engine.ready((p) => {
			if (p.what === 'the network' && p.total > 100) { bar.max = p.total; bar.value = p.done; line.textContent = `${mb(p.done)} of ${mb(p.total)} MB`; } else { bar.removeAttribute('value'); line.textContent = p.what === 'ready' ? '' : `Starting: ${p.what}`; }
		});
	} catch (error) {
		bar.value = 0; line.textContent = error.message; engine = null; await kept(); show('get'); $('get-button').textContent = 'Try again';
		return;
	}
	console.info('ready in', Math.round(performance.now() - started), 'ms');
	show('load', false); await kept(true);
	const mine = hand();
	if (mine) return play(mine.name); // the network was fetched again with a battle in hand: back into it
	$('name-field').value = remembered();
	show('name'); $('name-field').focus();
}

// ---- a battle
$('play').onclick = () => play();
$('name-field').onkeydown = (e) => { if (e.key === 'Enter') play(); };
// play(): under the name in the box. play(name): straight into the battle in hand under that name (no box shown).
async function play(given) {
	const name = typeof given === 'string' ? given : $('name-field').value;
	$('name-line').textContent = '';
	for (const id of ['get', 'load']) show(id, false);
	make();
	// (a name he is dealt six under is his name from then on: remembered at once, so that a reload shows the same name
	// and the same six, not only once a battle has started under it)
	const noted = { ...engine, async start(args) { const b = await engine.start(args); lastBattle = { id: b.id, resumed: b.resumed, version: b.version || null }; if (b.version) { measure.version = b.version.label; paint(); } return b; },
		...(typeof engine.deal === 'function' ? { async deal(a = {}) { const d = await engine.deal(a); if (a.name) remember(String(a.name)); return d; } } : {}) };
	let Stage = null;
	const screen = options.screen ? new URL(options.screen, here) : null; // the folder of a battle screen, if the host installed one
	if (screen) { try { Stage = await import(new URL('index.js', screen).href); } catch { /* it did not load: the plain panel */ } }
	if (typeof given !== 'string') remember(name.trim());
	show('name', false); show('battle');
	// Leaving the battle screen: nothing is in hand any more, and the name box is the page again.
	const back = () => { engine?.leave(); engine?.forgetBreakdown?.(); handOff(); // (the end screen cannot come back: what was kept for it goes too)
		 stage?.destroy?.(); stage = null; $('battle').replaceChildren(); $('app').classList.remove('wide'); document.documentElement.classList.remove('pz-battle'); show('battle', false);
		$('name-field').value = remembered() || name; kept(); show('name'); };
	if (Stage) {
		await mount(Stage, screen, noted, name, { onLeaderboard: back });
	} else {
		$('battle').style.cssText = '';
		// The plain panel stands in only where no battle screen is installed, or where it did not load; and then
		// it says so.
		const why = screen && !Stage ? 'The battle screen could not be loaded. This is the plain one.' : '';
		try { stage = await plain($('battle'), noted, name, back, why); } catch (error) { back(); $('name-line').textContent = error.message; }
	}
}

// The battle screen, over the whole window.
async function mount(Stage, screen, eng, name, more) {
	// the screen's stylesheet, then the one that arranges it for a small window (a phone), in that order
	for (const [id, file] of [['stage-css', 'stage.css'], ['phone-css', 'phone.css']]) {
		if (document.getElementById(id)) continue;
		const css = document.createElement('link'); css.id = id; css.rel = 'stylesheet'; css.href = new URL(file, screen).href; document.head.append(css); await new Promise((r) => { css.onload = css.onerror = r; });
	}
	document.documentElement.classList.add('pz-battle'); // nothing scrolls or pulls to refresh behind the battle screen
	$('app').classList.add('wide'); $('battle').style.cssText = `position:fixed;inset:0 0 ${measure.on ? 18 : 0}px 0;margin:0`; // (the small print, when it is on, has the strip under it)
	let sprites; // a host that names a folder of its own answers every picture from it; no other host is asked
	if (options.sprites) { const base = new URL(options.sprites, here), cries = options.cries ? new URL(options.cries, here) : null; sprites = (sprite, b, kind) => kind === 'cry' ? (cries ? new URL(`${sprite}.mp3`, cries).href : undefined) : kind === 'fx' && options.fx === false ? '' : new URL(`${kind === 'fx' ? 'fx' : b ? 'gen3-back' : 'gen3'}/${sprite}.png`, base).href; } // a cry (kind 'cry') comes from the host's own folder of cries, or not at all; a host that keeps no effect pictures (fx: false) answers nothing for one, and the screen draws its own
	// The battle's music, where the host's options name a list of it (`music`, an address beside this page's files):
	// the screen is given the list's whole address, and fetches the list and one track only when sound and music are on.
	const music = typeof options.music === 'string' && options.music ? { music: new URL(options.music, here).href } : {};
	// (where the host takes a game only once it has played it again and found it legal, the page says so: `checked`)
	const games = options.checked === true ? { games: { checked: true } } : {};
	// (the credits' address, where the host's options name the file: a screen that links to it is given the whole address)
	const credits = typeof options.credits === 'string' && options.credits ? { credits: new URL(options.credits, here).href } : {};
	// (two more links, where the host's options name them: `home`, where the wordmark goes in this tab (an address, or
	// { href, label, row } with the link's name and its words as a row of a phone's Menu), and `about`, a page about
	// the project, opened in a new tab. Each is handed on as a whole http or https address; anything else is no link.)
	const whole = (v) => { if (typeof v !== 'string' || !v) return null; try { const u = new URL(v, here); return u.protocol === 'https:' || u.protocol === 'http:' ? u.href : null; } catch { return null; } };
	const words = (v) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, 40) : undefined);
	const links = {};
	{ const h = options.home, at = whole(h && typeof h === 'object' ? h.href : h); if (at) links.home = h && typeof h === 'object' ? { href: at, label: words(h.label), row: words(h.row) } : at; }
	{ const at = whole(options.about); if (at) links.about = at; }
	stage = Stage.mountStage($('battle'), { engine: eng, name, sprites, onName: remember, ...music, ...games, ...credits, ...links, ...more });
	window.pzStage = stage; // for tests: stage.peek() says what the screen is doing
}

// ---- a page whose screen shows the dealt team first (options.first, with options.models: a list by lineage).
// There is no name box and no download page: the screen is up at once with the six this name will play, offers the
// model when it is not on the device, and has the leaderboard at any time. A first visit plays under a guest's name
// of its own, kept on the device, which the visitor can change in the screen's bar.
async function first() {
	// The screen is the whole page here: the page's own header, name box and buttons are never on show (the class
	// index.html sets before the first paint for a battle in hand stays; it is noted for the next load too).
	document.documentElement.classList.add('pz-hand'); try { localStorage.setItem('pz-first-local', '1'); } catch { /* kept nowhere */ }
	for (const id of ['get', 'load', 'name', 'testing']) show(id, false);
	// (private testing: ?pace=N sets the stand-in's pace in Mbit/s, since this page has no row of buttons for it)
	{ const pace = Number(new URLSearchParams(location.search).get('pace')); if (options.testing && options.hub && pace > 0) fetch(new URL(`/_pace?mbit=${pace}`, options.hub), { method: 'POST' }).catch(() => {}); }
	let name = remembered();
	if (!name) { name = `Guest ${10000000 + (crypto.getRandomValues(new Uint32Array(1))[0] % 90000000)}`; remember(name); /* eight digits: two visitors who draw one name share its deals and its row on the board (among a thousand guests about one chance in two hundred that any two do; four digits made it near certain) */ }
	// (an entry may name a bot folder of its own, `bot`: its inputs file and its tables. It is found from this page's
	// folder, as the page's own is)
	const entries = options.models.map((m) => ({ ...m, ...(typeof m.bot === 'string' && m.bot ? { bot: new URL(m.bot, here).href } : {}) })), held = modelShelf(entries, loaderOptions);
	// (the shelf, with a note for the small print and the filed record of where the model's bytes came from: fetched
	// now and kept, or already on the device)
	const shelf = { ...held,
		async fetch(id, opts) { const got = await held.fetch(id, opts); measure.model = { from: 'network', kept: got.kept }; return got; },
		async bytes(id, onProgress) { const was = (await held.playing(id)).kept, bytes = await held.bytes(id, onProgress); if (!measure.model) measure.model = { from: was ? 'cache' : 'network', kept: was || (await held.playing(id)).kept }; return bytes; },
	};
	engine = keeping(recording(measuring(browserEngine({ before: hereBefore,
		worker: new URL('../engine/bot-worker.js', here).href, pyodide: new URL(options.pieces.pyodide, here).href, ort: new URL(options.pieces.ort, here).href,
		sim: new URL(options.pieces.sim, here).href, bot: new URL(options.pieces.bot, here).href, threads: options.threads || 1,
		models: shelf, simulator: options.simulator || null, version: options.version || null, versions: options.versions || null, simBase: here.href, shows: options.shows || {}, leave: !!options.leave,
		board: options.board ? new URL(options.board, here).href : '', deals: options.deals ? new URL(options.deals, here).href : '',
		...(box ? { owed: (seeds) => box.owes(seeds) } : {}),
	}))), { key: HAND });
	const noted = { ...engine, async start(args) { const b = await engine.start(args); lastBattle = { id: b.id, resumed: b.resumed, version: b.version || null }; if (b.version) { measure.version = b.version.label; paint(); } return b; } };
	const screen = new URL(options.screen, here);
	let Stage;
	try { Stage = await import(new URL('index.js', screen).href); } catch (error) { handOff(); show('get'); $('get-button').hidden = true; $('get-line').textContent = 'The battle screen could not be loaded.'; return; }
	show('battle');
	// (askName: the screen then asks nothing of the host until he has gone on from its panel: no deal, no board; a
	// battle in hand goes straight back in, with no panel)
	const ask = MADE.test(name) && !wasAsked() && !hand() && canKeep();
	await mount(Stage, screen, noted, name, { first: true, board: true, ...(ask ? { askName: true, onAsked: nowAsked } : {}) });
}

// Every finished game is filed with the host, apart from the server's board (it is not counted there).
// What is sent: by default the whole record with how the device coped (a page that measures keeps both). With
// `filing: "game"` in the options, only what a host needs to play the game again: the seeds, both sides' inputs,
// the model's name, the version and the result. Nothing of the device, and none of the network's figures.
// With either, the `extras` (extras.js): what cannot be worked out again from the seeds and the inputs.
const filed = (battle, event, notes) => {
	const r = event.record || {}, mine = (r.inputLog || []).filter((l) => l.startsWith('>p1 ')).length, extras = notes ? { extras: notes.extras(mine) } : {};
	if (options.filing !== 'game') return { name: battle.name, winner: event.winner, reason: event.reason, record: event.record, device: device(), ...extras };
	return { v: 1, name: battle.name, winner: event.winner, reason: event.reason, ...extras, record: { v: r.v, format: r.format, model: { name: (r.model || {}).name || '' },
		...(r.simulator ? { simulator: r.simulator } : {}), ...(r.version ? { version: r.version, mechanics: r.mechanics } : {}), seed: r.seed, inputLog: r.inputLog, result: r.result } };
};
// A host that answers for each game (`filing: "game"`, or `outbox: true`): a finished game is kept on this device
// until the host has answered for it, sent again when the host could not take it, and at the next load
// (engine/outbox.js). The page says in a line when a game has not reached the board yet, and when the board would
// not keep one and why. A battle that was not from the host's deal is not sent: the host keeps only what it dealt.
const answered = !!options.results && (options.filing === 'game' || options.outbox === true);
// THE LINE IS ONE LINE OF 18px AT EVERY WIDTH, SO EACH THING IT SAYS HAS TWO WORDINGS: the full sentence, and a short
// one for a window the full one does not fit (a phone's 360px holds about 52 letters of a real monospace at 11px; the
// full sentences are 58 to 122). The full sentence stands wherever it is whole at the style sheet's 11px; else the
// short one, its letters stepping down by half pixels to 8px at the least (wording()).
// The full sentence goes to the console whenever what is said changes. Neither wording holds an address or a key.
// Each reason the board gives for not keeping a game: [after "Your last game was not kept by the board: ", after
// "Last game not kept: "].
const WHY = { not_dealt: ['it was not played from the board\u2019s deal', 'not the board\u2019s deal'], nothing_played: ['it was given up before a move', 'given up before a move'],
	model: ['this page and the board do not agree on the model; load the page again', 'model differs; reload the page'],
	version: ['this page and the board do not agree on the game\u2019s version; load the page again', 'version differs; reload the page'],
	size: ['it was too long', 'it was too long'],
	played: ['this battle was already played to its end under this name', 'this battle was already played'], // (the name is in use in two places: the first to finish was kept)
	not_from_here: ['this page may not send to it', 'this page may not send games'] };
const WHY_ELSE = ['it did not play again there as it was sent', 'the board could not replay it'];
const dealtHow = new Map(); // battle id -> 'issued' | 'own', as its deal said
let said = null; // the line under the page: { text, short } or null
function say(text, short) {
	if (text && !(said && said.text === text)) console.info(text);
	said = text ? { text, short: short || text } : null;
	const el = $('filing'); if (!el) return;
	el.hidden = !text; if (!text) { el.textContent = ''; el.style.fontSize = ''; }
	document.documentElement.classList.toggle('pz-filing', !!text); // (the battle's box ends above the line: local.css)
	wording();
}
// Which wording the line shows, and at what size of letter: decided when it is said and whenever the window changes.
// (The words themselves are measured as well as the box's scroll width, which is rounded and can hide half a pixel.)
function wording() {
	const el = $('filing'); if (!el || !said) return;
	const words = document.createRange(), over = () => { words.selectNodeContents(el); return el.scrollWidth > el.clientWidth || words.getBoundingClientRect().width > el.clientWidth; };
	el.style.fontSize = ''; el.textContent = said.text;
	if (!el.clientWidth || !over()) return;
	el.textContent = said.short;
	for (let px = 10.5; px >= 8 && over(); px -= 0.5) el.style.fontSize = `${px}px`;
}
window.addEventListener('resize', wording);
const box = answered ? outbox({ address: new URL(options.results, here).href, key: 'pz-outbox', onChange(st) {
	const why = st.last && Object.hasOwn(WHY, st.last.why) ? WHY[st.last.why] : WHY_ELSE; // (the host's word is looked up as a key of ours and nothing else)
	if (st.waiting) say(`Your last game has not reached the board yet. It will be sent again${st.waiting > 1 ? ` (${st.waiting} games are waiting)` : ''}.`, st.waiting > 1 ? `${st.waiting} games not on the board yet. They will be sent again.` : 'Game not on the board yet. It will be sent again.');
	else if (st.last && !st.last.kept && st.last.why) say(`Your last game was not kept by the board: ${why[0]}.`, `Last game not kept: ${why[1]}.`);
	else if (st.last && st.last.kept) say('');
} }) : null;
if (box) box.flush(); // whatever waited from an earlier visit
function recording(inner) {
	return { ...inner,
		// the breakdown of a finished game waits until that game is with the host, or has waited its few seconds in the
		// outbox. It only waits: it sends nothing and tries nothing that waited from before (box.sent, not box.settle),
		// so that what is sent, when, and what the page says of it are as they are with no breakdown.
		...(typeof inner.breakdown === 'function' ? { breakdown: (record) => inner.breakdown(record, { when: box ? box.sent(3500) : null }) } : {}),
		...(box && typeof inner.deal === 'function' ? { async deal(args) { await box.settle(3500); const d = await inner.deal(args); if (d && d.id) dealtHow.set(d.id, d.seeds); return d; } } : {}),
		async start(args) {
		const battle = await inner.start(args), events = battle.events;
		if (!options.results) return battle;
		if (box && said && !box.state().waiting) say(''); // (a refusal was said until the next battle)
		// what is noted of this battle as it is played (extras.js); a page that cannot note plays on without
		let notes = null;
		try { const v = (options.versions || []).find((x) => x.label === (battle.version || {}).label) || options.version || null;
			notes = noting({ id: battle.id, resumed: !!battle.resumed, shows: options.shows || {}, build: options.build || '', sim: (v && v.simulator && v.simulator.sha256) || '',
				device: options.device === true ? deviceKey() : '', // (the browser's key: only where the site asks for it)
				pickOn: () => { try { return (options.shows || {}).seat === 'locked' && localStorage.getItem('pz-stage-pick') !== 'off'; } catch { return false; } } }); } catch { notes = null; }
		const note = (fn) => { try { if (notes) fn(notes); } catch { /* a note never stops a battle */ } };
		const passed = (async function* () {
			for await (const event of events) {
				if (event.type === 'request') note((x) => x.request(event.rqid));
				else if (event.type === 'refused') note((x) => x.refused());
				else if (event.type === 'left') note((x) => x.left());
				if (event.type === 'end') {
					let body; try { body = JSON.stringify(filed(battle, event, notes)); } catch { body = JSON.stringify(filed(battle, event, null)); }
					if (box) {
						if (dealtHow.get(battle.id) === 'own') say('This battle was not from the board\u2019s deal, so it is not counted.', 'Not the board\u2019s deal: this battle is not counted.');
						else box.add({ id: battle.id, name: battle.name, seeds: (event.record || {}).seed, body });
					} else fetch(new URL(options.results, here), { method: 'POST', headers: { 'content-type': 'application/json' }, keepalive: true, body }).catch(() => {});
					note((x) => x.done());
				}
				yield event;
			}
		})();
		// (`controls`: a screen that says when a request's controls are on show says it here; it goes on to the engine's, if it has one)
		return { ...battle, events: passed, choose(choice, rqid) { note((x) => x.choose(choice, rqid)); return battle.choose(choice, rqid); },
			controls(e) { note((x) => x.controls(e)); if (typeof battle.controls === 'function') return battle.controls(e); } };
	} };
}

// ---- the plain panel: names, HP, a log in words of one kind, the choices as buttons
async function plain(root, eng, name, back, why = '') {
	const battle = await eng.start({ name });
	root.innerHTML = '<div class="plain-top"><span class="plain-turn"></span><span class="plain-chance"></span></div><div class="plain-sides"><div class="plain-side" data-side="me"></div><div class="plain-side" data-side="bot"></div></div><div class="plain-log" role="log"></div><div class="plain-choices"></div><div class="plain-end"></div>';
	const q = (s) => root.querySelector(s), log = q('.plain-log'), choices = q('.plain-choices');
	const say = (text, cls) => { const p = document.createElement('div'); if (cls) p.className = cls; p.textContent = text; log.append(p); log.scrollTop = log.scrollHeight; };
	if (why) say(why, 'turn');
	if (battle.note) say(battle.note, 'turn');
	const mon = (ident) => ident.replace(/^p\d[a-z]?: /, ''), who = (ident) => (ident.startsWith(mine) ? 'me' : 'bot'), whose = (ident) => (who(ident) === 'me' ? mon(ident) : `the network's ${mon(ident)}`);
	let mine = 'p1', sentAt = 0;
	const active = { me: null, bot: null };
	const side = (w) => { const a = active[w]; q(`[data-side="${w}"]`).innerHTML = `<b></b><span></span>`; if (a) { q(`[data-side="${w}"] b`).textContent = `${w === 'me' ? battle.name : 'PokeZero'}: ${a.name}`; q(`[data-side="${w}"] span`).textContent = a.hp; } };
	function read(line) {
		const p = line.split('|'), k = p[1];
		if (k === 'turn') { q('.plain-turn').textContent = `Turn ${p[2]}`; say(`Turn ${p[2]}`, 'turn'); }
		else if (k === 'switch' || k === 'drag') { active[who(p[2])] = { name: p[3].split(',')[0], hp: p[4] }; side(who(p[2])); say(`${who(p[2]) === 'me' ? battle.name : 'PokeZero'} sent out ${p[3].split(',')[0]}.`); }
		else if (k === 'move') say(`${whose(p[2])} used ${p[3]}.`);
		else if (k === '-damage' || k === '-heal') { const a = active[who(p[2])]; if (a) { a.hp = p[3]; side(who(p[2])); } say(`  ${whose(p[2])}: ${p[3]}${p[4] ? ' (' + p[4].replace('[from] ', '').replace('item: ', '') + ')' : ''}`); }
		else if (k === 'faint') say(`${whose(p[2])} fainted.`);
		else if (k === '-supereffective') say('  It is super effective.');
		else if (k === '-resisted') say('  It is not very effective.');
		else if (k === '-immune') say(`  It does not affect ${whose(p[2])}.`);
		else if (k === '-crit') say('  A critical hit.');
		else if (k === '-miss') say(`  ${whose(p[2])} missed.`);
		else if (k === '-status') say(`  ${whose(p[2])}: ${p[3]}`);
		else if (k === '-boost' || k === '-unboost') say(`  ${whose(p[2])}: ${p[3]} ${k === '-boost' ? '+' : '-'}${p[4]}`);
		else if (k === '-weather' && p[2] !== 'none' && !p[3]) say(`  Weather: ${p[2]}`);
		else if (k === 'cant') say(`${whose(p[2])} cannot move (${p[3]}).`);
		else if (k === '-message' || k === 'message') say(p.slice(2).join('|'));
	}
	function ask(request, rqid) {
		choices.replaceChildren();
		if (request.wait) return;
		const add = (label, small, choice, off) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = label; if (small) { const s = document.createElement('small'); s.textContent = small; b.append(s); } b.disabled = !!off; b.onclick = () => { for (const x of choices.children) x.disabled = true; sentAt = performance.now(); battle.choose(choice, rqid); }; choices.append(b); };
		const act = request.active && request.active[0];
		if (act && !request.forceSwitch) act.moves.forEach((m, i) => add(m.move, m.maxpp ? `${m.pp}/${m.maxpp}` : '', `move ${i + 1}`, m.disabled || m.pp === 0));
		if (!act || !act.trapped) request.side.pokemon.forEach((p, i) => { if (!p.active && !/ fnt$/.test(p.condition)) add(`→ ${p.details.split(',')[0]}`, p.condition, `switch ${i + 1}`); });
		const f = document.createElement('button'); f.type = 'button'; f.textContent = 'Forfeit'; f.onclick = () => battle.forfeit(); choices.append(f);
	}
	(async () => {
		let open = null;
		for await (const event of battle.events) {
			if (event.type === 'lines') { if (sentAt) { q('.plain-turn').title = `the last turn took ${Math.round(performance.now() - sentAt)} ms`; sentAt = 0; } event.lines.forEach(read); }
			else if (event.type === 'request') { mine = event.request.side.id; open = event; ask(event.request, event.rqid); }
			else if (event.type === 'refused') { say(event.message); if (open) ask(open.request, open.rqid); }
			else if (event.type === 'thinking') q('.plain-chance').textContent = `Your chance ${Math.round(event.data.chance * 100)}%`;
			else if (event.type === 'end') {
				choices.replaceChildren();
				const end = q('.plain-end'), again = document.createElement('button'), leave = document.createElement('button');
				end.textContent = event.winner === 'visitor' ? 'You won. ' : event.winner === 'bot' ? 'PokeZero won. ' : 'A tie. ';
				again.type = leave.type = 'button'; again.textContent = 'Play again'; leave.textContent = 'Back';
				again.onclick = () => { root.replaceChildren(); plain(root, eng, name, back, why); }; leave.onclick = back; end.append(again, leave);
			}
		}
	})();
	return { destroy() { battle.close(); } };
}

// ---- private testing: forget the model; the stand-in's pace
$('forget').onclick = async () => { await forgetModels(); engine?.forgetBreakdown?.(); try { localStorage.removeItem('pz-browser-breakdown'); } catch { /* nothing kept */ } haveModel = null; heldEarlier = undefined; engine?.stop?.(); engine = null; show('name', false); show('battle', false); show('load', false); await begin(); }; // (a battle in hand stays in hand: it comes back when the network has been fetched again)
if (options.testing && options.hub && !options.first) {
	const pace = $('pace'), mark = (mbit) => { for (const b of pace.querySelectorAll('button')) b.setAttribute('aria-pressed', String(Number(b.dataset.mbit) === mbit)); };
	fetch(new URL('/_pace', options.hub)).then((r) => r.json()).then((j) => { show('pace'); mark(j.mbit); }).catch(() => {});
	for (const b of pace.querySelectorAll('button')) b.onclick = () => fetch(new URL(`/_pace?mbit=${b.dataset.mbit}`, options.hub), { method: 'POST' }).then((r) => r.json()).then((j) => mark(j.mbit)).catch(() => {});
}
await begin();
