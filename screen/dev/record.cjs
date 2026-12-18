// record.cjs SEED OUT.json [ID] : one Gen 3 random battle from the simulator, in the form of the engine's fixtures (engine/README.md),
// for the things no recorded battle holds (a hazard, for one). Run where the pokemon-showdown package is installed.
// Both sides are played by a small heuristic. The "chance" events are NOT a network's: they are shaped from the HP balance.
// Nor are the "policy" events in the end's record: they are the heuristic's own scores for its options, as shares.
const { Battle, Teams, Dex } = require('pokemon-showdown'); const fs = require('node:fs');
const dex = Dex.mod('gen3'); const NAMES = ['Trainer 9150', 'PokeZero'];
function rng(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
const bm = b => b >= 0 ? (2 + b) / 2 : 2 / (2 - b);
const HEAL = new Set(['recover', 'softboiled', 'rest', 'moonlight', 'synthesis', 'morningsun', 'milkdrink', 'slackoff']);
function est(att, def, move) { if (move.category === 'Status') return 0; if (move.id === 'seismictoss' || move.id === 'nightshade') return dex.getImmunity(move.type, def.types) ? att.level / def.hp : 0;
	let bp = move.basePower || 80; if (!dex.getImmunity(move.type, def.types)) return 0; const phys = move.category === 'Physical';
	let A = att.storedStats[phys ? 'atk' : 'spa'] * bm(att.boosts[phys ? 'atk' : 'spa']), D = def.storedStats[phys ? 'def' : 'spd'] * bm(def.boosts[phys ? 'def' : 'spd']);
	let d = ((2 * att.level / 5 + 2) * bp * A / D / 50 + 2); if (att.types.includes(move.type)) d *= 1.5; d *= Math.pow(2, dex.getEffectiveness(move.type, def.types)); return d * 0.92 * (move.accuracy === true ? 1 : move.accuracy / 100) / Math.max(1, def.hp); }
const best = (a, d) => Math.max(0, ...a.moveSlots.filter(m => m.pp > 0).map(m => est(a, d, dex.moves.get(m.id))));
function pick(battle, i, R, memo) { const side = battle.sides[i], foeSide = battle.sides[1 - i], req = side.activeRequest; if (!req || req.wait) return null; const me = side.active[0], foe = foeSide.active[0]; const o = [];
	const bench = side.pokemon.map((p, k) => ({ p, k })).filter(x => !x.p.fainted && !x.p.isActive); const bs = x => 100 * Math.min(1, best(x.p, foe)) - 55 * Math.min(1, best(foe, x.p)) + 20 * x.p.hp / x.p.maxhp;
	if (req.forceSwitch) { for (const x of bench) o.push({ c: 'switch ' + (x.k + 1), s: bs(x) + R() * 12, k: 's', name: x.p.species.name }); } else { const threat = best(foe, me); let top = 0;
		for (const [k, m] of req.active[0].moves.entries()) { if (m.disabled || m.pp === 0) continue; const mv = dex.moves.get(m.id); let s; const e = est(me, foe, mv);
			if (mv.category !== 'Status') { s = 100 * Math.min(1, e) + (e >= 1 ? 45 : 0); if (['explosion', 'selfdestruct'].includes(mv.id)) s = me.hp / me.maxhp < 0.4 ? s : 0; if (mv.id === 'focuspunch') s *= 0.35; }
			else if (HEAL.has(mv.id)) s = me.hp / me.maxhp < 0.42 && threat < 0.9 ? 85 : 2; else if (mv.status) s = foe.status ? 1 : mv.status === 'slp' ? 78 : 56;
			else if (mv.boosts && mv.target === 'self' || mv.id === 'curse') s = me.hp / me.maxhp > 0.65 && Math.max(...Object.values(me.boosts)) < 2 && threat < 0.5 ? 62 : 6;
			else if (mv.id === 'spikes') s = !foeSide.sideConditions.spikes ? 58 : 1; else if (['reflect', 'lightscreen'].includes(mv.id)) s = side.sideConditions[mv.id] ? 1 : 44; else if (['raindance', 'sunnyday', 'sandstorm', 'hail'].includes(mv.id)) s = battle.field.weather === mv.id ? 1 : 42;
			else if (mv.id === 'encore' || mv.id === 'taunt' || mv.id === 'disable') s = 40; else s = 12; s += R() * 12; top = Math.max(top, s); o.push({ c: 'move ' + (k + 1), s, k: 'm', name: mv.name.replace(/^Hidden Power .*/, 'Hidden Power') }); }
		if (!req.active[0].trapped && !memo[i]) for (const x of bench) { let s = bs(x) - 38 + R() * 10; if (top > 95) s -= 30; if (threat >= 1 && top < 100) s += 22; o.push({ c: 'switch ' + (x.k + 1), s, k: 's', name: x.p.species.name }); } }
	if (!o.length) return { c: 'default', k: 'm', all: [] }; const all = o.slice(); o.sort((a, b) => b.s - a.s); o[0].all = all; o[0].forced = !!req.forceSwitch; return o[0]; }
const [seedN, out] = [+process.argv[2], process.argv[3]]; // with no OUT: says in one line what the battle holds
const R = rng(seedN * 7919 + 13), seed = [seedN, seedN * 31 + 7, seedN * 131 + 3, seedN * 17 + 11].map(x => x % 65536);
const battle = new Battle({ formatid: 'gen3randombattle', seed });
const teams = [0, 1].map(k => Teams.generate('gen3randombattle', { seed: seed.map(x => (x + 1000 * (k + 1)) % 65536) }));
battle.setPlayer('p1', { name: NAMES[0], team: Teams.pack(teams[0]) }); battle.setPlayer('p2', { name: NAMES[1], team: Teams.pack(teams[1]) });
const events = [], held = []; /* held: what may be shown only after the battle */ let at = 0, rq = 0, decision = 0, guard = 0; const memo = [false, false];
function flush() { const raw = battle.log.slice(at); at = battle.log.length; const lines = [];
	for (let k = 0; k < raw.length; k++) { const l = raw[k]; if (l.startsWith('|split|')) { lines.push(l === '|split|p1' ? raw[k + 1] : raw[k + 2]); k += 2; } else if (l && !l.startsWith('|t:|') && !l.startsWith('|debug|')) lines.push(l); }
	if (lines.length) events.push({ type: 'lines', lines }); }
function chance() { let a = 0, b = 0; for (const p of battle.sides[0].pokemon) a += p.hp / p.maxhp; for (const p of battle.sides[1].pokemon) b += p.hp / p.maxhp; const left = (a + b) / 12;
	const c = Math.min(0.98, Math.max(0.02, 1 / (1 + Math.exp(-(a - b) * (0.75 + (1 - left) * 1.6) - (R() - 0.5) * 0.5 * left)))); const w = (0.04 + 0.2 * Math.pow(left, 1.2)) * (1 - Math.abs(c - 0.5) * 1.2);
	return { chance: +c.toFixed(3), band: [+Math.max(0.005, c - w).toFixed(3), +Math.min(0.995, c + w).toFixed(3)] }; }
while (!battle.ended && guard++ < 500) { flush(); const r1 = battle.sides[0].activeRequest; let rqid = 0;
	if (r1) { const request = JSON.parse(JSON.stringify(r1)); rqid = request.rqid = ++rq; events.push({ type: 'request', rqid, request }); }
	const normal = !(r1 && r1.forceSwitch) && !((battle.sides[1].activeRequest || {}).forceSwitch);
	const think = battle.sides[1].activeRequest && !battle.sides[1].activeRequest.wait ? { type: 'thinking', kind: 'chance', turn: battle.turn, decision: ++decision, data: chance() } : null;
	for (const i of [0, 1]) { const p = pick(battle, i, R, memo); if (!p) continue; if (!battle.choose(i ? 'p2' : 'p1', p.c)) { battle.choose(i ? 'p2' : 'p1', 'default'); p.c = 'default'; } if (normal) memo[i] = p.k === 's'; if (i === 0) events.push({ type: 'choice', choice: p.c, rqid });
		if (i === 1 && think && p.all.length) { // a stand-in for the network's odds over its options: the heuristic's scores, as shares
			const top = Math.max(...p.all.map(o => o.s)), z = p.all.map(o => Math.exp((o.s - top) / 14)), sum = z.reduce((a, b) => a + b, 0);
			held.push({ type: 'thinking', kind: 'policy', turn: think.turn, decision: think.decision, data: { options: p.all.map((o, k) => ({ kind: o.k === 's' ? 'switch' : 'move', name: o.name, p: +(z[k] / sum).toFixed(3) })), chose: p.all.indexOf(p), forced: !!p.forced } }); } }
	if (think) events.push(think); }
flush(); const winner = battle.winner === NAMES[0] ? 'visitor' : battle.winner ? 'bot' : 'tie';
events.push({ type: 'end', winner, reason: 'normal', record: { v: 1, format: 'gen3randombattle', model: { name: 'stand-in' }, simulator: null, seed: null, inputLog: null, thinking: events.filter(e => e.type === 'thinking').concat(held), result: { winner, turns: battle.turn } } });
{ const act = { p1: '', p2: '' }; let both = 0; for (const e of events) if (e.type === 'lines') for (const l of e.lines) { const a = l.split('|'); if (a[1] === 'switch' || a[1] === 'drag') act[a[2].slice(0, 2)] = a[3].split(',')[0]; if (a[1] === 'turn' && act.p1 === act.p2) both++; } console.log(seedN, 'turns with the same species in on both sides:', both); }
if (out) fs.writeFileSync(out, JSON.stringify({ v: 1, id: process.argv[4] || 'sim-' + seedN, bot: NAMES[1], note: 'A simulator battle played by a heuristic on both sides. The chance and policy events are stand-ins, not a network\'s.', name: NAMES[0], describe: { kind: 'browser', format: 'gen3randombattle', model: { name: 'stand-in' }, shows: { chance: 'live', policy: 'after', beliefs: 'never', time: 'never' } }, events }));
const all = events.filter(e => e.type === 'lines').flatMap(e => e.lines); const kinds = {}; for (const l of all) { const k = l.split('|')[1]; kinds[k] = (kinds[k] || 0) + 1; }
console.log(seedN, 'turns', battle.turn, winner, events.length, 'events', events.filter(e => e.type === 'choice').length, 'choices; forced', events.filter(e => e.type === 'request' && e.request.forceSwitch).length, 'trapped', events.filter(e => e.type === 'request' && e.request.active && e.request.active[0].trapped).length, 'disabled', events.filter(e => e.type === 'request' && e.request.active && e.request.active[0].moves.some(m => m.disabled)).length); console.log(' ', JSON.stringify(kinds));
