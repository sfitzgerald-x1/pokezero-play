// The shard driver's own cases, on a stand-in proof that needs no browser: all pass; a shard that stops before its
// closing line; a failing check; a list cut short; a name no proof lists; a named set.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url)), driver = path.join(here, 'proof-shards.mjs');
const STAND_IN = `import fs from 'node:fs';
const [, , , out, a] = process.argv;
if (a === '--list') { for (const n of ['one', 'two', 'three', 'four']) console.log(n); console.log(process.env.CUT ? '5 scenarios' : process.env.NOCOUNT ? 'five' : '4 scenarios'); process.exit(0); }
fs.mkdirSync(out, { recursive: true }); fs.writeFileSync(out + '/' + a + '.txt', a);
console.log('\\n== ' + a); console.log('ok  ', a + ': fine', '· ' + (process.env.FONTCONFIG_FILE || 'no set').split('/').pop());
if (a === 'two' && process.env.STOP) process.exit(0); // stops before its closing line
const fails = a === 'three' && !!process.env.FAILS; if (fails) console.log('FAIL', a + ': second', '');
console.log('-- ' + a + ': 0.0 s wall');
fs.writeFileSync(out + '/report.json', JSON.stringify({ checks: [{ name: a + ': fine', ok: true }, ...(fails ? [{ name: a + ': second', ok: false }] : [])], errors: [], sprites: fails ? ['x.png'] : [], timings: [{ what: a }] }));
console.log('\\n' + (fails ? '1 of 2' : '1 of 1') + ' checks passed', '[]', '\\nsprites the host did not give: ' + (fails ? 'x.png' : 'none'));
process.exit(fails ? 1 : 0);
`;
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'proof-shards-')), proof = path.join(dir, 'standin.mjs'), out = path.join(dir, 'out');
fs.writeFileSync(proof, STAND_IN); for (const s of ['a', 'b']) fs.writeFileSync(path.join(dir, s + '.conf'), '');
test.after(() => fs.rmSync(dir, { recursive: true, force: true }));
const drive = (args = [], env = {}) => { fs.rmSync(out, { recursive: true, force: true }); const r = spawnSync(process.execPath, [driver, 'http://nowhere', out, '--proof', proof, '--fonts', 'a=' + path.join(dir, 'a.conf'), '--fonts', 'b=' + path.join(dir, 'b.conf'), ...args], { encoding: 'utf8', env: { ...process.env, ...env } }); return { code: r.status, said: r.stdout, progress: r.stderr, log: (set) => fs.readFileSync(path.join(out, `standin-${set}.log`), 'utf8'), report: (set) => JSON.parse(fs.readFileSync(path.join(out, `standin-${set}`, 'report.json'), 'utf8')), files: (set) => fs.readdirSync(path.join(out, `standin-${set}`)).sort() }; };

test('the shard driver: every shard passes: it leaves with 0, and each font set has one log in the proof\'s own order with one closing line, one folder and one report', () => {
	const r = drive(['--jobs', '3']); assert.equal(r.code, 0, r.said + r.progress);
	for (const set of ['a', 'b']) { const log = r.log(set), heads = log.split('\n').filter((l) => l.startsWith('== '));
		assert.deepEqual(heads, ['== one', '== two', '== three', '== four'], 'the scenarios in the order the proof lists them');
		assert.equal(log.split('\n').filter((l) => /checks passed/.test(l)).length, 1, 'one closing line'); assert.match(log, /\n4 of 4 checks passed \[.*\] \nsprites the host did not give: none\n$/);
		assert.equal(log.split('\n').filter((l) => l.startsWith('ok  ')).length, 4); assert.ok(log.split('\n').filter((l) => l.startsWith('ok  ')).every((l) => l.endsWith(`· ${set}.conf`)), 'each shard ran in its own font set');
		assert.equal(log.split('\n').filter((l) => l.startsWith('-- ')).length, 4, 'each scenario\'s line of times is kept');
		assert.deepEqual(r.files(set), ['four.txt', 'one.txt', 'report.json', 'three.txt', 'two.txt'], 'what the shards wrote, in one folder'); assert.equal(r.report(set).checks.length, 4); assert.equal(r.report(set).timings.length, 4); }
	assert.match(r.said, /standin-a: 4 of 4 checks passed\n/); assert.match(r.said, /8 shards, 3 at a time/);
});

test('the shard driver: a shard that stops before its closing line: it leaves with 1, names the scenario, and the log holds a failed check for it', () => {
	const r = drive([], { STOP: '1' }); assert.equal(r.code, 1);
	assert.match(r.said, /standin-a: 4 of 5 checks passed; STOPPED EARLY: two\n/); assert.match(r.said, /standin-b: 4 of 5 checks passed; STOPPED EARLY: two\n/);
	assert.match(r.log('b'), /\nFAIL two: the shard ran to its end · left with 0, no closing line\n/); assert.match(r.log('b'), /\n4 of 5 checks passed /);
	assert.equal(r.report('a').checks.filter((c) => !c.ok).length, 1);
});

test('the shard driver: a failing check: it leaves with 1, and the counts, the report and the sprites not given are put together', () => {
	const r = drive(['--only', 'three|one'], { FAILS: '1' }); assert.equal(r.code, 1);
	assert.match(r.said, /standin-a: 2 of 3 checks passed\n/); assert.match(r.said, /4 shards/);
	assert.deepEqual(r.log('a').split('\n').filter((l) => l.startsWith('== ')), ['== one', '== three'], 'only the scenarios named, in the proof\'s order');
	assert.match(r.log('a'), /\n2 of 3 checks passed \[\{"what":"one"\},\{"what":"three"\}\] \nsprites the host did not give: x\.png\n$/);
	assert.equal(r.report('a').checks.length, 3); assert.deepEqual(r.report('a').sprites, ['x.png']);
});

test('the shard driver: a list cut short, or one that does not end with its count: it runs nothing and leaves with 1', () => {
	const r = drive([], { CUT: '1' }); assert.equal(r.code, 1); assert.match(r.progress, /its list is cut short or has no count: 4 names, and its last line says 5/); assert.ok(!fs.existsSync(out), 'nothing was run');
	const q = drive([], { NOCOUNT: '1' }); assert.equal(q.code, 1); assert.match(q.progress, /its list is cut short or has no count/); assert.ok(!fs.existsSync(out));
});

test('the shard driver: a scenario no proof lists, and a set that is not there: it runs nothing and leaves with 1, saying which', () => {
	const r = drive(['--only', 'one|five']); assert.equal(r.code, 1); assert.match(r.progress, /listed by no proof: five/); assert.ok(!fs.existsSync(out), 'nothing was run');
	const q = drive(['--set', 'no such set']); assert.equal(q.code, 1); assert.match(q.progress, /no set "no such set" in proof-sets\.json/);
});

test('the sets of proof-sets.json: each says how it is chosen or is a list of names, and no name is twice in a set', () => {
	const sets = JSON.parse(fs.readFileSync(path.join(here, 'proof-sets.json'), 'utf8')); assert.equal(typeof sets.how, 'string');
	for (const [name, list] of Object.entries(sets)) { if (name === 'how') continue; assert.ok(Array.isArray(list) && list.length > 0, name); assert.equal(new Set(list).size, list.length, name + ': a name twice'); }
});
