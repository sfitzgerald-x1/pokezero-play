// record.js: one whole battle on the browser engine as a fixture for the replay engine (engine/README.md).
//
//   const fixture = await recordFixture(engine, { id, title, seeds, player });
//
// A fixture made here holds nothing but what anyone can make again: the battle is played from the seeds given,
// against the published network, with a visitor that is a rule (below). No person plays.
//
//   engine   a browser engine (browser-engine.js) made with
//              shows: { chance: 'live', policy: 'never', beliefs: 'never', time: 'never', seat: 'locked' }, keep: ''
//            (and breakdown: true to have the battle's breakdown made and kept with it)
//            and with no host that deals (the seeds are the ones given here).
//   seeds    { battle, p1, p2 }: each four whole numbers below 65536.
//   player   who sits in the visitor's seat:
//              { kind: 'random', seed, refuse }   a chooser: among what the request allows, a move, or one time in
//                       seven a switch if it is not trapped, by a counter started at `seed`. `refuse` (a turn, or
//                       0 for never): at its first choice of a move from that turn on it first sends a switch to
//                       the Pokémon already out, which the engine refuses, and then chooses as ever.
//              { kind: 'seat', refuse }           the network itself: at each request, what a second copy of it
//                       would play from the visitor's seat (the events of kind 'seat'). The engine gives that
//                       pick only once the request's own choice is locked, so the battle is played from the same
//                       seeds again and again, each time following the picks learned so far, until one playing
//                       ends with every choice the network's own. That playing is the fixture.
//              { kind: 'script', open }           a fixed hand, for a battle that must go one way: the choices in
//                       `open`, one for each request in order, each only where the request allows it; after them
//                       (and wherever one is not allowed) the first move allowed, and at a forced switch the LAST
//                       of the bench. (The battle to the simulator's turn limit was recorded with it.)
//
// The fixture: { v: 1, id, title, name: 'Visitor', bot, turns, covers, describe, seeds, player, events }: the
// contract's events, with { type: 'choice', choice, rqid } after each request answered.
//
// THE ORDER is the one the replay engine reads, and the one a visitor who takes a moment over each choice gets:
// the lines, the `seat` event of the choice before, the request, its choice, then the bot's thinking for that
// turn. A rule answers at once, faster than the network thinks, so three things are set in their places here and
// nothing else is moved: a request is taken up only when the `seat` event of every earlier choice has come; a
// refusal stands right after the choice it refuses; and thinking that came while a request waited, or before its
// refusal, stands after the choice that stood.
// The simulator stamps the hour into `|t:|` lines; here the n-th stamp is set to n steps of twenty seconds after the
// start of 16 April 2026 (the day of the set lists), so that the same seeds give the same fixture, byte for byte.
const DAY0 = 1776297600;   // 2026-04-16T00:00:00Z
const STEP = 20;

const allowed = (request) => {
	const bench = request.side.pokemon.map((p, i) => ({ p, i })).filter(({ p }) => !p.active && !/ fnt$/.test(p.condition)).map(({ i }) => `switch ${i + 1}`);
	if (request.forceSwitch) return { forced: true, bench, moves: [], trapped: false };
	const active = request.active[0], moves = active.moves.map((m, i) => ({ m, i })).filter(({ m }) => !m.disabled && (m.pp === undefined || m.pp > 0)).map(({ i }) => `move ${i + 1}`);
	return { forced: false, bench, moves: moves.length ? moves : ['move 1'], trapped: !!(active.trapped || active.maybeTrapped) };
};

// One playing of the battle. `pick(request, n)`: the choice for the n-th request that wants one (0 is the first).
// `seen(n, options)`: the network's options from the visitor's seat for that request; returning false stops the
// playing there (the battle is given up).
async function play(engine, { seeds, name, pick, seen, refuse }) {
	const battle = await engine.start({ name, seeds }), events = [], order = new Map();   // rqid -> n
	const owed = new Set();   // requests answered whose `seat` event has not come yet
	let turn = 0, refused = false, stopped = false, standing = null, waiting = null, refusing = false, held = [];
	const settle = (e) => {   // the choice that stands for request e: its marker, then what was held for it
		const choice = pick(e.request, order.get(e.rqid)); events.push({ type: 'choice', choice, rqid: e.rqid }); battle.choose(choice, e.rqid);
		owed.add(e.rqid); events.push(...held); held = [];
	};
	const answer = (e) => {
		events.push(e); standing = e;
		if (!order.has(e.rqid)) order.set(e.rqid, order.size);
		if (refuse && !refused && turn >= refuse && !e.request.forceSwitch) { refused = refusing = true; events.push({ type: 'choice', choice: 'switch 1', rqid: e.rqid }); battle.choose('switch 1', e.rqid); return; }
		settle(e);
	};
	for await (const e of battle.events) {
		if (e.type === 'lines') { events.push(e); for (const l of e.lines) { const m = /^\|turn\|(\d+)/.exec(l); if (m) turn = Number(m[1]); } }
		else if (e.type === 'thinking' && e.kind === 'seat') {
			events.push(e); owed.delete(e.data.rqid);
			if (seen && order.has(e.data.rqid) && seen(order.get(e.data.rqid), e.data.options || []) === false) { stopped = true; break; }
			if (waiting && !owed.size) { const w = waiting; waiting = null; answer(w); }
		}
		else if (e.type === 'thinking') { if (waiting || refusing) held.push(e); else events.push(e); }
		else if (e.type === 'request' && !e.request.wait) { if (owed.size) waiting = e; else answer(e); }
		else if (e.type === 'refused' && standing) { events.push(e); refusing = false; settle(standing); }   // the same request stands: it is answered as it would have been
		else if (e.type === 'end' || e.type === 'failed' || e.type === 'left') { events.push(...held, e); break; }
		else events.push(e);
	}
	if (stopped) { try { battle.forfeit(); } catch { /* already over */ } for await (const e of battle.events) if (e.type === 'end' || e.type === 'failed' || e.type === 'left') break; }
	battle.close();
	return { events, stopped };
}

const COVERS = (events, end) => {
	const lines = events.filter((e) => e.type === 'lines').flatMap((e) => e.lines), all = '\n' + lines.join('\n');
	const reqs = events.filter((e) => e.type === 'request').map((e) => e.request);
	const answered = events.map((e, i) => (e.type === 'request' && events[i + 1] && events[i + 1].type === 'choice' ? !!e.request.forceSwitch : null)).filter((x) => x !== null);
	return Object.entries({
		'the visitor wins': end.winner === 'visitor', 'the visitor loses': end.winner === 'bot', 'a tie': end.winner === 'tie', 'a knockout': /\n\|faint\|/.test(all), 'a forced switch': reqs.some((r) => r.forceSwitch),
		'two forced switches in a row': answered.some((f, i) => f && answered[i + 1]), 'trapped': reqs.some((r) => r.active && (r.active[0].trapped || r.active[0].maybeTrapped)),
		'a disabled move': reqs.some((r) => r.active && r.active[0].moves.some((m) => m.disabled)), 'weather': /\n\|-weather\|(?!none)/.test(all), 'a status': /\n\|-status\|/.test(all),
		'a critical hit': /\n\|-crit\|/.test(all), 'a miss': /\n\|-miss\|/.test(all), 'a refused choice': events.some((e) => e.type === 'refused'), 'super effective': /\n\|-supereffective\|/.test(all),
		'resisted': /\n\|-resisted\|/.test(all), 'immune': /\n\|-immune\|/.test(all), 'a heal': /\n\|-heal\|/.test(all), 'a stat change': /\n\|-(un)?boost\|/.test(all), 'a substitute': /Substitute/.test(all),
		'a hazard': /\|-sidestart\|/.test(all), 'an item shown or used': /\|-(end)?item\|/.test(all), 'an ability shown': /\|-ability\|/.test(all), 'a multi-hit move': /\n\|-hitcount\|/.test(all),
		'a two-turn move': /\n\|-prepare\|/.test(all), 'a turn of recharge': /\n\|-mustrecharge\|/.test(all), 'a form change': /\n\|(-transform|-formechange|detailschange)\|/.test(all), 'the simulator\'s warning of its turn limit': /\n\|bigerror\|You will auto-tie/.test(all),
		'what the network would have played from the visitor\'s seat': events.some((e) => e.type === 'thinking' && e.kind === 'seat'),
		'the bot\'s options in the end record': (((end.record || {}).thinking) || []).some((t) => t.kind === 'policy'),
	}).filter(([, v]) => v).map(([k]) => k);
};

export async function recordFixture(engine, { id, title = '', seeds, player = { kind: 'random', seed: 1, refuse: 0 }, name = 'Visitor' }) {
	const d = await engine.describe();
	let events, passes = 0;
	if (player.kind === 'seat') {
		const picks = [];   // the network's pick for the n-th request, once it has been given
		for (;;) {
			const sent = []; passes += 1;
			const r = await play(engine, { seeds, name, refuse: player.refuse || 0, pick: (request, n) => (sent[n] = picks[n] !== undefined ? picks[n] : (() => { const a = allowed(request); return a.forced ? (a.bench[0] || 'pass') : a.moves[0]; })()),
				seen: (n, options) => { if (picks[n] !== undefined) return true; const best = options.filter((o) => typeof o.choice === 'string').sort((a, b) => b.p - a.p)[0]; picks[n] = best ? best.choice : sent[n]; return picks[n] === sent[n]; } });
			if (!r.stopped) { events = r.events; break; }
			if (passes > 400) throw new Error('the battle did not settle in 400 playings');
		}
	} else if (player.kind === 'script') {
		const open = Array.isArray(player.open) ? player.open : [];
		const r = await play(engine, { seeds, name, refuse: 0, pick: (request, n) => { const a = allowed(request), want = open[n];
			if (a.forced) return a.bench.includes(want) ? want : a.bench.length ? a.bench[a.bench.length - 1] : 'pass';
			return a.moves.includes(want) || (!a.trapped && a.bench.includes(want)) ? want : a.moves[0]; } });
		events = r.events; passes = 1;
	} else {
		let state = (Number(player.seed) || 1) >>> 0; const rnd = (n) => { state = (Math.imul(state, 1664525) + 1013904223) >>> 0; return state % n; };
		const r = await play(engine, { seeds, name, refuse: player.refuse || 0, pick: (request) => { const a = allowed(request); if (a.forced) return a.bench.length ? a.bench[rnd(a.bench.length)] : 'pass'; return !a.trapped && a.bench.length && rnd(7) === 0 ? a.bench[rnd(a.bench.length)] : a.moves[rnd(a.moves.length)]; } });
		events = r.events; passes = 1;
	}
	const end = events.find((e) => e.type === 'end');
	if (!end) throw new Error('the battle did not come to its end: ' + JSON.stringify(events[events.length - 1]).slice(0, 200));
	// the hour: the n-th stamp is n steps after the start of the day of the set lists (the true gaps are how long this
	// machine took, which is nothing to keep and would make each making differ)
	let stamps = 0; const made = (l) => (/^\|t:\|\d+$/.test(l) ? `|t:|${DAY0 + STEP * stamps++}` : l);
	events = events.map((e) => (e.type === 'lines' ? { ...e, lines: e.lines.filter((l) => l !== '').map(made) } : e)).filter((e) => e.type !== 'lines' || e.lines.length);
	// its breakdown, where the engine offers one (shows.breakdown): the list a live engine gives for this battle's
	// record, kept with the battle for the replay engine to give out. Its dice are the battle's own, so it too is the
	// same whenever it is made.
	let breakdown = null;
	if (d.shows.breakdown === true && typeof engine.breakdown === 'function') {
		const entries = []; let summary = null, last = null;
		for await (const e of engine.breakdown(end.record).events) { if (e.type === 'entry') entries.push(e.entry); else if (e.type === 'done') summary = e.summary; last = e; }
		if (!summary) throw new Error('the breakdown did not come to its end: ' + JSON.stringify(last).slice(0, 200));
		breakdown = { entries, summary };
	}
	const { breakdown: offered, breakdownEarly, breakdownKeep, ...shows } = d.shows; // (whether one is offered is the replay engine's to say, by whether the file holds one; when it is worked out and whether it is kept are a live engine's own)
	return { v: 1, id, title, name, bot: 'PokeZero', turns: end.record.result.turns, covers: COVERS(events, end), describe: { kind: 'replay', contract: d.contract, format: d.format, model: { name: ((end.record || {}).model || d.model || {}).name || '' }, shows },
		seeds, player, passes, events, ...(breakdown ? { breakdown } : {}) };
}
