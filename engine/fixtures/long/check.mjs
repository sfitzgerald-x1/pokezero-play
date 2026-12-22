// check.mjs [DIR [ENGINE]] : the long recorded battle played through the replay engine, answering every request with
// the recorded choice: what comes out must be the recording's own events, in order, to its end; and the breakdown the
// replay engine then gives must be the one the file holds (the choices first, a one-option choice marked `only`).
import fs from 'node:fs'; import path from 'node:path';
const HERE = path.dirname(new URL(import.meta.url).pathname);
const [DIR = HERE, ENGINE = path.join(HERE, '../../replay-engine.js')] = process.argv.slice(2);
const { replayEngine } = await import(ENGINE); let ok = 0, bad = 0;
const check = (name, fine, detail) => { if (fine) ok += 1; else bad += 1; console.log((fine ? 'ok   ' : 'FAIL ') + name + (fine ? '' : '  ' + String(JSON.stringify(detail)).slice(0, 300))); };
const index = JSON.parse(fs.readFileSync(path.join(DIR, 'index.json'), 'utf8'));
for (const x of index.fixtures) { const f = JSON.parse(fs.readFileSync(path.join(DIR, x.file), 'utf8'));
	check(`${f.id}: the index says its id, title, turns, what it covers and its size`, x.id === f.id && x.title === f.title && x.turns === f.turns && JSON.stringify(x.covers) === JSON.stringify(f.covers) && x.bytes === fs.statSync(path.join(DIR, x.file)).size, x);
	const engine = replayEngine({ fixtures: [f], pace: 0, think: 0, breakdownPace: 0 }), battle = await engine.start({ name: 'anyone' }), got = []; let n = 0, refused = 0;
	for await (const e of battle.events) { got.push(e); if (e.type === 'refused') refused += 1; if (e.type === 'request') { const c = battle.recorded(); if (c) { n += 1; battle.choose(c, e.rqid); } } }
	const want = f.events.filter((e) => e.type !== 'choice'), end = got[got.length - 1] || {};
	check(`${f.id}: played back with its ${n} recorded choices, exactly the recording's ${want.length} events in order`, JSON.stringify(got) === JSON.stringify(want), { got: got.length, first: got.findIndex((e, i) => JSON.stringify(e) !== JSON.stringify(want[i])) });
	check(`${f.id}: it ends as recorded (${end.winner}, ${end.record && end.record.result.turns} turns), no choice refused`, end.type === 'end' && end.winner === 'tie' && end.record.result.turns === f.turns && refused === 0, { end: end.type, refused });
	const lines = got.filter((e) => e.type === 'lines').flatMap((e) => e.lines), warn = lines.filter((l) => l.startsWith('|bigerror|You will auto-tie'));
	check(`${f.id}: the simulator's warnings of its turn limit are in it as sent (${warn.length}; the first "${(warn[0] || '').slice(10)}"), then its last words and the tie`, warn.length === 24 && lines.includes('|message|It is turn 1000. You have hit the turn limit!') && lines[lines.length - 1] === '|tie', warn.slice(0, 2));
	const b = engine.breakdown(end.record), entries = []; let choices = null, done = null;
	for await (const e of b.events) { if (e.type === 'choices') choices = e; else if (e.type === 'entry') entries.push(e.entry); else done = e; }
	const only = f.breakdown.entries.filter((e) => e.state === 'only').length;
	check(`${f.id}: its breakdown as the replay engine gives it is the file's (${entries.length} entries; ${only} of them one-option choices, each marked in the choices list and no other)`, !!done && done.type === 'done' && JSON.stringify(entries) === JSON.stringify(f.breakdown.entries) && JSON.stringify(done.summary) === JSON.stringify(f.breakdown.summary) && !!choices && choices.n === entries.length && choices.choices.every((c, i) => (c.only === true) === (entries[i].state === 'only')), { done, n: entries.length });
}
console.log(`the long battle through the replay engine: ${ok} ok, ${bad} failed; ran to its end`); process.exit(bad ? 1 : 0);
