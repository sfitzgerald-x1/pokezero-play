// replay-engine.js: the engine contract (engine/README.md) with no server and no bot: a recorded battle, played back.
//
// A fixture (engine/fixtures/*.json) is one real battle as the contract's own events, in the order they arrived, with
// a marker wherever the visitor's choice was sent. This engine gives those events to a screen exactly as a live
// engine would: it stops at each request that was answered and waits for choose(); when the choice is the recorded
// one it goes on. A recording cannot follow any other choice, and says so:
//   - by default a different choice comes back as a "refused" event that names the recorded choice;
//   - with { lenient: true } it goes on with the recorded choice anyway and says so in a "|message|" line.
// Where the recording itself holds a choice the server refused, the first choice sent at that request (whatever it
// is) is answered with the recorded refusal, so a screen's handling of "refused" can be seen.
//
// Works in a page, a worker and Node. No dependencies.

export class EngineError extends Error {
	constructor(code, message) { super(message); this.name = 'EngineError'; this.code = code; }
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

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
//   fixtures  the recorded battles: objects, or addresses to fetch them from. start() plays them in turn.
//   pace      ms between events once a choice has been made (default 120; 0 plays as fast as it is read)
//   think     ms before the first event after a choice, standing in for the bot's decision (default 250)
//   lenient   go on with the recorded choice when the screen sends another (default false: refuse it)
//   auto      play the recorded choices by itself, `auto` ms after each request (default 0: wait for the screen)
//   seat      the recording's `seat` events (what the network would have played from the visitor's seat): 'locked'
//             gives each where it was recorded, after the lines that followed its choice (the default, if the
//             recording holds them); 'after' gives none during the battle and all in the record; 'never' none at all
//   breakdown false: the recording's breakdown is not offered (default: offered where the recording holds one)
//   breakdownPace  ms between two entries of a breakdown (default 400; 0 gives them as fast as they are read)
export function replayEngine(options = {}) {
	const o = { fixtures: [], pace: 120, think: 250, lenient: false, auto: 0, seat: 'locked', breakdown: true, breakdownPace: 400, ...options };
	if (!o.fixtures.length) throw new EngineError('unreachable', 'replay engine: no fixtures given');
	const loaded = new Map();
	let turn = 0; // which fixture start() plays next
	let cut = null; // a battle whose connection was cut (battle.cut()): { index, done }, for the next start() to go back into

	async function load(index) {
		if (!loaded.has(index)) {
			const f = o.fixtures[index];
			loaded.set(index, typeof f === 'string' || f instanceof URL ? await (await fetch(f)).json() : f);
		}
		return loaded.get(index);
	}

	async function describe() {
		const f = await load(turn % o.fixtures.length);
		const has = f.events.some((e) => e.type === 'thinking' && e.kind === 'seat');
		const seat = has && o.seat !== 'never' ? (o.seat === 'after' ? 'after' : 'locked') : 'never';
		return { ...f.describe, kind: 'replay', shows: { ...f.describe.shows, seat, breakdown: o.breakdown !== false && !!f.breakdown && seat !== 'never' } };
	}

	async function ready(onProgress) {
		for (let i = 0; i < o.fixtures.length; i++) { onProgress?.({ what: 'recorded battles', done: i, total: o.fixtures.length }); await load(i); }
		onProgress?.({ what: 'recorded battles', done: o.fixtures.length, total: o.fixtures.length });
	}

	// start({ name, fixture }): `fixture` picks one by its place in the list or by its id; otherwise they come in turn.
	// The battle is the recording's, so its lines carry the recording's name for the visitor, not `name`.
	async function start({ fixture } = {}) {
		breaking?.('battle'); // (a breakdown never costs a battle)
		const back = fixture === undefined ? cut : null; cut = null; // an unfinished battle: back into it, as on a server
		let index = back ? back.index : turn++ % o.fixtures.length;
		if (Number.isInteger(fixture)) index = fixture;
		else if (typeof fixture === 'string') {
			await ready();
			const found = [...loaded.entries()].find(([, f]) => f.id === fixture);
			if (!found) throw new EngineError('unreachable', `replay engine: no fixture "${fixture}"`);
			index = found[0];
		}
		const f = await load(index);
		const events = channel();
		const queue = f.events.slice(back ? back.done : 0); // what is left of the recording
		let open = null;       // the request waiting for a choice: { rqid, expect: [{ choice, refusal }] }
		let closed = false, running = false, turnNow = 0;
		const thought = []; // the thinking events given so far
		// A `seat` event as this battle gives it: not at all ('never'); with "played" as the choice that was really sent,
		// where a lenient replay went on with the recorded one.
		const sentInstead = new Map(); // rqid -> the choice the screen sent, where it was not the recorded one
		const isSeat = (e) => e.type === 'thinking' && e.kind === 'seat';
		const seatAs = (e) => { if (!isSeat(e) || !sentInstead.has(e.data.rqid)) return e; const at = e.data.options.findIndex((x) => x.choice === sentInstead.get(e.data.rqid)); return { ...e, data: { ...e.data, played: at < 0 ? null : at } }; };
		const recordAs = (record) => ({ ...record, thinking: (record.thinking || []).filter((e) => !isSeat(e) || o.seat !== 'never').map(seatAs) });

		// The recorded choices that answer the request just given: zero or more refused attempts, then the one that stood.
		function expected() {
			const list = [];
			let i = 0;
			while (queue[i] && queue[i].type === 'choice') {
				const refusal = queue[i + 1] && queue[i + 1].type === 'refused' ? queue[i + 1] : null;
				list.push({ choice: queue[i].choice, refusal });
				i += refusal ? 2 : 1;
				if (!refusal) break;
			}
			return list;
		}

		async function run(first) {
			if (running) return;
			running = true;
			if (first) await sleep(first);
			while (queue.length && !closed) {
				const e = queue[0];
				if (e.type === 'choice') break; // an answer is needed first (set up when its request was given)
				queue.shift();
				if (isSeat(e)) { // (never before the lines after its choice: that is where the recording holds it)
					if (o.seat === 'never') continue;
					const given = seatAs(e); thought.push(given);
					if (o.seat !== 'after') events.push(given);
					continue;
				}
				events.push(e.type === 'end' ? { ...e, record: recordAs(e.record) } : e);
				if (e.type === 'thinking') thought.push(e);
				if (e.type === 'lines') for (const l of e.lines) { const m = /^\|turn\|(\d+)/.exec(l); if (m) turnNow = Number(m[1]); }
				if (e.type === 'request') {
					const expect = expected();
					if (expect.length) {
						open = { rqid: e.rqid, expect };
						if (o.auto) setTimeout(() => { if (open && open.rqid === e.rqid) battle.choose(battle.recorded(), e.rqid); }, o.auto);
						break;
					}
				}
				if (e.type === 'end') { events.end(); break; }
				if (o.pace) await sleep(o.pace);
			}
			running = false;
		}

		const battle = {
			id: f.id || `fixture-${index + 1}`,
			name: f.name,
			resumed: !!back,
			events,
			// Not part of the contract: the recorded choice for the request that is open now, or null. For a
			// development page's "play the recorded move".
			recorded() { return open ? open.expect[open.expect.length - 1].choice : null; },
			choose(choice, rqid) {
				if (closed || !open || rqid !== open.rqid) return;
				const step = open.expect[0];
				if (step.refusal) { // the recording's own refused attempt: whatever was sent now gets that refusal
					queue.splice(0, 2); open.expect.shift();
					events.push(step.refusal);
					if (o.auto) setTimeout(() => { if (open && open.rqid === rqid) battle.choose(battle.recorded(), rqid); }, o.auto);
					return;
				}
				if (choice !== step.choice) {
					if (!o.lenient) {
						events.push({ type: 'refused', rqid, message: `[Replay] The recorded battle chose "${step.choice}" here; "${choice}" cannot be played back.` });
						return;
					}
					sentInstead.set(rqid, choice);
					events.push({ type: 'lines', lines: [`|message|Replay: "${choice}" was sent; the recording goes on with "${step.choice}".`] });
				}
				queue.shift(); open = null;
				run(o.think);
			},
			// A recording has no forfeit in it: the battle ends here as the bot's win, as a real forfeit does.
			forfeit() {
				if (closed || events.ended) return;
				open = null; queue.length = 0;
				const end = f.events.find((e) => e.type === 'end');
				events.push({ type: 'lines', lines: [`|-message|${f.name} forfeited.`, '|', `|win|${f.bot || 'PokeZero'}`] });
				events.push({ type: 'end', winner: 'bot', reason: 'forfeit', record: { ...(end ? end.record : { v: 1 }), thinking: thought.slice(), result: { winner: 'bot', turns: turnNow } } });
				events.end();
			},
			close() { closed = true; events.end(); },
			// Not part of the contract: the connection is cut here, as a server's can be. The battle fails as the
			// server engine's does (resumable), and the next start() goes back into it from its first line. For a
			// development page or a proof that must show what the screen says then.
			cut() {
				if (closed || events.ended) return;
				cut = { index, done: f.events.length - queue.length }; closed = true; open = null;
				events.push({ type: 'failed', message: 'The connection to the server was lost.', resumable: true }); events.end();
			},
		};
		if (back) { // the events begin again from the battle's first line: the lines so far as one event, the bot's
			// thinking so far, and the request that stood when the connection went
			const past = f.events.slice(0, back.done), lines = past.filter((e) => e.type === 'lines').flatMap((e) => e.lines);
			for (const l of lines) { const m = /^\|turn\|(\d+)/.exec(l); if (m) turnNow = Number(m[1]); }
			if (lines.length) events.push({ type: 'lines', lines });
			for (const e of past) if (e.type === 'thinking' && !(isSeat(e) && o.seat === 'never')) { thought.push(e); if (!(isSeat(e) && o.seat === 'after')) events.push(e); }
			const request = queue[0] && queue[0].type === 'choice' ? [...past].reverse().find((e) => e.type === 'request') : null;
			if (request) { events.push(request); open = { rqid: request.rqid, expect: expected() }; if (o.auto) setTimeout(() => { if (open && open.rqid === request.rqid) battle.choose(battle.recorded(), request.rqid); }, o.auto); }
		}
		run(0);
		return battle;
	}

	// The breakdown of a recorded battle (engine/README.md, "The breakdown"): the list recorded with it (made by the
	// browser engine from that battle's own record), given as a live engine gives it: what the record says of each
	// locked choice at once, then an entry every `breakdownPace` ms, then the summary. One at a time; a battle that
	// starts stops it. A record that is none of the recordings': failed, 'record'. Not offered: failed, 'off'.
	let breaking = null;
	function breakdown(record) {
		const events = channel(); let over = false;
		const finish = (event) => { if (over) return; over = true; if (breaking === stop) breaking = null; events.push(event); events.end(); };
		const stop = (why = 'asked') => finish({ type: 'stopped', why });
		(async () => {
			let f = null;
			for (let i = 0; i < o.fixtures.length && !f; i++) { const x = await load(i), end = x.events.find((e) => e.type === 'end'); if (end && record && record.seed && JSON.stringify(end.record.seed) === JSON.stringify(record.seed)) f = x; }
			if (!f) return finish({ type: 'failed', code: 'record' });
			if (o.breakdown === false || !f.breakdown) return finish({ type: 'failed', code: 'off' });
			breaking?.('asked'); breaking = stop;
			const seats = f.events.filter((e) => e.type === 'thinking' && e.kind === 'seat').sort((a, b) => a.data.rqid - b.data.rqid), name = (x) => (x ? { kind: x.kind, name: x.name } : null);
			const choices = seats.map((t) => ({ rqid: t.data.rqid, turn: t.turn, decision: t.decision, forced: !!t.data.forced, ...(t.data.options.length === 1 ? { only: true } : {}), his: name(t.data.options[t.data.played]), pick: name(t.data.options[t.data.top]), matched: t.data.played === t.data.top, before: t.data.chance }));
			const { entries, summary } = f.breakdown;
			events.push({ type: 'choices', n: choices.length, choices });
			for (let k = 0; k < entries.length; k++) { if (o.breakdownPace > 0) await sleep(o.breakdownPace); if (over) return; events.push({ type: 'entry', k: k + 1, n: entries.length, entry: entries[k] }); }
			finish({ type: 'done', summary });
		})().catch(() => finish({ type: 'failed', code: 'error' }));
		return { events, stop };
	}

	// The board, for a screen's sheet: a recorded answer (engine/fixtures/board.json), as an object or an address.
	// `rows: 'server'` leaves out the games played in a browser and counts again; any `line` is answered as recorded.
	let kept = null;
	async function board(query = {}) {
		if (!o.board) { const e = new Error('This page has no board.'); e.code = 'board'; throw e; }
		kept ||= typeof o.board === 'string' || o.board instanceof URL ? await (await fetch(o.board)).json() : o.board;
		let answer = structuredClone(kept);
		if (query.rows === 'server') {
			const recent = kept.recent.filter((r) => r.engine === 'server'), n = (k) => recent.filter((r) => r.result === k).length;
			const old = recent.slice().reverse();
			const checkpoints = kept.checkpoints.map((c) => { const of = old.filter((r) => r.model === c.model); return of.length ? { ...c, from: of[0].at, to: of[of.length - 1].at, played: of.length, wins: of.filter((r) => r.result === 'win').length } : null; }).filter(Boolean);
			answer = { ...answer, rows: 'server', recent, checkpoints, games: recent.length, wins: n('win'), losses: n('loss'), ties: n('tie'),
				rolling: old.map((r, i) => { const w = old.slice(Math.max(0, i - 19), i + 1); return { at: r.at, n: w.length, rate: Math.round(1000 * w.filter((x) => x.result === 'win').length / w.length) / 1000, net: w.filter((x) => x.result === 'loss').length, ties: w.filter((x) => x.result === 'tie').length }; }) };
		}
		// one name's games (the recorded board holds every game, so the record is counted from its rows)
		if (typeof query.name === 'string' && query.name !== '') {
			const id = (x) => String(x || '').toLowerCase().replace(/[^a-z0-9]+/g, ''), who = id(query.name), list = who ? answer.recent.filter((r) => id(r.name) === who) : [], n = (k) => list.filter((r) => r.result === k).length;
			answer = { ...answer, recent: list, player: { name: list.length ? list[0].name : query.name.trim().slice(0, 18), games: list.length, wins: n('win'), losses: n('loss'), ties: n('tie') } };
		}
		return answer;
	}

	return { describe, ready, start, board, breakdown };
}
