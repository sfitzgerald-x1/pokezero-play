// node --test tools/test/*.test.mjs : the build's zip writer.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { crc32, unzip, zip } from '../zip.mjs';

const entries = [
	{ name: 'pokezero/__init__.py', bytes: Buffer.from('"""a package"""\n') },
	{ name: 'pokezero/data/table.json', bytes: Buffer.from(JSON.stringify({ a: [1, 2, 3], b: 'x'.repeat(5000) })) },
	{ name: 'pokezero/empty.py', bytes: Buffer.alloc(0) },
	{ name: 'pokezero/LICENSE', bytes: Buffer.from('MIT License\n\nCopyright (c) someone\n') },
	{ name: 'noise.bin', bytes: Buffer.from(Array.from({ length: 70000 }, (_, i) => (i * 2654435761) >>> 24)) },
];

test('the check value is the format\'s own', () => {
	assert.equal(crc32(Buffer.from('123456789')), 0xcbf43926);
	assert.equal(crc32(Buffer.alloc(0)), 0);
});

test('what goes in comes out: names in the order given, bytes the same', () => {
	const out = unzip(zip(entries));
	assert.deepEqual(out.map((e) => e.name), entries.map((e) => e.name));
	for (const [i, e] of out.entries()) assert.ok(e.bytes.equals(entries[i].bytes), e.name);
});

test('the same entries give the same archive, and nothing of the hour is in it', () => {
	const a = zip(entries), b = zip(entries.map((e) => ({ name: e.name, bytes: Buffer.from(e.bytes) })));
	assert.ok(a.equals(b));
	// every entry's date is the format's earliest (1 January 1980, midnight), in its local header and in the directory
	let at = 0;
	for (const e of entries) {
		assert.equal(a.readUInt32LE(at), 0x04034b50); assert.equal(a.readUInt16LE(at + 10), 0); assert.equal(a.readUInt16LE(at + 12), 0x0021);
		at += 30 + a.readUInt16LE(at + 26) + a.readUInt32LE(at + 18);
	}
	assert.equal(a.readUInt32LE(at), 0x02014b50);
});

test('a name that could leave the folder it is unpacked in, or one named twice, is refused', () => {
	for (const name of ['../x', '/x', 'a/../b', 'a//b', '.hidden', 'a/.hidden', 'a\\b', 'a b', '', 'ü.py', 'a/'])
		assert.throws(() => zip([{ name, bytes: Buffer.from('x') }]), /not a name/, JSON.stringify(name));
	assert.throws(() => zip([{ name: 'a', bytes: Buffer.from('x') }, { name: 'a', bytes: Buffer.from('y') }]), /twice/);
	assert.throws(() => zip([]), /no entries/);
	assert.throws(() => zip([{ name: 'a', bytes: 'text' }]), /no bytes/);
});

test('a damaged archive is not read as if it were whole', () => {
	// one bit changed inside each entry's packed bytes in turn (past its local header and its name)
	const whole = zip(entries); let at = 0;
	for (const e of entries) {
		const from = at + 30 + whole.readUInt16LE(at + 26), packed = whole.readUInt32LE(at + 18);
		if (e.bytes.length) { const a = Buffer.from(whole); a[from + Math.floor(packed / 2)] ^= 0x10; assert.throws(() => unzip(a), undefined, e.name); }
		at = from + packed;
	}
	assert.throws(() => unzip(whole.subarray(0, whole.length - 30)), /no end record/);
});

// Python reads the page's archives in the browser (Pyodide's unpackArchive is Python's own zipfile). Where there is a
// python3, its zipfile must read ours and find the same bytes; where there is none, this one test says so and passes.
test('Python\'s zipfile reads it', (t) => {
	if (spawnSync('python3', ['-c', 'import zipfile']).status !== 0) { t.skip('no python3 here'); return; }
	const dir = mkdtempSync(path.join(os.tmpdir(), 'zip-test-'));
	try {
		writeFileSync(path.join(dir, 'a.zip'), zip(entries));
		const r = spawnSync('python3', ['-c', `
import hashlib, json, sys, zipfile
z = zipfile.ZipFile(sys.argv[1]); bad = z.testzip()
print(json.dumps(dict(bad=bad, names=z.namelist(), sums=[hashlib.sha256(z.read(n)).hexdigest() for n in z.namelist()], dates=sorted(set(i.date_time for i in z.infolist())))))`, path.join(dir, 'a.zip')], { encoding: 'utf8' });
		assert.equal(r.status, 0, r.stderr);
		const got = JSON.parse(r.stdout);
		assert.equal(got.bad, null);
		assert.deepEqual(got.names, entries.map((e) => e.name));
		assert.deepEqual(got.sums, entries.map((e) => spawnSyncSha(e.bytes)));
		assert.deepEqual(got.dates, [[1980, 1, 1, 0, 0, 0]]);
	} finally { rmSync(dir, { recursive: true, force: true }); }
});

import { createHash } from 'node:crypto';
function spawnSyncSha(bytes) { return createHash('sha256').update(bytes).digest('hex'); }
