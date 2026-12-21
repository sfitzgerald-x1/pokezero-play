// made-truth.mjs LINES.json : fixtures/made.truth.json, what the SIMULATOR holds at each step of each made position
// (engine/fixtures/made): the `hidden` that engine/fixtures/made/make.cjs writes beside each step in OUT/lines.json
// (every volatile of the Pokemon that is in with its count, each side's conditions, the weather). The model test
// holds the screen's own reading of the lines to it, step by step. It is the simulator's answer, never typed by hand.
import fs from 'node:fs';
const lines = JSON.parse(fs.readFileSync(process.argv[2], 'utf8')), out = {};
for (const p of lines) { if (!p.steps) continue; const f = JSON.parse(fs.readFileSync(new URL(`../../engine/fixtures/made/made-${p.id}.json`, import.meta.url), 'utf8'));
	if (f.position.seed[0] !== p.seed) throw new Error(`${p.id}: the fixture was made from seed ${f.position.seed[0]}, these lines from ${p.seed}`);
	out['made-' + p.id] = p.steps.map((s) => s.hidden); }
fs.writeFileSync(new URL('fixtures/made.truth.json', import.meta.url), JSON.stringify(out)); console.log(Object.keys(out).length, 'positions');
