// browser-engine.js: the engine contract (engine/README.md) with no server in the battle.
//
// The simulator, the bot's reader and encoder, and the network all run in one worker of the visitor's browser
// (bot-worker.js). This file starts that worker, hands it the network's file, and turns its messages into the
// contract's events. The bot's hidden team is in this browser; nothing here sends a battle anywhere.
//
// Works in a page. No dependencies but the files its options name.

import { boardFrom } from './board.js';
import { loadModel, plainly, STALL as QUIET } from './model-loader.js';

export class EngineError extends Error {
	// code: 'name' (not a usable name; `why` says which: 'letter', it has no letter or digit, or 'network', it is the
	// network's own name), 'unreachable' (a file the engine needs did not load, or the worker failed),
	// 'closed' (used after close)
	// reason, with every 'unreachable': 'download' (a file the engine needs did not download: its source did not
	// answer with it, the connection broke, or no bytes came for the stall limit. The engine has tried it again
	// already; a later try may mend it). Any other word is something another try at once does not mend: 'file' (a
	// file came and is not the one named), 'tables' (a model its tables do not fit), 'engine' (an error inside a
	// worker), 'stalled' (a worker that started and then said nothing for o.watch), 'stopped' (the caller's signal).
	// message: words a visitor may be shown. They never hold a full address (the page's own can carry a key in its
	// path): a file is named by its path under the page, and the uncut text goes to the console (plainWords).
	constructor(code, message, reason) { super(plainly('engine', message)); this.name = 'EngineError'; this.code = code; if (reason) this.reason = reason; }
}

// A name's id: the name as a board would show it (an accented letter keeps its letter, at most 18 letters, digits
// and single spaces), in lower case, without its spaces. A deal is kept here under it, and a host that deals keeps
// it under the same rule: two spellings the host takes for one name are
// one name here, and two it tells apart are two here.
const toId = (text) => String(text ?? '').normalize('NFKD').replace(/\s+/g, ' ').replace(/[^A-Za-z0-9 ]/g, '').replace(/ +/g, ' ').trim().slice(0, 18).trim().toLowerCase().replace(/ /g, '');

function channel() {
	const items = [], waiting = [];
	let done = false;
	return {
		push(value) { if (done) return; const w = waiting.shift(); if (w) w({ value, done: false }); else items.push(value); },
		end() { done = true; for (const w of waiting.splice(0)) w({ value: undefined, done: true }); },
		get ended() { return done; },
		[Symbol.asyncIterator]() { return this; },
		next() {
			if (items.length) return Promise.resolve({ value: items.shift(), done: false });
			if (done) return Promise.resolve({ value: undefined, done: true });
			return new Promise((resolve) => waiting.push(resolve));
		},
		return() { this.end(); return Promise.resolve({ value: undefined, done: true }); },
	};
}

// options:
//   worker    the address of bot-worker.js
//   pyodide   the folder with Pyodide and numpy (pyodide.js, pyodide.asm.wasm, python_stdlib.zip, the numpy wheel, …)
//   ort       the folder with ONNX Runtime Web (ort.wasm.min.js and its .wasm)
//   sim       the address of the simulator in one file (it defines PSSim)
//   bot       the folder with the bot: pokezero.zip, data.zip, browser_bot.py, net.json
//   model     a function (onProgress) => the network's file as bytes. The page's model loader, usually.
//   modelInfo { name, sha256 }: what the record of a game says the model was
//   models    in place of model and modelInfo: a shelf of several (model-loader.js, modelShelf). The engine then has
//             models(), fetchModel() and removeModel(); deal({ name, line }) and start({ name, line }) say which
//             lineage is wanted, and each answers `line`, the lineage it is for: a battle that is not over is
//             played on with the lineage it began with, whatever is asked for.
//   simulator what the record says the simulator was (its commit), where the host names no version
//   version   the VERSION a game is played on when the host that issues deals does not say (see "Versions" in the
//             README): { label, date, format, sets: { commit, sha256 }, mechanics: { commit },
//             simulator: { file, sha256, bytes }, tables }. Its packed simulator is fetched from `simulator.file`
//             (an address beside the page, or under `simBase`), used only if its size and sha256 are these, and
//             kept on the device by that sha256.
//   versions  the versions the model is offered on (each as above, with `reads`: the version whose tables the model
//             reads, `tables` being that version's, and `reads_revision` its mechanics commit). A deal on a
//             version that is not among them is refused.
//   threads   threads for the network (default 1; more only when the page is cross-origin isolated)
//   shows     { chance: 'live' | 'after' | 'never' (default 'live'), policy: 'after' | 'never' (default 'after'),
//               seat: 'locked' | 'after' | 'never' (default 'never') }
//   owed      a function (seeds) -> whether a finished game from these seeds has not reached the host yet (a page
//             that keeps such games to send again): a deal of those seeds is then not played a second time
//   bot name, format: botName (default "PokeZero"), format (default "gen3randombattle")
//   leave     true: giving up before a choice of his has been taken ends the events with { type: 'left' } and no
//             result, and the deal stands (for a screen that knows the event). Otherwise it is a loss, as ever.
//   warm      a recorded game to run once while loading, so the first move is not the slow one (optional)
//   keep      the local-storage key under which an unfinished battle is kept (default 'pz-browser-battle'; '' keeps none)
//   onUp      optional: told as a network is brought up and as it answers: ({ phase: 'trying' | 'ready' | 'answered'
//             | 'fell', line, model, ms, lost }). `ms` is counted from 'trying'; `lost` goes with 'fell' (see start()). For a page's own use; the engine sends
//             none of it anywhere.

// The battle this device keeps unfinished under `key`, as far as a page needs to know before any engine exists:
// { name } or null. (A page that goes straight back into a battle in hand asks this when it loads.)
export function keptBattle(key = 'pz-browser-battle') {
	try { const k = JSON.parse(localStorage.getItem(key)); return k && k.v === 1 && typeof k.name === 'string' && Array.isArray(k.input) && k.input.length >= 3 ? { name: k.name } : null; } catch { return null; }
}
export function browserEngine(options = {}) {
	const o = { threads: 1, botName: 'PokeZero', format: 'gen3randombattle', shows: {}, ...options };
	const shows = { chance: 'live', policy: 'after', beliefs: 'never', time: 'never', seat: 'never', breakdown: false, breakdownEarly: false, breakdownKeep: false, ...o.shows };
	shows.breakdown = shows.breakdown === true && shows.seat !== 'never'; // (it is made from what the seat's copy said: no copy, no breakdown)
	shows.breakdownKeep = shows.breakdownKeep === true && shows.breakdown; // (its results kept on this device for the most recent game: see `bk` below)
	shows.breakdownEarly = shows.breakdown && (shows.breakdownEarly === true || shows.breakdownEarly === 'paced') ? shows.breakdownEarly : false; // (its working out begun during the battle: nothing more is shown, and nothing sooner. 'paced': and two short moments are left to a hurried rhythm's press)
	const absolute = (address) => new URL(address, globalThis.location?.href).href;
	let worker = null, starting = null, failed = null, count = 0, statsWaiting = [];
	const battles = new Map(), replays = new Map(), resumes = new Map();
	// An unfinished battle is kept on the device as what rebuilds it: its seeds and every input so far. Nothing else.
	const KEY = o.keep === undefined ? 'pz-browser-battle' : o.keep; // '' keeps nothing
	// Versions. `known` are the versions this page may play (the model's, as the host lists them); with none named
	// there is one unnamed version and the simulator is `o.sim`, unverified, as before versions.
	const known = Array.isArray(o.versions) && o.versions.length ? o.versions : o.version ? [o.version] : [];
	const byLabel = (label) => known.find((v) => v.label === label) || null;
	const fallback = () => (o.version && byLabel(o.version.label)) || known[0] || null;
	// the version a kept battle was played on: the one it names; one kept before versions names its simulator's commit
	const versionOfKept = (k) => (known.length ? (k.version ? byLabel(k.version) : known.find((v) => v.mechanics.commit === k.simulator) || null) : null);
	const sameBuild = (k) => k && k.v === 1 && k.format === o.format && k.model === ((o.modelInfo || {}).sha256 || '') && (known.length ? !!versionOfKept(k) : k.simulator === (o.simulator || '')) && Array.isArray(k.input) && k.input.length >= 3;
	// A version's packed simulator: fetched, used only when its size and sha256 are the version's, kept on the device
	// by that sha256 (model-loader.js), and handed to the workers as an address of this page's own. One fetch a page.
	// A FILE THAT DID NOT DOWNLOAD IS TRIED AGAIN (o.again times, 2 unless given; 0.4 s, then 0.8 s apart) before
	// anything is called a failure: one fetch that breaks on a poor connection should not stop a game. Only a download
	// is tried again (`is` says which errors are one); a file that came and is wrong is refused at once, as before.
	// A FILE THAT GOES QUIET IS GIVEN UP (o.stall ms with no bytes, 15 s unless given; 0: never) and that counts as a
	// try: model-loader.js says why 15. The workers' own files cannot be watched byte by byte, so a worker that has
	// said nothing o.stall after it was made did not load. Once a worker has spoken, every file it asks for is under
	// the same limit inside it; o.watch (120 s) with no word from it at all is the last net, for what nobody foresaw.
	// So a start ends in a battle or in a failure: with a link that brings nothing, after (AGAIN + 1) x o.stall and
	// the pauses, 46.2 s, plus whatever of the start had to be done again; never later than o.watch after its last word.
	const STALL = o.stall === undefined ? QUIET : Math.max(0, o.stall | 0), WATCH = o.watch === undefined ? 120000 : Math.max(0, o.watch | 0);
	// (a worker whose own file hung leaves its request behind it, and the browser makes the next request for the same
	// address wait behind that one for longer than the limit: so after one has failed to load, each later worker is
	// made from an address of its own, the same file with a number after "?")
	let respawn = 0; const fresh = (url) => (respawn ? `${url}${url.includes('?') ? '&' : '?'}again=${respawn}` : url);
	const AGAIN = o.again === undefined ? 2 : Math.max(0, Math.min(4, o.again | 0)), pause = (n) => new Promise((r) => setTimeout(r, 400 * n));
	const again = async (f, is) => { for (let n = 0; ; n++) { try { return await f(n); } catch (error) { if (n >= AGAIN || !is(error)) throw error; await pause(n + 1); } } };
	const sims = new Map();
	function simOf(v) {
		if (!v || !v.simulator) return Promise.resolve(o.sim ? absolute(o.sim) : null);
		if (!sims.has(v.simulator.sha256)) {
			const t0 = Date.now();
			sims.set(v.simulator.sha256, again(() => loadModel({ name: 'simulator-' + v.label, source: { kind: 'origin', path: v.simulator.file }, sha256: v.simulator.sha256, bytes: v.simulator.bytes, replaces: [] }, { cacheName: 'pz-sim', base: o.simBase ? absolute(o.simBase) : globalThis.location?.href, stall: STALL }), (error) => !!error && error.code === 'unreachable')
				.then((got) => { simStats = { label: v.label, from: got.from, kept: got.kept, ms: Date.now() - t0 }; return URL.createObjectURL(new Blob([got.bytes], { type: 'text/javascript' })); },
					(error) => { sims.delete(v.simulator.sha256); throw new EngineError('unreachable', `The simulator of version ${v.label} could not be used: ${error.message}`, error && error.code === 'unreachable' ? 'download' : 'file'); }));
		}
		return sims.get(v.simulator.sha256);
	}
	let simStats = null, loaded = null; // loaded: the label of the version whose simulator the worker holds
	// what a battle and its record say of a version
	const said = (v) => (v ? { label: v.label, date: v.date || null, format: v.format || o.format, sets: v.sets, mechanics: v.mechanics, ...(v.reads && v.reads !== v.label ? { reads: v.reads, note: v.note || null } : {}) } : null);
	const kept = {
		get() { if (!KEY) return null; try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } },
		set(m) { if (!KEY) return; const v = m.version ? byLabel(m.version) : null; try { localStorage.setItem(KEY, JSON.stringify({ v: 1, format: o.format, model: (o.modelInfo || {}).sha256 || '', ...((o.modelInfo || {}).line ? { line: o.modelInfo.line } : {}), simulator: v ? v.mechanics.commit : o.simulator || '', ...(v ? { version: v.label } : {}), name: m.name, seeds: m.seeds, input: m.input, seat: m.seat })); } catch { /* no storage: the battle does not survive a reload */ } },
		clear() { if (!KEY) return; try { localStorage.removeItem(KEY); } catch { /* nothing kept */ } },
	};

	// One tab at a time. A kept battle is one record on the device: two tabs would each rebuild it, play on, and write
	// over each other's record. The first tab holds a lock for as long as it lives; a second is told, and can try again.
	let held = null, holding = null;
	const hold = () => {
		if (held || !KEY || !globalThis.navigator?.locks) return Promise.resolve(true);
		return (holding ||= new Promise((resolve) => {
			const giveUp = new AbortController(), timer = setTimeout(() => giveUp.abort(), o.lockWait || 2500); // a page being left lets go a moment after the next one asks
			navigator.locks.request('pz:' + KEY, { signal: giveUp.signal }, () => { clearTimeout(timer); resolve(true); return new Promise((release) => { held = release; }); }).catch(() => resolve(false));
		}).then((ok) => { holding = null; return ok; }));
	};
	const elsewhere = () => new EngineError('busy', 'PokeZero is open in another tab of this browser. Close that one, or play there.');

	// A dealt battle: the seeds a name will play next, kept on the device by name from the moment they are dealt until
	// that battle ends, so that coming back shows the same six. One at a time for each name; there is no dealing again.
	const DEALS = KEY ? KEY + '-deals' : '';
	const deals = {
		all() { if (!DEALS) return {}; try { return JSON.parse(localStorage.getItem(DEALS)) || {}; } catch { return {}; } },
		get(name) { const d = this.all()[toId(name)]; return d && seedsOk(d.seeds) ? d : null; },
		set(name, d) {
			if (!DEALS) return;
			const all = this.all(); all[toId(name)] = d;
			const names = Object.keys(all).sort((a, b) => (all[b].at || 0) - (all[a].at || 0)); // the twenty names dealt to last
			try { localStorage.setItem(DEALS, JSON.stringify(Object.fromEntries(names.slice(0, 20).map((n) => [n, all[n]])))); } catch { /* no storage here: the deal lasts as long as the page */ }
		},
		drop(name) { if (!DEALS) return; const all = this.all(); if (!(toId(name) in all)) return; delete all[toId(name)]; try { localStorage.setItem(DEALS, JSON.stringify(all)); } catch { /* nothing kept */ } },
	};
	const seedOk = (x) => Array.isArray(x) && x.length === 4 && x.every((n) => Number.isInteger(n) && n >= 0 && n <= 65535);
	const seedsOk = (x) => !!x && seedOk(x.battle) && seedOk(x.p1) && seedOk(x.p2);
	const here = new Map(); // deals made on this page, for a device that keeps nothing
	const dealFor = (name) => deals.get(name) || here.get(toId(name)) || null;
	// Entered: the visitor has pressed Play on this deal's battle and has not left it since. Kept with the deal, so a
	// reload goes straight back into the battle even before a first choice (deal() says `started`); "Leave" unsets it.
	const enter = (name, yes) => { const d = dealFor(name); if (!d || !!d.entered === yes) return; const e = { ...d, entered: yes, ...(yes && o.models && line ? { line } : {}) }; here.set(toId(name), e); deals.set(name, e); };

	// With a shelf of models: which lineage plays. Settled before anything that needs the model (and again when a
	// start names another lineage: the engine is stopped and comes up with that one).
	let line = null; const bot0 = o.bot;
	async function settle(wanted) {
		if (!o.models) return;
		const id = wanted || line || await o.models.first();
		const now = await o.models.playing(id); // throws for a lineage that is not on the shelf
		if (line !== null && (starting || worker) && (line !== id || (o.modelInfo || {}).sha256 !== now.sha256)) stop(); // another lineage, or this one's file has changed: it comes up again with that
		point(id, now);
	}
	// (the lineage that the engine is to bring up next: its file, its name, its bot folder)
	function point(id, now) {
		line = id;
		o.modelInfo = { name: now.model, sha256: now.sha256, line: id };
		o.model = (progress) => o.models.bytes(id, progress);
		o.bot = o.models.bot(id) || bot0; // (a lineage with a bot folder of its own, else the page's: never the folder of the lineage settled before)
	}
	// THE LINEAGE A NAME'S BATTLE IS ON, where it has one in hand: the lineage whose file the kept battle was played
	// with (a battle kept before lineages were named says only its file, and is found by it), else the lineage of the
	// deal he has entered. It goes before whatever is asked for: choosing another network never costs a battle, and
	// takes effect with the next one. null where nothing is in hand under that name.
	async function lineHeld(taken) {
		if (!o.models) return null;
		const ids = o.models.ids(), k = kept.get();
		if (k && toId(k.name) === toId(taken)) for (const id of ids) { let now = null; try { now = await o.models.playing(id); } catch { now = null; } if (now && now.sha256 === k.model) return id; }
		const d = dealFor(taken);
		return d && d.entered && ids.includes(d.line) ? d.line : null;
	}
	// A deal is kept with the lineage its six were last asked for (the host's count of the name's games is that
	// lineage's). The deal itself is the NAME's: the same six whichever lineage asks.
	const stamp = (taken, d) => { const e = o.models && line ? { ...d, line } : d; here.set(toId(taken), e); deals.set(taken, e); return e; };
	// THE NOTE OF TRYING. A network may be more than a device can hold: its browser then ends the page while the
	// network is brought up, which no code of the page's can catch, and a page that tried again at each load would
	// never get past it. So before any lineage but the first listed is brought up a note is kept on the device, and
	// taken away at that network's first answer, which the worker gives as it brings the network up (`prove`). A start that finds the note (one an earlier life of the page left:
	// never its own) does not try: the first listed plays,
	// and the battle says so (`fell`). The note then stands until a deal or a start has asked for another lineage
	// (the choice was put back) and that one is asked for again: only the visitor's choosing it anew tries it
	// again. fetchModel() and removeModel() take the note away too, and so does a failure the page lives to tell.
	const TRYING = KEY ? KEY + '-trying' : '';
	const trying = {
		get() { if (!TRYING) return null; try { const t = JSON.parse(localStorage.getItem(TRYING)); return t && typeof t.line === 'string' ? t : null; } catch { return null; } },
		set(t) { if (!TRYING) return; try { localStorage.setItem(TRYING, JSON.stringify(t)); } catch { /* kept nowhere: nothing to find at the next load */ } },
		clear(id) { if (!TRYING) return; try { if ((this.get() || {}).line === id) localStorage.removeItem(TRYING); } catch { /* nothing kept */ } },
	};
	let upAt = 0, triedHere = null; const told = (what) => { try { o.onUp?.(what); } catch { /* the page's own */ } };
	// (asked for another lineage after a fall: the choice was put back, and the next asking for that one is his own)
	const turned = (id) => { const t = trying.get(); if (t && t.state === 'fell' && id && id !== t.line) trying.set({ ...t, state: 'seen' }); };
	async function fallen(id) {
		const t = trying.get();
		if (!o.models || !id || !t || t.line !== id || id === o.models.ids()[0] || (t.state !== 'trying' && t.state !== 'fell')) return false;
		if (t.state === 'trying' && triedHere === id) return false; // (this page's own note, of a bringing up that is under way or done: only a note left by a page that did not live to take it away is a fall)
		let now = null; try { now = await o.models.playing(id); } catch { now = null; }
		return !!now && now.sha256 === t.sha256; // (another file of that lineage than the one that was tried is tried)
	}
	async function describe() {
		await settle();
		return { kind: 'browser', contract: 3, format: o.format, model: o.modelInfo || { name: '' }, shows, leave: !!o.leave, version: said(fallback()), versions: known.map(said),
			...((await shownNow()) ? { news: true } : {}) }; // (`news`: this engine tells what is new since the device's last visit; absent where the record of what was shown cannot be kept)
	}

	function fail(message, reason) {
		failed = new EngineError('unreachable', message, reason || 'engine');
		for (const b of battles.values()) b.events.end();
		for (const r of replays.values()) r.reject(failed);
		battles.clear(); replays.clear();
	}

	// Everything is downloaded and started here: the network's file, Python, the bot, the simulator.
	let wanted = null, contract = null; // wanted: the version the next battle is on (set by start() before it asks for ready())
	function ready(onProgress) {
		if (starting) return starting;
		failed = null; // (a start that failed is over: this is a new one)
		starting = (async () => {
			if (!(await hold())) throw elsewhere();
			if (o.models && !o.model) await settle();
			// (the note of trying stands for the lineage settled: it is not brought up. The first listed is, in its place,
			// and the start that follows says so, `fell`)
			if (o.models && line && !worker && await fallen(line)) { const first = o.models.ids()[0]; point(first, await o.models.playing(first)); }
			// (a file of the worker's own that did not download: the worker is put away and a new one started, `again`
			// above; TRY is how one start says so. The worker starts from nothing, so no half-made state is carried over.)
			const TRY = { reason: 'download' };
			return again((n) => boot(n, n >= AGAIN ? null : TRY).catch((error) => { if (error === TRY) { worker?.terminate(); worker = null; } throw error; }), (error) => error === TRY);
		})();
		async function boot(n, TRY) {
			let model, noted = false;
			// (the note of trying, for any lineage but the first listed: kept from the moment its file is in hand, or
			// being read from the device. Not while it downloads: a page left during a download says nothing of the device)
			const upLine = line, beyond = !!o.models && !!upLine && upLine !== o.models.ids()[0], mark = () => { if (beyond && !noted) { noted = true; triedHere = upLine; trying.set({ line: upLine, sha256: (o.modelInfo || {}).sha256 || '', state: 'trying', at: Date.now() }); } };
			upAt = performance.now(); told({ phase: 'trying', line: upLine, model: (o.modelInfo || {}).name || '' });
			if (beyond) { let now = null; try { now = await o.models.playing(upLine); } catch { now = null; } if (now && now.kept) mark(); }
			try { model = await o.model((p) => onProgress?.({ what: 'the network', ...p })); mark(); } catch (error) { throw new EngineError('unreachable', `The network could not be loaded: ${error.message}`, error && error.code === 'unreachable' ? 'download' : error && error.code === 'aborted' ? 'stopped' : 'file'); }
			const bytes = model instanceof Uint8Array ? model : new Uint8Array(model);
			const first = wanted || fallback(), sim = await simOf(first); // (the simulator of the version about to be played: checked before anything runs it)
			worker = new Worker(fresh(absolute(o.worker))); loaded = first ? first.label : null;
			let isUp = false, spoke = false, watch = null;
			// (the worker's file itself: nothing said o.stall after it was made, and it did not load. After its first word,
			// o.watch of silence is the last net.)
			const heard = () => { clearTimeout(watch); if (isUp) return; const ms = spoke ? WATCH : STALL; if (ms > 0) watch = setTimeout(() => (spoke ? stop('The engine stopped answering while it was starting.', 'stalled') : stop(`The engine's worker did not load: nothing came from it in ${STALL / 1000} s`, 'download')), ms); };
			let stop = () => {};
			const up = new Promise((resolve, reject) => {
				// (before it is ready a download that failed is tried again, unless this is the last try; anything else,
				// and everything once it is up, is a failure as before)
				stop = (message, reason) => { clearTimeout(watch); if (reason === 'download' && !spoke) respawn += 1; if (reason === 'download' && TRY && !isUp) return reject(TRY); fail(message, isUp ? 'engine' : reason); reject(failed); };
				worker.onerror = (e) => stop(`The engine's worker failed: ${e.message || 'it did not load'}`, e.message ? 'engine' : 'download'); // (a worker whose own file did not load says nothing; an error inside it has words)
				worker.onmessage = (message) => {
					const m = message.data;
					spoke = true; heard();
					if (m.type === 'progress') onProgress?.({ what: m.what, done: m.done, total: m.total, ...(n ? { again: n } : {}) });
					else if (m.type === 'ready') { isUp = true; clearTimeout(watch); told({ phase: 'ready', line, model: (o.modelInfo || {}).name || '', ms: Math.round(performance.now() - upAt) }); contract = m.contract || null; worker.postMessage({ type: 'tables', labels: heldTables() }); resolve(m); }
					else if (m.type === 'failed') {
						if (m.during === 'init') stop(`The engine could not start: ${m.message.split('\n')[0]}`, m.download === true ? 'download' : 'engine'); else if (m.during === 'replay' && replays.has(m.key)) { replays.get(m.key).reject(new Error(plainly('engine', m.message))); replays.delete(m.key); } else fail(`The engine stopped: ${m.message.split('\n')[0]}`);
					} else if (m.type === 'event') {
						const b = battles.get(m.id);
						if (!b) return;
						if (typeof m.event.message === 'string') m.event.message = plainly('engine', m.event.message); // (a refusal's or a failure's words are shown too)
						b.events.push(m.event);
						if (m.event.type === 'failed' && m.event.code === 'version') { b.events.end(); battles.delete(m.id); } // (the worker holds no tables for its version: nothing was started)
						else if (m.event.type === 'end') { kept.clear(); deals.drop(b.name); here.delete(toId(b.name)); b.events.end(); battles.delete(m.id); }
						else if (m.event.type === 'left') { kept.clear(); enter(b.name, false); b.events.end(); battles.delete(m.id); } // put away unplayed: its deal stands, and he has not entered it
					} else if (m.type === 'saved') { if (battles.has(m.id) && !m.input.some((l) => l.startsWith('>forcelose'))) kept.set({ ...m, version: (battles.get(m.id).version || {}).label }); } else if (m.type === 'resumed') { resumes.get(m.id)?.(m); resumes.delete(m.id);
					} else if (m.type === 'replayed') { replays.get(m.key)?.resolve(m.result); replays.delete(m.key); } else if (m.type === 'stats') statsWaiting.shift()?.(m.stats);
					else if (m.type === 'answered') { trying.clear(line); told({ phase: 'answered', line, model: (o.modelInfo || {}).name || '', ms: Math.round(performance.now() - upAt) }); } // (the network's first answer: it is on this device and works)
					else if (m.type === 'breakdown') breakdowns.get(m.key)?.(m);
					else if (m.type === 'breakdown-kept') bk.add(m);
				};
			});
			heard();
			worker.postMessage({ type: 'init', config: { pyodide: absolute(o.pyodide), ort: absolute(o.ort), sim, simLabel: loaded, bot: absolute(o.bot), model: bytes, modelInfo: o.modelInfo || null, stall: STALL,
				simulator: o.simulator || null, threads: o.threads, shows, leave: !!o.leave, botName: o.botName, format: o.format, warm: o.warm || null, prove: noted } }, [bytes.buffer]); // (prove: a note of trying was written for it: the network answers once as it comes up, and the note is taken away then)
			return up;
		}
		starting.catch(() => { starting = null; worker?.terminate(); worker = null; if (line) trying.clear(line); }); // (a failure the page lives to tell is told as one: the note of trying is for the page that does not live)
		return starting;
	}

	// THE VERSION GIVEN TO THE BOT, PER BATTLE. A model is played on a version only where the tables it reads are
	// that version's: what its own contract names (given by the worker once Python has it) against what the host
	// says of the version. `heldTables()` are the labels of the versions whose tables this page's bot package is,
	// by that comparison and nothing else; the worker is told them once, each battle names the one it is read with
	// (simFor), and the worker refuses a label it does not hold. A version with no tables has no model: refused.
	const reads = (v) => v.reads || v.label;
	const matches = (v) => !!(contract && v.tables && contract.showdown_revision === (v.reads_revision || v.mechanics.commit) && contract.belief_set_source_hash === v.tables.source_hash);
	const heldTables = () => [...new Set(known.filter(matches).map(reads))];
	function fits(v) {
		if (!v || !contract) return;
		if (!v.tables) throw new EngineError('version', `No model can be played on version ${v.label} here: it has no tables.`);
		const revision = v.reads_revision || v.mechanics.commit;
		if (contract.showdown_revision !== revision || contract.belief_set_source_hash !== v.tables.source_hash) throw new EngineError('unreachable', `This model cannot be played on version ${v.label}: its tables are not that version\u2019s.`, 'tables');
	}

	// A name is THE NAME AS A BOARD SHOWS IT, by one rule on the page and on the host that keeps the board, so the two
	// never disagree about a name: letters, digits and single spaces, at most 18; an accented letter keeps its letter
	// ("Zo\u00eb" is "Zoe"); anything else is dropped. (That takes out what the protocol uses as punctuation too: the
	// name goes into the battle's own lines.)
	// cleanName(text) -> { name, why }: the name a battle would be dealt under, or name '' and why it is not one
	// ('letter': no letter or digit in it; 'network': the network's own). Nothing is asked of anyone for it.
	function cleanName(wanted) {
		const name = String(wanted ?? '').normalize('NFKD').replace(/\s+/g, ' ').replace(/[^A-Za-z0-9 ]/g, '').replace(/ +/g, ' ').trim().slice(0, 18).trim();
		if (!/[a-z0-9]/i.test(name)) return { name: '', why: 'letter' };
		if (toId(name) === toId(o.botName)) return { name: '', why: 'network' };
		return { name, why: '' };
	}
	function nameOf(wanted) {
		const c = cleanName(wanted);
		if (!c.name) { const refused = new EngineError('name', c.why === 'network' ? 'That is the network\u2019s name.' : 'A name needs a letter.'); refused.why = c.why; throw refused; }
		return c.name;
	}

	// deal({ name }): the six this name will play next, before anything but the simulator is on the device.
	//   -> { id, team, started, seeds: 'issued' | 'own' }
	// `team` is the visitor's first request's `side.pokemon`. `start({ name })` then plays exactly that battle, and so
	// does a reload: the seeds are kept by name until the battle ends. `started` says he has entered it (Play was
	// pressed and he has not left it since: start() brings it back where it stood, at its first turn if he has not
	// chosen yet); `chosen` says a choice of his has been taken in it (from then giving up is a loss). There is no dealing again: the same name gets the same six until
	// that battle is finished or given up; another name gets another deal. Where the host issues seeds (`deals`, an
	// address) they are the host's, and it gives the same ones back for a name whose battle is unfinished; where it
	// does not answer, they are drawn here ('own').
	const teams = new Map();
	async function teamOf(seeds, name, v = null) {
		const id = idOf(seeds) + (v ? '@' + v.label : '');
		if (teams.has(id)) return teams.get(id);
		const sim = await simOf(v);
		return again(() => new Promise((resolve, reject) => {
			const dealer = new Worker(fresh(o.dealWorker ? absolute(o.dealWorker) : new URL('deal-worker.js', absolute(o.worker)).href));
			const done = (f, v) => { clearTimeout(timer); clearTimeout(hello); dealer.terminate(); f(v); };
			const timer = setTimeout(() => done(reject, new EngineError('unreachable', 'The simulator took too long to load.', 'engine')), o.dealTimeout || 30000);
			// (its own file: it says "up" the moment it runs; nothing in o.stall, and it did not load)
			const hello = STALL > 0 ? setTimeout(() => { respawn += 1; done(reject, new EngineError('unreachable', `The simulator could not be loaded: nothing came from its worker in ${STALL / 1000} s`, 'download')); }, STALL) : null;
			dealer.onerror = (e) => { if (!e.message) respawn += 1; done(reject, new EngineError('unreachable', `The simulator could not be loaded: ${e.message || 'it did not load'}`, e.message ? 'engine' : 'download')); }; // (a worker whose file did not load says nothing)
			dealer.onmessage = (message) => { const m = message.data; if (m.type === 'up') clearTimeout(hello); else if (m.type === 'dealt') { teams.set(id, m.team); done(resolve, m.team); } else done(reject, new EngineError('unreachable', `The simulator could not deal: ${m.message}`, 'engine')); };
			dealer.postMessage({ key: id, sim, format: (v && v.format) || o.format, name, botName: o.botName, seeds, hello: true });
		}), (error) => !!error && error.reason === 'download');
	}
	// The host's deal: its seeds and the version it chose for them (the model's default; `asked`, a label, only where
	// the model is offered on it). A version the host names that this page does not know the model on is refused
	// here. null: the host does not issue (or did not answer): seeds are drawn here, on the page's own default version.
	async function issued(name, asked) {
		if (!o.deals) return null;
		let r;
		// (a host that takes the question and says nothing is a host that did not answer: given up after o.stall)
		const quit = new AbortController(), limit = STALL > 0 ? setTimeout(() => quit.abort(), STALL) : null;
		try { r = await fetch(absolute(o.deals), { method: 'POST', headers: { 'content-type': 'application/json' }, signal: quit.signal, body: JSON.stringify({ name, model: (o.modelInfo || {}).name || '', ...(asked ? { version: asked } : {}) }) }); } catch { clearTimeout(limit); return null; }
		if (r.status === 409) { let why = ''; try { why = (await r.json()).why; } catch { /* no reason given */ } clearTimeout(limit); throw new EngineError('version', why || 'That version is not offered.'); }
		let a = null; try { a = r.ok ? await r.json() : null; } catch { a = null; }
		clearTimeout(limit);
		if (!a || !seedsOk(a.seeds)) return null;
		let v = null;
		if (a.version && typeof a.version.label === 'string') {
			v = byLabel(a.version.label);
			if (!v || !v.simulator || !a.version.simulator || v.simulator.sha256 !== a.version.simulator.sha256 || v.mechanics.commit !== a.version.mechanics.commit) throw new EngineError('version', `The host deals version ${a.version.label}, which this page does not have for this model. Load the page again.`);
		}
		// (`games`: how many games this NAME has on the host's board, where the host says so; a count of the name's games, whoever played them)
		return { seeds: { battle: a.seeds.battle, p1: a.seeds.p1, p2: a.seeds.p2 }, version: v ? v.label : null, ...(Number.isInteger(a.games) && a.games >= 0 ? { games: a.games } : {}) };
	}
	// a deal's version: the one kept with it; one kept before versions was on the page's default
	const versionOfDeal = (d) => (known.length ? (d && d.version && byLabel(d.version)) || fallback() : null);
	// (o.owed(seeds): the page still owes the host the game it played from these seeds (engine/outbox.js). The host
	// then gives the same deal again, having kept no game from it yet: it is not played twice. The battle is from
	// seeds of the page's own until the host has that game.)
	const dealNow = async (taken, asked) => { const got = await issued(taken, asked), given = got && typeof o.owed === 'function' && o.owed(got.seeds) ? null : got, mine = asked && known.length ? byLabel(asked) : null;
		if (asked && known.length && !mine) throw new EngineError('version', `Version ${String(asked).slice(0, 12)} is not one this model is offered on.`); // (seeds of the page's own: an asked version is the one played, or nothing is dealt)
		const v = given && given.version ? given.version : ((mine || fallback() || {}).label || null); return { seeds: given ? given.seeds : { battle: draw(), p1: draw(), p2: draw() }, how: given ? 'issued' : 'own', at: Date.now(), ...(v ? { version: v } : {}), ...(given && Number.isInteger(given.games) ? { games: given.games } : {}) }; };
	// deal({ name, version }): `version` (a label) asks the host for that version; it is given only where the model
	// is offered on it. The answer says which version the six are of.
	// deal({ name, line }), with a shelf of models: `line` is the lineage wanted. The answer says `line`, the lineage
	// the six are for: the one wanted, but for a battle in hand, which is on its own (lineHeld). The six are the
	// name's and do not change with the lineage; `games` is asked again for another lineage than they were shown for.
	async function deal({ name, version: asked, line: lineAsked } = {}) {
		const taken = nameOf(name);
		if (o.models) { turned(lineAsked); await settle((await lineHeld(taken)) || lineAsked); } // (a deal brings no network up: the note of trying is start()'s to heed)
		const says = o.models ? { line } : {};
		const k = kept.get();
		if (k && toId(k.name) === toId(taken) && sameBuild(k)) { // the battle he is in
			const d = dealFor(taken), v = versionOfKept(k);
			const chosen = k.input.some((l) => l.startsWith('>p1 '));
			return { id: idOf(k.seeds), team: await teamOf(k.seeds, k.name, v), started: chosen || !d || JSON.stringify(d.seeds) !== JSON.stringify(k.seeds) || !!d.entered, chosen, seeds: d && JSON.stringify(d.seeds) === JSON.stringify(k.seeds) ? d.how : 'own', version: said(v), ...says };
		}
		let d = dealFor(taken);
		// (a page that keeps games to send again, o.owed: a deal of the page's own that he has not entered gives way to
		// the host's as soon as the host deals this name a new one, which it does once it has the game that was owed)
		if (d && d.how === 'own' && !d.entered && typeof o.owed === 'function' && o.deals) { const again = await dealNow(taken, asked).catch(() => null); if (again && again.how === 'issued') d = stamp(taken, again); }
		if (!d) d = stamp(taken, await dealNow(taken, asked));
		else if (o.models && !d.entered && (d.line || o.models.ids()[0]) !== line) {
			// (the six were last shown for another lineage: the host is asked again, which gives the same six and this
			// lineage's count of the name's games; where it does not answer the six stand and no count is said)
			const again = d.how === 'issued' && o.deals ? await dealNow(taken, asked).catch(() => null) : null;
			if (again && again.how === 'issued') d = again; else { d = { ...d }; delete d.games; }
			d = stamp(taken, d);
		}
		const v = versionOfDeal(d);
		return { id: idOf(d.seeds), team: await teamOf(d.seeds, taken, v), started: !!d.entered, chosen: false, seeds: d.how, version: said(v), ...(Number.isInteger(d.games) ? { games: d.games } : {}), ...says };
	}

	// start({ name, seeds }): seeds { battle, p1, p2 } plays a known battle again (the record of a game holds them).
	// With no seeds, an unfinished battle kept on this device under the same name is rebuilt first (resumed: true):
	// after a reload or a closed tab the visitor is back at the turn they were on. If it cannot be rebuilt exactly
	// (another model or simulator than it was played on), it is dropped, a new battle starts, and `note` says so.
	// With no seeds and nothing unfinished, the battle is the one dealt to this name (deal()), if one was.
	const draw = () => Array.from(crypto.getRandomValues(new Uint16Array(4))); // a seed, as the simulator takes it
	const idOf = (seeds) => { let h = 2166136261; for (const c of JSON.stringify([seeds.battle, seeds.p1, seeds.p2])) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return 'local-' + (h >>> 0).toString(16).padStart(8, '0'); };
	async function start({ name, seeds, line: lineWanted, version: asked } = {}) {
		const taken = nameOf(name);
		if (asked && known.length && !byLabel(asked)) throw new EngineError('version', `Version ${String(asked).slice(0, 12)} is not one this model is offered on.`); // never guessed
		let fell = null, fellFile = '';
		if (o.models) {
			turned(lineWanted);
			const want = (seeds ? null : await lineHeld(taken)) || lineWanted; // (a battle in hand is played on with the lineage it began with)
			// (the note of trying stands for it: it is not tried; the first listed plays, and the battle says so)
			if (await fallen(want)) { fell = { from: want, why: 'device' }; fellFile = trying.get().sha256 || ''; trying.set({ ...trying.get(), state: 'fell' }); await settle(o.models.ids()[0]); { const d = dealFor(taken); if (d) stamp(taken, d); } /* (a deal entered on the lineage that fell is this one's now) */ } else await settle(want);
		}
		const playsOn = o.models ? line : null;
		// the version this battle is on: the kept battle's, the deal's, or the page's default
		{ const k0 = seeds ? null : kept.get(), d0 = dealFor(taken); wanted = (k0 && toId(k0.name) === toId(taken) && sameBuild(k0) ? versionOfKept(k0) : versionOfDeal(d0)) || fallback(); }
		await ready();
		if (failed) throw failed;
		if (!(await hold())) throw elsewhere();
		breaking?.stop('battle'); // (a breakdown never costs a battle)
		for (const old of battles.values()) old.close(); // one battle at a time
		// The worker is spoken to by a key of this page's own. The battle's id is made from its seeds, which are kept
		// with its inputs: a battle brought back after a reload has the id it had, and the next battle another.
		let key = `k${++count}`, events = channel(), resumed = false, note, fresh = seeds || null, id, version = null;
		let closed = false;
		let k = seeds ? null : kept.get();
		// A battle he has not chosen in has nothing to bring back: it begins again from its seeds, which stay his deal.
		if (k && toId(k.name) === toId(taken) && sameBuild(k) && seedsOk(k.seeds) && !k.input.some((l) => l.startsWith('>p1 '))) {
			const d = dealFor(taken);
			if (!d || JSON.stringify(d.seeds) !== JSON.stringify(k.seeds)) { const kv = versionOfKept(k), mine = { seeds: k.seeds, how: 'own', at: Date.now(), ...(kv ? { version: kv.label } : {}) }; stamp(taken, mine); }
			kept.clear(); k = null;
		}
		if (k && toId(k.name) === toId(taken) && sameBuild(k)) {
			const holder = { events, close() {} }; battles.set(key, holder);
			const kv = versionOfKept(k); fits(kv); holder.version = said(kv);
			const answer = await new Promise((resolve) => { resumes.set(key, resolve); setTimeout(() => resolve({ ok: false, why: 'it took too long' }), o.resumeTimeout || 60000 + 1500 * k.input.length); simFor(kv).then((sim) => worker.postMessage({ type: 'start', id: key, name: k.name, seeds: k.seeds, resume: k.input.slice(3), seat: Array.isArray(k.seat) ? k.seat : null, early: earlyFor(kv), kept: earlyFor(kv) ? bk.of(seedOf(k.seeds), sigOf(askFor(kv))) : null, hidden: !!globalThis.document?.hidden, ...sim }), () => resolve({ ok: false, why: 'the simulator could not be used' })); });
			if (answer.ok) version = kv;
			if (answer.ok) { resumed = true; id = idOf(k.seeds); note = 'Your battle was brought back.'; } else {
				battles.delete(key); worker.postMessage({ type: 'close', id: key }); kept.clear(); deals.drop(k.name); here.delete(toId(k.name)); // that deal is spent: it cannot be played on
				key = `k${++count}`; events = channel(); note = 'The last battle could not be brought back. This is a new one.';
			}
		} else if (k && !seeds) {
			// A battle under another name is given up by starting under this one. One kept by another model or simulator
			// cannot be played on by this one: it is dropped, and the visitor is told, never left to wonder.
			kept.clear();
			// (his own battle on the lineage that fell: it is given up, and `fell.lost` says so where he had chosen in it; the
			// screen has the words for that, and no note is said here)
			if (fell && toId(k.name) === toId(taken) && k.model === fellFile) { if (Array.isArray(k.input) && k.input.some((l) => l.startsWith('>p1 '))) fell.lost = true; }
			else if (!sameBuild(k)) note = 'The last battle was played on an earlier version of the network and could not be brought back. This is a new one.';
		}
		if (!resumed) {
			// the battle dealt to this name; or, with none dealt, one drawn now and kept as its deal (so a reload before
			// the first choice shows the same six)
			if (!fresh) { let d = dealFor(taken); if (!d) d = stamp(taken, await dealNow(taken, asked)); fresh = d.seeds; version = versionOfDeal(d); } // (a start with no deal before it is dealt the same way)
			else version = asked ? byLabel(asked) : fallback(); // given seeds (a recorded game): on the version asked for, or the default
			id = idOf(fresh); fits(version);
		}
		if (!seeds) enter(resumed ? k.name : taken, true); // he is in it now: a reload goes straight back, before a first choice too
		const battle = {
			id, name: resumed ? k.name : taken, resumed, note, events,
			...(playsOn ? { line: playsOn } : {}), // the lineage it is played on (with a shelf of models)
			...(fell ? { fell } : {}), // { from, why, lost? }: the lineage asked for was not tried (the note of trying), and this one plays in its place; `lost`: a battle in hand on it was given up for that
			version: said(version), // what it is played on (null where the host names no versions)
			chosen: resumed, // a choice of his was taken in this battle before now (giving up is a loss, not "Leave")
			// (the screen's word that a request's buttons are on show, or covered again: the paced background reads his rhythm from it)
			controls(told) { if (!closed && !events.ended && told && shows.breakdownEarly) worker.postMessage({ type: 'controls', id: key, rqid: told.rqid, shown: told.shown === true, at: performance.timeOrigin + performance.now() }); }, // (the time is taken HERE, on the clock choose() uses and the worker counts by: the screen's own `at` is a wall clock's, which steps when a laptop wakes or its clock is set, and a think measured across two clocks is then wrong for the rest of the page's life)
			choose(choice, rqid) { if (!closed && !events.ended) worker.postMessage({ type: 'choose', id: key, choice: String(choice), rqid, at: performance.timeOrigin + performance.now() }); },
			forfeit() { if (!closed && !events.ended) worker.postMessage({ type: 'forfeit', id: key }); },
			close() { if (closed) return; closed = true; battles.delete(key); events.end(); worker?.postMessage({ type: 'close', id: key }); },
		};
		battles.set(key, battle);
		if (fell) told({ phase: 'fell', line: fell.from, ...(fell.lost ? { lost: true } : {}) });
		if (!resumed) bk.clear(); // (another battle: what was kept of the last one's breakdown goes)
		if (!resumed) worker.postMessage({ type: 'start', id: key, name: taken, seeds: fresh, early: earlyFor(version), hidden: !!globalThis.document?.hidden, ...(await simFor(version)) });
		return battle;
	}

	// What the worker is told of a battle's version: what its record will say, and the simulator to run it on where
	// that is not the one the worker holds.
	async function simFor(v) {
		if (!v) return {};
		const out = { version: { label: v.label, format: v.format || o.format, commit: v.sets.commit, sets_sha256: v.sets.sha256, mechanics: v.mechanics.commit, tables: reads(v) } };
		if (loaded !== v.label) { out.sim = await simOf(v); out.simLabel = v.label; loaded = v.label; }
		return out;
	}

	// Development, not part of the contract: a recorded game's lines through the bot; time and memory so far.
	async function replay(game) {
		await ready();
		const key = `r${++count}`;
		return new Promise((resolve, reject) => { replays.set(key, { resolve, reject }); worker.postMessage({ type: 'replay', key, game }); });
	}
	// ---- THE BREAKDOWN (engine/README.md, "The breakdown"): a finished battle's record worked through in the worker,
	// one locked choice after another. One at a time. It is offered where the page says so (shows.breakdown). It does
	// not start while a battle is being played; it stops when one starts, when a model is fetched, or when told; and
	// while the page is hidden it waits, and goes on from where it was (the same stream: the screen sees a pause).
	// `when`: something of the page's to wait for before any working out (its game filed or queued).
	const breakdowns = new Map(); let breaking = null;
	// KEPT ON THIS DEVICE, FOR THE MOST RECENT GAME ONLY (the page's `shows.breakdownKeep`), so that a reload does not
	// lose what was worked out. One note in local storage (`keepBreakdown`, 'pz-browser-breakdown' unless given; ''
	// keeps none): the choices' heavy parts as the worker gives them out, and, once a breakdown is whole, its entries.
	// It is held to the game it was made for: the battle's seeds, the options it was asked with (the tables read and
	// the simulator's version among them), the model's checksum and BDV, the breakdown's own version; each heavy part
	// to every input before its round (the worker's check, as it takes it back), the whole breakdown to the mark of
	// all the battle's inputs. Whatever does not match is dropped and worked out afresh, never shown. It is replaced
	// by the next battle, dropped after seven days, and removed by forgetBreakdown() (the page's "forget"). A store
	// that is full or refused keeps nothing and says nothing. It is sent nowhere: it is no part of a game's record.
	const BDV = 2, WEEK = 7 * 86400000, BK = shows.breakdownKeep ? (o.keepBreakdown === undefined ? 'pz-browser-breakdown' : o.keepBreakdown) : '';
	const askFor = (v) => ({ ...(o.breakdown || {}), ...(v ? { reads: reads(v), simLabel: v.label } : {}), keep: !!BK });
	const seedOf = (x) => JSON.stringify([x.battle, x.p1, x.p2]); // (as the worker's bdSeed)
	const sigOf = (a) => JSON.stringify([Number.isFinite(a.band) ? a.band : null, Number.isFinite(a.cap) ? a.cap : null, Number.isFinite(a.least) ? a.least : null, a.reads || null, a.simLabel || null]); // (as the worker's bdSig)
	const markOf = (lines) => { let h = 2166136261; for (const text of lines) { for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } h ^= 10; h = Math.imul(h, 16777619) >>> 0; } return h; }; // (as the worker's bdMark)
	const bk = {
		read() { if (!BK) return null; try { const k = JSON.parse(localStorage.getItem(BK)); if (!k) return null; if (k.v !== 1 || k.bd !== BDV || typeof k.seed !== 'string' || typeof k.sig !== 'string' || k.model !== ((o.modelInfo || {}).sha256 || '') || !(Date.now() - k.at < WEEK) || !Array.isArray(k.heavy)) { localStorage.removeItem(BK); return null; } return k; } catch { return null; } },
		write(k) { if (!BK) return; try { localStorage.setItem(BK, JSON.stringify({ ...k, at: Date.now() })); } catch { try { localStorage.removeItem(BK); } catch { /* nothing kept */ } } },
		clear() { if (!BK) return; try { localStorage.removeItem(BK); } catch { /* nothing kept */ } },
		of(seed, sig) { const k = bk.read(); return k && k.seed === seed && k.sig === sig ? k : null; },
		fresh(seed, sig) { return { v: 1, bd: BDV, seed, sig, model: (o.modelInfo || {}).sha256 || '', heavy: [], whole: null }; },
		add(m) { if (!BK || m.bd !== BDV || !Array.isArray(m.one)) return; const k = bk.of(m.seed, m.sig) || bk.fresh(m.seed, m.sig); k.heavy = k.heavy.filter((x) => x[0] !== m.one[0]); k.heavy.push(m.one); k.whole = null; bk.write(k); },
	};
	// DURING A BATTLE (the page's `shows.breakdownEarly`): the worker works out each locked choice's samples in the
	// background as the battle goes, and keeps them in its own memory; the call below then finds them there. Nothing
	// is shown sooner and no call changes. `earlyFor`: what the worker is told at a battle's start, the same options
	// the battle's own breakdown will be asked with (so what was worked out is what is asked for). A hidden page is
	// told to the worker, and the background waits.
	const earlyFor = (v) => (shows.breakdownEarly ? { ...askFor(v), pace: typeof shows.breakdownEarly === 'string' ? shows.breakdownEarly : '' } : null);
	if (shows.breakdownEarly && globalThis.document) globalThis.document.addEventListener('visibilitychange', () => worker?.postMessage({ type: 'breakdown-hidden', hidden: globalThis.document.hidden }));
	const choicesOf = (record) => ((record && record.thinking) || []).filter((t) => t && t.kind === 'seat' && t.data && Array.isArray(t.data.options)).sort((a, b) => a.data.rqid - b.data.rqid).map((t) => {
		const d = t.data, name = (x) => (x ? { kind: x.kind, name: x.name } : null), played = Number.isInteger(d.played) ? d.options[d.played] : null;
		return { rqid: d.rqid, turn: t.turn, decision: t.decision, forced: !!d.forced, ...(d.options.length === 1 ? { only: true } : {}), his: name(played), pick: name(d.options[d.top]), matched: Number.isInteger(d.played) && d.played === d.top, before: d.chance };
	});
	// A kept entry is given back only if it is as this engine makes one: the choice's own number, and every field the
	// screen reads of the kind it is made with. A store that was damaged, or written by something else, is no reason
	// for an end screen that cannot be drawn: one entry that is not well made and the whole note is dropped, and the
	// breakdown is worked out afresh.
	const wellMade = (e, c) => { const num = (v) => typeof v === 'number' && Number.isFinite(v), orNull = (v) => v === null || v === undefined || num(v), text = (v) => typeof v === 'string' && v.length <= 80, said = (v) => !!v && typeof v === 'object' && !Array.isArray(v) && text(v.kind) && text(v.name) /* a choice as the record names it: { kind, name } */, part = (v, both) => !!v && typeof v === 'object' && !Array.isArray(v) && num(v.his) && (both ? num(v.pick) : v.pick === undefined || num(v.pick));
		if (!e || typeof e !== 'object' || Array.isArray(e) || e.rqid !== c.rqid || !num(e.turn) || typeof e.forced !== 'boolean' || !orNull(e.before) || !(orNull(e.decision) || text(e.decision))) return false;
		if ((e.only === true) !== (c.only === true && e.state === 'only')) return false; // (a one-option choice has its own entry, and no other choice has one)
		if (e.state === 'only') return said(e.his) && said(e.pick) && e.matched === true && e.grade === null && orNull(e.after);
		if (e.state === 'could-not') return text(e.why) && (e.grade === null || e.grade === 'matched') && (e.his === undefined || said(e.his)) && (e.pick === undefined || said(e.pick)) && (e.matched === undefined || typeof e.matched === 'boolean');
		return e.state === 'done' && said(e.his) && said(e.pick) && typeof e.matched === 'boolean' && part(e.expected, !e.matched) && part(e.band, !e.matched) && num(e.worth) && num(e.within) && orNull(e.after) && orNull(e.luck) && typeof e.lucky === 'boolean'
			&& (e.marks === undefined || (Array.isArray(e.marks) && e.marks.length <= 40 && e.marks.every((m) => !!m && typeof m === 'object' && text(m.kind) && text(m.side) && (m.what === undefined || text(m.what)))))
			&& [null, 'matched', 'below', 'above'].includes(e.grade) && num(e.samples); };
	const summaryOf = (entries) => { const count = (f) => entries.filter(f).length;
		return { n: entries.length, matched: count((e) => e.grade === 'matched'), below: count((e) => e.grade === 'below'), above: count((e) => e.grade === 'above'), none: count((e) => e.state === 'done' && e.grade === null), only: count((e) => e.state === 'only'), couldNot: count((e) => e.state !== 'done' && e.state !== 'only'),
			lucky: entries.filter((e) => e.lucky).sort((a, b) => Math.abs(b.luck) - Math.abs(a.luck)).slice(0, 3).map((e) => ({ rqid: e.rqid, turn: e.turn, luck: e.luck, marks: e.marks })) }; };
	function breakdown(record, { when } = {}) {
		const events = channel(), job = { entries: [], n: 0, key: null, over: false }, doc = globalThis.document || null;
		const finish = (event) => { if (job.over) return; job.over = true; if (job.key) breakdowns.delete(job.key); if (breaking === job) breaking = null; doc?.removeEventListener('visibilitychange', seen); events.push(event); events.end(); };
		const stop = (why = 'asked') => { if (job.over) return; if (job.key) worker?.postMessage({ type: 'breakdown-stop', why }); finish({ type: 'stopped', why }); };
		const go = () => {
			if (job.over || job.key || !job.may || (doc && doc.hidden)) return; // (hidden: it waits; `seen` starts it)
			if (!worker) return finish({ type: 'stopped', why: 'model' });
			const key = job.key = `b${++count}`, v = record.version && known.length ? byLabel(record.version.label) : null;
			breakdowns.set(key, (m) => {
				if (job.over || job.key !== key) return;
				if (m.entry) { job.entries.push(m.entry); events.push({ type: 'entry', k: job.entries.length, n: job.n, entry: m.entry }); }
				else if (m.done) { if (BK && job.entries.length === job.n) { const seed = seedOf(record.seed), sig = sigOf(askFor(v)), k = bk.of(seed, sig) || bk.fresh(seed, sig); k.whole = { log: markOf(record.inputLog), n: job.n, entries: job.entries }; k.heavy = []; bk.write(k); } // (whole: kept as it is, in place of its parts)
					finish({ type: 'done', summary: summaryOf(job.entries), timings: m.timings /* (development: not the contract's) */ }); }
				else if (m.failed) finish({ type: 'failed', code: m.failed === 'record' || m.failed === 'pairing' ? 'record' : m.failed === 'version' ? 'version' : 'error' });
				else if (m.stopped) { breakdowns.delete(key); job.key = null; if (m.stopped === 'hidden') { if (!doc || !doc.hidden) go(); } else finish({ type: 'stopped', why: m.stopped }); }
			});
			worker.postMessage({ type: 'breakdown', key, record, options: { from: job.entries.length, ...askFor(v), kept: bk.of(seedOf(record.seed), sigOf(askFor(v))) } });
		};
		const seen = () => { if (job.over) return; if (doc.hidden) { if (job.key) worker?.postMessage({ type: 'breakdown-stop', why: 'hidden' }); } else go(); };
		job.stop = stop;
		(async () => {
			try {
				if (!shows.breakdown) return finish({ type: 'failed', code: 'off' });
				const choices = choicesOf(record); job.n = choices.length;
				if (!record || !record.seed || !Array.isArray(record.inputLog) || !choices.length) return finish({ type: 'failed', code: 'record' });
				if (record.version && known.length && !byLabel(record.version.label)) return finish({ type: 'failed', code: 'version' }); // never worked out on another version than it was played on
				if (breaking) breaking.stop('asked');
				breaking = job;
				events.push({ type: 'choices', n: choices.length, choices }); // what the record itself says of each choice: at once, ahead of any working out
				// this very game's whole breakdown, kept on the device (a reload at its end): given at once, with nothing worked out and nothing waited for
				{ const v = record.version && known.length ? byLabel(record.version.label) : null, k = bk.of(seedOf(record.seed), sigOf(askFor(v))), w = k && k.whole;
					if (w && w.log === markOf(record.inputLog) && w.n === choices.length && Array.isArray(w.entries) && w.entries.length === choices.length) {
						if (w.entries.every((e, i) => wellMade(e, choices[i]))) {
							w.entries.forEach((entry, i) => { job.entries.push(entry); events.push({ type: 'entry', k: i + 1, n: job.n, entry }); });
							return finish({ type: 'done', summary: summaryOf(job.entries), timings: { kept: true } }); }
						bk.clear(); } } // (this game's note, with an entry that is not well made: dropped whole, and worked out afresh below)
				if (when) await Promise.resolve(when).catch(() => {});
				if (job.over) return;
				if (battles.size) return finish({ type: 'stopped', why: 'battle' });
				// The engine is not started for this. But one that is starting is waited for: after a reload at the end of a
				// battle the end comes back from what the device kept, before the worker is there, and the breakdown asked
				// for at that moment is the same one that would be given a second later.
				if (failed || (!worker && !starting)) return finish({ type: 'stopped', why: 'model' });
				try { await starting; } catch { return finish({ type: 'stopped', why: 'model' }); }
				if (job.over) return;
				if (!worker || failed) return finish({ type: 'stopped', why: 'model' });
				if (battles.size) return finish({ type: 'stopped', why: 'battle' });
				doc?.addEventListener('visibilitychange', seen);
				job.may = true; go();
			} catch { finish({ type: 'failed', code: 'error' }); }
		})();
		return { events, stop };
	}
	async function stats() {
		await ready();
		return new Promise((resolve) => { statsWaiting.push((x) => resolve({ ...x, simulator: simStats })); worker.postMessage({ type: 'stats' }); });
	}
	function stop() { breaking?.stop('model'); worker?.terminate(); worker = null; starting = null; loaded = null; contract = null; for (const b of battles.values()) b.events.end(); battles.clear(); held?.(); held = null; }

	// WHAT THIS DEVICE HAS BEEN SHOWN, so that a network that has come since its last visit is pointed out once and
	// not again. One record on the device: { v: 1, lines: { [lineage]: [checkpoints shown] }, told: { [lineage]:
	// checkpoint } }. models() says of an entry `news: 'line'` (a lineage this device has not been shown) or `news:
	// 'checkpoint'` (a newer checkpoint of a lineage whose earlier file it holds), and with it `told: true` once the
	// notice was put away; noted(id, 'told' | 'seen') keeps what was done with it ('seen' ends it for that checkpoint).
	// A FIRST VISIT is shown everything listed and told nothing. A device that was here before this record existed
	// (`o.before`: the page's word that it held something of its own before this load; or a deal, a battle, the note of
	// trying, a network's file or kept parts of one, found here) counts as shown the first listed lineage and any other
	// it carries a sign of: it is told of the rest. Where nothing can be kept, nothing is told. Nothing is sent anywhere.
	const SHOWN = KEY ? KEY + '-shown' : '';
	const shownRec = {
		get() { try { const r = JSON.parse(localStorage.getItem(SHOWN)); return r && r.v === 1 && r.lines && typeof r.lines === 'object' ? { v: 1, lines: r.lines, told: r.told && typeof r.told === 'object' ? r.told : {} } : null; } catch { return null; } },
		set(r) { try { localStorage.setItem(SHOWN, JSON.stringify(r)); return localStorage.getItem(SHOWN) !== null; } catch { return false; } },
	};
	// (what was kept here, read now: before this load keeps anything of its own. null: storage is refused)
	const wasHere = SHOWN ? (() => { try { localStorage.getItem(SHOWN); return { deals: Object.values(deals.all()), battle: kept.get(), trying: trying.get() }; } catch { return null; } })() : null;
	let shownReady = null; // (settled once in a page's life: the record read, or made for a first visit or for a device from before)
	const shownNow = () => (shownReady ||= (async () => {
		if (!SHOWN || !o.models || !wasHere) return null;
		const had = shownRec.get(); if (had) return had;
		const list = await o.models.list(), parts = async (e) => { try { return (await o.models.partsKept?.(e.id)) || 0; } catch { return 0; } };
		const signOf = async (e) => e.state !== 'absent' || wasHere.deals.some((d) => d && d.line === e.id) || (!!wasHere.trying && wasHere.trying.line === e.id) || (!!wasHere.battle && wasHere.battle.model === e.sha256) || (await parts(e)) > 0;
		let before = o.before === true || wasHere.deals.length > 0 || !!wasHere.battle || !!wasHere.trying;
		const signs = []; for (const e of list) { signs.push(await signOf(e)); if (signs[signs.length - 1]) before = true; }
		const rec = { v: 1, lines: {}, told: {} }, held = (e) => (e.state === 'kept' ? [e.checkpoint.model] : e.state === 'newer' && e.has ? [e.has] : []);
		for (const [i, e] of list.entries()) { if (!before) rec.lines[e.id] = [e.checkpoint.model]; else if (i === 0 || signs[i]) rec.lines[e.id] = held(e); }
		return shownRec.set(rec) ? rec : null; // (it cannot be kept: nothing is told, now or at the next visit)
	})().catch(() => null));
	async function listed() {
		const list = await o.models.list(), rec = await shownNow();
		if (!rec) return list;
		return list.map((e) => { const c = rec.lines[e.id], now = e.checkpoint.model, news = !Array.isArray(c) ? 'line' : e.state === 'newer' && !c.includes(now) ? 'checkpoint' : null;
			return news ? { ...e, news, ...(rec.told[e.id] === now ? { told: true } : {}) } : e; });
	}
	// noted(id, 'told'): the notice of that lineage was put away (it is not said again; a mark may stay). noted(id,
	// 'seen'): he has looked (the list opened, the notice followed, its download begun): nothing more is told of that
	// checkpoint. true once it is kept; false where it is not (he is told once more at the next visit).
	async function noted(id, how) {
		const rec = await shownNow(); if (!rec || (how !== 'told' && how !== 'seen')) return false;
		const e = (await o.models.list()).find((x) => x.id === id); if (!e) return false;
		const now = e.checkpoint.model, c = Array.isArray(rec.lines[id]) ? rec.lines[id] : null;
		if (how === 'told') { if (c && c.includes(now)) return true; rec.told[id] = now; }
		else { rec.lines[id] = [...new Set([...(c || []), now])].slice(-8); delete rec.told[id]; }
		return shownRec.set(rec);
	}
	// A shelf of models: what is offered and what is on this device; fetch one; remove one. (Removing the one that is
	// loaded stops the engine. The lineage of a battle that is not over is not removed: EngineError 'playing'.)
	const shelf = o.models ? {
		models: () => listed(), // (each entry as the shelf gives it, with `news` and `told` where there is something to tell)
		noted,
		fetchModel: (id, opts) => { breaking?.stop('model'); trying.clear(id); noted(id, 'seen').catch(() => {}); return o.models.fetch(id, opts); }, // (asked for by the visitor: it is tried again)
		async removeModel(id) {
			const k = kept.get(), now = await o.models.playing(id); // (throws for a lineage that is not on the shelf)
			if ((battles.size && line === id) || (k && k.model === now.sha256 && Array.isArray(k.input) && k.input.some((l) => l.startsWith('>p1 ')))) throw new EngineError('playing', 'That network is playing a battle that is not over.');
			if (line === id) { stop(); line = null; o.model = null; o.modelInfo = null; }
			trying.clear(id); await o.models.remove(id);
		},
	} : {};
	return { describe, ready, start, deal, cleanName, replay, stats, stop, breakdown, forgetBreakdown: () => bk.clear(), board: boardFrom(o.board || '', globalThis.location?.href), ...shelf };
}
