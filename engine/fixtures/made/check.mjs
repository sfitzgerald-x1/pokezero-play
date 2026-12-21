// check.mjs [DIR [ENGINE]] : each made position is played through the replay engine, answering every request with
// the recorded choice: what comes out must be the fixture's own events, in order, and it must end.
import fs from 'node:fs'; import path from 'node:path';
const HERE = path.dirname(new URL(import.meta.url).pathname);
const [DIR = HERE, ENGINE = path.join(HERE, '../../replay-engine.js')] = process.argv.slice(2);
const { replayEngine } = await import(ENGINE); let ok = 0, bad = 0;
const index = JSON.parse(fs.readFileSync(path.join(DIR, 'index.json'), 'utf8'));
for (const x of index.fixtures) { const f = JSON.parse(fs.readFileSync(path.join(DIR, x.file), 'utf8')); let why = '';
	try { const shape = f.events.every((e) => ['lines', 'request', 'choice', 'end'].includes(e.type)) && f.events.filter((e) => e.type === 'request').every((e) => e.request.side.name === f.name && e.request.rqid === e.rqid) && f.events[f.events.length - 1].type === 'end' && !JSON.stringify(f.events).includes('|debug|');
		if (!shape) why = 'its shape';
		const engine = replayEngine({ fixtures: [f], pace: 0, think: 0 }), d = await engine.describe(), battle = await engine.start({ name: 'anyone' }), got = []; let n = 0;
		const stop = setTimeout(() => { why = why || 'did not end in 20 s'; battle.close(); }, 20000);
		for await (const e of battle.events) { got.push(e); if (e.type === 'request') { const c = battle.recorded(); if (c) { n += 1; battle.choose(c, e.rqid); } } if (e.type === 'refused') { why = why || 'a recorded choice was refused'; break; } }
		clearTimeout(stop); const want = f.events.filter((e) => e.type !== 'choice');
		if (!why && JSON.stringify(got) !== JSON.stringify(want)) why = `what came out differs (${got.length} events for ${want.length}; first difference at ${got.findIndex((e, i) => JSON.stringify(e) !== JSON.stringify(want[i]))})`;
		if (!why && (d.shows.seat !== 'never' || d.shows.breakdown)) why = 'it claims thinking or a breakdown';
		if (!why) { ok += 1; console.log(`ok   ${f.id}: ${want.length} events, ${n} choices, ends ${got[got.length - 1].reason}`); } } catch (e) { why = why || String(e && e.message).slice(0, 200); }
	if (why) { bad += 1; console.log(`FAIL ${f.id}: ${why}`); } }
console.log(`made positions through the replay engine: ${ok} ok, ${bad} failed; ran to its end`); process.exit(bad ? 1 : 0);
