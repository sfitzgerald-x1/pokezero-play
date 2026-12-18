// make-licenses.mjs : the licence texts of other people's work that the page serves, each taken from its project's
// own repository at the commit licenses/sources.json names (the commit behind the version the page uses).
//
//   node tools/make-licenses.mjs            fetches each text and writes licenses/<file>; a text that is not the
//                                           bytes sources.json names (its sha256 and size) is refused
//   node tools/make-licenses.mjs --record   for a first making, or a new pin: writes each text's sha256 and size
//                                           into sources.json
//
// A text is asked of raw.githubusercontent.com by the WHOLE commit id, never by a tag or a branch, so the same
// command gives the same bytes. Nothing is retyped and nothing is changed: a file here is the project's file.
// Needs Node 22 or newer and the network. It stops with a failing exit code if anything is not as named.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DIR = path.join(path.dirname(path.dirname(fileURLToPath(import.meta.url))), 'licenses'), LIST = path.join(DIR, 'sources.json');
const record = process.argv.includes('--record');
const refuse = (why) => { console.error('make-licenses stopped: ' + why); process.exit(1); };
const list = JSON.parse(readFileSync(LIST, 'utf8'));
if (!Array.isArray(list.texts) || !list.texts.length) refuse('licenses/sources.json names no text');
for (const t of list.texts) {
	if (!/^https:\/\/github\.com\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(t.repository || '')) refuse(`${t.id}: "repository" must be a GitHub repository's address`);
	if (!/^[0-9a-f]{40}$/.test(t.commit || '')) refuse(`${t.id}: "commit" must be a whole commit id, 40 hex digits (a tag or a branch can move)`);
	if (!/^[A-Za-z0-9_.-]+(\/[A-Za-z0-9_.-]+)*$/.test(t.path || '') || !/^[a-z0-9-]+\.txt$/.test(t.file || '')) refuse(`${t.id}: "path" or "file" is not a plain name`);
	const from = `https://raw.githubusercontent.com/${t.repository.slice('https://github.com/'.length)}/${t.commit}/${t.path}`;
	const r = await fetch(from); if (!r.ok) refuse(`${t.id}: ${from} answered ${r.status}`);
	const bytes = Buffer.from(await r.arrayBuffer()), sum = createHash('sha256').update(bytes).digest('hex');
	if (!bytes.length) refuse(`${t.id}: ${from} is empty`);
	if (record) { t.sha256 = sum; t.bytes = bytes.length; }
	else if (t.sha256 !== sum || t.bytes !== bytes.length) refuse(`${t.id}: ${from} is ${bytes.length} bytes, sha256 ${sum}, not the text sources.json names`);
	writeFileSync(path.join(DIR, t.file), bytes);
	console.log(`${t.file}  ${bytes.length} bytes  sha256 ${sum}  ${t.name}${t.version ? ' ' + t.version : ''} at ${t.commit}`);
}
if (record) {
	// (one text to a line, as the file is kept: only the two recorded values change)
	let s = readFileSync(LIST, 'utf8');
	for (const t of list.texts) {
		const at = s.indexOf(`"file": "${t.file}"`); if (at < 0) refuse(`${t.id}: sources.json has no line for ${t.file}`);
		const end = s.indexOf('}', at), line = s.slice(at, end).replace(/"sha256": "[0-9a-f]*"/, `"sha256": "${t.sha256}"`).replace(/"bytes": \d+/, `"bytes": ${t.bytes}`);
		s = s.slice(0, at) + line + s.slice(end);
	}
	writeFileSync(LIST, s);
}
