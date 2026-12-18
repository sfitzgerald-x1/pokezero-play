// pack-simulator.mjs SHOWDOWN OUT.js COMMIT : the Pokemon Showdown simulator, as its own build made it, in one file
// that a browser, a worker or Node can load.
//
// SHOWDOWN is a checkout of smogon/pokemon-showdown at COMMIT, already built there (`npm ci`, `node build`: it
// writes dist/). Nothing of it is rewritten: each built file (dist/sim, the parts of dist/lib it asks for, and the
// data a Gen 3 random battle needs: the base data, the mods gen3 to gen8 that Gen 3 inherits from, the random-battle
// generators gen3 to gen9, the format list) is put in a table as it is, with a small `require` that looks files up in
// the table. Node's own modules are replaced by the least that the simulator touches. The result defines `PSSim`
// (dist/sim/index.js's exports), and is `module.exports` where there is a `module`.
//
// The same checkout gives the same file, byte for byte, wherever it is packed: folders are read in sorted order and
// the first line names COMMIT as given. So a host can name the file by its sha256 and refuse any other.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
const [ROOT, out, COMMIT] = process.argv.slice(2);
if (!ROOT || !out || !/^[0-9a-f]{40}$/.test(COMMIT || '')) { console.error('usage: node pack-simulator.mjs SHOWDOWN OUT.js COMMIT (COMMIT: the 40 hex digits of the checkout)'); process.exit(2); }
const DIST = path.resolve(ROOT) + '/dist';
if (!fs.existsSync(DIST + '/sim/index.js')) { console.error(`${ROOT} is not a built checkout (no dist/sim/index.js): run npm ci and node build there`); process.exit(2); }
const files = new Map(); // "/sim/battle.js" -> source
const want = [];
const add = (abs) => { const key = abs.slice(DIST.length); if (!files.has(key) && fs.existsSync(abs) && fs.statSync(abs).isFile()) { files.set(key, fs.readFileSync(abs, 'utf8')); want.push(abs); } };
const addDir = (dir, filter = () => true) => { for (const f of fs.readdirSync(dir).sort()) if ((f.endsWith('.js') || f.endsWith('.json')) && filter(f)) add(path.join(dir, f)); };
addDir(DIST + '/sim');
addDir(DIST + '/data');
for (const g of ['gen3', 'gen4', 'gen5', 'gen6', 'gen7', 'gen8']) addDir(`${DIST}/data/mods/${g}`);
for (const g of ['gen3', 'gen4', 'gen5', 'gen6', 'gen7', 'gen8', 'gen9']) addDir(`${DIST}/data/random-battles/${g}`);
addDir(DIST + '/data/text'); // names and descriptions: the simulator reads them when it builds a move
add(DIST + '/config/formats.js'); // the server's whole list; cut down below to the mods that are in the table
const outside = new Map(); // packages from node_modules, each as one entry file
for (let i = 0; i < want.length; i++) { // whatever these ask for by a relative path, and so on
	const abs = want[i], src = fs.readFileSync(abs, 'utf8');
	for (const m of src.matchAll(/require\("(\.[^"]+)"\)/g)) {
		const base = path.resolve(path.dirname(abs), m[1]);
		for (const c of [base, base + '.js', base + '.json', base + '/index.js']) if (c.startsWith(DIST) && fs.existsSync(c) && fs.statSync(c).isFile()) { add(c); break; }
	}
	for (const m of src.matchAll(/require\("(ts-chacha20)"\)/g)) {
		const pkg = JSON.parse(fs.readFileSync(`${path.resolve(ROOT)}/node_modules/${m[1]}/package.json`, 'utf8'));
		outside.set(m[1], fs.readFileSync(path.join(`${path.resolve(ROOT)}/node_modules/${m[1]}`, pkg.main || 'index.js'), 'utf8'));
	}
}
const strip = (s) => s.replace(/\n\/\/# sourceMappingURL=.*$/m, '');
let js = `// The Pokemon Showdown simulator (MIT), built from commit ${COMMIT}, ${files.size} files, unchanged.\n`;
js += `var PSSim = (function () {\n"use strict";\nvar F = Object.create(null), P = Object.create(null);\n`;
for (const [key, src] of files) js += key.endsWith('.json') ? `F[${JSON.stringify(key)}] = function (module) { module.exports = ${src.trim()}; };\n` : `F[${JSON.stringify(key)}] = function (module, exports, require, __dirname, __filename) {\n${strip(src)}\n};\n`;
// The format list names every mod the server has. Only the formats whose mod is in this file are kept: the list itself
// is the server's, and no format is changed.
js += `F["/config/formats-all.js"] = F["/config/formats.js"];
F["/config/formats.js"] = function (module, exports, require) {
	var all = require("./formats-all.js").Formats, have = { gen3: 1, gen4: 1, gen5: 1, gen6: 1, gen7: 1, gen8: 1, gen9: 1 };
	exports.Formats = all.filter(function (f) { return f.section || !f.mod || have[f.mod]; });
};
`;
for (const [name, src] of outside) js += `P[${JSON.stringify(name)}] = function (module, exports, require) {\n${strip(src)}\n};\n`;
js += `
var cache = Object.create(null), pcache = Object.create(null);
function norm(p) { var out = []; p.split('/').forEach(function (s) { if (s === '..') out.pop(); else if (s && s !== '.') out.push(s); }); return '/' + out.join('/'); }
function dirname(p) { var i = p.lastIndexOf('/'); return i <= 0 ? '/' : p.slice(0, i); }
var pathShim = { sep: '/', resolve: function () { var p = ''; for (var i = 0; i < arguments.length; i++) p = arguments[i].charAt(0) === '/' ? arguments[i] : p + '/' + arguments[i]; return norm(p); },
	join: function () { return norm(Array.prototype.join.call(arguments, '/')); }, dirname: dirname, basename: function (p, ext) { var b = p.slice(p.lastIndexOf('/') + 1); return ext && b.endsWith(ext) ? b.slice(0, -ext.length) : b; },
	extname: function (p) { var b = p.slice(p.lastIndexOf('/') + 1), i = b.lastIndexOf('.'); return i > 0 ? b.slice(i) : ''; }, relative: function (a, b) { return b; }, isAbsolute: function (p) { return p.charAt(0) === '/'; } };
function missing(what) { var e = new Error("Cannot find module '" + what + "'"); e.code = 'MODULE_NOT_FOUND'; return e; }
function enoent(what) { var e = new Error("ENOENT: no such file or directory, '" + what + "'"); e.code = 'ENOENT'; return e; }
var fsShim = {
	readdirSync: function (dir) { dir = norm(dir) + '/'; var seen = {}; for (var k in F) if (k.indexOf(dir) === 0) seen[k.slice(dir.length).split('/')[0]] = 1; var names = Object.keys(seen); if (!names.length) throw enoent(dir); return names; },
	existsSync: function (p) { p = norm(p); if (F[p]) return true; for (var k in F) if (k.indexOf(p + '/') === 0) return true; return false; },
	readFileSync: function (p) { throw enoent(p); }, statSync: function (p) { throw enoent(p); },
};
// node:util's isDeepStrictEqual, for the plain data the simulator compares with it (species entries)
function deep(a, b) {
	if (Object.is(a, b)) return true;
	if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;
	if (Object.getPrototypeOf(a) !== Object.getPrototypeOf(b)) return false;
	var ka = Object.keys(a), kb = Object.keys(b);
	if (ka.length !== kb.length) return false;
	for (var i = 0; i < ka.length; i++) if (!Object.prototype.hasOwnProperty.call(b, ka[i]) || !deep(a[ka[i]], b[ka[i]])) return false;
	return true;
}
var utilShim = { isDeepStrictEqual: deep };
var shims = { fs: fsShim, 'node:fs': fsShim, path: pathShim, 'node:path': pathShim, util: utilShim, 'node:util': utilShim };
function load(key) {
	if (cache[key]) return cache[key].exports;
	var module = cache[key] = { exports: {} };
	F[key](module, module.exports, requireFrom(key), dirname(key), key);
	return module.exports;
}
function requireFrom(from) {
	return function (spec) {
		if (spec.charAt(0) === '.' || spec.charAt(0) === '/') {
			var base = spec.charAt(0) === '/' ? norm(spec) : norm(dirname(from) + '/' + spec), tries = [base, base + '.js', base + '.json', base + '/index.js'];
			for (var i = 0; i < tries.length; i++) if (F[tries[i]]) return load(tries[i]);
			throw missing(spec);
		}
		if (shims[spec]) return shims[spec];
		if (P[spec]) { if (!pcache[spec]) { pcache[spec] = { exports: {} }; P[spec](pcache[spec], pcache[spec].exports, requireFrom('/')); } return pcache[spec].exports; }
		return {}; // a Node module the simulator names but a battle never uses
	};
}
var g = typeof globalThis !== 'undefined' ? globalThis : self;
if (!g.global) g.global = g;
if (!g.process) g.process = { env: {}, argv: [], versions: {}, platform: 'browser', cwd: function () { return '/'; }, on: function () {}, nextTick: function (f) { Promise.resolve().then(f); } };
var sim = load('/sim/index.js');
sim.require = requireFrom('/sim/index.js');
return sim;
})();
if (typeof module !== 'undefined') module.exports = PSSim;
`;
fs.writeFileSync(out, js);
console.log(`packed ${files.size} files of ${COMMIT.slice(0, 12)}: ${Buffer.byteLength(js)} bytes, sha256 ${crypto.createHash('sha256').update(js).digest('hex')} -> ${out}`);
