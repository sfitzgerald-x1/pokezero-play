// The proof, in shards: every scenario a process of its own, in every font set at once, the longest first, N at a time.
//
//   node screen/dev/proof-shards.mjs BASE OUT [--fonts NAME=FONTCONFIG_FILE]… [--jobs N] [--set NAME | --only "a|b"]
//                                             [--proof FILE]… [--save-times]
//
// --fonts   a font set: the shard runs with FONTCONFIG_FILE set to the file; give it once a set (phone=…, mac=…).
//           With none, one set, "default", in the environment as it stands.
// --jobs    how many shards run at a time (10). A shard is a runner and its browser: allow two CPUs each.
// --set     the scenarios of a named set in proof-sets.json (which says how a set is chosen); --only names them here.
// --proof   the proof to shard (proof.mjs beside this file); more than one may be given. A proof must: list its
//           scenarios, one a line, and after them their count ("71 scenarios"), when its third argument is --list
//           (the count, because a list cut short on its way here must never pass for a whole one); run exactly the scenarios named in that
//           argument (joined by "|"); print "== name" before each, "ok  " or "FAIL" before each check, and "N of M
//           checks passed" as it ends; leave with 1 when a check failed; and may write OUT/report.json.
// --save-times  write each scenario's seconds to proof-times.json, which is what "the longest first" reads.
//
// Each shard launches a browser, and each closed browser leaves defunct processes: run the proof where the first
// process reaps its children (an init process), or the process limit fills after some seventy shards and browser
// launches time out.
//
// For each proof and font set: OUT/<proof>-<set>.log, the shards' lines in the proof's own order with the same
// closing line, and OUT/<proof>-<set>/ with what the scenarios wrote and one report.json. Leaves with 1 if any check
// failed, if any shard stopped before its end, or if a scenario asked for is listed by no proof.
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const opt = { jobs: 10, fonts: [], proofs: [], set: '', only: '', save: false }, rest = [];
for (let a = process.argv.slice(2), i = 0; i < a.length; i++) {
	if (a[i] === '--jobs') opt.jobs = Math.max(1, Number(a[++i]) || 10); else if (a[i] === '--fonts') opt.fonts.push(a[++i]); else if (a[i] === '--proof') opt.proofs.push(a[++i]);
	else if (a[i] === '--set') opt.set = a[++i]; else if (a[i] === '--only') opt.only = a[++i]; else if (a[i] === '--save-times') opt.save = true; else rest.push(a[i]);
}
const [base = 'http://localhost:8765', out = './proof-out'] = rest;
const stop = (why) => { console.error(why); process.exit(1); };
const proofs = (opt.proofs.length ? opt.proofs : [path.join(here, 'proof.mjs')]).map((f) => path.resolve(f));
const fonts = opt.fonts.length ? opt.fonts.map((f) => { const i = f.indexOf('='); return i > 0 ? { set: f.slice(0, i), file: f.slice(i + 1) } : stop(`--fonts wants NAME=FILE, not "${f}"`); }) : [{ set: 'default', file: '' }];
for (const f of fonts) if (f.file && !fs.existsSync(f.file)) stop(`no such font set file: ${f.file}`);
const read = (file, or) => { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return or; } };
const timesFile = path.join(here, 'proof-times.json'), times = read(timesFile, {}), sets = read(path.join(here, 'proof-sets.json'), {});
let want = null;
if (opt.set) { want = sets[opt.set]; if (!Array.isArray(want)) stop(`no set "${opt.set}" in proof-sets.json (it holds: ${Object.keys(sets).filter((k) => Array.isArray(sets[k])).join(', ')})`); }
if (opt.only) want = [...(want || []), ...opt.only.split('|').filter(Boolean)];

// what each proof lists
const listed = proofs.map((file) => { const r = spawnSync(process.execPath, [file, base, out, '--list'], { encoding: 'utf8' }); const names = r.status === 0 ? r.stdout.split('\n').map((l) => l.trim()).filter(Boolean) : []; const count = /^(\d+) scenarios$/.exec(names.pop() || '');
	if (!names.length) stop(`${file} lists no scenario (--list): ${(r.stderr || '').split('\n')[0]}`); if (!count || Number(count[1]) !== names.length) stop(`${file}: its list is cut short or has no count: ${names.length} names, and its last line ${count ? 'says ' + count[1] : 'is not "N scenarios"'}`); return { file, tag: path.basename(file).replace(/\.[a-z]+$/, ''), names }; });
if (want) { const lost = want.filter((n) => !listed.some((p) => p.names.includes(n))); if (lost.length) stop(`listed by no proof: ${lost.join(' | ')}`); }
const shards = [];
for (const p of listed) for (const f of fonts) for (const name of p.names) if (!want || want.includes(name)) shards.push({ p, f, name, key: `${p.tag}-${f.set}` });
const secs = (s) => (times[s.name] === undefined ? Infinity : times[s.name]); // one never timed may be the longest: it goes first
shards.sort((a, b) => (secs(b) === secs(a) ? 0 : secs(b) - secs(a)));
shards.forEach((s, i) => { s.dir = path.join(out, s.key, '.shards', String(i)); });
for (const key of new Set(shards.map((s) => s.key))) { fs.rmSync(path.join(out, key, '.shards'), { recursive: true, force: true }); fs.mkdirSync(path.join(out, key), { recursive: true }); }

const t0 = Date.now(); let next = 0, ended = 0;
const one = (s) => new Promise((done) => {
	const at = Date.now(); let text = '';
	const c = spawn(process.execPath, [s.p.file, base, s.dir, s.name], { env: { ...process.env, ...(s.f.file ? { FONTCONFIG_FILE: s.f.file } : {}) }, stdio: ['ignore', 'pipe', 'pipe'] });
	c.stdout.on('data', (d) => { text += d; }); c.stderr.on('data', (d) => { text += d; });
	c.on('error', (e) => { text += `\n${e.message}\n`; });
	c.on('close', (code) => {
		s.code = code; s.wall = (Date.now() - at) / 1000; s.lines = text.split('\n'); s.ok = s.lines.filter((l) => l.startsWith('ok  ')).length; s.fail = s.lines.filter((l) => l.startsWith('FAIL')).length;
		s.closing = s.lines.find((l) => /^\d+ of \d+ checks passed/.test(l)) || '';
		// run to its end: its scenario was begun, its closing line was printed, and it left as its checks say
		s.whole = s.lines.includes('== ' + s.name) && !!s.closing && code === (s.fail ? 1 : 0);
		console.error(`[${++ended}/${shards.length}] ${s.key} · ${s.name}: ${s.wall.toFixed(0)} s, ${s.ok} ok, ${s.fail} fail${s.whole ? '' : ', STOPPED EARLY (left with ' + code + ')'}`);
		done();
	});
});
const lane = async () => { while (next < shards.length) await one(shards[next++]); };
await Promise.all(Array.from({ length: Math.min(opt.jobs, shards.length) }, lane));

// each proof in each font set: one log in the proof's own order, one folder, one report
let bad = false;
for (const p of listed) for (const f of fonts) {
	const key = `${p.tag}-${f.set}`, mine = p.names.map((n) => shards.find((s) => s.key === key && s.name === n)).filter(Boolean); if (!mine.length) continue;
	const dir = path.join(out, key), log = [], report = { checks: [], errors: [], sprites: [], timings: [] }; let ok = 0, fail = 0;
	for (const s of mine) {
		const from = s.lines.indexOf('== ' + s.name), to = s.closing ? s.lines.indexOf(s.closing) : s.lines.length;
		const body = from < 0 ? ['== ' + s.name, ...s.lines.slice(0, to)] : s.lines.slice(from, to); // a shard that never began its scenario: whatever it said
		while (body.length && body[body.length - 1] === '') body.pop();
		log.push('', ...body); ok += s.ok; fail += s.fail;
		const r = read(path.join(s.dir, 'report.json'), null); if (r) for (const k of Object.keys(report)) report[k].push(...(r[k] || []));
		if (!s.whole) { const name = `${s.name}: the shard ran to its end`, detail = `left with ${s.code}${s.closing ? '' : ', no closing line'}`; log.push(`FAIL ${name} · ${detail}`); report.checks.push({ name, ok: false, detail }); fail++; }
		if (fs.existsSync(s.dir)) for (const file of fs.readdirSync(s.dir)) if (file !== 'report.json') fs.renameSync(path.join(s.dir, file), path.join(dir, file));
	}
	fs.rmSync(path.join(dir, '.shards'), { recursive: true, force: true });
	report.sprites = [...new Set(report.sprites)]; fs.writeFileSync(path.join(dir, 'report.json'), JSON.stringify(report, null, 1));
	const closing = `${ok} of ${ok + fail} checks passed ${JSON.stringify(report.timings)} \nsprites the host did not give: ${report.sprites.length ? report.sprites.join(', ') : 'none'}`;
	fs.writeFileSync(path.join(out, key + '.log'), [...log, '', closing, ''].join('\n'));
	console.log(`${key}: ${closing.split('\n')[0].replace(/ \[.*$/, '')}${mine.some((s) => !s.whole) ? '; STOPPED EARLY: ' + mine.filter((s) => !s.whole).map((s) => s.name).join(' | ') : ''}`);
	if (fail) bad = true;
}
const slow = [...shards].sort((a, b) => b.wall - a.wall).slice(0, 5).map((s) => `${s.name} ${s.wall.toFixed(0)} s`).join(', ');
// A browser leaves defunct processes behind it when it closes. Where the first process does not reap its children
// they fill the process table, and then no browser starts: say so where shards stopped and the table is full.
if (shards.some((s) => !s.whole)) { const n = (file) => Number(read(file, NaN)), now = n('/sys/fs/cgroup/pids.current'), max = n('/sys/fs/cgroup/pids.max'); if (now > max * 0.7) console.log(`${now} of the ${max} processes allowed here are in use: defunct browsers that nothing reaps? (run the proof where the first process reaps its children: an init process)`); }
console.log(`${shards.length} shards, ${opt.jobs} at a time: ${((Date.now() - t0) / 60000).toFixed(1)} min; the slowest: ${slow}`);
if (opt.save) { for (const s of shards) if (s.whole) times[s.name] = Math.round(Math.max(s.wall, shards.filter((o) => o.name === s.name && o.whole).reduce((m, o) => Math.max(m, o.wall), 0))); fs.writeFileSync(timesFile, JSON.stringify(times, null, '\t') + '\n'); }
process.exit(bad ? 1 : 0);
