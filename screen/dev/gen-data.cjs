// gen-data.cjs OUT : writes screen/data.js, the Gen 3 tables the screen needs, from the simulator's own data.
// Run where the pokemon-showdown package is installed:  node gen-data.cjs ../data.js
// or from a built checkout of the simulator, naming its commit (the page should carry the tables of the simulator
// it plays on):  SHOWDOWN_SIM=/path/to/pokemon-showdown/dist/sim SHOWDOWN_COMMIT=<40 hex> node gen-data.cjs ../data.js
const SIM = process.env.SHOWDOWN_SIM || 'pokemon-showdown';
const { Dex } = require(SIM); const fs = require('node:fs'), path = require('node:path');
// the Gen 3 random-battle sets: which Hidden Powers and which abilities each species can be given
const sets = JSON.parse(fs.readFileSync(path.join(path.dirname(require.resolve(SIM)), '..', 'data', 'random-battles', 'gen3', 'sets.json')));
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const FROM = process.env.SHOWDOWN_SIM ? `at commit ${process.env.SHOWDOWN_COMMIT || 'unknown'}` : `pokemon-showdown ${require('pokemon-showdown/package.json').version}`;
const dex = Dex.mod('gen3');
const CAT = { Physical: 'P', Special: 'S', Status: 'Z' }; // one letter each, and no two alike ("Special" and "Status" share their first)
const fixed = []; // moves that do a set amount of damage: the set builder does not count them as attacks, so they say nothing of Attack
const moves = {}; for (const m of dex.moves.all()) { if (m.gen > 3 || m.isNonstandard && m.isNonstandard !== 'Unobtainable') continue; if (/^Hidden Power ./.test(m.name)) continue; // the typed ones share the plain one's id and would take its place
	if (m.damage || m.damageCallback) fixed.push(m.id);
	moves[m.id] = [m.name, m.type, CAT[m.category], m.basePower, m.accuracy === true ? 0 : m.accuracy, m.noPPBoosts ? m.pp : m.pp * 8 / 5, m.target === 'self' || m.target === 'allySide' || m.target === 'allies' ? 's' : m.target === 'all' ? 'f' : m.target === 'foeSide' ? 'o' : 't', (m.shortDesc || m.desc || '').replace(/\s+/g, ' ')]; }
const species = {}; for (const s of dex.species.all()) { if (s.gen > 3 || s.num < 1 || s.num > 386) continue; if (s.isNonstandard && s.isNonstandard !== 'Unobtainable') continue; const b = s.baseStats, mine = (sets[s.id] || sets[Dex.toID(s.baseSpecies)] || { sets: [] }).sets;
	const hps = [...new Set(mine.flatMap((x) => x.movepool.filter((m) => m.startsWith('hiddenpower') && m.length > 11).map((m) => cap(m.slice(11)))))].sort();
	const abil = [...new Set(mine.flatMap((x) => x.abilities || []))].sort();
	species[s.name] = [s.types.join('/'), s.spriteid || s.id, [b.hp, b.atk, b.def, b.spa, b.spd, b.spe], hps, abil]; }
// the IVs a Hidden Power of each type needs (31 where a stat is not named): they lower a stat by a point
const hpivs = {}; for (const t of dex.types.all()) { if (t.HPivs && Object.keys(t.HPivs).length) hpivs[t.name] = t.HPivs; }
const items = {}; for (const i of dex.items.all()) { if (i.gen > 3 || i.isNonstandard) continue; items[i.id] = i.name; }
const abilities = {}; for (const a of dex.abilities.all()) { if (a.gen > 3 || a.isNonstandard) continue; abilities[a.id] = a.name; }
// The type chart as the simulator holds it for Gen 3, and what else of a move decides whether it lands at all.
const TYPES = [...new Set(Object.values(species).flatMap((x) => x[0].split('/')))].sort();
const chart = {}; for (const atk of TYPES) { chart[atk] = {}; for (const def of TYPES) { const t = dex.types.get(def).damageTaken[atk] || 0; if (t) chart[atk][def] = [1, 2, 0.5, 0][t]; } }
const noStatus = {}; for (const def of TYPES) for (const [k, v] of Object.entries(dex.types.get(def).damageTaken)) if (v === 3 && ['psn', 'tox', 'brn', 'par', 'frz', 'slp'].includes(k)) (noStatus[k] = noStatus[k] || []).push(def);
const gives = {}, obeys = [], typeless = [], ohko = [], sound = [], boom = [];
for (const id of Object.keys(moves)) { const m = dex.moves.get(id);
	if (m.category === 'Status') { if (m.status) gives[id] = m.status; if (m.ignoreImmunity === false) obeys.push(id); }
	else if (m.ignoreImmunity === true || m.type === '???') typeless.push(id);
	if (m.ohko) ohko.push(id); if (m.flags.sound) sound.push(id); if (m.selfdestruct === 'always') boom.push(id); }
const out = `// data.js: Gen 3 tables, generated from the Pokemon Showdown simulator's data (${FROM}). Do not edit by hand.
// MOVES[id] = [name, type, category (P, S or Z for status), power, accuracy (0: never misses), full PP, target (t: the other Pokemon, s: itself or its side, o: the other side, f: the field), what it does]
// SPECIES[name] = [types, sprite name, base stats (HP, Attack, Defense, Sp. Atk, Sp. Def, Speed),
//                  the Hidden Power types and the abilities the Gen 3 random-battle sets can give it]
// HPIVS[type] = the IVs a Hidden Power of that type needs, where they are not 31
// FIXED = the moves that do a set amount of damage (Seismic Toss, Counter)
// CHART[attacking type][defending type] = 2, 0.5 or 0, where the Gen 3 chart is not 1
// NOSTATUS[status] = the types that cannot be given it (Poison and Steel cannot be poisoned)
// GIVES[move] = the status a status move gives. OBEYS = the status moves a type's immunity stops (Thunder Wave
// on Ground). TYPELESS = the attacks no type stops. OHKO, SOUND, BOOM = one-hit knockouts, moves of sound and moves
// that blow their user up (Sturdy, Soundproof and Damp stop them)
export const MOVES = ${JSON.stringify(moves)};
export const SPECIES = ${JSON.stringify(species)};
export const ITEMS = ${JSON.stringify(items)};
export const ABILITIES = ${JSON.stringify(abilities)};
export const HPIVS = ${JSON.stringify(hpivs)};
export const FIXED = ${JSON.stringify(fixed)};
export const CHART = ${JSON.stringify(chart)};
export const NOSTATUS = ${JSON.stringify(noStatus)};
export const GIVES = ${JSON.stringify(gives)};
export const OBEYS = ${JSON.stringify(obeys)};
export const TYPELESS = ${JSON.stringify(typeless)};
export const OHKO = ${JSON.stringify(ohko)};
export const SOUND = ${JSON.stringify(sound)};
export const BOOM = ${JSON.stringify(boom)};
`;
fs.writeFileSync(process.argv[2], out); console.log(Object.keys(moves).length, 'moves', Object.keys(species).length, 'species', Object.keys(items).length, 'items', Object.keys(abilities).length, 'abilities', out.length, 'bytes');
console.log(JSON.stringify(moves.hiddenpower), JSON.stringify(moves.return), JSON.stringify(moves.spikes), JSON.stringify(species['Deoxys-Defense']), JSON.stringify(fixed), JSON.stringify(species['Unown']), JSON.stringify(species['Venusaur']), JSON.stringify(species['Kingdra']), Object.values(species).filter((x) => x[3].length).length + ' species with a Hidden Power in a set', JSON.stringify(hpivs), Object.keys(species).filter(n => /Unown|Castform|Deoxys/.test(n)).join(','));
