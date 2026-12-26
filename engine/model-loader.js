// model-loader.js: fetch the network's file, check it, keep it on the visitor's device.
//
// The page never ships the model. It carries one manifest that names it:
//
//   { "name": "…",                                  the board's name for the model
//     "source": { "kind": "huggingface", "repository": "owner/repo", "revision": "<40 hex>", "file": "model.onnx" },
//            or { "kind": "origin", "path": "model/<file>" }        the same file from the page's own origin
//            or { "kind": "parts", "path": "model/<name>/", "parts": [{ "file": "part-00", "bytes": 123 }, …] }
//                                                                   the file cut into parts, on the page's own origin
//                                                                   (for a host that takes no file as large as the
//                                                                   whole): fetched in order, joined, and checked as
//                                                                   one file; the device keeps the whole, once
//     "sha256": "<64 hex>", "bytes": 12345 }
//
// loadModel(manifest) returns the file's bytes, from the device's cache when they are there and still right, from
// the source otherwise. Nothing that arrives is used, or kept, unless its size and its sha256 are the manifest's.
// The cache is keyed by the sha256, so a new manifest is a new entry; older entries are removed once the new one
// has been verified. Works in a page and in a worker. No dependencies.
//
// The device's cache is the browser's Cache Storage, and the checksum is the browser's own (crypto.subtle). A page
// that is not a secure context has neither: there, and only there, the checksum is computed in the page and the
// file is kept in IndexedDB, by the same rule.

const HEX64 = /^[0-9a-f]{64}$/, HEX40 = /^[0-9a-f]{40}$/;
const REPOSITORY = /^[A-Za-z0-9][A-Za-z0-9._-]*\/[A-Za-z0-9][A-Za-z0-9._-]*$/;
const FILE = /^(?!\/)(?!.*(?:^|\/)\.\.?(?:\/|$))[A-Za-z0-9._\/-]+$/; // a relative path, no "." or ".." parts
const PREFIX = '/pz-model/';
// The cache's key for a model: an address on this origin that nothing serves. Absolute, so that it is the same key
// in a page and in a worker whatever address the worker's script was loaded from.
const keyOf = (sha) => {
	const origin = globalThis.location?.origin;
	return (origin && origin !== 'null' ? origin : 'https://model.invalid') + PREFIX + sha;
};

// code: 'manifest' (it is malformed), 'unreachable' (the source did not answer with the file, or the download went
// quiet: STALL below), 'size' or 'checksum' (what arrived is not the file the manifest names), 'aborted' (the
// caller's signal).
// NO BYTES FOR 15 SECONDS, before the first or after any, and a download is given up: a link that is only slow
// still brings bytes every second or two (a lost packet's retries come 1, 2, 4 and 8 s apart), and one that brings
// none for 15 s is a dead one, which the browser itself may wait on for minutes or for good. It is a limit on
// silence, not on the whole download: a large file on a slow link takes as long as it takes, and a file in parts
// is under it from one part to the next. (`stall`, ms; 0: none.)
export const STALL = 15000;
// ---- the words a visitor may be shown
// A failure's words are put on the screen, and a screen is photographed and passed on. A page's own address can hold
// something private (a keyed door carries its key in the path), so no message made here or by the engine keeps a
// full address: each address in the text is cut to its path under the page's folder where it lies there
// ("local/bot/pokezero.zip") and to its file's name otherwise, without query or fragment; and should the page's
// folder, or a long part of its path, still stand in the text on its own, it goes too. The uncut text is for the
// console alone (`heard`, which a caller may replace).
export function plainWords(text, base = globalThis.location?.href) {
	const said = String(text ?? '');
	let folder = null; try { folder = new URL('.', base); } catch { /* no page to measure against: names alone */ }
	let out = said.replace(/(?:blob:)?\b(?:https?|wss?|file):\/\/[^\s'"`<>()[\]{},;]+/gi, (address) => {
		try {
			const u = new URL(address.replace(/^blob:/i, '')), cut = /^(.*?)((?::\d+){1,2})?$/.exec(u.pathname), path = cut[1], end = cut[2] || ''; // (a stack's ":line:column" after a file stays)
			if (folder && u.origin === folder.origin && path.startsWith(folder.pathname) && path.length > folder.pathname.length) return path.slice(folder.pathname.length) + end;
			if (folder && u.origin === folder.origin && folder.pathname.startsWith(path.endsWith('/') ? path : `${path}/`)) return 'this page' + end; // the page itself, or a folder above it
			return (path.split('/').filter(Boolean).pop() || 'this page') + end;
		} catch { return 'an address'; }
	});
	if (folder) {
		if (folder.pathname.length > 1) out = out.split(folder.pathname).join('');
		for (const part of folder.pathname.split('/')) if (part.length >= 16) out = out.split(part).join('\u2026');
	}
	return out;
}
const heard = (kind, plain, said) => { if (plain !== said) try { console.error(`${kind}:`, said); } catch { /* no console */ } return plain; };
export const plainly = (kind, message) => heard(kind, plainWords(message), String(message ?? ''));

export class ModelError extends Error {
	constructor(code, message) { super(plainly('model', message)); this.name = 'ModelError'; this.code = code; }
}

function check(manifest) {
	const bad = (why) => { throw new ModelError('manifest', `model manifest: ${why}`); };
	if (!manifest || typeof manifest !== 'object') bad('missing');
	if (typeof manifest.name !== 'string' || !manifest.name) bad('no name');
	if (typeof manifest.sha256 !== 'string' || !HEX64.test(manifest.sha256)) bad('sha256 must be 64 lower-case hex digits');
	if (!Number.isSafeInteger(manifest.bytes) || manifest.bytes <= 0) bad('bytes must be a positive whole number');
	const s = manifest.source;
	if (!s || typeof s !== 'object') bad('no source');
	if (s.kind === 'huggingface') {
		if (typeof s.repository !== 'string' || !REPOSITORY.test(s.repository)) bad('repository must be owner/name');
		// a commit, never a branch or a tag: those can be moved to point at another file
		if (typeof s.revision !== 'string' || !HEX40.test(s.revision)) bad('revision must be a full 40-digit commit');
		if (typeof s.file !== 'string' || !FILE.test(s.file)) bad('file must be a plain relative path');
	} else if (s.kind === 'origin') {
		if (typeof s.path !== 'string' || !FILE.test(s.path)) bad('path must be a plain relative path');
	} else if (s.kind === 'parts') {
		if (typeof s.path !== 'string' || !FILE.test(s.path) || !s.path.endsWith('/')) bad('path must be a plain relative folder, ending in "/"');
		if (!Array.isArray(s.parts) || !s.parts.length || s.parts.length > 64) bad('parts must be a list of 1 to 64 parts');
		for (const part of s.parts) if (!part || typeof part.file !== 'string' || !FILE.test(part.file) || part.file.includes('/') || !Number.isSafeInteger(part.bytes) || part.bytes <= 0) bad('each part is { file, bytes }, a plain file name and a positive whole number');
		if (s.parts.reduce((sum, part) => sum + part.bytes, 0) !== manifest.bytes) bad('the parts do not add up to bytes');
	} else bad('source kind must be "huggingface", "origin" or "parts"');
}

// Where the file is fetched from. `base` is the page's address (for the "origin" kind). `hub` is Hugging Face's own
// address; a page under test may name a stand-in that answers as Hugging Face does.
export const HUB = 'https://huggingface.co';
export function modelAddress(manifest, base = globalThis.location?.href, hub = HUB) {
	check(manifest);
	const s = manifest.source;
	if (s.kind === 'huggingface') return `${String(hub).replace(/\/+$/, '')}/${s.repository}/resolve/${s.revision}/${s.file}`;
	const url = new URL(s.path, base);
	if (url.origin !== new URL(base).origin) throw new ModelError('manifest', 'model manifest: an origin source must stay on this origin');
	return url.href; // (for "parts": the folder the parts are in)
}
// For a file in parts: each part's address and size, in order. null for a source that is one file.
export function modelParts(manifest, base = globalThis.location?.href) {
	check(manifest);
	if (manifest.source.kind !== 'parts') return null;
	const folder = modelAddress(manifest, base);
	return manifest.source.parts.map((part) => ({ url: new URL(part.file, folder).href, bytes: part.bytes }));
}

// For the line a visitor reads before anything is downloaded.
export function describeModel(manifest) {
	check(manifest);
	return { name: manifest.name, bytes: manifest.bytes, megabytes: Math.round(manifest.bytes / 1e6), from: manifest.source.kind === 'huggingface' ? 'huggingface.co' : 'this site' };
}

const hex = (buffer) => Array.from(new Uint8Array(buffer), (b) => b.toString(16).padStart(2, '0')).join('');

// ---- a page that is not a secure context (plain http from an address that is not this machine)
// There the browser gives no crypto.subtle and no Cache Storage. Only there: the checksum is computed in the page,
// and the file is kept in IndexedDB, which such a page does have. The rule is the same (nothing is used or kept
// unless its size and its sha256 are the manifest's). On a secure page none of this runs.
const plainPage = () => globalThis.isSecureContext === false;

const K256 = new Uint32Array([
	0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
	0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
	0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
	0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2]);
// SHA-256 of a Uint8Array, as lower-case hex, computed here. It lets the page breathe every few megabytes.
export async function sha256InPage(bytes) {
	const H = new Uint32Array([0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]), W = new Uint32Array(64);
	const block = (view, at) => {
		for (let i = 0; i < 16; i++) W[i] = view.getUint32(at + 4 * i);
		for (let i = 16; i < 64; i++) { const x = W[i - 15], y = W[i - 2]; W[i] = W[i - 16] + ((x >>> 7 | x << 25) ^ (x >>> 18 | x << 14) ^ (x >>> 3)) + W[i - 7] + ((y >>> 17 | y << 15) ^ (y >>> 19 | y << 13) ^ (y >>> 10)); }
		let a = H[0], b = H[1], c = H[2], d = H[3], e = H[4], f = H[5], g = H[6], h = H[7];
		for (let i = 0; i < 64; i++) {
			const t1 = (h + ((e >>> 6 | e << 26) ^ (e >>> 11 | e << 21) ^ (e >>> 25 | e << 7)) + ((e & f) ^ (~e & g)) + K256[i] + W[i]) | 0;
			const t2 = (((a >>> 2 | a << 30) ^ (a >>> 13 | a << 19) ^ (a >>> 22 | a << 10)) + ((a & b) ^ (a & c) ^ (b & c))) | 0;
			h = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
		}
		H[0] += a; H[1] += b; H[2] += c; H[3] += d; H[4] += e; H[5] += f; H[6] += g; H[7] += h;
	};
	const n = bytes.length, whole = n - (n % 64), view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
	for (let at = 0; at < whole; at += 64) { block(view, at); if (at && at % (4 << 20) === 0) await new Promise((r) => setTimeout(r)); }
	const rest = n - whole, tail = new Uint8Array(rest + 9 > 64 ? 128 : 64), end = new DataView(tail.buffer);
	tail.set(bytes.subarray(whole)); tail[rest] = 0x80;
	end.setUint32(tail.length - 8, Math.floor(n / 0x20000000)); end.setUint32(tail.length - 4, (n << 3) >>> 0);
	for (let at = 0; at < tail.length; at += 64) block(end, at);
	return hex(new Uint8Array(new Uint32Array(H).map((x) => ((x & 0xff) << 24 | (x & 0xff00) << 8 | (x >>> 8 & 0xff00) | x >>> 24) >>> 0).buffer));
}
const sha256 = async (bytes) => (plainPage() ? sha256InPage(bytes) : hex(await crypto.subtle.digest('SHA-256', bytes)));

// The same keeping, in IndexedDB: one database, one store, the file under its sha256.
const IDB = 'pz-model', FILES = 'files';
const openFiles = () => new Promise((resolve) => {
	let ask; try { ask = indexedDB.open(IDB, 1); } catch { return resolve(null); } // no storage here
	ask.onupgradeneeded = () => { ask.result.createObjectStore(FILES); };
	ask.onsuccess = () => resolve(ask.result); ask.onerror = ask.onblocked = () => resolve(null);
});
const inFiles = (db, mode, work) => new Promise((resolve) => {
	if (!db) return resolve(undefined);
	try { const tx = db.transaction(FILES, mode), ask = work(tx.objectStore(FILES)); tx.oncomplete = () => resolve(ask ? ask.result : true); tx.onerror = tx.onabort = () => resolve(undefined); } catch { resolve(undefined); }
});
async function fromFiles(db, manifest) {
	const kept = await inFiles(db, 'readonly', (store) => store.get(manifest.sha256));
	if (!kept) return null;
	try {
		const bytes = new Uint8Array(kept instanceof Blob ? await kept.arrayBuffer() : kept);
		if (bytes.length === manifest.bytes && await sha256(bytes) === manifest.sha256) return bytes;
	} catch { /* unreadable: as if it were not there */ }
	await inFiles(db, 'readwrite', (store) => store.delete(manifest.sha256)); // damaged on the device: fetch it again
	return null;
}
async function pruneFiles(db, manifest) {
	const keys = (await inFiles(db, 'readonly', (store) => store.getAllKeys())) || [], goes = going(manifest);
	let removed = 0;
	// (a replaced file goes, and with it the parts kept of one whose download was cut and never taken up again)
	for (const key of keys) { const part = typeof key === 'string' && key.includes(':part:'), sha = part ? key.split(':part:')[0] : key;
		if (sha !== manifest.sha256 && goes(sha) && await inFiles(db, 'readwrite', (store) => { store.delete(key); }) === true && !part) removed++; }
	return removed;
}
// A FILE IN PARTS IS KEPT PART BY PART WHILE IT COMES. A part that came whole is kept on the device at once, under
// a key of its own beside the models' (the file's sha256 and the part's number). A download that was cut (the page
// left, the connection lost, the visitor's own Stop) goes on, at the next try, from the first part that is not
// kept: what came is not fetched again. Nothing of it is trusted for that: the whole is held to the manifest's
// size and sha256 as always, and if it is not the file, every kept part of it goes and the next try starts clean.
// Once the whole is kept (or cannot be), its parts go. A part that cannot be kept is no failure: it is fetched
// again next time. partsHeld(where, manifest) -> { get(i, bytes), put(i, bytes), drop(), have() }; where: the
// Cache, or the plain page's database.
const PARTS = '/pz-model-part/';
const partKey = (sha, i) => keyOf(sha).replace(PREFIX + sha, PARTS + sha + '/' + i);
function partsHeld({ cache = null, db = null }, manifest) {
	const sha = manifest.sha256, mine = (key) => typeof key === 'string' && key.startsWith(sha + ':part:');
	if (!cache && !db) return null;
	return {
		async get(i, size) {
			try {
				const kept = cache ? await cache.match(partKey(sha, i)) : await inFiles(db, 'readonly', (store) => store.get(`${sha}:part:${i}`));
				if (!kept) return null;
				const bytes = new Uint8Array(await kept.arrayBuffer());
				return bytes.length === size ? bytes : null;
			} catch { return null; }
		},
		async put(i, bytes) {
			try {
				if (cache) await cache.put(partKey(sha, i), new Response(bytes.slice(), { headers: { 'content-type': 'application/octet-stream', 'content-length': String(bytes.length) } }));
				else await inFiles(db, 'readwrite', (store) => { store.put(new Blob([bytes.slice()]), `${sha}:part:${i}`); });
			} catch { /* over quota or refused: this part is fetched again next time */ }
		},
		async drop() {
			try {
				if (cache) { for (const request of await cache.keys()) if (new URL(request.url).pathname.startsWith(PARTS + sha + '/')) await cache.delete(request); }
				else for (const key of (await inFiles(db, 'readonly', (store) => store.getAllKeys())) || []) if (mine(key)) await inFiles(db, 'readwrite', (store) => { store.delete(key); });
			} catch { /* leave them */ }
		},
		async have() { // how many parts of it are kept (for a list that says a download was begun)
			try {
				if (cache) return (await cache.keys()).filter((request) => new URL(request.url).pathname.startsWith(PARTS + sha + '/')).length;
				return ((await inFiles(db, 'readonly', (store) => store.getAllKeys())) || []).filter(mine).length;
			} catch { return 0; }
		},
	};
}
async function loadPlain(manifest, url, onProgress, signal, stall) {
	const db = await openFiles();
	const cached = await fromFiles(db, manifest);
	if (cached) return { bytes: cached, from: 'cache', kept: true, persistent: false, removed: await pruneFiles(db, manifest) };
	const held = Array.isArray(url) && db ? partsHeld({ db }, manifest) : null;
	const bytes = await download(url, manifest, onProgress, signal, stall, held);
	const kept = (await inFiles(db, 'readwrite', (store) => { store.put(new Blob([bytes]), manifest.sha256); })) === true; // false when storage is refused or full
	await held?.drop(); // (the whole is kept, or cannot be: its parts go)
	return { bytes, from: 'network', kept, persistent: false, removed: kept ? await pruneFiles(db, manifest) : 0 };
}

async function openCache(name) {
	try { return await caches.open(name); } catch { return null; } // no storage here (refused, or a mode without it)
}

async function fromCache(cache, manifest) {
	if (!cache) return null;
	try {
		const kept = await cache.match(keyOf(manifest.sha256));
		if (!kept) return null;
		const bytes = new Uint8Array(await kept.arrayBuffer());
		if (bytes.length === manifest.bytes && await sha256(bytes) === manifest.sha256) return bytes;
		await cache.delete(keyOf(manifest.sha256)); // damaged on the device: fetch it again
	} catch { /* an unreadable cache is an empty one */ }
	return null;
}

// Is it already on this device (and intact)? Nothing is fetched.
export async function isModelCached(manifest, { cacheName = 'pz-model' } = {}) {
	check(manifest);
	if (plainPage()) return !!(await fromFiles(await openFiles(), manifest));
	return !!(await fromCache(await openCache(cacheName), manifest));
}

// One file, or one part of it, fetched into `bytes` at `at`. `what`: how it is named when it is not what was promised.
async function fetchInto(url, expected, what, bytes, at, total, onProgress, signal, alive, st) {
	let response;
	try {
		// no cookies, no referrer; the browser's HTTP cache is bypassed because the copy we keep is our own
		response = await fetch(url, { mode: 'cors', credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store', redirect: 'follow', signal });
	} catch (error) {
		if (signal?.aborted) throw new ModelError('aborted', 'the download was stopped');
		throw new ModelError('unreachable', `the model could not be fetched (${error?.message || error})`);
	}
	if (!response.ok) throw new ModelError('unreachable', `the model's source answered ${response.status}`);
	alive();
	// (an answer sent compressed declares the size of what was sent, not of the file: there the size is checked on
	// what arrives, below, as it always is)
	const declared = response.headers.get('content-encoding') ? 0 : Number(response.headers.get('content-length'));
	if (declared && declared !== expected) {
		try { await response.body?.cancel(); } catch { /* nothing to stop */ }
		throw new ModelError('size', `${what} is ${declared} bytes, the manifest says ${expected}`);
	}
	const reader = response.body.getReader();
	let got = 0;
	try {
		for (;;) {
			const { done, value } = await reader.read();
			if (done) break;
			alive();
			if (got + value.length > expected) { // more than was promised: stop before it is held
				try { await reader.cancel(); } catch { /* nothing to stop */ }
				throw new ModelError('size', `${what} is larger than the manifest's ${expected} bytes`);
			}
			bytes.set(value, at + got); got += value.length; st.got = at + got;
			onProgress?.({ done: at + got, total });
		}
	} catch (error) {
		if (error instanceof ModelError) throw error;
		if (signal?.aborted) throw new ModelError('aborted', 'the download was stopped');
		throw new ModelError('unreachable', `the download broke off after ${at + got} bytes (${error?.message || error})`);
	}
	if (got !== expected) throw new ModelError('size', `${what} is ${got} bytes, the manifest says ${expected}`);
	return got;
}

// The whole file from its source: one address, or its parts in order (`from`: an address, or modelParts' list).
// Whichever, nothing is given back unless the whole is the manifest's size and sha256.
async function download(from, manifest, onProgress, signal, stall = STALL, held = null) {
	const own = new AbortController(), st = { got: 0, quiet: false }, stop = () => own.abort();
	let timer = null;
	const alive = (ended) => { clearTimeout(timer); if (!ended && stall > 0) timer = setTimeout(() => { st.quiet = true; own.abort(); }, stall); };
	if (signal?.aborted) own.abort(); else signal?.addEventListener('abort', stop, { once: true });
	alive();
	try { return await whole(from, manifest, onProgress, own.signal, alive, st, held); } catch (error) {
		if (st.quiet) throw new ModelError('unreachable', st.got ? `the download went quiet: no bytes for ${stall / 1000} s after ${st.got} of ${manifest.bytes}` : `its source did not answer in ${stall / 1000} s`);
		throw error;
	} finally { clearTimeout(timer); signal?.removeEventListener('abort', stop); }
}
async function whole(from, manifest, onProgress, signal, alive, st, held = null) {
	const bytes = new Uint8Array(manifest.bytes), parts = Array.isArray(from) ? from : null;
	onProgress?.({ done: 0, total: manifest.bytes });
	let got = 0;
	if (!parts) got = await fetchInto(from, manifest.bytes, 'the file', bytes, 0, manifest.bytes, onProgress, signal, alive, st);
	else for (let i = 0; i < parts.length; i++) {
		// (a part kept from a download that was cut is not fetched again; one that comes now is kept at once)
		const had = held ? await held.get(i, parts[i].bytes) : null;
		if (had) { bytes.set(had, got); got += had.length; st.got = got; alive(); onProgress?.({ done: got, total: manifest.bytes }); continue; }
		const n = await fetchInto(parts[i].url, parts[i].bytes, `part ${i + 1} of ${parts.length}`, bytes, got, manifest.bytes, onProgress, signal, alive, st);
		if (held) await held.put(i, bytes.subarray(got, got + n));
		got += n;
	}
	alive(true); // (all of it has come: what follows is this device's own work)
	if (got !== manifest.bytes) throw new ModelError('size', `the file is ${got} bytes, the manifest says ${manifest.bytes}`);
	const actual = await sha256(bytes);
	if (actual !== manifest.sha256) { await held?.drop(); throw new ModelError('checksum', `the file's sha256 is ${actual}, the manifest says ${manifest.sha256}`); } // (a kept part of it may be what is wrong: the next try starts clean)
	return bytes;
}

// The model's bytes: { bytes, from: 'cache' | 'network', kept, persistent, removed }.
//   onProgress({ done, total })  during a download, in bytes; not called when the cache has it
//   signal                       an AbortSignal: stopping throws ModelError 'aborted'
//   stall                        ms with no bytes after which the download is given up (STALL unless given; 0: never)
// kept: whether the bytes are now in the device's cache (false when storage is refused: they are then only in
// memory, and the next visit downloads again). persistent: whether the browser agreed not to evict them.
// removed: how many older models' entries were deleted.
export async function loadModel(manifest, { onProgress, signal, cacheName = 'pz-model', base, hub, stall } = {}) {
	const url = modelParts(manifest, base) || modelAddress(manifest, base, hub);
	if (plainPage()) return loadPlain(manifest, url, onProgress, signal, stall);
	const cache = await openCache(cacheName);
	const cached = await fromCache(cache, manifest);
	if (cached) return { bytes: cached, from: 'cache', kept: true, persistent: await persisted(), removed: await prune(cache, manifest) };
	const held = Array.isArray(url) && cache ? partsHeld({ cache }, manifest) : null;
	const bytes = await download(url, manifest, onProgress, signal, stall, held);
	let kept = false;
	if (cache) {
		const keep = async () => { await cache.put(keyOf(manifest.sha256), new Response(bytes, { headers: { 'content-type': 'application/octet-stream', 'content-length': String(bytes.length) } })); kept = true; };
		// (the whole is kept beside its parts for a moment; where there is no room for both, the parts go first)
		try { await keep(); } catch { if (held) { await held.drop(); try { await keep(); } catch { /* over quota or refused: play from memory this time */ } } }
		await held?.drop();
	}
	const removed = kept ? await prune(cache, manifest) : 0; // only once the new one is safely kept
	let persistent = false;
	if (kept) { try { persistent = !!(await navigator.storage?.persist?.()); } catch { /* not offered here */ } }
	return { bytes, from: 'network', kept, persistent, removed };
}

async function persisted() {
	try { return !!(await navigator.storage?.persisted?.()); } catch { return false; }
}

// Which kept files go once this manifest's file is kept: every other one; or, for a manifest that lists what it
// replaces (one lineage among several), only those.
const going = (manifest) => (Array.isArray(manifest.replaces) ? (sha) => manifest.replaces.some((r) => r.sha256 === sha) : () => true);
async function prune(cache, manifest) {
	if (!cache) return 0;
	let removed = 0;
	const goes = going(manifest);
	try {
		for (const request of await cache.keys()) {
			const path = new URL(request.url).pathname;
			if (path.startsWith(PREFIX) && path !== PREFIX + manifest.sha256 && goes(path.slice(PREFIX.length)) && await cache.delete(request)) removed++;
			// (and the parts kept of a replaced file whose download was cut and never taken up again)
			else if (path.startsWith(PARTS)) { const sha = path.slice(PARTS.length).split('/')[0]; if (sha !== manifest.sha256 && goes(sha)) await cache.delete(request); }
		}
	} catch { /* leave them */ }
	return removed;
}

// Forget every kept model (a "remove the download" control).
export async function forgetModels({ cacheName = 'pz-model' } = {}) {
	if (plainPage()) return new Promise((resolve) => { try { const ask = indexedDB.deleteDatabase(IDB); ask.onsuccess = () => resolve(true); ask.onerror = ask.onblocked = () => resolve(false); } catch { resolve(false); } });
	try { return await caches.delete(cacheName); } catch { return false; }
}

// ---- several models: a shelf
// What a visitor reads of a checkpoint beside its id: a title, its published name, and that name's address. Each is
// handed on only if it is plain (a short text with no markup; the name a file's name; the address an https one),
// else left out, and the id stands where a title would. The id (`model`) stays what every record and key names.
const shownOf = (c) => {
	const out = {}, text = (v, most) => typeof v === 'string' && v.length > 0 && v.length <= most && !/[<>&"\u0000-\u001f\u007f]/.test(v);
	if (c && text(c.title, 40)) out.title = c.title;
	if (c && text(c.name, 64) && /^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(c.name)) out.name = c.name;
	if (c && text(c.url, 200) && /^https:\/\/[A-Za-z0-9.-]+(\/[A-Za-z0-9._~\/-]*)?$/.test(c.url)) out.url = c.url;
	return out;
};

// One entry per lineage, each at its latest checkpoint. A newer checkpoint of a lineage replaces the older one on
// the device once it has been fetched and verified; another lineage's file is never touched.
//   entry: { id, name, checkpoint: { model, games, title?, name?, url? }, source, sha256, bytes, from?, bot?,
//            parameters?, score?: { against, wins, games, by }, meta?: { format, date, commit },
//            replaces?: [{ model, sha256, bytes }] }   (the lineage's earlier checkpoints, newest first)
//   An entry carries facts only: games of self-play, size, its score against Foul Play on the meta it trained on
//   (`measured`: the day it was measured; `by`: whose measurement, where a host says), and the date of that meta's
//   sets. What is not known is left out and listed null.
// modelShelf(entries, { base, hub, cacheName }) gives:
//   list()            [{ id, name, checkpoint, bytes, sha256, where: 'device', state, parameters, score, meta, from?, has? }] in the order given;
//                     state 'kept' (the latest is on the device), 'newer' (an earlier checkpoint is: `has` names it),
//                     'absent'. Nothing is fetched and no file is read.
//   fetch(id, { onProgress({ received, total }), signal })   fetch, verify and keep the latest: { kept }
//   remove(id)        forget every checkpoint of that lineage
//   playing(id)       what a battle would be played with now: { line, model, sha256, bytes, kept }: the latest, or
//                     the earlier checkpoint that is kept while the latest has not been fetched
//   bytes(id, onProgress({ done, total }))   that file's bytes (fetching the latest if none is kept)
//   first()           the first lineage with a file on the device, else the first listed
//   ids()             every lineage's id, in the order listed (the first is what a device that has chosen nothing plays)
// A fact of an entry, as it is listed: a score against Foul Play on the meta the model trained on, or that meta's
// date. Anything else than a whole fact is null: a list shows what is known and never a guess.
function factOf(x, kind) {
	if (!x || typeof x !== 'object') return null;
	// a score: wins of games, or (where only the score itself is published) a rate with its games; never a guess
	if (kind === 'score') {
		if (!Number.isInteger(x.games) || x.games <= 0) return null;
		const counted = Number.isInteger(x.wins) && x.wins >= 0 && x.wins <= x.games, given = Number.isFinite(x.rate) && x.rate >= 0 && x.rate <= 1;
		if (!counted && !given) return null;
		return { against: String(x.against || 'Foul Play'), wins: counted ? x.wins : null, games: x.games, rate: Math.round(1e4 * (given ? x.rate : x.wins / x.games)) / 1e4,
			...(/^\d{4}-\d{2}-\d{2}$/.test(x.measured || '') ? { measured: x.measured } : {}), ...(typeof x.by === 'string' && x.by ? { by: x.by.slice(0, 80) } : {}) };
	}
	return /^\d{4}-\d{2}-\d{2}$/.test(x.date || '') ? { format: String(x.format || ''), date: x.date, commit: String(x.commit || '') } : null;
}
export function modelShelf(entries, { base, hub, cacheName = 'pz-model' } = {}) {
	const bad = (why) => { throw new ModelError('manifest', `model list: ${why}`); };
	if (!Array.isArray(entries) || !entries.length) bad('empty');
	const manifestOf = (e) => ({ name: e.checkpoint.model, source: e.source, sha256: e.sha256, bytes: e.bytes, replaces: e.replaces || [] });
	const seen = new Set();
	for (const e of entries) {
		if (!e || typeof e.id !== 'string' || !/^[a-z0-9][a-z0-9-]{0,30}$/.test(e.id) || seen.has(e.id)) bad('each entry needs an id of its own (lower-case letters, digits, hyphens)');
		seen.add(e.id);
		if (!e.checkpoint || typeof e.checkpoint.model !== 'string' || !e.checkpoint.model) bad(`${e.id}: no checkpoint`);
		check(manifestOf(e));
		for (const r of e.replaces || []) if (!r || typeof r.model !== 'string' || !HEX64.test(r.sha256 || '') || !Number.isSafeInteger(r.bytes) || r.sha256 === e.sha256) bad(`${e.id}: a replaced checkpoint needs model, sha256 and bytes`);
	}
	const need = (id) => entries.find((e) => e.id === id) || bad(`no lineage "${id}"`);
	const has = async (sha) => {
		if (plainPage()) return !!(await inFiles(await openFiles(), 'readonly', (store) => store.count(sha)));
		try { const cache = await openCache(cacheName); return !!(cache && await cache.match(keyOf(sha))); } catch { return false; }
	};
	const drop = async (sha) => { // (the file, and any part of it kept from a download that was cut)
		if (plainPage()) { const db = await openFiles(); await inFiles(db, 'readwrite', (store) => { store.delete(sha); }); return void await partsHeld({ db }, { sha256: sha })?.drop(); }
		try { const cache = await openCache(cacheName); await cache?.delete(keyOf(sha)); await partsHeld({ cache }, { sha256: sha })?.drop(); } catch { /* nothing to remove */ }
	};
	const stateOf = async (e) => {
		if (await has(e.sha256)) return { state: 'kept' };
		for (const r of e.replaces || []) if (await has(r.sha256)) return { state: 'newer', old: r };
		return { state: 'absent' };
	};
	const latest = (e, onProgress, signal) => loadModel(manifestOf(e), { base, hub, cacheName, onProgress, signal });
	return {
		async list() {
			const out = [];
			for (const e of entries) {
				const s = await stateOf(e);
				out.push({ id: e.id, name: e.name || e.checkpoint.model, checkpoint: { model: e.checkpoint.model, games: e.checkpoint.games || null, ...shownOf(e.checkpoint) }, bytes: e.bytes, sha256: e.sha256, where: 'device', state: s.state,
					parameters: Number.isFinite(e.parameters) ? e.parameters : null, score: factOf(e.score, 'score'), meta: factOf(e.meta, 'meta'),
					// the versions it may be played on, as the host lists them, and its default (labels; see "Versions" in the README)
					...(Array.isArray(e.versions) ? { version: typeof e.version === 'string' ? e.version : null, versions: e.versions.filter((v) => v && typeof v.label === 'string').map((v) => ({ label: v.label, date: v.date || null, format: v.format || null, sets: v.sets || null, mechanics: v.mechanics || null, reads: v.reads || v.label, note: v.note || null })) } : {}),
					...(e.from ? { from: e.from } : {}), ...(s.old ? { has: s.old.model } : {}) });
			}
			return out;
		},
		async fetch(id, { onProgress, signal } = {}) {
			const got = await latest(need(id), onProgress && ((p) => onProgress({ received: p.done, total: p.total })), signal);
			return { kept: got.kept };
		},
		async remove(id) { const e = need(id); for (const sha of [e.sha256, ...(e.replaces || []).map((r) => r.sha256)]) await drop(sha); },
		async playing(id) {
			const e = need(id), s = await stateOf(e);
			return s.old ? { line: e.id, model: s.old.model, sha256: s.old.sha256, bytes: s.old.bytes, kept: true } : { line: e.id, model: e.checkpoint.model, sha256: e.sha256, bytes: e.bytes, kept: s.state === 'kept' };
		},
		async bytes(id, onProgress) {
			const e = need(id), s = await stateOf(e);
			if (s.old) { // an earlier checkpoint is kept and the latest is not: it is what plays (read and checked as any kept file is)
				const kept = plainPage() ? await fromFiles(await openFiles(), s.old) : await fromCache(await openCache(cacheName), s.old);
				if (kept) return kept;
			}
			return (await latest(e, onProgress)).bytes;
		},
		async first() { for (const e of entries) if ((await stateOf(e)).state !== 'absent') return e.id; return entries[0].id; },
		ids() { return entries.map((e) => e.id); },
		// how many parts of that lineage's file are kept from a download that was cut (0: none, or it is not served in parts)
		async partsKept(id) { const e = need(id); try { const held = plainPage() ? partsHeld({ db: await openFiles() }, e) : partsHeld({ cache: await openCache(cacheName) }, e); return held ? await held.have() : 0; } catch { return 0; } },
		bot(id) { return need(id).bot || null; },
	};
}
