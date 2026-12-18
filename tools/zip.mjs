// zip.mjs : a zip archive made from named bytes, the same archive every time for the same entries.
//
//   zip([{ name: 'folder/file.txt', bytes: Buffer }, ...]) -> Buffer
//
// The page's build packs two archives itself (the bot's code and its tables) from files it has checked one by one.
// Node has no zip writer, and the build installs nothing, so this is the small part of the format those two need:
// deflate, no encryption, no zip64, entries in the order given. Nothing of the machine or the hour goes in: every
// entry carries the format's earliest date (1 January 1980), no owner and no permissions, so two builds of the same
// files give the same archive as long as zlib's deflate does.
import zlib from 'node:zlib';

const TABLE = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
// (zlib.crc32 is in Node from 22.2; the table is for a Node before it)
export const crc32 = (bytes) => {
	if (typeof zlib.crc32 === 'function') return zlib.crc32(bytes) >>> 0;
	let c = 0xffffffff; for (let i = 0; i < bytes.length; i++) c = TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0;
};
const DATE = 0x0021, TIME = 0;                     // 1 January 1980, 00:00:00
// A name an archive of ours may hold: a relative path of plain parts, forward slashes, no "..", nothing hidden.
const NAME = /^[A-Za-z0-9_][A-Za-z0-9._-]*(\/[A-Za-z0-9_][A-Za-z0-9._-]*)*$/;

export function zip(entries) {
	if (!Array.isArray(entries) || !entries.length) throw new Error('zip: no entries');
	if (entries.length > 0xfffe) throw new Error('zip: too many entries for an archive without zip64');
	const seen = new Set(), locals = [], central = []; let at = 0;
	for (const e of entries) {
		if (typeof e.name !== 'string' || !NAME.test(e.name) || e.name.length > 240) throw new Error(`zip: "${e.name}" is not a name an archive may hold`);
		if (seen.has(e.name)) throw new Error(`zip: "${e.name}" is named twice`);
		seen.add(e.name);
		if (!Buffer.isBuffer(e.bytes)) throw new Error(`zip: "${e.name}" has no bytes`);
		const name = Buffer.from(e.name, 'ascii'), packed = zlib.deflateRawSync(e.bytes, { level: 9 }), crc = crc32(e.bytes);
		if (e.bytes.length > 0xfffffffe || packed.length > 0xfffffffe) throw new Error(`zip: "${e.name}" is too large for an archive without zip64`);
		const head = Buffer.alloc(30);
		head.writeUInt32LE(0x04034b50, 0); head.writeUInt16LE(20, 4); head.writeUInt16LE(0, 6); head.writeUInt16LE(8, 8);
		head.writeUInt16LE(TIME, 10); head.writeUInt16LE(DATE, 12); head.writeUInt32LE(crc, 14);
		head.writeUInt32LE(packed.length, 18); head.writeUInt32LE(e.bytes.length, 22); head.writeUInt16LE(name.length, 26); head.writeUInt16LE(0, 28);
		const dir = Buffer.alloc(46);
		dir.writeUInt32LE(0x02014b50, 0); dir.writeUInt16LE(20, 4); dir.writeUInt16LE(20, 6); dir.writeUInt16LE(0, 8); dir.writeUInt16LE(8, 10);
		dir.writeUInt16LE(TIME, 12); dir.writeUInt16LE(DATE, 14); dir.writeUInt32LE(crc, 16);
		dir.writeUInt32LE(packed.length, 20); dir.writeUInt32LE(e.bytes.length, 24); dir.writeUInt16LE(name.length, 28);
		// (no extra field, no comment, disk 0, no attributes of either kind) and where its local header begins
		dir.writeUInt32LE(at, 42);
		locals.push(head, name, packed); central.push(dir, name);
		at += head.length + name.length + packed.length;
		if (at > 0xfffffffe) throw new Error('zip: the archive is too large for one without zip64');
	}
	const directory = Buffer.concat(central), end = Buffer.alloc(22);
	end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(entries.length, 8); end.writeUInt16LE(entries.length, 10);
	end.writeUInt32LE(directory.length, 12); end.writeUInt32LE(at, 16);
	return Buffer.concat([...locals, directory, end]);
}

// The entries of an archive this file made (or any archive as plain: deflate or stored, no zip64, no encryption),
// read from its directory: for checking what was packed. [{ name, bytes }]
export function unzip(archive) {
	let end = archive.length - 22;
	while (end >= 0 && archive.readUInt32LE(end) !== 0x06054b50) end -= 1;
	if (end < 0) throw new Error('unzip: no end record');
	const count = archive.readUInt16LE(end + 10); let at = archive.readUInt32LE(end + 16); const out = [];
	for (let i = 0; i < count; i++) {
		if (archive.readUInt32LE(at) !== 0x02014b50) throw new Error('unzip: the directory is broken');
		const flags = archive.readUInt16LE(at + 8), method = archive.readUInt16LE(at + 10), crc = archive.readUInt32LE(at + 16), packed = archive.readUInt32LE(at + 20), size = archive.readUInt32LE(at + 24);
		const n = archive.readUInt16LE(at + 28), extra = archive.readUInt16LE(at + 30), comment = archive.readUInt16LE(at + 32), local = archive.readUInt32LE(at + 42);
		const name = archive.toString('utf8', at + 46, at + 46 + n);
		if (flags & 1) throw new Error(`unzip: "${name}" is encrypted`);
		if (archive.readUInt32LE(local) !== 0x04034b50) throw new Error(`unzip: "${name}" has no local header`);
		const from = local + 30 + archive.readUInt16LE(local + 26) + archive.readUInt16LE(local + 28), raw = archive.subarray(from, from + packed);
		const bytes = method === 8 ? zlib.inflateRawSync(raw) : method === 0 ? Buffer.from(raw) : null;
		if (!bytes) throw new Error(`unzip: "${name}" is packed in a way this does not read`);
		if (bytes.length !== size || crc32(bytes) !== crc) throw new Error(`unzip: "${name}" does not have the size or the check its entry names`);
		if (!name.endsWith('/')) out.push({ name, bytes });
		at += 46 + n + extra + comment;
	}
	return out;
}
