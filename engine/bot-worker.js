// bot-worker.js: the whole battle in one worker of the visitor's browser: the simulator, the bot's reader and
// encoder (Python, under Pyodide), and the network (ONNX Runtime Web). browser-engine.js talks to it.
//
// A classic worker (it uses importScripts). Messages in:
//   { type: 'init', config }                    config: see browser-engine.js
//   { type: 'start', id, name, seeds, resume }  a new battle; seeds { battle, p1, p2 } or nothing (drawn here).
//                                               resume: the inputs of an unfinished battle with those seeds, to rebuild it
//   { type: 'choose', id, choice, rqid }  { type: 'forfeit', id }  { type: 'close', id }
//   { type: 'replay', key, game }               development: a recorded game's lines through the bot (no simulator)
//   { type: 'stats' }
//   { type: 'tables', labels }                  the versions whose tables this bot's package is (see BOOT: _tables)
//   { type: 'breakdown', key, record, options }  a finished battle's record worked through (see breakdown() below)
//   { type: 'breakdown-stop', why }
//   { type: 'breakdown-hidden', hidden }           the page went out of sight, or came back (the background waits meanwhile)
// Messages out:
//   { type: 'progress', what, done, total }  { type: 'ready', timings }  { type: 'failed', message, download? }
//   { type: 'event', id, event }                the contract's events (engine/README.md)
//   { type: 'saved', id, name, seeds, input, seat }   after every input: what rebuilds the battle (for the page to keep)
//   { type: 'resumed', id, ok, why }            a rebuild finished (its events follow), or could not be done
//   { type: 'replayed', key, result }  { type: 'stats', stats }
//   { type: 'breakdown', key, entry, k, n } for each choice, then { done, timings }, { failed } or { stopped }
//   { type: 'breakdown-kept', bd, seed, sig, one } a choice's heavy part, for the page to keep on the device (see BDV)
'use strict';

const now = () => performance.now();
const post = (message) => self.postMessage(message);
const state = { config: null, py: null, session: null, net: null, fn: null, battles: new Map(), decisions: [], seatDecisions: [], timings: {}, chain: Promise.resolve() };

// Python that runs once: the bot, and three small functions for this file to call.
const BOOT = `
import sys, json
sys.path.insert(0, '/bot')
import numpy as np
import browser_bot as B
_bot = B.Bot('/bot/data', '/bot/empty')
_KIND = {'int32': np.int32, 'float32': np.float32, 'bool': np.uint8, 'float16': np.float16}
# THE VERSION GIVEN TO THE BOT, PER BATTLE. _tables: the tables a bot reads (its sets, its belief source, its
# calculator's), by the label of the version they are of. One set today: this package's, named by the page once it
# has compared the model's own contract with the versions it knows (tables()). A battle on a version names the
# tables it is read with; a label not held here is refused, never guessed. A page that names no versions gives
# none, and the one bot plays (as before versions).
_tables = {}
def tables(labels):
    _tables.clear()
    for label in labels:
        _tables[str(label)] = _bot
    return json.dumps(sorted(_tables))
def begin(room, owner, n, version=None):
    if version is None:
        return _bot.begin(room, owner, stream_id=n)
    if str(version) not in _tables:
        raise KeyError('no tables here for version ' + str(version))
    return _tables[str(version)].begin(room, owner, stream_id=n)
def facts():
    c = _bot.contract
    return json.dumps({'showdown_revision': c.showdown_revision, 'belief_set_source_hash': c.belief_set_source_hash, 'network_sha256': getattr(_bot, 'network_sha256', None)})
def receive(game, lines):
    return game.receive(list(lines))
def decide(game, kinds):
    out = game.decide()
    arrays = [out['inputs'][x] for x in B.NAMES] + B.calc_leaves(out['calc'])
    return [np.ascontiguousarray(a).astype(_KIND[k]).tobytes() for a, k in zip(arrays, kinds)]
def chosen(game, logits):
    action, choice = game.chosen(np.asarray(list(logits), np.float32))
    options, chose, forced = game.options()
    return [action, choice, int(game.turn), bool(game.tentative), json.dumps(dict(options=options, chose=chose, forced=forced))]
def again(game):
    # after a refused switch: which of the last decision's options the bot plays instead
    return int(game.option_of[game.action])
# The second copy, in the visitor's seat. It is fed the visitor's own stream and nothing else, and it follows what the
# visitor played, whatever it would have played itself.
def seat_receive(game, lines, past):
    todo = game.receive(list(lines))
    if todo != 'decide': return None
    if past:   # a request already answered (a battle being rebuilt): noted where a decision would have noted it; nothing is run
        game.history.append('|request|' + json.dumps(json.loads(game.request[len('|request|'):]), separators=(',', ':'))); game.decided = game.requests
        return 'noted'
    return 'decide'
# THE BREAKDOWN (after a battle's end; see breakdown() below). A seat rebuilt from its own stream, with nothing run:
# a request already answered is noted where a decision would have noted it. Held here by key; a copy of one, fed the
# lines of a turn played out again, is what the network is asked about.
import copy
_bd = {}
def _bd_past(game):
    game.history.append('|request|' + json.dumps(json.loads(game.request[len('|request|'):]), separators=(',', ':'))); game.decided = game.requests
    # The seat's fold of what it has seen follows this history, as the playing bot's does at each of its decisions.
    # (Without this the seat never folded: every copy made of it folded the whole battle again at its own decision,
    # so one sample cost more the longer the battle had run: 0.15 s at its start, 1 s at turn 330.)
    try: game.fold.views(tuple(game.history))
    except Exception: pass
def _bd_feed(game, chunks, last):
    todo = getattr(game, 'bd_todo', None)
    for c in chunks:
        if todo == 'decide': _bd_past(game)
        todo = game.receive(list(c))
    if last and todo == 'decide': _bd_past(game); todo = None
    game.bd_todo = todo
    return todo if isinstance(todo, str) else ''
def bd_seat(key, room, owner, n, version=None):
    _bd[key] = begin(room, owner, n, version)
def bd_feed(key, chunks):
    return _bd_feed(_bd[key], json.loads(chunks), True)
def bd_fork(key, new, chunks):
    g = _bd[key]; b = g.bot
    memo = {id(x): x for x in (b, getattr(b, 'contract', None), getattr(b, 'config', None), getattr(b, 'source', None), getattr(b, 'dex', None), getattr(b, 'prior', None), getattr(b, 'tables', None), getattr(b, 'ops', None)) if x is not None}
    h = copy.deepcopy(g, memo); _bd[new] = h
    return _bd_feed(h, json.loads(chunks), False)
def bd_decide(key, kinds):
    return decide(_bd[key], kinds)
def bd_chosen(key, logits):
    action, choice = _bd[key].chosen(np.asarray(list(logits), np.float32))
    return choice
def bd_drop(key):
    _bd.pop(key, None)
def bd_clear(prefix):
    for k in [k for k in _bd if k.startswith(prefix)]: del _bd[k]
def seat_chosen(game, logits):
    game.chosen(np.asarray(list(logits), np.float32))
    game.tentative = False; game.again = None   # it sends nothing, so no choice of its own is ever refused
    options, top, forced = game.options()
    for a, i in game.option_of.items(): options[i]['choice'] = game.choice(a)
    return [int(game.turn), json.dumps(dict(options=options, top=top, forced=forced))]
`;

const ARRAY = { int32: Int32Array, float32: Float32Array, bool: Uint8Array, float16: Uint16Array };

// A file that did not download (its source did not answer with it, or the connection broke), told apart from a file
// that came and is wrong: the engine tries the first again with a new worker and names it to the screen
// (browser-engine.js, `reason: 'download'`). importScripts says NetworkError; fetch says "Failed to fetch"; Pyodide
// and the ONNX runtime fetch their own files and say it in their own words.
const down = (error) => !!error && (error.download === true || error.name === 'NetworkError'
	|| /failed to (fetch|load)|load failed|networkerror|fetching of the wasm failed|can't fetch|could not be fetched/i.test(String(error.message || error)));
// Every file this worker asks for comes through here. NO BYTES FOR config.stall ms (15 s unless given), before the
// first or after any, and the fetch is given up as a download that failed: a dead link gives no error of its own,
// and the browser may wait on it for good (model-loader.js, STALL, says why 15). Kept (`keep`) or only read to its
// end and left to the browser's cache.
async function pull(url, what, keep) {
	const c = state.config || {}, stall = Number.isFinite(c.stall) ? c.stall : 15000, own = new AbortController(), parts = [];
	let timer = null, quiet = false, got = 0;
	const alive = () => { clearTimeout(timer); if (stall > 0) timer = setTimeout(() => { quiet = true; own.abort(); }, stall); };
	alive();
	try {
		const response = await fetch(url, { signal: own.signal });
		if (!response.ok) throw Object.assign(new Error(`${what}: ${response.status} from ${url}`), { download: true });
		const reader = response.body.getReader();
		for (;;) { alive(); const { done, value } = await reader.read(); if (done) break; got += value.length; if (keep) parts.push(value); }
		if (!keep) return null;
		const out = new Uint8Array(got); let at = 0;
		for (const p of parts) { out.set(p, at); at += p.length; }
		return out;
	} catch (error) {
		if (quiet) throw Object.assign(new Error(`${what}: no bytes for ${stall / 1000} s (${got} had come) from ${url}`), { download: true });
		if (error && error.download === true) throw error;
		throw Object.assign(new Error(`${what}: ${error && error.message ? error.message : String(error)} (${url})`), { download: true }); // the fetch itself failed, or broke off
	} finally { clearTimeout(timer); }
}
const bytes = (url, what) => pull(url, what, true);
// The scripts this worker loads with importScripts, and the files Pyodide and the ONNX runtime fetch for themselves,
// are asked for here first. One that does not come is then said in the worker's own words, as a download that
// failed (theirs range from "Program terminated with exit(1)" to saying nothing at all and never finishing; and
// importScripts cannot be given up at all: it holds the worker until the browser does); one that comes is read to
// its end and left to the browser's cache, where the load that follows finds it. Nothing of it is held here.
const reach = (url, what) => pull(url, what, false);

async function init(config) {
	state.config = config;
	// What went wrong, in one line: a Python error's message is its whole traceback, and its LAST line is the error
	// itself (the first is only "Traceback (most recent call last):", which tells a visitor nothing).
	const said = (error) => { const m = error && error.message ? String(error.message) : 'error ' + String(error); if (!/^\s*Traceback \(most recent call last\)/.test(m)) return m; const lines = m.split('\n').filter((l) => l.trim()); return lines[lines.length - 1].trim(); };
	const t = state.timings, step = async (what, done, f) => { const t0 = now(); post({ type: 'progress', what, done, total: 5 }); let r; try { r = await f(); } catch (error) { throw Object.assign(new Error(`${what}: ${said(error)}`, { cause: error }), { download: down(error) }); } t[what] = Math.round(now() - t0); return r; };
	await step('Python', 0, async () => {
		await reach(config.pyodide + 'pyodide.js', 'Python\'s loader');
		importScripts(config.pyodide + 'pyodide.js');
		const lock = JSON.parse(new TextDecoder().decode(await bytes(config.pyodide + 'pyodide-lock.json', 'Python\'s list of packages')));
		const numpy = lock && lock.packages && lock.packages.numpy && lock.packages.numpy.file_name;
		await Promise.all([reach(config.pyodide + 'pyodide.asm.js', 'Python\'s own script'), reach(config.pyodide + 'pyodide.asm.wasm', 'Python itself'), reach(config.pyodide + 'python_stdlib.zip', 'Python\'s library'), ...(numpy ? [reach(config.pyodide + numpy, 'numpy')] : [])]);
		state.py = await self.loadPyodide({ indexURL: config.pyodide });
		await state.py.loadPackage('numpy');
	});
	await step('the bot', 1, async () => {
		const py = state.py;
		const [code, data, glue, net] = await Promise.all([bytes(config.bot + 'pokezero.zip', 'the bot\'s code'), bytes(config.bot + 'data.zip', 'the bot\'s data'),
			bytes(config.bot + 'browser_bot.py', 'the bot\'s glue'), bytes(config.bot + 'net.json', 'the network\'s inputs').then((b) => JSON.parse(new TextDecoder().decode(b)))]);
		py.FS.mkdirTree('/bot/data');
		py.unpackArchive(code, 'zip', { extractDir: '/bot' });
		py.unpackArchive(data, 'zip', { extractDir: '/bot/data' });
		py.FS.writeFile('/bot/browser_bot.py', glue);
		state.net = net;
		py.runPython(BOOT);
		state.fn = { tables: py.globals.get('tables'), begin: py.globals.get('begin'), receive: py.globals.get('receive'), decide: py.globals.get('decide'), chosen: py.globals.get('chosen'), again: py.globals.get('again'), bdSeat: py.globals.get('bd_seat'), bdFeed: py.globals.get('bd_feed'), bdFork: py.globals.get('bd_fork'), bdDecide: py.globals.get('bd_decide'), bdChosen: py.globals.get('bd_chosen'), bdDrop: py.globals.get('bd_drop'), bdClear: py.globals.get('bd_clear'), seatReceive: py.globals.get('seat_receive'), seatChosen: py.globals.get('seat_chosen') };
	});
	await step('the network', 2, async () => {
		await reach(config.ort + 'ort.wasm.min.js', 'the network\'s runtime');
		importScripts(config.ort + 'ort.wasm.min.js');
		await Promise.all((config.ortFiles || ['ort-wasm-simd-threaded.mjs', 'ort-wasm-simd-threaded.wasm']).map((f) => reach(config.ort + f, 'the network\'s runtime'))); // (the two files this runtime fetches for itself)
		self.ort.env.wasm.wasmPaths = config.ort;
		self.ort.env.wasm.numThreads = self.crossOriginIsolated ? (config.threads || 1) : 1;
		state.threads = self.ort.env.wasm.numThreads;
		state.session = await self.ort.InferenceSession.create(config.model, { executionProviders: ['wasm'], graphOptimizationLevel: 'all', logSeverityLevel: 3 }); // (3: errors only. At 2 the runtime prints a warning for every initializer its own optimizer drops: some forty lines at each start with a larger network's file, none of them a fault)
		config.model = null;
	});
	await step('the simulator', 3, async () => { if (config.sim) { if (!/^blob:/.test(config.sim)) await reach(config.sim, 'the simulator'); importScripts(config.sim); state.simLabel = config.simLabel || null; } }); // (a version's simulator is the page's own copy, held already)
	// what the model's own contract names (the page compares it with the version a battle is on)
	let contract = null; try { contract = JSON.parse(state.py.globals.get('facts')()); } catch { contract = null; }
	// A contract in its published form names the network file its tables go with: the bot is used with that file only.
	// (The page has already held the file it loaded to the sha256 its options name: modelInfo.sha256.)
	if (contract && contract.network_sha256 && config.modelInfo && config.modelInfo.sha256 && contract.network_sha256 !== config.modelInfo.sha256) throw new Error('the bot\'s tables are another network\'s: the contract names a file that the one loaded is not');
	// (config.prove: the engine asks that the network answer once before anything is played with it: one run on empty
	// inputs of the network's own shapes. Nothing is read from it but that it ran on this device. Inputs it will not
	// take are no failure: the first decision of a battle is then the first answer, as without this.)
	let proved = false;
	await step('a first decision', 4, async () => {
		if (config.prove) { try { const feeds = {}; for (const input of state.net.inputs) feeds[input.name] = new self.ort.Tensor(input.type, new ARRAY[input.type](input.shape.reduce((a, b) => a * b, 1)), input.shape); await state.session.run(feeds); proved = true; } catch { proved = false; } }
		if (config.warm) await warm(config.warm);
	});
	post({ type: 'progress', what: 'ready', done: 5, total: 5 });
	post({ type: 'ready', timings: t, threads: state.threads, isolated: !!self.crossOriginIsolated, contract });
	if (proved && !state.answered) { state.answered = true; post({ type: 'answered' }); }
}

// ---- one decision of the bot: Python builds the network's inputs, the network runs, Python turns its answer into a choice
// One decision at a time: the network's session runs one thing at once, and the bot's own decision is never made to
// wait behind more than the one already running.
const serial = (f) => { const next = state.chain.then(f, f); state.chain = next.then(() => {}, () => {}); return next; };
const think = (game, seat = false) => serial(() => thinkNow(game, seat));
async function thinkNow(game, seat) {
	const { fn, net, session } = state, t0 = now();
	const kinds = net.inputs.map((i) => i.type);
	const proxy = fn.decide(game, kinds);
	const blobs = proxy.toJs(); proxy.destroy();
	const t1 = now(), feeds = {};
	net.inputs.forEach((input, i) => {
		const raw = blobs[i].slice(); // a copy: its own buffer, aligned
		feeds[input.name] = new self.ort.Tensor(input.type, new ARRAY[input.type](raw.buffer, 0, raw.byteLength / ARRAY[input.type].BYTES_PER_ELEMENT), input.shape);
	});
	const out = await session.run(feeds), t2 = now();
	if (!state.answered) { state.answered = true; post({ type: 'answered' }); } // (the network's first answer since it was brought up: the engine is told once)
	const logits = Array.from(out[net.outputs.policy].data), value = Number(out[net.outputs.value].data[0]), bins = out[net.outputs.bins] ? Array.from(out[net.outputs.bins].data) : null;
	if (seat) {
		const answer = fn.seatChosen(game, logits), [turn, data] = answer.toJs(); answer.destroy();
		const t3 = now(); state.seatDecisions.push({ python: t1 - t0 + (t3 - t2), network: t2 - t1, all: t3 - t0 });
		return { turn, value, bins, data: JSON.parse(data) };
	}
	const answer = fn.chosen(game, logits);
	const [action, choice, turn, tentative, policy] = answer.toJs(); answer.destroy();
	const t3 = now(), ms = { python: t1 - t0 + (t3 - t2), network: t2 - t1, all: t3 - t0 };
	state.decisions.push(ms);
	return { action, choice, turn, tentative, logits, value, bins, ms, policy: JSON.parse(policy) };
}

// The middle of the network's outcome bins, as the bot on a server works it out: where 10, 25, 50, 75 and 90 percent of
// the weight lie, on a scale from -1 (the bot loses) to +1.
function quantiles(bins) {
	if (!bins) return null;
	const top = Math.max(...bins), mass = bins.map((b) => Math.exp(b - top)), total = mass.reduce((a, b) => a + b, 0);
	const n = mass.length, centre = (i) => -1 + (2 * i + 1) / n;
	const cumulative = []; let sum = 0;
	for (const m of mass) { sum += m / total; cumulative.push(sum); }
	return [0.1, 0.25, 0.5, 0.75, 0.9].map((q) => { let i = cumulative.findIndex((c) => c >= q); if (i < 0) i = n - 1; return Math.round(centre(i) * 1e4) / 1e4; });
}
const half = (v) => Math.round(Math.min(1, Math.max(0, (1 - v) / 2)) * 1e4) / 1e4; // the bot's value -> the visitor's chance
function thinking(result, n) {
	const q = quantiles(result.bins);
	return { type: 'thinking', kind: 'chance', turn: result.turn, decision: n, data: { chance: half(result.value), band: q ? [half(q[4]), half(q[0])] : null } };
}

// The copy's value is from its own seat, which is the visitor's: (value + 1) / 2 is the visitor's chance as it sees it there.
const mine = (v) => Math.round(Math.min(1, Math.max(0, (1 + v) / 2)) * 1e4) / 1e4;

// ---- a battle: the simulator, the visitor as p1, the bot as p2
function seed() { const a = new Uint16Array(4); self.crypto.getRandomValues(a); return Array.from(a); }

// With `resume` (the inputs of an unfinished battle, after its three opening ones) the battle is rebuilt before
// anything is shown: the visitor's recorded choices are fed back as its requests come, and the bot decides again at
// each of its own. The bot draws nothing at random, so it must choose exactly what the record says it chose; if it
// does not (another model, another simulator), the rebuild is abandoned and nothing of it is shown. When the record
// is used up the lines so far go out as one event, then the bot's estimates, then the request that stands.
function start(id, name, seeds, resume, seatKept, more = {}) {
	// the battle's version: its simulator is brought in here when it is not the one this worker holds
	if (more.sim && more.simLabel !== state.simLabel) { importScripts(more.sim); state.simLabel = more.simLabel; }
	const version = more.version || null;
	// the tables this battle's bot reads: those of the version it is on (or of the version the model reads in its
	// place, where the host says so). Held by label; one this worker does not hold is refused, and nothing starts.
	const reads = version ? String(version.tables || version.label) : null;
	const beginOn = (room, owner, n) => (reads === null ? state.fn.begin(room, owner, n) : state.fn.begin(room, owner, n, reads));
	let game0 = null;
	try { game0 = beginOn(id, 'p2', state.battles.size + 1); } catch (error) {
		const why = `This model has no tables for version ${reads}. The battle was not started.`;
		if (resume) post({ type: 'resumed', id, ok: false, why }); else post({ type: 'event', id, event: { type: 'failed', message: why, resumable: false, code: 'version' } });
		return;
	}
	const Sim = self.PSSim, { config, fn } = state;
	const stream = new Sim.BattleStream(), players = Sim.getPlayerStreams(stream);
	seeds = seeds || { battle: seed(), p1: seed(), p2: seed() };
	const replay = resume ? { p1: resume.filter((l) => l.startsWith('>p1 ')), p2: resume.filter((l) => l.startsWith('>p2 ')), held: [], request: null } : null;
	const b = { id, name, seeds, stream, players, replay, busy: 0, touched: 0, openAt: 0, up: null, told: false, thinks: [], gap: null, early: more.early || null, kept: more.kept || null, format: (version && version.format) || config.format || 'gen3randombattle', rqid: 0, open: null, lines: 0, turn: 0, thinking: [], policy: [], decisions: 0, over: false, forfeited: false, closed: false, refusals: 0,
		game: game0, input: [] };
	state.battles.set(id, b);
	// "From your seat": a second copy of the bot, owner p1, fed the visitor's stream alone. What it would have played
	// at a request is held here until that request's choice is locked (accepted, and the turn's lines out), and only
	// then given out. `log` is everything given out so far (kept with the battle, and put in its record).
	const seatWhen = (config.shows || {}).seat || 'never';
	const seat = b.seat = seatWhen === 'never' ? null : { game: beginOn(id + '/seat', 'p1', 1000 + state.battles.size), n: 0, sent: null, played: null, byRq: new Map(), queue: Promise.resolve(), releasing: null, pend: 0,
		log: Array.isArray(seatKept) ? seatKept.slice() : [], broken: null };

	const emit = (event) => {
		if (b.closed) return;
		if (!b.replay) return post({ type: 'event', id, event });
		if (event.type === 'request') { b.replay.request = event.request.wait ? null : event; b.replay.last = b.replay.request; } else if (event.type !== 'refused') b.replay.held.push(event);
	};
	const saved = () => post({ type: 'saved', id, name, seeds, input: b.input.slice(), seat: seat ? seat.log.slice() : undefined });
	const write = (text) => { b.input.push(text); stream.write(text); if (!b.replay) saved(); };
	// the choice for a request is locked (accepted, and lines out after it): what the copy would have played there may
	// be given out now, or as soon as the copy has finished thinking about it
	const release = () => {
		if (!seat || seat.sent === null) return;
		const rqid = seat.sent, choice = seat.played, held = seat.byRq.get(rqid);
		seat.sent = null; seat.byRq.delete(rqid);
		if (!held) return;
		seat.releasing = held.then((r) => {
			if (!r || b.closed) return;
			const played = r.data.options.findIndex((o) => o.choice === choice), q = quantiles(r.bins);
			const event = { type: 'thinking', kind: 'seat', turn: r.turn, decision: r.n, data: { rqid, options: r.data.options, top: r.data.top, played: played < 0 ? null : played, forced: r.data.forced, chance: mine(r.value), band: q ? [mine(q[0]), mine(q[4])] : null } };
			seat.log.push(event);
			if (seatWhen === 'locked') emit(event);
			if (!b.replay && !b.over) saved();
			bdEarly(b); // (this choice is locked and on record: its heavy part may be worked out)
		});
	};
	// The visitor's stream, one message of it, to the copy. The copy takes the messages strictly in order, and has
	// finished deciding at one message's request before it is given the next message: its decision at a request must
	// be made with exactly what the visitor had seen by then. `asked`: the number of the message's request, if it has
	// one to answer. `past`: that request was answered long ago (a battle being rebuilt): it is only noted.
	const toSeat = (lines, asked, past) => {
		if (!seat) return;
		let done; const answer = new Promise((resolve) => { done = resolve; });
		if (asked !== null) { for (const k of seat.byRq.keys()) if (k !== seat.sent) seat.byRq.delete(k); seat.byRq.set(asked, answer); } // a request that was replaced unanswered is never given out
		seat.pend++;
		seat.queue = seat.queue.then(async () => {
			if (seat.broken || b.closed) return done(null);
			try {
				const todo = fn.seatReceive(seat.game, lines, !!past);
				if (todo === 'noted') seat.n++; // (a rebuild: the decision keeps its number in the battle)
				if (todo !== 'decide') return done(null);
				const n = ++seat.n;
				await new Promise((resolve) => setTimeout(resolve, 0)); // after the bot's own decision for this turn, asked for in the same breath
				if (b.closed) return done(null);
				done({ ...(await think(seat.game, true)), n });
			} catch (error) { seat.broken = String(error && error.message || error).split('\n').slice(-1)[0].slice(0, 200); done(null); }
		}).then(() => { seat.pend--; }, () => { seat.pend--; });
	};
	// the rebuild is over when every recorded input has gone back in, the bot is idle, and the visitor has a request
	// open (or the battle ended): then everything held goes out, in the order a screen expects after a resume
	const caughtUp = (ended) => {
		const r = b.replay;
		if (!r || b.closed || (!ended && (r.p1.length || r.p2.length || b.busy || !r.request))) return;
		b.replay = null;
		post({ type: 'resumed', id, ok: true });
		const lines = r.held.filter((e) => e.type === 'lines').flatMap((e) => e.lines);
		if (lines.length) post({ type: 'event', id, event: { type: 'lines', lines } });
		for (const e of r.held) if (e.type === 'thinking') post({ type: 'event', id, event: e });
		if (seat && seatWhen === 'locked') for (const e of seat.log) post({ type: 'event', id, event: e }); // what was given out before the reload
		if (r.request && !ended) post({ type: 'event', id, event: r.request });
		saved();
		bdEarly(b); // (a battle brought back: its choices so far, worked out again in the background)
	};
	const abandon = (why) => { if (!b.replay) return; b.replay = null; b.closed = true; state.battles.delete(id); try { stream.destroy(); } catch {} post({ type: 'resumed', id, ok: false, why }); };
	write(`>start ${JSON.stringify({ formatid: (version && version.format) || config.format || 'gen3randombattle', seed: seeds.battle })}`);
	write(`>player p1 ${JSON.stringify({ name, seed: seeds.p1 })}`);
	write(`>player p2 ${JSON.stringify({ name: config.botName || 'PokeZero', seed: seeds.p2 })}`);
	b.write = write;

	// the visitor's side: lines in batches, each request, each refusal, the end
	(async () => {
		for await (const chunk of players.p1) {
			if (b.closed) break;
			let batch = [], ended = null, past = false, asked = null;
			const flush = () => { if (batch.length) { release(); emit({ type: 'lines', lines: batch }); batch = []; } }; // lines after a choice: it is locked
			for (const line of chunk.split('\n')) {
				if (line === '') continue;
				if (line.startsWith('|request|')) {
					flush();
					const request = JSON.parse(line.slice(9)); request.rqid = ++b.rqid; b.open = request.wait ? null : b.rqid; asked = b.open; if (!request.wait) b.openAt = now(); b.up = null;
					emit({ type: 'request', rqid: b.rqid, request });
					if (b.replay && !request.wait && b.replay.p1.length) { b.replay.request = null; past = true; write(b.replay.p1.shift()); }
				} else if (line.startsWith('|error|')) {
					if (seat) seat.sent = null; // the choice was refused: nothing is locked
					b.refusals++;
					flush(); emit({ type: 'refused', rqid: b.rqid, message: line.slice(7) });
					if (b.replay) { if (b.replay.p1.length) write(b.replay.p1.shift()); else b.replay.request = b.replay.last; } // a refused choice is in the record too; after the last of them the same request stands
				} else {
					batch.push(line);
					const parts = line.split('|');
					if (parts[1] === 'turn') b.turn = Number(parts[2]) || b.turn;
					if (parts[1] === 'win') ended = parts[2] === name ? 'visitor' : 'bot';
					if (parts[1] === 'tie') ended = 'tie';
				}
			}
			flush();
			toSeat(chunk.split('\n'), asked, past);
			if (!ended) caughtUp(false);
			bdEarly(b);
			if (ended && !b.over) {
				b.over = true; b.open = null;
				await b.botDone; // every estimate of the bot's is out before the end
				if (seat) { await seat.queue; await seat.releasing; } // and what the copy would have played at the last choice
				caughtUp(true);
				emit({ type: 'end', winner: ended, reason: b.forfeited ? 'forfeit' : 'normal', record: { v: 1, format: (version && version.format) || config.format || 'gen3randombattle', model: config.modelInfo || null,
					// what it was played on: the version (as the host's registry names it), and the mechanics pin, a field of its own
					simulator: version ? version.mechanics : config.simulator || null, ...(version ? { version: { label: version.label, commit: version.commit, sets_sha256: version.sets_sha256 }, mechanics: version.mechanics } : {}), seed: seeds, inputLog: b.input.slice(),
					thinking: ((config.shows || {}).policy === 'after' ? b.thinking.concat(b.policy) : b.thinking.slice()).concat(seat ? seat.log : []), result: { winner: ended, turns: b.turn } } });
			}
		}
	})();

	// the bot's side: every message to the reader; a decision when it asks for one
	b.botDone = (async () => {
		for await (const chunk of players.p2) {
			if (b.closed) break;
			b.busy++;
			try {
				const todo = fn.receive(b.game, chunk.split('\n'));
				const asRecorded = (text) => { if (!b.replay || !b.replay.p2.length) return true; const want = b.replay.p2.shift(); if (want === text) return true; abandon(`the bot chose "${text.slice(4)}" where the record has "${want.slice(4)}"`); return false; };
				if (todo === 'decide') {
					const result = await think(b.game);
					if (b.closed) break;
					if (!asRecorded(`>p2 ${result.choice}`)) break;
					const mark = thinking(result, ++b.decisions); b.thinking.push(mark);
					if ((config.shows || {}).chance !== 'after' && (config.shows || {}).chance !== 'never') emit(mark);
					// what it could have done, and how it rated each: kept for the end, never sent during the battle
					b.policy.push({ type: 'thinking', kind: 'policy', turn: mark.turn, decision: mark.decision, data: result.policy });
					write(`>p2 ${result.choice}`);
				} else if (todo) { // a refused switch, chosen again: the same decision, now a move
					if (!asRecorded(`>p2 ${todo}`)) break;
					const last = b.policy[b.policy.length - 1];
					if (last) { last.data.refused = last.data.chose; last.data.chose = fn.again(b.game); }
					write(`>p2 ${todo}`);
				}
			} catch (error) { // the bot could not decide: say so, and let the simulator's default move stand in
				b.failed = String(error && error.message || error).split('\n').slice(-2).join(' ').slice(0, 300);
				if (b.replay) { abandon(`the bot could not decide (${b.failed})`); break; }
				emit({ type: 'lines', lines: [`|message|The bot could not decide (${b.failed}); it plays the default move.`] });
				write('>p2 default');
			} finally { b.busy--; }
			caughtUp(false);
		}
	})();
	return b;
}

function choose(id, choice, rqid, pressed) {
	const b = state.battles.get(id);
	if (!b || b.over || b.closed || rqid !== b.open) return;
	if (!/^(move|switch) [a-z0-9 ]{1,40}$/i.test(choice) && choice !== 'default') return post({ type: 'event', id, event: { type: 'refused', rqid, message: '[Invalid choice] Not a move or a switch.' } });
	if (b.seat) { b.seat.sent = rqid; b.seat.played = choice; }
	b.touched = now(); // (how long his buttons had been up when he pressed: by the screen's own word where it gives one (`controls`), else since the request)
	if (b.openAt) { const at = Number.isFinite(pressed) ? pressed : bdAbs(b.touched); b.gap = Math.max(0, at - bdAbs(b.openAt)); b.thinks.push(Math.max(0, at - (b.told && b.up !== null ? b.up : b.told ? at : bdAbs(b.openAt)))); if (b.thinks.length > 12) b.thinks.shift(); BD.early.think = Math.round(b.thinks[b.thinks.length - 1]); } b.up = null;
	b.write(`>p1 ${choice}`);
}
function forfeit(id) {
	const b = state.battles.get(id);
	if (!b || b.over || b.closed) return;
	// Before a choice of his has been taken there is nothing to give up (config.leave): the battle is put away
	// unplayed, and the page keeps its deal. A choice the simulator refused is not a choice.
	if (state.config.leave && b.input.filter((l) => l.startsWith('>p1 ')).length <= b.refusals) { close(id); return post({ type: 'event', id, event: { type: 'left' } }); }
	b.forfeited = true; b.touched = now();
	post({ type: 'event', id, event: { type: 'lines', lines: [`|-message|${b.name} forfeited.`] } });
	b.write('>forcelose p1');
}
function close(id) {
	const b = state.battles.get(id);
	if (!b) return;
	b.closed = true; state.battles.delete(id);
	try { b.stream.destroy(); } catch {}
	try { b.game.destroy(); } catch {}
	try { b.seat && b.seat.game.destroy(); } catch {}
}

// ---- development: a recorded game's lines through the bot, with no simulator. `game.messages` are the lines the bot
// received, in messages; the answer lists what the bot did after each one.
async function replay(game) {
	const g = game.version ? state.fn.begin(game.room, game.owner, 1, String(game.version)) : state.fn.begin(game.room, game.owner, 1), out = []; // (`version`: the tables it is read with, by label; refused if not held)
	for (const lines of game.messages) {
		const todo = state.fn.receive(g, lines);
		if (todo === 'decide') { const r = await think(g); out.push({ choice: r.choice, action: r.action, logits: r.logits, value: r.value, tentative: r.tentative, ms: r.ms }); } else out.push(todo ? { again: todo } : null);
	}
	g.destroy();
	return out;
}
async function warm(game) { state.decisions.length = 0; await replay(game); state.decisions.length = 0; }

function stats() {
	const sorted = (k) => state.decisions.map((d) => d[k]).sort((a, b) => a - b), at = (xs, f) => (xs.length ? Math.round(xs[Math.min(xs.length - 1, Math.floor(f * xs.length))] * 10) / 10 : null);
	const row = (k) => { const xs = sorted(k); return { median: at(xs, 0.5), p95: at(xs, 0.95), worst: at(xs, 1) }; };
	const seatRow = (() => { const xs = state.seatDecisions.map((d) => d.all).sort((a, b) => a - b); return { decisions: xs.length, median: at(xs, 0.5), p95: at(xs, 0.95), worst: at(xs, 1) }; })();
	return { decisions: state.decisions.length, threads: state.threads, seat: seatRow, ms: { all: row('all'), python: row('python'), network: row('network') }, wasmBytes: state.py ? state.py._module.HEAPU8.length : 0, timings: state.timings, tables: state.tables || [],
		breakdown: { game: { ...BD.game }, early: { choices: BD.early.choices, block: Math.round(BD.early.block), think: BD.early.think ?? null, held: BD.ctx ? BD.ctx.c.heavy.size : 0, took: BD.ctx ? BD.ctx.c.took : 0, given: BD.ctx ? BD.ctx.c.given : 0, miss: BD.ctx ? BD.ctx.c.miss : [], keptLeft: BD.ctx ? [...BD.ctx.c.kept.keys()] : [], heldKeys: BD.ctx ? [...BD.ctx.c.heavy.keys()] : [], pumping: !!(BD.ctx && BD.ctx.pumping) }, presses: BD.presses.slice() } };
}

let queue = Promise.resolve();
// ---- THE BREAKDOWN of a finished battle (engine/README.md, "The breakdown"). For each choice the visitor locked:
// his option, and the network's own first choice from his seat where that differs, each played out ONE TURN again
// from the true state with NEW DICE (the same dice for both), the other side playing what it really played (it
// decides before it sees his choice, and plays its first choice); then his chance as the network sees it from HIS
// seat at his next request (1 or 0 at the end). Where the turn knocks out the other side's Pokemon, its forced
// switch is asked of the network from ITS seat. worth = his minus the pick's; luck = what his chance became minus
// his option's mean. Samples: LEAST, then four more at a time until the figures are known to +-BAND or CAP is
// reached (four alike can hide a one-in-three event). The network is asked once for each DIFFERENT turn: what a
// seat saw is all the network reads, so a turn seen before costs no asking.
// The dice come from the battle's own seeds: the same battle gives the same breakdown, here and anywhere.
// IT NEVER COSTS A BATTLE: one thing at a time through `serial`; the worker's other work is let in before every
// asking; a finished battle's breakdown does not start while a battle is being played, and stops when one starts or
// when told (bdStop).
// DURING A BATTLE (the page's `shows.breakdownEarly`; bdEarly() below). Each choice has a HEAVY part, its samples,
// which needs only that turn's state, both sides' inputs and what the seat's copy said of it: all on record the
// moment the choice is locked and its turn has resolved. And a LIGHT part ("after", the luck, the marks), which
// needs his next locked choice or the end. The heavy parts are worked out in the background as the battle goes,
// oldest first, and kept with the battle's own context (bdOpen()): in this worker's memory and nowhere else. At the
// end the same breakdown() takes each heavy part that is there and works out the rest: the same code on the same
// dice, so a choice worked out during a battle and one worked out after it have the same figures.
// The background asks the network only while the worker is idle (the bot's decision for the open request and the
// seat's advice for it both done, nothing pressed in the last moment, the page on show), and looks again before
// every asking. An asking once begun is not interrupted: a press that lands during one waits for that one asking
// (BD.presses says of each press how long it waited to be read here, whether such an asking was under way, and how
// long after its request it was made).
// PACED (the page's `shows.breakdownEarly: 'paced'`): the background works WHENEVER THE ENGINE IS IDLE, also while a
// turn is shown and while his choice is open and he thinks. A press cannot be foretold (the first rule tried to,
// from his last twelve presses, and a person's thinking varies so much that it expected every press at once and
// began nothing: 22 Dec, the first real game had a quarter of its choices ready). What a press can meet is ONE asking
// under way, and it waits for that one and no more. Two rhythms that have SHOWN themselves hurried are spared even
// that, each for a short moment only, and it comes back the moment he is slower:
// (1) HE PRESSED AT ONCE (his last press came within SKIP of its request: he skips the turn's showing): for the first
//     SKIP of the next request no asking is begun. Nothing could be done for him in that time anyway.
// (2) HE PRESSES AS SOON AS HIS BUTTONS ARE UP (his last three presses each came within HURRY of their buttons
//     coming up; the screen says when they do: `controls`): no asking is begun while the buttons are up and have
//     been for less than HURRY. While the turn is shown it works on. (Where a screen says nothing of its buttons,
//     the request's own time stands in.)
// Measured 22 Dec (the contract has the figures): at a person's uneven pace every choice ready and no press held.
// Of the game just played the worker also counts the two figures that say how a person fared (stats().bd.game):
// presses that met an asking of the background's, and choices whose heavy part was there at the end.
const BD = { run: 0, seq: 0, why: 'asked', ctx: null, hidden: false, blocks: [], presses: [], early: { choices: 0, block: 0, usual: 0 }, game: { presses: 0, met: 0, there: null, choices: null } };
const bdStop = (why) => { BD.run++; BD.why = why || 'asked'; };
// KEPT ON THE DEVICE (the engine's `shows.breakdownKeep`; browser-engine.js writes and reads it): each heavy part, as it
// is worked out, is given to the page ({ type: 'breakdown-kept' }) with what it was worked out FROM: the mark of every
// input before its round (bdMark, a running sum over the lines), the round's own inputs, the choice's number, his
// option and the pick. WITHIN A ROUND THE TWO SIDES' INPUTS COUNT IN EITHER ORDER: a live battle records the bot's
// first (it decides while he chooses) and a battle brought back after a reload records his first; the simulator
// takes them in either order to the same turn, so the mark is a sum within a round and the round's inputs are kept
// his side first (bdRound). A kept part is taken back only where all of that is the same again here (take()), under the
// same seeds, options and BDV, the breakdown's own version: raise BDV whenever the rule or the dice change, in
// browser-engine.js too. Anything else is dropped and worked out afresh.
const bdRound = (inputs) => JSON.stringify([...inputs.filter((x) => x[0] === 'p1'), ...inputs.filter((x) => x[0] !== 'p1')]);
const bdSeed = (s) => JSON.stringify([s.battle, s.p1, s.p2]); // (the seeds as one text, whatever order their keys came in)
const BDV = 2, bdMark = (h, text) => { for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } h ^= 10; return Math.imul(h, 16777619) >>> 0; };
const bdKept = (k, seed, sig) => (k && k.bd === BDV && k.seed === seed && k.sig === sig && Array.isArray(k.heavy) ? k.heavy.filter((x) => Array.isArray(x) && x.length === 2 && x[1] && typeof x[1] === 'object') : null);
const bdDrop = () => { if (BD.ctx) { BD.ctx.c.drop(); BD.ctx = null; } };
const bdAbs = (t) => performance.timeOrigin + t;
const bdChannel = new MessageChannel(), bdWaiting = []; bdChannel.port1.onmessage = () => bdWaiting.shift()?.();
const bdPause = () => new Promise((resolve) => { bdWaiting.push(resolve); bdChannel.port2.postMessage(0); });
// one update's lines as a side sees them (a private line is marked |split|pN: the next line is that side's, the one after everyone else's)
const bdSeen = (lines, side) => { const out = []; for (let i = 0; i < lines.length; i++) { const l = lines[i]; if (l.startsWith('|split|')) { out.push(l.slice(7) === side ? lines[i + 1] : lines[i + 2]); i += 2; } else out.push(l); } return out.filter((l) => l !== ''); };
// (a battle made directly sends nothing by itself: sendUpdates() after each input, as the simulator's stream does)
const bdWire = (box) => (type, data) => {
	if (type === 'update') { box.updates += 1; for (const s of ['p1', 'p2']) box[s].push(bdSeen(data, s)); }
	else if (type === 'sideupdate') { const at = data.indexOf('\n'), s = data.slice(0, at); if (box[s]) box[s].push(data.slice(at + 1).split('\n')); }
};
// A round's state as text, to make copies of the battle from. The battle's own log is left out of it: a copy sends
// only what is new, and the one thing that would read the log again, the summary a battle sends once at its end, is
// not read here (bdWire). So a state is some 36 KB whatever the battle's length, where it grew by 370 bytes a turn.
// (Held to be the same battle: every state of 60 random battles, the same choices on the same dice on a copy from
// the whole state and on one from this: every line sent, the turn, the winner and every HP, the same.)
const bdState = (battle) => { const j = battle.toJSON(); if (j.sentLogPos === j.log.length) { j.log = []; j.sentLogPos = 0; j.inputLog = []; j.messageLog = []; j.lastMoveLine = -1; } return JSON.stringify(j); };
// A choice with ONE option (a lone Struggle, a move he was locked into while held in, a turn of recharging, the last
// Pokemon sent in): there was nothing to weigh, so nothing is worked out for it, by the background or at the end.
const bdOnly = (d) => !!d && Array.isArray(d.options) && d.options.length === 1;
const bdNeed = (b) => { if (b.ended) return 'end'; const a = b.sides[0].activeRequest, c = b.sides[1].activeRequest, w1 = a && !a.wait && !b.sides[0].isChoiceDone(), w2 = c && !c.wait && !b.sides[1].isChoiceDone(); return w1 && w2 ? 'both' : w1 ? 'p1' : w2 ? 'p2' : 'none'; };
const bdPlain = (chunks) => JSON.stringify(chunks.map((c) => c.filter((l) => !l.startsWith('|t:|')))); // (the simulator stamps the second into each turn: not the battle's)
const bdSd = (x) => { if (x.length < 2) return 0; const m = x.reduce((a, b) => a + b, 0) / x.length; return Math.sqrt(x.reduce((a, b) => a + (b - m) * (b - m), 0) / (x.length - 1)); };
const bdMean = (x) => x.reduce((a, b) => a + b, 0) / x.length;
// What the real turn held, by kind and side ('you': the visitor). crit and miss: whose move it was. knockout: whose
// Pokemon fell. effect: a secondary effect of a damaging move, or an ability's (side: whose move or ability). lost: a
// turn lost (side: whose Pokemon). tie: the two were equally fast and moved at the same priority (side: who went
// first). A damage roll has no mark. These say what the turn HELD, not what moved the figure.
const bdMarks = (chunks, tie) => { const Sim = self.PSSim, out = [], side = (x) => (String(x || '').startsWith('p1') ? 'you' : 'them'), other = (x) => (x === 'you' ? 'them' : 'you'); let move = null, first = null;
	for (const c of chunks) for (const l of c) { const p = l.split('|'), k = p[1];
		if (k === 'move') { let m = null; try { m = Sim.Dex.moves.get(p[3]); } catch { m = null; } move = { side: side(p[2]), damaging: !!m && m.exists !== false && m.category !== 'Status' }; if (first === null) first = move.side; }
		else if (k === '-crit') out.push({ kind: 'crit', side: other(side(p[2])) });
		else if (k === '-miss') out.push({ kind: 'miss', side: side(p[2]) });
		else if (k === 'faint') out.push({ kind: 'knockout', side: side(p[2]) });
		else if (k === '-status') { if (l.includes('[from] ability') || (move && move.damaging && move.side !== side(p[2]))) out.push({ kind: 'effect', side: other(side(p[2])), what: String(p[3] || '') }); }
		else if (k === 'cant') { const what = String(p[3] || ''); if (what === 'flinch') out.push({ kind: 'effect', side: other(side(p[2])), what }); else if (what === 'par' || what === 'slp' || what === 'frz') out.push({ kind: 'lost', side: side(p[2]), what }); }
		else if (k === '-damage' && l.includes('[from] confusion')) out.push({ kind: 'lost', side: side(p[2]), what: 'confusion' });
		else if (k === 'upkeep' || k === 'turn') move = null; }
	if (tie && first !== null) out.unshift({ kind: 'tie', side: first });
	return out; };
const bdSig = (o) => JSON.stringify([Number.isFinite(o.band) ? o.band : null, Number.isFinite(o.cap) ? o.cap : null, Number.isFinite(o.least) ? o.least : null, o.reads || null, o.simLabel || null]);
// ONE BATTLE'S BREAKDOWN AS FAR AS IT HAS GOT: the battle again from its seeds and inputs (its state kept at every
// round of choices), the two seats rebuilt from their own streams, and each choice's heavy part once worked out.
// It takes the battle's inputs as they come, or all at once: the same inputs in the same order, so the same states.
function bdOpen(seeds, format, log0, o = {}) {
	const Sim = self.PSSim, { fn, net, session } = state, n = ++BD.seq, tag = `bd${n}:`, reads = o.reads || null;
	const BAND = Number.isFinite(o.band) ? o.band : 0.02, CAP = Number.isFinite(o.cap) ? o.cap : 32, LEAST = Number.isFinite(o.least) ? o.least : 8;
	const T = { replay: 0, runs: 0, forks: 0, copies: 0, net: 0, inputs: 0, copy: 0, feed: 0, sim: 0, waited: 0, block: 0, states: 0 };
	const names = [1, 2].map((i) => JSON.parse(log0[i].slice(log0[i].indexOf('{'))).name), box = { p1: [], p2: [], updates: 0 };
	const battle = new Sim.Battle({ formatid: format, seed: seeds.battle, send: null }); battle.send = bdWire(box);
	battle.setPlayer('p1', { name: names[0], seed: seeds.p1 }); battle.sendUpdates(); battle.setPlayer('p2', { name: names[1], seed: seeds.p2 }); battle.sendUpdates();
	const c = { tag, names, box, battle, groups: [], cur: null, forced: false, lines: [], heavy: new Map(), kept: new Map(), keeping: !!o.keep, took: 0, mark: 2166136261, skip: new Set(), T, seed: bdSeed(seeds), format, given: 0, miss: [], closed: 0, sig: bdSig(o), dead: false, onBlock: null };
	const seat1 = tag + 'p1', seat2 = tag + 'p2', base = seed16(seeds.battle);
	let mark = 0, rq = 0, read = 0, at1 = 0, at2 = null, seated = false, last = now();
	// the number the page gave each of his requests (every request of his stream counts, a waiting one too)
	const requests = () => { for (; read < box.p1.length; read++) if (box.p1[read].some((l) => l.startsWith('|request|'))) rq++; return rq; };
	// the worker's other work is let in before every copy of a seat and after every sample: nothing here holds it for
	// longer than one asking of the network (T.block: the longest it was held). `mark`: work begins (again) now.
	c.begin = () => { last = now(); };
	c.breathe = async () => { if (now() - last > 12) { const a = now(); T.block = Math.max(T.block, a - last); if (c.onBlock) c.onBlock(last, a); await bdPause(); T.waited += now() - a; last = now(); } };
	const ask = (seat) => serial(async () => {
		const a = now(), kinds = net.inputs.map((i) => i.type), proxy = fn.bdDecide(seat, kinds), blobs = proxy.toJs(); proxy.destroy();
		const feeds = {}; net.inputs.forEach((input, i) => { const raw = blobs[i].slice(); feeds[input.name] = new self.ort.Tensor(input.type, new ARRAY[input.type](raw.buffer, 0, raw.byteLength / ARRAY[input.type].BYTES_PER_ELEMENT), input.shape); });
		const b = now(), res = await session.run(feeds); T.inputs += b - a; T.net += now() - b; T.runs += 1;
		return { logits: Array.from(res[net.outputs.policy].data), value: Number(res[net.outputs.value].data[0]) };
	});
	// the battle's inputs from where this context has got to. -> false when stopped on the way
	c.advance = async (log, live) => { const a0 = now();
		while (c.lines.length < log.length) {
			const line = log[c.lines.length], before = c.mark; c.mark = (c.mark + bdMark(bdMark(2166136261, String(c.closed)), line)) >>> 0; c.lines.push(line); // (a sum within a round: the two sides' inputs stand in either order, see BDV)
			const m = /^>(p[12]) (.*)$/.exec(line);
			if (!m) { const f = /^>forcelose (p[12])/.exec(line); if (f && !battle.ended) { battle.lose(f[1]); battle.sendUpdates(); c.forced = true; } continue; }
			if (battle.ended) continue;
			if (!c.cur) { c.cur = { inputs: [], n1: box.p1.length, n2: box.p2.length, state: bdState(battle), even: null, pre: before }; c.groups.push(c.cur); mark = box.updates; T.states += c.cur.state.length;
				try { const a = battle.sides[0].active[0], b = battle.sides[1].active[0], pr = (mon) => mon.moveSlots.map((x) => battle.dex.moves.get(x.id).priority); if (a && b && !a.fainted && !b.fainted && a.getActionSpeed() === b.getActionSpeed()) c.cur.even = [pr(a), pr(b)]; } catch { c.cur.even = null; } }
			const asked = requests(), ok = battle.choose(m[1], m[2]); battle.sendUpdates(); c.cur.inputs.push([m[1], m[2], !!ok]); if (ok && m[1] === 'p1') c.cur.rqid = asked;
			if (box.updates > mark) { c.cur = null; c.closed++; }
			await c.breathe(); if (!live()) { T.replay += now() - a0; return false; }
		}
		T.replay += now() - a0; return true; };
	c.fits = (seeds2, format2, log, sig) => !c.dead && c.seed === bdSeed(seeds2) && c.format === format2 && c.sig === sig && c.lines.length <= log.length && c.lines.every((l, i) => l === log[i]);
	c.mine = () => c.groups.filter((g) => g.inputs.some((x) => x[0] === 'p1' && x[2]));
	// THE HEAVY PART of one choice: `his` option, and the network's pick where that differs, sampled on the same dice.
	// j: the choice's number among his locked choices (the dice are the battle's seed, j and the sample's number).
	// `gate`: looked at before every asking (the background's "is the worker idle?"). -> null when stopped on the way
	c.work = async (j, g, d, his, lastOk, live, gate) => {
		const matched = d.played === d.top, pick = d.options[d.top].choice;
		if (!seated) { if (reads === null) fn.bdSeat(seat1, tag + 'a', 'p1', 5000 + n * 2); else fn.bdSeat(seat1, tag + 'a', 'p1', 5000 + n * 2, reads); seated = true; }
		if (g.n1 > at1) { const a = now(); fn.bdFeed(seat1, JSON.stringify(box.p1.slice(at1, g.n1))); at1 = g.n1; T.feed += now() - a; }
		const memo1 = new Map(), memo2 = new Map(), pause = async () => { await c.breathe(); return live() && (!gate || await gate()); };
		const sample = async (option, dice) => {
			const a = now(), b2 = { p1: [], p2: [], updates: 0 }, f = Sim.Battle.fromJSON(g.state); f.restart(bdWire(b2)); f.prng = new Sim.PRNG(dice.join(',')); T.forks += 1;
			for (let i = 0; i < g.inputs.length; i++) { const ok = f.choose(g.inputs[i][0], i === lastOk ? option : g.inputs[i][1]); f.sendUpdates(); if (i === lastOk && !ok) { T.sim += now() - a; return { why: 'refused' }; } }
			T.sim += now() - a;
			for (let guard = 0; bdNeed(f) === 'p2'; guard++) {   // the other side's forced switch inside the turn
				if (guard > 3) return { why: 'stuck' };
				const k2 = bdPlain(b2.p2); let choice = memo2.get(k2);
				if (choice === undefined) {
					if (!(await pause())) return { why: 'stopped' };
					const t = now();
					if (at2 === null) { if (reads === null) fn.bdSeat(seat2, tag + 'b', 'p2', 5001 + n * 2); else fn.bdSeat(seat2, tag + 'b', 'p2', 5001 + n * 2, reads); at2 = 0; }
					if (at2 < g.n2) { fn.bdFeed(seat2, JSON.stringify(box.p2.slice(at2, g.n2))); at2 = g.n2; }
					const todo = fn.bdFork(seat2, tag + 'y', JSON.stringify(b2.p2)); T.copies += 1; T.copy += now() - t;
					if (todo !== 'decide') { fn.bdDrop(tag + 'y'); return { why: 'stuck' }; }
					const r = await ask(tag + 'y'); choice = fn.bdChosen(tag + 'y', r.logits); fn.bdDrop(tag + 'y'); memo2.set(k2, choice);
				}
				const t = now(), ok = f.choose('p2', choice); f.sendUpdates(); T.sim += now() - t; if (!ok) return { why: 'stuck' };
			}
			const need = bdNeed(f);
			if (need === 'end') return { value: f.winner === names[0] ? 1 : f.winner === names[1] ? 0 : 0.5 };
			if (need !== 'p1' && need !== 'both') return { why: 'stuck' };
			const k1 = bdPlain(b2.p1); let value = memo1.get(k1);
			if (value === undefined) {
				if (!(await pause())) return { why: 'stopped' };
				const t = now(), todo = fn.bdFork(seat1, tag + 'x', JSON.stringify(b2.p1)); T.copies += 1; T.copy += now() - t;
				if (todo !== 'decide') { fn.bdDrop(tag + 'x'); return { why: 'stuck' }; }
				const r = await ask(tag + 'x'); fn.bdDrop(tag + 'x'); value = (r.value + 1) / 2; memo1.set(k1, value);
			}
			return { value };
		};
		const A = [], B = []; let why = null;
		const flat = (x) => Math.max(...x) - Math.min(...x) < 1e-9, band = (x) => 1.96 * bdSd(x) / Math.sqrt(x.length);
		while (A.length < CAP && !why) {
			for (let s = A.length, to = s + 4; s < to && !why; s++) {
				const dice = [0, 1, 2, 3].map((q) => (base + j * 104729 + s * 1299709 + q * 15485863 + 11) % 65536);
				const a = await sample(his, dice); if (!live() || a.why === 'stopped') return null;
				if (a.why) { why = a.why; break; }
				if (!matched) { const b = await sample(pick, dice); if (!live() || b.why === 'stopped') return null; if (b.why) { why = 'pick-' + b.why; break; } B.push(b.value); }
				A.push(a.value); if (!(await pause())) return null;
			}
			if (why) break;
			if (A.length < LEAST) continue;   // (four alike can hide a one-in-three event; a turn seen before costs no asking, so more are nearly free)
			const D = matched ? null : A.map((x, i) => x - B[i]);
			if (flat(A) && (matched || flat(B))) break;
			if (band(A) <= BAND && (matched || band(D) <= BAND)) break;
		}
		return { j, his, pick, matched, A, B, why };
	};
	// what the device kept of this battle's heavy parts: taken back one at a time, each only where it was worked out
	// from exactly what stands here; and each new one given to the page to keep
	c.preload = (list) => { for (const [rqid, h] of list || []) { c.kept.set(rqid, h); c.given++; } };
	c.take = (rqid, j, g, his, pick, matched) => { const k = c.kept.get(rqid); if (!k) return null; c.kept.delete(rqid);
		const nums = (x) => Array.isArray(x) && x.length <= CAP && x.every((v) => typeof v === 'number' && Number.isFinite(v));
		{ const now = { j, his, pick, matched, pre: g.pre, inputs: bdRound(g.inputs) }, bad = Object.keys(now).find((f) => k[f] !== now[f]); if (bad && c.miss.length < 4) c.miss.push([rqid, bad, String(k[bad]).slice(0, 160), String(now[bad]).slice(0, 160)]); } // (development: why a kept part was not taken)
		if (k.j !== j || k.his !== his || k.pick !== pick || k.matched !== matched || k.pre !== g.pre || k.inputs !== bdRound(g.inputs) || !nums(k.A) || !nums(k.B) || !(k.why === null || typeof k.why === 'string') || (!k.why && (k.A.length < 1 || (!matched && k.B.length !== k.A.length)))) return null;
		c.took++; return { j, his, pick, matched, A: k.A, B: k.B, why: k.why }; };
	c.keep = (rqid, g, h) => { if (c.keeping) post({ type: 'breakdown-kept', bd: BDV, seed: c.seed, sig: c.sig, one: [rqid, { ...h, pre: g.pre, inputs: bdRound(g.inputs) }] }); };
	c.drop = () => { c.dead = true; try { fn.bdClear(tag); } catch {} };
	return c;
}
// THE HEAVY PARTS OF THE BATTLE BEING PLAYED, in the background (start()'s `early`; see the head of this section):
// called at each lock and after each message of the visitor's stream; one choice at a time, oldest first. It gives
// way for good when the battle's own breakdown is asked for (breakdown() takes over what is left).
function bdEarly(b) {
	if (!b.early || !b.seat || b.seat.broken || b.replay || b.input.length < 3) return;
	let x = BD.ctx;
	if (x && x.id !== b.id) { bdDrop(); x = null; }
	if (!x) {
		try { x = BD.ctx = { id: b.id, over: false, pumping: null, c: bdOpen(b.seeds, b.format, b.input, b.early) }; x.c.preload(bdKept(b.kept, x.c.seed, x.c.sig)); } catch { b.early = null; return; }
		x.c.onBlock = (from, to) => { BD.early.block = Math.max(BD.early.block, to - from); BD.early.usual = Math.max(to - from, BD.early.usual * 0.9); BD.blocks.push([bdAbs(from), bdAbs(to)]); if (BD.blocks.length > 400) BD.blocks.splice(0, 200); };
	}
	if (x.over || x.pumping) return;
	const c = x.c, live = () => !c.dead && !(b.closed && !b.over);
	// (paced, above: the two signs of a hurried rhythm, and the short moments that are then left to his press)
	const SKIP = 700, HURRY = 1000, RUN = 3, PACED = b.early.pace === 'paced';
	const hurried = () => { const t = b.thinks.slice(-RUN); return t.length === RUN && t.every((ms) => ms < HURRY); };
	const late = () => { if (!PACED || b.over || b.open === null) return false; const t = bdAbs(now());
		if (b.gap !== null && b.gap < SKIP && t - bdAbs(b.openAt) < SKIP) return true; // (1) he pressed at once last time
		if (!hurried()) return false; const up = b.told ? b.up : bdAbs(b.openAt); return up !== null && t - up < HURRY; }; // (2) his buttons have only just come up
	const idle = async () => { let waited = false;
		while (live() && !x.over && (BD.hidden || (!b.over && (b.busy > 0 || b.seat.pend > 0 || now() - b.touched < 60)) || late())) { waited = true; await new Promise((resolve) => setTimeout(resolve, 25)); }
		if (waited) c.begin(); return live(); };
	x.pumping = (async () => {
		try {
			while (await idle() && !x.over) {
				c.begin(); if (!(await c.advance(b.input, live))) break;
				const todo = b.seat.log.filter((t) => t && t.kind === 'seat' && t.data && !bdOnly(t.data) && !c.heavy.has(t.data.rqid) && !c.skip.has(t.data.rqid)).sort((a, q) => a.data.rqid - q.data.rqid)[0];
				if (!todo) break;
				const d = todo.data, mine = c.mine(), j = mine.findIndex((g) => g.rqid === d.rqid), g = mine[j];
				if (j < 0 || g === c.cur) break;   // (its turn has not resolved here yet: the next lock comes back to it)
				const lastOk = g.inputs.reduce((a, q, i) => (q[0] === 'p1' && q[2] ? i : a), -1), his = g.inputs[lastOk][1];
				if (d.played === null || d.played === undefined || !d.options[d.played] || d.options[d.played].choice !== his) { c.skip.add(d.rqid); continue; }
				const was = c.take(d.rqid, j, g, his, d.options[d.top].choice, d.played === d.top), h = was || await c.work(j, g, d, his, lastOk, live, idle); if (!h) break;
				c.heavy.set(d.rqid, h); if (!was) { c.keep(d.rqid, g, h); BD.early.choices++; }
			}
		} catch { /* what is left is the end's to work out, and to say where it could not */ } finally { x.pumping = null; }
	})();
}
async function breakdown(key, record, o = {}) {
	const my = ++BD.run, live = () => BD.run === my, t0 = now(), FAR = 0.10, EDGE = 0.05, LUCKY = 0.10;
	const out = (m) => post({ type: 'breakdown', key, ...m });
	let c = null, own = false;
	try {
		if (state.battles.size && [...state.battles.values()].some((b) => !b.over && !b.closed)) return out({ stopped: 'battle' });
		if (!record || !record.seed || !Array.isArray(record.inputLog) || record.inputLog.length < 4) return out({ failed: 'record' });
		if (o.simLabel && o.simLabel !== state.simLabel) return out({ failed: 'version' });
		// ---- this battle's context: the one its background work left, where there is one; else a new one
		const log = record.inputLog, format = record.format || state.config.format || 'gen3randombattle', kept = BD.ctx;
		if (kept && kept.c.fits(record.seed, format, log, bdSig(o))) { kept.over = true; if (kept.pumping) await kept.pumping; if (!live()) return out({ stopped: BD.why }); c = kept.c; }
		else { bdDrop(); c = bdOpen(record.seed, format, log, o); own = true; c.preload(bdKept(o.kept, c.seed, c.sig)); } // (another battle's background work, or one made otherwise, is of no use here)
		const T = c.T, had = c.heavy.size; let first = null, there = 0;
		// ---- the battle again, from its seeds and inputs, its state kept at every round of choices
		c.begin(); if (!(await c.advance(log, live))) return out({ stopped: BD.why });
		const { box, battle, names, forced } = c, mine = c.mine();
		const seats = (record.thinking || []).filter((t) => t && t.kind === 'seat' && t.data).sort((a, b) => a.data.rqid - b.data.rqid);
		// each thing the seat said is paired with the choice it was said of, by the request's number. A choice the record
		// holds nothing for (a battle brought back after a reload can lack the one that was being thought about) has no
		// entry; a thing said of no choice the inputs account for is not a record to work through.
		const place = new Map(mine.map((g, i) => [g.rqid, i])), said = new Map(seats.map((t) => [t.data.rqid, t]));
		if (!seats.length || seats.some((t) => !place.has(t.data.rqid))) return out({ failed: 'pairing', seats: seats.length, choices: mine.length });
		const won = battle.ended ? (battle.winner === names[0] ? 1 : battle.winner === names[1] ? 0 : 0.5) : null;
		const from = Number.isInteger(o.from) && o.from > 0 ? o.from : 0; let k = from, worked = 0;
		for (let at = from; at < seats.length; at++) {
			const j = place.get(seats[at].data.rqid), g = mine[j], d = seats[at].data, lastOk = g.inputs.reduce((a, x, i) => (x[0] === 'p1' && x[2] ? i : a), -1), his = g.inputs[lastOk][1];
			const entry = { rqid: d.rqid, turn: seats[at].turn, decision: seats[at].decision, forced: !!d.forced, state: 'done', before: d.chance };
			const done = () => { worked++; if (first === null) first = now() - t0; out({ entry, k: ++k, n: seats.length }); };
			if (d.played === null || d.played === undefined || !d.options[d.played] || d.options[d.played].choice !== his) { entry.state = 'could-not'; entry.why = 'record'; entry.grade = null; done(); continue; }
			const name = (x) => ({ kind: x.kind, name: x.name }), matched = d.played === d.top;
			Object.assign(entry, { his: name(d.options[d.played]), pick: name(d.options[d.top]), matched });
			const later = j + 1 < mine.length ? said.get(mine[j + 1].rqid) : null, next = j + 1 < mine.length ? (later ? later.data.chance : null) : (forced ? null : won);
			// one option: nothing to weigh. Its entry says so and holds what the record says (his chance after it too), no figure, grade or luck
			if (bdOnly(d)) { Object.assign(entry, { state: 'only', only: true, grade: null, after: next === undefined ? null : next }); done(); continue; }
			// the heavy part: what the background left for exactly this choice, or worked out now
			let h = c.heavy.get(d.rqid);
			if (h && h.j === j && h.his === his && h.pick === d.options[d.top].choice) there++;
			else if ((h = c.take(d.rqid, j, g, his, d.options[d.top].choice, matched))) { c.heavy.set(d.rqid, h); there++; }
			else { h = await c.work(j, g, d, his, lastOk, live, null); if (!h) return out({ stopped: BD.why }); c.heavy.set(d.rqid, h); c.keep(d.rqid, g, h); }
			const { A, B, why } = h;
			if (why) { entry.state = 'could-not'; entry.why = why; entry.grade = matched ? 'matched' : null; done(); continue; }
			const D = matched ? null : A.map((x, i) => x - B[i]), r4 = (x) => Math.round(x * 1e4) / 1e4, bandOf = (x) => r4(1.96 * bdSd(x) / Math.sqrt(x.length));
			entry.expected = { his: r4(bdMean(A)), ...(matched ? {} : { pick: r4(bdMean(B)) }) }; entry.band = { his: bandOf(A), ...(matched ? {} : { pick: bandOf(B) }) };
			entry.worth = matched ? 0 : r4(bdMean(D)); entry.within = matched ? 0 : bandOf(D);
			entry.after = next === undefined ? null : next; entry.luck = entry.after === null ? null : r4(entry.after - bdMean(A)); entry.lucky = entry.luck !== null && Math.abs(entry.luck) >= LUCKY;
			{ const n = (x) => { const m = /^move (\d)$/.exec(x || ''); return m ? Number(m[1]) - 1 : -1; }, reply = g.inputs.filter((x) => x[0] === 'p2' && x[2]).map((x) => x[1]).pop(), a = n(his), b = n(reply);
				entry.marks = bdMarks(box.p1.slice(g.n1, j + 1 < mine.length ? mine[j + 1].n1 : box.p1.length), !!g.even && a >= 0 && b >= 0 && g.even[0][a] === g.even[1][b]); }
			entry.grade = matched ? 'matched' : entry.worth <= -FAR && entry.worth + entry.within <= -EDGE ? 'below' : entry.worth >= FAR && entry.worth - entry.within >= EDGE ? 'above' : null;
			entry.samples = A.length;
			done();
		}
		// (timings: this context's whole work, the background's with it; `there`: choices whose heavy part was there when asked for)
		BD.game.there = there; BD.game.choices = seats.filter((t) => !bdOnly(t.data)).length; // (of the game just played: see PACED)
		out({ done: true, worked, timings: { ms: Math.round(now() - t0), replay: Math.round(T.replay), first: Math.round(first || 0), runs: T.runs, forks: T.forks, copies: T.copies, net: Math.round(T.net), inputs: Math.round(T.inputs), copy: Math.round(T.copy), feed: Math.round(T.feed), sim: Math.round(T.sim), waited: Math.round(T.waited), block: Math.round(T.block), statesBytes: T.states, there, had, took: c.took } });
	} catch (error) { out({ failed: 'error', message: String(error && error.message || error).split('\n').slice(-2).join(' ').slice(0, 300) }); }
	finally { if (own && c) c.drop(); }
}
const seed16 = (seed) => (Number(seed[0]) * 7919 + Number(seed[1]) * 31 + Number(seed[2]) * 7 + Number(seed[3])) % 65536;

self.onmessage = (message) => {
	const m = message.data;
	// the screen's word that the open request's buttons are on show and can be pressed (or are covered again): read at once
	if (m.type === 'controls') { const b = state.battles.get(m.id); if (b && !b.over && m.rqid === b.open) { b.told = true; b.up = m.shown ? (Number.isFinite(m.at) ? m.at : bdAbs(now())) : null; } return; }
	// a press: how long it waited to be read here, and whether an asking of the background's was under way when it was made
	if (m.type === 'choose' && Number.isFinite(m.at)) { { const b = state.battles.get(m.id), asking = BD.blocks.some(([from, to]) => m.at >= from && m.at < to); BD.game.presses++; if (asking) BD.game.met++; BD.presses.push({ wait: Math.round((bdAbs(now()) - m.at) * 10) / 10, asking, after: b && b.openAt ? Math.round(m.at - bdAbs(b.openAt)) : null }); } if (BD.presses.length > 2000) BD.presses.splice(0, 1000); }
	queue = queue.then(async () => {
		if (m.type === 'init') await init(m.config);
		else if (m.type === 'start') { bdStop('battle'); bdDrop(); BD.hidden = !!m.hidden; BD.game = { presses: 0, met: 0, there: null, choices: null }; // (of the battle now begun or brought back: the presses since this page was loaded)
			 start(m.id, m.name, m.seeds, m.resume || null, m.seat || null, { version: m.version || null, sim: m.sim || null, simLabel: m.simLabel || null, early: m.early || null, kept: m.kept || null }); }
		else if (m.type === 'breakdown') breakdown(m.key, m.record, m.options || {});
		else if (m.type === 'breakdown-stop') bdStop(m.why);
		else if (m.type === 'breakdown-hidden') BD.hidden = !!m.hidden;
		else if (m.type === 'choose') choose(m.id, m.choice, m.rqid, m.at);
		else if (m.type === 'forfeit') forfeit(m.id);
		else if (m.type === 'close') close(m.id);
		else if (m.type === 'replay') post({ type: 'replayed', key: m.key, result: await replay(m.game) });
		else if (m.type === 'tables') { state.tables = JSON.parse(state.fn.tables(m.labels.join('\n').split('\n').filter(Boolean))); post({ type: 'tables', labels: state.tables }); }
		else if (m.type === 'stats') post({ type: 'stats', stats: stats() });
	}).catch((error) => post({ type: 'failed', message: (String(error && error.stack || error) + (error && error.cause && error.cause.message ? '\n' + error.cause.message : '')).slice(0, 2000), during: m.type, key: m.key, ...(error && error.download === true ? { download: true } : {}) }));
};
