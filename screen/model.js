// model.js: Pokémon Showdown protocol lines in; the battle's state, its captions and its history out.
// Nothing here draws anything, so it runs in Node as well as in a page.
import { MOVES, SPECIES, ITEMS, ABILITIES, HPIVS, FIXED, CHART, NOSTATUS, GIVES, OBEYS, TYPELESS, OHKO, SOUND, BOOM } from './data.js';

export const toId = (text) => String(text ?? '').toLowerCase().replace(/[^a-z0-9]+/g, '');
const PHYSICAL = new Set(['Normal', 'Fighting', 'Flying', 'Poison', 'Ground', 'Rock', 'Bug', 'Ghost', 'Steel']); // Gen 3: the type decides
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

// What is known of a move from its name or id. Hidden Power carries its type in its name; Return is at full power.
export function moveInfo(nameOrId) {
	const raw = toId(nameOrId), id = MOVES[raw] ? raw : raw.replace(/\d+$/, ''); // "return102" is Return; "conversion2" is a move of its own
	let key = id, type = null;
	if (id.startsWith('hiddenpower') && id.length > 11) { key = 'hiddenpower'; type = cap(id.slice(11)); }
	const m = MOVES[key];
	if (!m) return { id, name: String(nameOrId).replace(/\s*\d+$/, ''), type: 'Normal', cat: 'Z', power: 0, acc: 0, pp: 0, target: 't', desc: '' };
	const info = { id, name: m[0], type: m[1], cat: m[2], power: m[3], acc: m[4], pp: m[5], target: m[6], desc: m[7] };
	if (type) { info.name = 'Hidden Power ' + type; info.type = type; info.cat = PHYSICAL.has(type) ? 'P' : 'S'; info.power = 70; info.desc = 'No additional effect.'; }
	if (key === 'hiddenpower' && !type) { info.name = 'Hidden Power'; info.type = 'Normal'; info.cat = 'S'; info.power = 70; info.desc = ''; } // its type is not known: whatever the table says of it is not said
	if (key === 'return' || key === 'frustration') info.power = 102;
	return info;
}
// A species' row. A form that has no row of its own is its base species: the format deals Unown as "Unown-J",
// "Unown-Exclamation" and so on, which are Unown in everything but the letter. Every lookup goes through here.
const rowOf = (species) => SPECIES[species] || SPECIES[String(species).split('-')[0]] || null;
export function speciesInfo(name) {
	const s = rowOf(name);
	return s ? { types: s[0].split('/'), sprite: s[1] } : { types: [], sprite: toId(name) };
}
// What a Pokemon is called where it is named as a thing (a plate, a card, the bench, the first screen): its name,
// or its forme where the forme is another Pokemon in all but name (Deoxys-Attack, whose name in the lines is
// "Deoxys"). The caption and the history keep the simulator's own words.
export const called = (m) => (m && m.species && m.species !== m.name && String(m.species).startsWith(m.name + '-') && SPECIES[m.species] ? m.species : m ? m.name : '');
export const itemName = (id) => ITEMS[toId(id)] || (id ? String(id) : '');
export const abilityName = (id) => ABILITIES[toId(id)] || (id ? String(id) : '');

// ---------- stats ----------
// His own Pokémon's stats are in the request, exact. The other side's are worked out. In Gen 3 random battles every
// Pokémon is given the same spread (EV 85 and IV 31 in every stat, no nature), so a stat follows from the species
// and the level. Two things move it. A Hidden Power needs some IVs at 30, which can cost a point: until it is known
// that it has none (four moves seen, or no set of its species has one), the figure is a pair one apart. And a set
// with no physical attack is given no Attack at all, so Attack is not known until one is seen (Seismic Toss and
// the like, which do a set amount of damage, do not count).
export const STATS = ['spe', 'atk', 'def', 'spa', 'spd']; // Speed first: it is the one looked for
const BASE = { atk: 1, def: 2, spa: 3, spd: 4, spe: 5 };
const statOf = (base, level, iv) => Math.floor((2 * base + iv + 21) * level / 100 + 5); // 21: an EV of 85, quartered
export function workedOut(m) {
	const sp = rowOf(m.species); if (!sp || !sp[2]) return null; // its own species' figures, whatever it looks like now (a transformed one's are its target's: see `standing`)
	// m.hpType: its Hidden Power's type, when the visitor's own Pokemon has transformed into it and so carries its moves
	const seen = Object.keys(m.seen).filter((id) => id !== 'struggle'), hpSeen = !!m.hpType || seen.some((id) => id.startsWith('hiddenpower')), all = !!m.movesKnown || seen.length >= 4, types = m.hpType ? [m.hpType] : all && !hpSeen ? [] : sp[3] || []; // movesKnown: his own copy of it has shown every move it has
	const out = {};
	for (const k of STATS) {
		const hi = statOf(sp[2][BASE[k]], m.level, 31), lowers = types.filter((t) => HPIVS[t] && HPIVS[t][k] !== undefined), lo = lowers.length ? Math.min(...lowers.map((t) => statOf(sp[2][BASE[k]], m.level, HPIVS[t][k]))) : hi;
		out[k] = { lo, hi: hpSeen && types.length && lowers.length === types.length ? lo : hi }; // a Hidden Power shown, and every type it could be costs this stat
	}
	// what the set builder counts as a physical attack: not a Hidden Power of a type not known, and not a move that does a set amount of damage.
	// A set with Transform keeps its Attack (the builder's own exception).
	// With all four moves known and none of them physical it has no Attack at all (EV 0, and IV 0, or its Hidden Power's
	// less 28): a figure, once the Hidden Power's type is known or there is none.
	if (!seen.some((id) => { const v = moveInfo(id); return id === 'transform' || (v.id === 'hiddenpower' ? PHYSICAL.has(m.hpType) : v.cat === 'P' && !FIXED.includes(v.id)); })) { // a Hidden Power of a physical type is a physical attack
		if (all && (!hpSeen || m.hpType)) { const iv = m.hpType ? ((HPIVS[m.hpType] || {}).atk ?? 31) - 28 : 0, v = Math.floor((2 * sp[2][BASE.atk] + iv) * m.level / 100 + 5); out.atk = { lo: v, hi: v }; }
		else out.atk = null;
	}
	return out;
}
// What a Pokemon is NOW. Its type can change while it is in: the simulator's "typechange" line (Color Change; and
// Conversion, Conversion 2 and Camouflage, which no set of this format has), a change of form (Castform's Forecast),
// and Transform, which makes it a copy of another: the picture, the types as they stand, the ability, the four
// moves with 5 PP each and every stat but HP, with the stat changes as they stood. All of it ends when it leaves.
//   m.types      its types while a "typechange" or a Transform holds, else null (its look's own)
//   m.abilityNow its ability while that is not its own (Transform, Trace), else ''
//   m.tf         while transformed: { target, name, moves, pp, used }; moves is null until they are known
export const typesOf = (m) => (m.types && m.types.length ? m.types : speciesInfo(m.look || m.species).types);
export const typesChanged = (m) => typesOf(m).join('/') !== speciesInfo(m.species).types.join('/');
export const abilityOf = (m) => m.abilityNow || (m.tf ? m.tf.target.ability : m.ability) || '';
// A stat as it stands now: the stage changes applied; for Speed, paralysis (a quarter in Gen 3) and an ability
// that doubles it in its weather. The simulator's own order: the stage first, rounded down; then the modifiers
// as one factor, rounded half down.
const STAGE = [1, 1.5, 2, 2.5, 3, 3.5, 4];
const SWIFT = { 'Swift Swim': 'RainDance', Chlorophyll: 'SunnyDay' };
export function statNow(value, m, k, weather, ability) {
	const n = Math.max(-6, Math.min(6, m.boosts[k] || 0)); let x = n >= 0 ? Math.floor(value * STAGE[n]) : Math.floor(value / STAGE[-n]);
	if (k !== 'spe') return x;
	const factor = (m.status === 'par' ? 0.25 : 1) * (weather && SWIFT[ability] === weather ? 2 : 1);
	return factor === 1 ? x : Math.floor((Math.floor(x * factor * 4096) + 2047) / 4096);
}
// Both sides' stats for the plates: { spe: { lo, hi, was }, ... }, `was` the pair before anything changed it.
// For the other side an ability that is not yet shown but could double its Speed widens the pair.
// `exact` on the result: the figures are a request's own, not worked out. A transformed Pokemon has its target's.
const asGiven = (stats) => Object.fromEntries(STATS.map((k) => [k, { lo: stats[k], hi: stats[k] }]));
export function before(m, own) { // its stats before any stage change: [figures, exact]
	const from = m.tf ? m.tf.target : m, given = m.tf ? from.stats : own ? m.stats : null;
	return given ? [asGiven(given), true] : m.tf || !own ? [workedOut(from), false] : [null, true];
}
export function standing(m, own, weather) {
	const [base, exact] = before(m, own); if (!base) return null;
	const from = m.tf ? m.tf.target : m, sp = rowOf(from.species) || [], a = abilityOf(m), could = a ? [a] : own && !m.tf ? [] : sp[4] || [], out = {};
	Object.defineProperty(out, 'exact', { value: exact });
	for (const k of STATS) { const b = base[k]; if (!b) { out[k] = null; continue; }
		const now = could.length ? could.map((a) => [statNow(b.lo, m, k, weather, a), statNow(b.hi, m, k, weather, a)]) : [[statNow(b.lo, m, k, weather, ''), statNow(b.hi, m, k, weather, '')]];
		out[k] = { lo: Math.min(...now.map((x) => x[0])), hi: Math.max(...now.map((x) => x[1])), was: { lo: b.lo, hi: b.hi } }; }
	return out;
}
// Bad poison grows: a sixteenth of its full HP at the end of the turn it is poisoned, two the next, and so on to
// fifteen, and it starts again at one when the Pokémon comes back in (it stays badly poisoned). m.toxN is how many
// times it has been hurt since then, counted from the damage lines. What it will take at the end of this turn:
// `pct` is the figure Showdown's own client shows ("Next damage") and the one the screen says, for both sides; `hp` is
// the exact loss when its full HP is known, kept so a test can hold it to the simulator's line.
// A share of full HP in words, as Showdown's client writes it (its getFormattedRange): a whole percent as it is,
// anything else to `precision` decimals. So 31.4488 is "31.4%" in the log and "31%" over the Pokémon, and a loss
// under half a percent rises as "0%".
export function percentOf(ratio, precision) { const p = Math.abs(ratio * 100); return (Math.floor(p) === p ? String(p) : p.toFixed(precision)) + '%'; }
// What is left, as the client's HP text has it (its hpWidth(100)): the nearest whole percent, never 0 while it
// stands, never 100 unless it is full. The other side's is the simulator's own percent.
export function hpLeft(m) {
	if (!m || m.fainted || !(m.hp > 0)) return 0;
	if (!m.exact || !m.max) return Math.max(1, Math.round(m.hp * 100));
	if (m.cur === 1 && m.max > 45) return 1;
	const w = Math.round(m.cur / m.max * 100) || 1; return m.cur < m.max && w === 100 ? 99 : w;
}
export function nextToxic(m) { if (!m || m.fainted || m.status !== 'tox') return null; const n = Math.min((m.toxN || 0) + 1, 15); return { n, pct: Math.floor(100 / 16 * n), hp: m.exact && m.max ? Math.max(1, Math.floor(m.max / 16)) * n : null }; }
// How long it has been asleep, as Showdown's own client counts it ("Turns asleep"): one for every turn it was
// "fast asleep" and could not move, from the lines. In Gen 3 the count is not lost by switching out (the simulator
// keeps the sleep's clock, and the client keeps its count; only Gen 5 starts again); waking, or Rest, sets it to 0.
export function turnsAsleep(m) { return m && !m.fainted && m.status === 'slp' ? m.sleepN || 0 : null; }
// The other side's ability before the battle shows it: named only when every set of its species has the same one.
export function soleAbility(m) { const from = m.tf ? m.tf.target : m, sp = rowOf(from.species) || []; return !abilityOf(m) && sp[4] && sp[4].length === 1 ? sp[4][0] : ''; }
// ---------- how a move does against a Pokemon ----------
// The Gen 3 chart's answer for an attacking type against a Pokemon's types: 0, 0.25, 0.5, 1, 2 or 4.
export function chart(type, types) { let x = 1; for (const t of types) { const f = (CHART[type] || {})[t]; if (f !== undefined) x *= f; } return x; }
// An ability that stops a move outright, as the Gen 3 simulator has it. (In Gen 3 these do not stop a status move:
// Thunder Wave paralyses a Pokemon with Volt Absorb.)
const TAKES = { Levitate: 'Ground', 'Flash Fire': 'Fire', 'Volt Absorb': 'Electric', 'Water Absorb': 'Water' };
const WEATHER_BALL = { SunnyDay: 'Fire', RainDance: 'Water', Hail: 'Ice', Sandstorm: 'Rock' };
function stoppedBy(ability, v, type, x) {
	if (!ability || v.cat === 'Z') return false;
	if (TAKES[ability] === type && !FIXED.includes(v.id) && !TYPELESS.includes(v.id) || (ability === 'Levitate' && type === 'Ground')) return true;
	if (ability === 'Wonder Guard' && x < 2 && !TYPELESS.includes(v.id)) return true;
	return (ability === 'Soundproof' && SOUND.includes(v.id)) || (ability === 'Sturdy' && OHKO.includes(v.id)) || (ability === 'Damp' && BOOM.includes(v.id));
}
// How a move does against a Pokemon AS THE SCREEN KNOWS IT NOW: its types as they stand (a changed type, a
// Transform), and its ability only if the screen already shows it (seen in the battle, or the one every set of its
// species has, which its card names in brackets). Never a hidden ability's answer.
//   null                      nothing to say: the move is not aimed at it, or it does as the chart's "1" does
//   { x, by, unless }         x: 0 (no effect), 0.25, 0.5, 2 or 4; by: the ability that makes it so, if one does;
//                             unless: the abilities its species can have, not yet seen, that would stop the move
// A status move: nothing, unless a type stops it (Toxic on a Poison or Steel type, Will-O-Wisp on a Fire type, Thunder
// Wave on a Ground type, Glare on a Ghost, Leech Seed on a Grass type) or the Pokemon already has a status and the
// move only gives one. A move that does a set amount, a one-hit knockout: only whether it lands at all.
// Not counted: a substitute, Foresight, a type-changing weather on a move other than Weather Ball.
// How many times a move does, in the words of the card and of a phone's button: nothing at 1, "0x" at none, a whole
// number above 1, and a FRACTION below it (a half, a quarter, an eighth: Thick Fat halves a quarter), never a decimal.
const PARTS = { 2: '\u00bd', 4: '\u00bc', 8: '\u215b', 16: '\u00b9\u2044\u2081\u2086' };
export const timesText = (x) => (x === 1 || x === null || x === undefined ? '' : x === 0 ? '0\u00d7' : x > 1 ? `${x}\u00d7` : `${PARTS[Math.round(1 / x)] || '1\u2044' + Math.round(1 / x)}\u00d7`);
export function versus(v, target, weather) {
	if (!v || !target || target.fainted || v.target === 's' || v.target === 'f' || v.target === 'o' || v.id === 'struggle') return null;
	const types = typesOf(target), type = v.id === 'weatherball' ? WEATHER_BALL[weather] || 'Normal' : v.type;
	const known = abilityOf(target) || soleAbility(target), from = target.tf ? target.tf.target : target, could = known ? [] : ((rowOf(from.species) || [])[4] || []);
	if (v.cat === 'Z') {
		const gives = GIVES[v.id];
		if (gives && (NOSTATUS[gives] || []).some((t) => types.includes(t))) return { x: 0, by: '', unless: [] };
		if (OBEYS.includes(v.id) && chart(type, types) === 0) return { x: 0, by: '', unless: [] };
		if (v.id === 'leechseed' && types.includes('Grass')) return { x: 0, by: '', unless: [] };
		if (gives && target.status) return { x: 0, by: '', unless: [], has: target.status };
		return null;
	}
	const x = TYPELESS.includes(v.id) ? 1 : chart(type, types), flat = FIXED.includes(v.id) || OHKO.includes(v.id) || TYPELESS.includes(v.id);
	if (x > 0 && stoppedBy(known, v, type, x)) return { x: 0, by: known, unless: [] };
	const unless = x > 0 ? could.filter((a) => stoppedBy(a, v, type, x)) : [];
	if (x === 0) return { x: 0, by: '', unless: [] };
	if (flat) return unless.length ? { x: 1, by: '', unless } : null; // a set amount: it lands, and that is all there is to say
	const half = known === 'Thick Fat' && (type === 'Fire' || type === 'Ice') ? 0.5 : 1; // Thick Fat halves it, as the client counts it
	return x * half === 1 && !unless.length ? null : { x: x * half, by: half < 1 ? known : '', unless };
}
// Who is faster, from the two Speeds as they stand: 'you', 'net', 'tie', or null when the pairs overlap. It says
// nothing of who moves first when a move has priority or a Quick Claw works.
export function faster(you, net) { if (!you || !net || !you.spe || !net.spe) return null; const a = you.spe, b = net.spe; return a.lo > b.hi ? 'you' : b.lo > a.hi ? 'net' : a.lo === a.hi && b.lo === b.hi && a.lo === b.lo ? 'tie' : null; }

const STAT = { atk: 'Attack', def: 'Defense', spa: 'Sp. Atk', spd: 'Sp. Def', spe: 'Speed', accuracy: 'accuracy', evasion: 'evasiveness' };
const WEATHER = {
	SunnyDay: ['The sunlight turned harsh!', 'The sunlight is strong.', 'The sunlight faded.'],
	RainDance: ['It started to rain!', 'Rain continues to fall.', 'The rain stopped.'],
	Sandstorm: ['A sandstorm kicked up!', 'The sandstorm rages.', 'The sandstorm subsided.'],
	Hail: ['It started to hail!', 'Hail continues to fall.', 'The hail stopped.'],
};
const PASSED = new Set(['Substitute', 'confusion', 'Leech Seed', 'Curse', 'Focus Energy', 'Ingrain', 'Perish Song', 'Foresight']);
// What keeps a Pokémon from switching, as far as the lines say it. A binding move (it also hurts at the end of each
// turn) names itself; Mean Look, Block and Spider Web all read "trapped". Either holds only while the Pokémon that
// did it stays in, and that ending has no line of its own.
export const BINDS = ['Wrap', 'Bind', 'Clamp', 'Fire Spin', 'Whirlpool', 'Sand Tomb'];
export const heldBy = (m) => (m && !m.fainted ? BINDS.find((b) => m.vols.includes(b)) || (m.vols.includes('trapped') ? m.heldMove || 'trapped' : '') : '');
// The two screens last five turns in Gen 3, counted as Showdown's client counts them: one fewer at each new turn.
export const SCREENS = ['Reflect', 'Light Screen'];
// HOW LONG A HIDDEN LENGTH MAY LAST, proven for this simulator where nothing ends it early (no switch, no faint, the
// move's PP left): dev/fixtures/lengths.truth.json, 3,000 seeds a case, which the model test holds these to. In
// turns, the turn its start line came in being the first: an Encore 3 to 6, or 4 to 7 where its target had already
// acted that turn (a move or a turn lost); a bind 3 to 6. In tries to move: confusion and sleep 1 to 4.
export const LASTS = { encore: [3, 6], encoreActed: [4, 7], bind: [3, 6], confusionTries: [1, 4], sleepTries: [1, 4] };
// A count as it is KNOWN. `left`: the turns left, this one included, where the lines state it (Perish Song) or it
// cannot be otherwise (Yawn, a wish). `turn`: which turn of it this is, where the simulator draws its length
// unseen (Encore, a bind, confusion): what has passed is a fact, what is left is not, and no range is given for it.
export const leftText = (n) => (n ? String(n) : '');
const turnOf = (S, x) => Math.max(1, S.turn - (x.at ?? S.turn) + 1);
export function bindTurn(S, m) { const b = m && BINDS.find((x) => m.vols.includes(x)); return b && m.vd && m.vd[b] ? turnOf(S, m.vd[b]) : 0; }
// each: { id, name, short, left, turn, rank, due, scene, says }. rank 1: never to be put away (a count that faints it or
// frees it, a move it is bound to, a turn it cannot act); 2: kept where there is room; 3: also shown in the scene or of
// small weight. due: something lands on it when the count runs out.
export function conditionsOf(S, m) {
	const out = [], d = (m && m.vd) || {}; if (!m || m.fainted) return out;
	for (const v of m.vols) { if (v === 'trapped' || BINDS.includes(v)) continue; const x = d[v] || {}; let c;
		if (v === 'Perish Song') { const n = x.n ?? 3; c = { name: 'Perish', short: 'Perish', left: n, rank: 1, due: true, says: n <= 1 ? 'Faints at the end of this turn unless it leaves.' : `Faints in ${n} turns unless it leaves.` }; }
		else if (v === 'Encore') c = { name: x.move ? `Encore: ${x.move}` : 'Encore', short: x.move ? `Enc: ${x.move}` : 'Encore', turn: turnOf(S, x), rank: 1, says: `Must repeat ${x.move ? 'it' : 'its last move'}. Lasts ${LASTS[x.acted ? 'encoreActed' : 'encore'].join(' to ')} turns, or until its PP runs out.` };
		else if (v === 'Yawn') c = { name: 'Yawn', short: 'Yawn', left: 1, rank: 1, due: true, says: 'Falls asleep at the end of this turn unless it leaves.' };
		else if (v === 'confusion') { const a = x.tries || 0, hi = Math.max(0, 4 - a); c = hi ? { name: 'Confused', short: 'Conf', turn: turnOf(S, x), rank: 2, says: `May hurt itself when it moves. Lasts ${LASTS.confusionTries.join(' to ')} tries; ${a} so far.` } : { name: 'Confusion ends', short: 'Conf ends', rank: 2, says: 'Its confusion ends at its next move.' }; } // confusion lasts four tries at most, by the simulator's rule, and each try has its line: after the fourth the next is known to end it
		else if (v === 'Destiny Bond') c = { name: 'Destiny Bond', short: 'D. Bond', left: null, rank: 1, says: 'If it faints before it next moves, its attacker faints too.' };
		else if (v === 'Must recharge') c = { name: 'Must recharge', short: 'Recharge', left: null, rank: 1, says: 'Cannot move this turn.' };
		else if (v === 'Charging') c = { name: `Charging: ${x.move || 'a move'}`, short: x.move || 'Charging', left: null, rank: 1, says: `Uses ${x.move || 'its move'} this turn.` };
		else if (v === 'Loafing') c = { name: 'Loafs this turn', short: 'Loafs', left: null, rank: 1, says: 'Cannot move this turn: Truant.' };
		else if (v === 'Flash Fire') c = { name: 'Flash Fire', short: 'Flash Fire', left: null, rank: 2, says: 'Its Fire moves are stronger while it stays in.' };
		else if (v === 'Leech Seed') c = { name: 'Leech Seed', short: 'Seeded', left: null, rank: 3, scene: true, says: 'Loses HP to the other side each turn.' };
		else if (v === 'Curse') c = { name: 'Curse', short: 'Curse', left: null, rank: 2, says: 'Loses a quarter of its HP each turn.' };
		else if (v === 'Substitute') c = { name: 'Substitute', short: 'Sub', left: null, rank: 3, scene: true, says: 'A substitute takes hits in its place.' };
		else if (v === 'Attract') c = { name: 'Attract', short: 'Attract', left: null, rank: 2, says: 'May be unable to move while the one it loves stays in.' };
		else c = { name: v, short: v, left: null, rank: 3, says: '' };
		out.push({ id: v, ...c }); }
	return out.sort((p, q) => p.rank - q.rank);
}
// What an ability may be, where it is not yet seen: any of its species' own.
const mayHave = (m, ability) => { const a = abilityOf(m); if (a) return a === ability; const from = m.tf ? m.tf.target : m, sp = rowOf(from.species) || []; return (sp[4] || []).includes(ability); };
// A Rest's sleep is the one sleep of a known length: two turns it cannot move, awake at the third (its status line
// says it came from Rest; each sleeping turn has its own line). One thing shifts it, exactly: the sleeping turns it
// spent on Sleep Talk one after another just before it left are given back when it returns (a plain sleeping turn
// sets that note back to nothing). Not said of a Pokemon that may have Early Bird, which sleeps half as long.
export function restLeft(m) { return m && !m.fainted && m.status === 'slp' && m.rest && !mayHave(m, 'Early Bird') ? Math.max(0, 2 - (m.sleepN || 0) + (m.sleepBack || 0)) : null; }
// Held by an ability, by the simulator's rule for this generation, from what is revealed: Shadow Tag holds all;
// Magnet Pull a Steel type; Arena Trap what stands on the ground (not a Flying type, not Levitate). A Levitate not
// yet seen cannot be known: where its species may have it, the answer is "may be".
export function abilityHold(holder, target) {
	if (!holder || !target || holder.fainted || target.fainted) return null; const a = abilityOf(holder) || soleAbility(holder), types = typesOf(target);
	if (a === 'Shadow Tag') return { by: a }; if (a === 'Magnet Pull') return types.includes('Steel') ? { by: a } : null; if (a !== 'Arena Trap') return null;
	if (types.includes('Flying')) return null; const ta = abilityOf(target) || soleAbility(target); if (ta === 'Levitate') return null; return !ta && mayHave(target, 'Levitate') ? { by: a, maybe: true } : { by: a };
}
// A weather has no effect while a Pokemon with Air Lock or Cloud Nine is in; no line says so, and the weather's own
// lines go on. Known once that ability is (seen, or its species' only one). weatherNow: the weather that acts.
export function weatherIdle(S) { if (!S || !S.weather) return ''; for (const side of Object.values(S.sides)) { const m = side.active; if (m && !m.fainted && ['Air Lock', 'Cloud Nine'].includes(abilityOf(m) || soleAbility(m))) return called(m); } return ''; }
// …and where one that is in MAY have such an ability, not yet seen (no line ever shows it): that much can be said.
export function weatherMayIdle(S) { if (!S || !S.weather || weatherIdle(S)) return ''; for (const side of Object.values(S.sides)) { const m = side.active; if (m && !m.fainted && !abilityOf(m) && (mayHave(m, 'Air Lock') || mayHave(m, 'Cloud Nine'))) return called(m); } return ''; }
export const weatherNow = (S) => (S && S.weather && !weatherIdle(S) ? S.weather : null);
// a sleep that is not a Rest: how many tries it may last, where Early Bird cannot shorten it
export const sleepLasts = (m) => (m && m.status === 'slp' && !m.rest && !mayHave(m, 'Early Bird') ? LASTS.sleepTries : null);
// History's rows of one turn, in the order they came. A battle's rows are sorted by the turn each is filed under as
// they arrive (a row may be filed under the turn after: the turn limit's warning), so asking costs the new rows only,
// however long the battle. The same rows, in the same order, as a walk of the whole list would give.
const sortedRows = new WeakMap();
export function rowsOf(history, turn) {
	let c = sortedRows.get(history); if (!c || c.seen > history.length) sortedRows.set(history, c = { seen: 0, by: new Map() });
	for (; c.seen < history.length; c.seen++) { const r = history[c.seen]; let a = c.by.get(r.turn); if (!a) c.by.set(r.turn, a = []); a.push(r); }
	return c.by.get(turn) || [];
}
// what a side's condition does, for the card
export const sideSays = (cond) => ({ Spikes: 'Hurts a Pokémon of this side on the ground as it comes in.', Reflect: 'Halves physical damage to this side.', 'Light Screen': 'Halves special damage to this side.', Safeguard: 'Keeps status conditions off this side.', Mist: 'Keeps this side\u2019s stats from being lowered.' }[cond] || '');
// a wish made on a side: it lands at the end of the turn after it was made
export const wishLeft = (S, side) => (side && side.wish ? Math.max(1, side.wish.at + 2 - S.turn) : 0);
const clean = (s) => String(s || '').replace(/^(move|ability|item): /, '');
const plain = (id) => { const v = moveInfo(id).id; return v.startsWith('hiddenpower') ? 'hiddenpower' : v; }; // a move's id without its Hidden Power type

export function createBattle() {
	const S = {
		me: null, // 'p1' or 'p2': the visitor's side, once known
		names: { p1: '', p2: '' },
		turn: 0, weather: null, weatherLeft: null, weatherStays: false, started: false, over: null, // weatherLeft: turns left, when the lines let it be known; weatherStays: brought by an ability, it does not end by itself
		sides: { p1: { id: 'p1', active: null, conds: {}, left: {}, mons: [], size: 6 }, p2: { id: 'p2', active: null, conds: {}, left: {}, mons: [], size: 6 } }, // left: turns a screen has left
		history: [],   // rows, in order: { turn, side, kind, text, bold, sub, num, tags, group }
		turns: {},     // turn -> { faints: [{ name, by }], big: { d, name, move } | null }  (for the turning points)
		unknown: [],   // lines this model has no words for
	};
	let lastMove = null, lastHit = null, group = 0, upkept = false, critFor = null; /* critFor: the Pokemon the simulator has just said a critical hit is landing on (its line comes before the damage's) */

	const sideOf = (ident) => S.sides[ident.slice(0, 2)];
	const find = (ident) => { const side = sideOf(ident), name = ident.slice(ident.indexOf(': ') + 2); return side.mons.find((m) => m.name === name) || null; };
	const mine = (m) => m.side === S.me;
	const foeOf = (m) => S.sides[m.side === 'p1' ? 'p2' : 'p1'].active;
	// When the one that holds it leaves or faints, the held one is free at once; no line says so.
	function letGo(holder) { const o = foeOf(holder); if (o && o.heldBy === holder) { o.vols = o.vols.filter((v) => v !== 'trapped' && !BINDS.includes(v)); o.heldBy = null; o.heldMove = ''; } }
	const N = (m, upper = true) => (mine(m) || !S.me ? m.name : (upper ? 'The opposing ' : 'the opposing ') + m.name);
	const team = (sideId, upper = false) => (sideId === S.me ? (upper ? 'Your team' : 'your team') : (upper ? 'The opposing team' : 'the opposing team'));
	const who = (m) => (m ? (mine(m) ? 'you' : 'net') : '');

	function mon(sideId, name, details) {
		const side = S.sides[sideId];
		let m = side.mons.find((x) => x.name === name);
		const [species, ...rest] = String(details || name).split(', ');
		const level = Number((rest.find((x) => /^L\d+$/.test(x)) || 'L100').slice(1)), gender = rest.find((x) => x === 'M' || x === 'F') || '';
		if (!m) {
			m = { side: sideId, name, species, look: species, level, gender, hp: 1, cur: 100, max: 100, exact: false, status: '', boosts: {}, vols: [], vd: {}, fainted: false, active: false, seen: {}, item: '', ability: '', pp: {}, moves: null, stats: null };
			side.mons.push(m);
		} else if (details) { m.species = species; m.level = level; m.gender = gender; }
		return m;
	}
	function setHp(m, text) {
		const old = m.hp, [h, status] = String(text).split(' ');
		if (h === '0') { m.hp = 0; m.cur = 0; } else if (h.includes('/')) { const [a, b] = h.split('/').map(Number); m.hp = b ? a / b : 0; m.cur = a; m.max = b; m.exact = mine(m); }
		if (status !== undefined && status !== 'fnt') m.status = status;
		if (status === undefined && h !== '0') m.status = m.status; // unchanged
		return m.hp - old;
	}
	// One row of the history. A number at its right says whose HP changed, by how much, and what is left.
	function row(kind, m, text, more) { const r = { turn: S.turn, side: who(m), kind, text, group, ...more }; S.history.push(r); return r; }
	// Damage and healing are said as Showdown's client says them: a percent of that Pokémon's full HP, on both sides.
	//   delta  for the history: to one decimal for his own (whose HP is known exactly), whole for the other side's
	//   rise   for the number that rises from a hit: whole; "100%" off one that still stands is "99%"
	//   now    what is left, as the client's HP text has it (hpLeft)
	// His own exact HP is on its plate and in its card, never here.
	function hpNum(m, delta) {
		const ratio = m.exact && m.max ? Math.round(Math.abs(delta) * m.max) / m.max : Math.round(Math.abs(delta) * 100) / 100, sign = delta > 0 ? '+' : '\u2212';
		let rise = percentOf(ratio, 0); if (rise === '100%' && delta < 0 && m.hp > 0) rise = '99%';
		return { name: m.name, side: who(m), up: delta > 0, delta: sign + percentOf(ratio, m.exact ? 1 : 0), rise: sign + rise, now: hpLeft(m) + '%', pct: Math.abs(delta) * 100 };
	}
	const turnNote = () => (S.turns[S.turn] ||= { faints: [], big: null });
	const own = (m) => { m.look = m.species; m.types = null; m.abilityNow = ''; m.tf = null; }; // it is itself again: a changed type, a copied ability and a Transform end when it leaves
	const learn = (m, from) => { if (!m || !from) return; if (/^item: /.test(from)) m.item = clean(from); if (/^ability: /.test(from)) { if (m.tf || m.abilityNow) m.abilityNow = clean(from); else m.ability = clean(from); } }; // an ability that works while it is a copy, or has traced another's, is not its own
	const out = (kind, m, text, more) => ({ kind, mon: m, text, ...more });

	function apply(line) {
		if (!line || line[0] !== '|') return null;
		const a = line.split('|'), c = a[1];
		const tag = (name) => { const t = a.find((x) => x.startsWith('[' + name + ']')); return t === undefined ? undefined : t.slice(name.length + 2).trim(); };
		const from = tag('from') || '', of = tag('of') ? find(tag('of')) : null;
		switch (c) {
		case 'player': if (a[2] && a[3]) S.names[a[2]] = a[3]; return null;
		case 'teamsize': if (S.sides[a[2]]) S.sides[a[2]].size = Number(a[3]) || 6; return null;
		case 'start': S.started = true; return null;
		case 'turn': S.turn = Number(a[2]) || S.turn + 1; lastMove = null; lastHit = null; group++; upkept = false;
			for (const side of Object.values(S.sides)) for (const k of Object.keys(side.left)) if (side.left[k] > 1) side.left[k]--;
			for (const side of Object.values(S.sides)) { if (side.wish && S.turn > side.wish.at + 1) side.wish = null; // a wish lands at the end of the turn after it is made, with no line where its Pokemon is at full HP
				const m = side.active; if (!m) continue; m.vols = m.vols.filter((v) => v !== 'Loafing' && !(v === 'Must recharge' && S.turn > (m.vd[v] || {}).at + 1));
				if (m.movedNow && !m.fainted && (abilityOf(m) || soleAbility(m)) === 'Truant') m.vols.push('Loafing'); m.movedNow = false; m.acted = false; } // Truant: it loafs the turn after each turn it moved in
			return out('turn', null, null, { turn: S.turn });
		case 'upkeep': lastMove = null; group++; upkept = true; return null;
		case 'switch': case 'drag': case 'replace': {
			const side = sideOf(a[2]), name = a[2].slice(a[2].indexOf(': ') + 2), prev = side.active, m = mon(side.id, name, a[3]);
			group++; lastMove = null;
			const keeps = (v) => PASSED.has(v) || v === 'trapped' || BINDS.includes(v), baton = /Baton Pass/i.test(from) && prev && prev !== m;
			const passed = baton ? { boosts: { ...prev.boosts }, vols: prev.vols.filter(keeps), vd: Object.fromEntries(Object.entries(prev.vd).filter(([v]) => keeps(v))), heldBy: prev.heldBy, heldMove: prev.heldMove } : null;
			const kept = baton && foeOf(prev) && foeOf(prev).heldBy === prev && foeOf(prev).vols.includes('trapped') ? foeOf(prev) : null; // the one it holds by Mean Look or Spider Web stays held by the newcomer // Baton Pass hands on stat changes and some conditions
			if (prev && prev !== m) { prev.active = false; prev.boosts = {}; prev.vols = []; prev.vd = {}; prev.movedNow = false; own(prev); prev.heldBy = null; prev.heldMove = ''; if (kept) kept.heldBy = m; else letGo(prev); }
			m.active = true; own(m); setHp(m, a[4]); m.fainted = false; side.active = m; m.toxN = 0; // bad poison starts again from a sixteenth when it comes in
			m.movedNow = false; m.acted = false; if (m.talkK) { m.sleepBack = (m.sleepBack || 0) + m.talkK; m.talkK = 0; m.talkWas = 0; } /* the sleeping turns it spent on Sleep Talk just before it left are given back as it returns */ if (passed) { m.boosts = passed.boosts; m.vols = passed.vols; m.vd = passed.vd; if (heldBy(m)) { m.heldBy = passed.heldBy; m.heldMove = passed.heldMove; } }
			const withdrew = prev && prev !== m && !prev.fainted && c === 'switch';
			const text = c === 'drag' ? `${N(m)} was dragged out!` : mine(m) ? `Go! ${m.name}!` : `${S.names[side.id] || 'The opponent'} sent out ${m.name}!`;
			if (withdrew) row('switch', prev, mine(prev) ? `${prev.name}, come back!` : `${S.names[side.id] || 'The opponent'} withdrew ${prev.name}!`);
			row('switch', m, text);
			return out('switch', m, text, { prev: prev !== m ? prev : null, withdrew, drag: c === 'drag' });
		}
		case 'detailschange': case '-formechange': { const m = find(a[2]); if (!m) return null; m.look = a[3].split(', ')[0]; if (c === 'detailschange') m.species = m.look; return out('forme', m, null); }
		case '-transform': { const m = find(a[2]), t = find(a[3]); if (!m || !t) return null;
			m.look = t.look; m.boosts = { ...t.boosts }; m.types = typesOf(t).slice(); m.abilityNow = abilityOf(t); // the target as it stands: its types and its stat changes now
			m.tf = { target: t, name: t.name, moves: t.moves ? t.moves.slice() : null, pp: {}, used: {} }; // the visitor's own Pokemon's moves are known; the other side's come with his next request
			if (m.tf.moves) for (const id of m.tf.moves) m.tf.pp[id] = 5; // each copied move has 5 PP
			const text = `${N(m)} transformed into ${t.name}!`; row('note', m, text, { sub: true }); return out('forme', m, text, { transform: true }); }
		case 'move': {
			const m = find(a[2]); if (!m) return null;
			let info = moveInfo(a[3]);
			m.vols = m.vols.filter((v) => v !== 'Destiny Bond' && v !== 'Charging'); m.movedNow = true; m.acted = true; if (info.id === 'sleeptalk' && m.status === 'slp') m.talkK = (m.talkWas || 0) + 1; /* a sleeping turn spent on Sleep Talk is noted: see restLeft */ if (!a.includes('[still]')) m.lastMove = info.name; // Destiny Bond stands until its next move; a charged move goes off
			if (info.id === 'wish') { const side = S.sides[m.side]; side.wish = { at: S.turn, by: m.name, was: side.wish || null }; } // no line says a wish was made: the move's own line does
			const tf = m.tf; // transformed, its moves are the copied ones, counted apart from its own
			if (info.id === 'hiddenpower') { const typed = ((tf ? tf.moves : m.moves) || []).map(moveInfo).find((x) => x.id.startsWith('hiddenpower')); if (typed) info = { ...typed, name: 'Hidden Power' }; }
			const target = a[4] && a[4].includes(': ') ? find(a[4]) : null;
			if (!from || from === 'lockedmove') { const n = from ? 0 : target && target.side !== m.side && (abilityOf(target) || soleAbility(target)) === 'Pressure' ? 2 : 1; // PP used: Pressure takes two (Gen 3 does not announce it: it is known when every set of that species has it)
				if (tf) tf.used[info.id] = (tf.used[info.id] || 0) + n; else m.seen[info.id] = (m.seen[info.id] || 0) + n;
				const pp = tf ? tf.pp : m.pp, key = Object.keys(pp).find((k) => plain(k) === plain(info.id)); // where its PP is known, it falls now; the visitor's next request says it again for the one that is in
				if (key !== undefined && n) pp[key] = Math.max(0, pp[key] - n); }
			group++; lastHit = null;
			const text = `${N(m)} used ${info.name}!`;
			lastMove = row('move', m, text, { bold: info.name, move: info.name, tags: [] }); lastMove.user = m;
			return out('move', m, text, { move: info, target: target && target !== m ? target : null, miss: a.includes('[miss]'), still: a.includes('[still]') });
		}
		case 'cant': {
			const m = find(a[2]); if (!m) return null; const why = clean(a[3]), n = N(m); if (why === 'slp') { m.sleepN = (m.sleepN || 0) + 1; m.talkWas = m.talkK || 0; m.talkK = 0; } m.vols = m.vols.filter((v) => v !== 'Must recharge' && v !== 'Charging'); m.acted = true; if (why === 'Truant') m.movedNow = false;
			const text = { par: `${n} is paralyzed! It can't move!`, slp: `${n} is fast asleep.`, frz: `${n} is frozen solid!`, flinch: `${n} flinched and couldn't move!`, recharge: `${n} must recharge!`, Attract: `${n} is immobilized by love!`, Truant: `${n} is loafing around!`, Taunt: `${n} can't use ${a[4] || 'that move'} after the taunt!`, Disable: `${n}'s ${a[4] || 'move'} is disabled!`, nopp: `${n} has no PP left for ${a[4] || 'that move'}!`, 'Focus Punch': `${n} lost its focus and couldn't move!` }[why] || `${n} can't move!`;
			group++; lastMove = null; row('cant', m, text);
			return out('cant', m, text);
		}
		case 'faint': {
			const m = find(a[2]); if (!m) return null; m.fainted = true; m.hp = 0; m.cur = 0; m.status = ''; m.boosts = {}; m.vols = []; m.vd = {}; own(m); m.heldBy = null; m.heldMove = ''; letGo(m);
			const text = `${N(m)} fainted!`; row('faint', m, text);
			turnNote().faints.push({ name: N(m), by: lastHit && lastHit.mon === m ? lastHit.by : '' });
			return out('faint', m, text);
		}
		case '-damage': case '-heal': case '-sethp': { if (/move: Wish/.test(a.join('|'))) { const who = find(a[2]); if (who) S.sides[who.side].wish = null; }
			const m = find(a[2]); if (!m) return null; const before = m.hp, delta = setHp(m, a[3]); learn(from.startsWith('item') ? m : of || m, from);
			if (c === '-damage' && from === 'psn' && m.status === 'tox') m.toxN = Math.min(15, (m.toxN || 0) + 1);
			const n = N(m), f = clean(from), heal = c === '-heal' || (c === '-sethp' && delta > 0), direct = !from && c === '-damage';
			let text = null;
			if (c === '-sethp') text = /Pain Split/i.test(from) ? 'The battlers shared their pain!' : null;
			else if (!heal) {
				if (from === 'psn' || from === 'tox') text = `${n} was hurt by poison!`;
				else if (from === 'brn') text = `${n} was hurt by its burn!`;
				else if (/^sandstorm$/i.test(f)) text = `${n} is buffeted by the sandstorm!`;
				else if (/^hail$/i.test(f)) text = `${n} is buffeted by the hail!`;
				else if (/^spikes$/i.test(f)) text = `${n} was hurt by the spikes!`;
				else if (/recoil/i.test(f)) text = `${n} was damaged by the recoil!`;
				else if (/leech seed/i.test(f)) text = `${n}'s health is sapped by Leech Seed!`;
				else if (/confusion/i.test(f)) text = 'It hurt itself in its confusion!';
				else if (/curse/i.test(f)) text = `${n} is afflicted by the curse!`;
				else if (/nightmare/i.test(f)) text = `${n} is locked in a nightmare!`;
				else if (a.includes('[partiallytrapped]')) text = `${n} is hurt by ${f}!`;
				else if (from) text = `${n} was hurt by ${f}!`;
				else text = `${n} lost ${percentOf(m.exact && m.max ? Math.round(-delta * m.max) / m.max : Math.round(-delta * 100) / 100, m.exact ? 1 : 0)} of its health!`;
			} else {
				if (/leftovers/i.test(f)) text = `${n} restored a little HP using its Leftovers!`;
				else if (/wish/i.test(f)) text = `${tag('wisher') || 'The'} wish came true!`.replace(/^The wish/, 'A wish');
				else if (/drain|absorb|leech seed/i.test(f) || a.includes('[silent]')) text = null;
				else if (/berry/i.test(f)) text = `${n} restored HP using its ${f}!`;
				else text = `${n} had its HP restored.`;
			}
			const num = delta ? hpNum(m, delta) : null, crit = direct && !!critFor && (critFor === true || critFor === m); if (direct) critFor = null;
			if (crit && num) num.crit = true; /* this figure is a critical hit's: the history marks it, and the number that rises says so */
			if (direct && lastMove && !lastMove.num) { lastMove.num = num; lastMove.hit = true; }
			else if (direct && lastMove) row('damage', m, text, { sub: true, num, hit: true, move: lastMove.move, tags: [] });
			else if (text || num) row(heal ? 'heal' : 'damage', m, text || `${n}'s HP changed.`, { sub: true, num });
			if (direct && lastMove) { lastHit = { mon: m, by: lastMove.move }; const t = turnNote(), d = -delta * 100; if (!t.big || d > t.big.d) t.big = { d, name: N(m, false), move: lastMove.move }; }
			else if (!heal) lastHit = { mon: m, by: from === 'psn' || from === 'tox' ? 'poison' : from === 'brn' ? 'its burn' : f.toLowerCase() };
			return out(heal ? 'heal' : 'damage', m, direct ? null : text, { delta, before, direct, from: f, num, crit });
		}
		case '-status': {
			const m = find(a[2]); if (!m) return null; m.status = a[3]; m.toxN = 0; m.sleepN = 0; m.rest = a[3] === 'slp' && /move: Rest/.test(from); m.talkK = 0; m.talkWas = 0; m.sleepBack = 0; learn(of || m, from); const n = N(m);
			const text = { brn: `${n} was burned!`, par: `${n} is paralyzed! It may be unable to move!`, psn: `${n} was poisoned!`, tox: `${n} was badly poisoned!`, slp: from === 'move: Rest' ? `${n} went to sleep!` : `${n} fell asleep!`, frz: `${n} was frozen solid!` }[a[3]] || `${n} was afflicted!`;
			row('status', m, text, { sub: true });
			return out('status', m, text, { status: a[3] });
		}
		case '-curestatus': {
			const m = find(a[2]); if (!m) return null; m.status = ''; m.toxN = 0; m.sleepN = 0; m.rest = false; learn(m, from);
			const text = a[3] === 'slp' ? `${N(m)} woke up!` : a[3] === 'frz' ? `${N(m)} thawed out!` : `${N(m)}'s status cleared!`;
			if (!a.includes('[silent]')) row('status', m, text, { sub: true });
			return out('cure', m, a.includes('[silent]') ? null : text);
		}
		case '-cureteam': { const m = find(a[2]); if (!m) return null; for (const x of S.sides[m.side].mons) { x.status = ''; x.toxN = 0; x.sleepN = 0; x.rest = false; } const text = `${team(m.side, true)} was cured!`; row('status', m, text, { sub: true }); return out('cure', m, text); }
		case '-boost': case '-unboost': {
			const m = find(a[2]); if (!m) return null; const n = Number(a[4]) * (c === '-boost' ? 1 : -1);
			if (n) { m.boosts[a[3]] = Math.max(-6, Math.min(6, (m.boosts[a[3]] || 0) + n)); if (!m.boosts[a[3]]) delete m.boosts[a[3]]; }
			const text = n ? `${N(m)}'s ${STAT[a[3]] || a[3]} ${n > 0 ? 'rose' : 'fell'}${Math.abs(n) > 1 ? ' sharply' : ''}!` : `${N(m)}'s ${STAT[a[3]] || a[3]} won't go any ${c === '-boost' ? 'higher' : 'lower'}!`;
			row('boost', m, text, { sub: true });
			return out('boost', m, text, { stat: a[3], n });
		}
		case '-setboost': { const m = find(a[2]); if (!m) return null; m.boosts[a[3]] = Number(a[4]); const text = /Belly Drum/.test(from) ? `${N(m)} cut its own HP and maximized its Attack!` : `${N(m)}'s ${STAT[a[3]] || a[3]} was set!`; row('boost', m, text, { sub: true }); return out('boost', m, text, { stat: a[3], n: 1 }); }
		case '-clearboost': case '-clearnegativeboost': case '-restoreboost': { const m = find(a[2]); if (!m) return null; if (c === '-clearboost') m.boosts = {}; else for (const k in m.boosts) if (m.boosts[k] < 0) delete m.boosts[k]; const text = `${N(m)}'s stat changes were removed!`; row('boost', m, text, { sub: true }); return out('boost', m, text, { n: 0 }); }
		case '-clearallboost': { for (const s of Object.values(S.sides)) for (const m of s.mons) m.boosts = {}; row('note', null, 'All stat changes were eliminated!', { sub: true }); return out('text', null, 'All stat changes were eliminated!'); }
		case '-copyboost': { const m = find(a[2]), t = find(a[3]); if (!m || !t) return null; m.boosts = { ...t.boosts }; const text = `${N(m)} copied ${N(t, false)}'s stat changes!`; row('boost', m, text, { sub: true }); return out('boost', m, text, { n: 1 }); }
		case '-weather': {
			const w = a[2] === 'none' ? null : a[2], upkeep = a.includes('[upkeep]'), old = S.weather; S.weather = w; learn(of, from);
			// How long it lasts, as Showdown's own client counts it in Gen 3: a move's weather lasts five turns and the count
			// goes down at each end-of-turn line; an ability's (Drizzle, Drought, Sand Stream) does not end by itself.
			if (!w) { S.weatherLeft = null; S.weatherStays = false; }
			else if (upkeep) { if (S.weatherLeft > 1) S.weatherLeft--; }
			else { S.weatherStays = /^ability: /.test(from); S.weatherLeft = S.weatherStays ? null : 5; }
			const words = WEATHER[w || old] || [`${w}!`, null, 'The weather cleared.'];
			const text = w ? (upkeep ? words[1] : words[0]) : words[2];
			if (!upkeep) row('weather', null, text, { sub: true });
			return out('weather', null, text, { weather: w, upkeep, old, left: S.weatherLeft, stays: S.weatherStays });
		}
		case '-sidestart': case '-sideend': {
			const side = S.sides[a[2].slice(0, 2)], cond = clean(a[3]), on = c === '-sidestart';
			if (on) side.conds[cond] = (side.conds[cond] || 0) + 1; else delete side.conds[cond];
			if (on && SCREENS.includes(cond)) side.left[cond] = 5; else if (!on) delete side.left[cond];
			const t = team(side.id);
			const text = on ? ({ Spikes: `Spikes were scattered all around ${t}!`, Reflect: `Reflect raised ${t}'s Defense!`, 'Light Screen': `Light Screen raised ${t}'s Sp. Def!`, Safeguard: `${cap(t)} became cloaked in a mystical veil!`, Mist: `${cap(t)} became shrouded in mist!` }[cond] || `${cond} started on ${t}!`)
				: ({ Spikes: `The spikes disappeared from around ${t}!` }[cond] || `${cap(t)}'s ${cond} wore off!`);
			row('side', side.active, text, { sub: true });
			return out('side', null, text, { side: side.id, cond, on, broken: !on && (/Brick Break/.test(from) || !!(lastMove && lastMove.move === 'Brick Break')) }); // the line does not say why it ended: the move just used does
		}
		case '-start': case '-end': {
			const m = find(a[2]); if (!m) return null; let what = clean(a[3]); const n = N(m), on = c === '-start'; learn(m, a[3].startsWith('ability') ? a[3] : '');
			if (/^perish\d$/.test(what)) { const text = `${n}'s perish count fell to ${what.slice(6)}.`; if (!a.includes('[silent]')) row('vol', m, text, { sub: true }); if (!m.vols.includes('Perish Song')) m.vols.push('Perish Song'); m.vd['Perish Song'] = { n: Number(what.slice(6)) }; return out('vol', m, a.includes('[silent]') ? null : text, { what: 'Perish Song', on: true }); }
			if (/^stockpile\d$/.test(what)) what = 'Stockpile';
			if (what === 'typechange') { // Color Change, Conversion, Conversion 2, Camouflage: its type from now until it leaves
				learn(m, from);
				m.types = String(a[4] || '').split('/').filter(Boolean); const type = m.types.join('/'), by = clean(from);
				const text = by ? `${n}'s ${by} made it the ${type} type!` : `${n}'s type changed to ${type}!`; row('vol', m, text, { sub: true }); return out('vol', m, text, { what, on, types: m.types.slice() }); }
			if (on) { if (!m.vols.includes(what) && !['Future Sight', 'Doom Desire', 'Mimic', 'Bide'].includes(what)) { m.vols.push(what); m.vd[what] = { at: S.turn, tries: 0, acted: !!m.acted, move: what === 'Encore' ? m.lastMove || '' : '' }; } } else { delete m.vd[what]; m.vols = m.vols.filter((x) => x !== what); if (BINDS.includes(what) && !heldBy(m)) m.heldBy = null; }
			const text = on
				? ({ Substitute: `${n} put in a substitute!`, confusion: a.includes('[fatigue]') ? `${n} became confused due to fatigue!` : `${n} became confused!`, 'Leech Seed': `${n} was seeded!`, Encore: `${n} must do an encore!`, Taunt: `${n} fell for the taunt!`, Disable: `${n}'s ${a[4] || 'move'} was disabled!`, Attract: `${n} fell in love!`, Curse: `${of ? N(of) : 'Its foe'} cut its own HP and put a curse on ${N(m, false)}!`, Nightmare: `${n} began having a nightmare!`, 'Focus Energy': `${n} is getting pumped!`, Ingrain: `${n} planted its roots!`, Yawn: `${n} grew drowsy!`, Torment: `${n} was subjected to torment!`, 'Future Sight': `${n} foresaw an attack!`, 'Doom Desire': `${n} chose Doom Desire as its destiny!`, Uproar: `${n} caused an uproar!`, Stockpile: `${n} stockpiled!`, Mimic: `${n} learned ${a[4] || 'a move'}!`, 'Flash Fire': `The power of ${N(m, false)}'s Fire-type moves rose!`, Bide: `${n} is storing energy!`, Foresight: `${n} was identified!`, 'Mud Sport': "Electricity's power was weakened!", 'Water Sport': "Fire's power was weakened!" }[what] || `${n}: ${what}!`)
				: ({ Substitute: `${n}'s substitute faded!`, confusion: `${n} snapped out of its confusion!`, Encore: `${n}'s encore ended!`, Taunt: `${n} shook off the taunt!`, Disable: `${n}'s move is no longer disabled!`, Attract: `${n} got over its infatuation!`, 'Future Sight': `${n} took the Future Sight attack!`, 'Doom Desire': `${n} took the Doom Desire attack!`, Uproar: `${n} calmed down.`, 'Leech Seed': `${n} was freed from Leech Seed!`, Bide: `${n} unleashed its energy!` }[what] || `${n}'s ${what} ended!`);
			if (!a.includes('[silent]')) row('vol', m, text, { sub: true });
			return out('vol', m, a.includes('[silent]') ? null : text, { what, on });
		}
		case '-singleturn': case '-singlemove': {
			const m = find(a[2]); if (!m) return null; const what = clean(a[3]), n = N(m);
			const text = { Protect: `${n} protected itself!`, Detect: `${n} protected itself!`, Endure: `${n} braced itself!`, 'Focus Punch': `${n} is tightening its focus!`, 'Magic Coat': `${n} shrouded itself with Magic Coat!`, Snatch: `${n} waits for a target to make a move!`, 'Destiny Bond': `${n} is trying to take its foe down with it!`, Grudge: `${n} wants its foe to bear a grudge!`, Rage: `${n}'s rage is building!`, 'Follow Me': `${n} became the center of attention!`, 'Helping Hand': `${n} is ready to help!` }[what] || `${n}: ${what}!`;
			if (what === 'Destiny Bond' && !m.vols.includes(what)) m.vols.push(what);
			row('vol', m, text, { sub: true });
			return out('vol', m, text, { what, on: true, brief: true });
		}
		case '-activate': {
			const m = a[2] ? find(a[2]) : null, what = clean(a[3]), n = m ? N(m) : ''; learn(m, a[3] || '');
			let text = null;
			if (what === 'Protect' || what === 'Detect') text = `${n} protected itself!`;
			else if (what === 'confusion') { text = `${n} is confused!`; if (m && m.vd.confusion) m.vd.confusion.tries++; }
			else if (what === 'Substitute') text = a.includes('[damage]') ? `The substitute took damage for ${N(m, false)}!` : null;
			else if (what === 'trapped') { text = `${n} can no longer escape!`; if (m) { if (!m.vols.includes('trapped')) m.vols.push('trapped'); m.heldBy = of || foeOf(m); m.heldMove = lastMove && ['Mean Look', 'Block', 'Spider Web'].includes(lastMove.move) ? lastMove.move : ''; } }
			else if (BINDS.includes(what)) { if (m) { if (!m.vols.includes(what)) { m.vols.push(what); m.vd[what] = { at: S.turn }; } m.heldBy = of || foeOf(m); } text = { Wrap: `${n} was wrapped by ${of ? N(of, false) : 'its foe'}!`, Bind: `${n} was squeezed by ${of ? N(of, false) : 'its foe'}!`, Clamp: `${of ? N(of) : 'Its foe'} clamped ${N(m, false)}!`, 'Fire Spin': `${n} was trapped in the vortex!`, Whirlpool: `${n} was trapped in the vortex!`, 'Sand Tomb': `${n} was trapped by Sand Tomb!` }[what]; }
			else if (what === 'Destiny Bond') text = `${n} took its attacker down with it!`;
			else if (what === 'Grudge') text = `${n}'s ${a[4] || 'move'} lost all its PP due to the grudge!`;
			else if (what === 'Spite') text = `It reduced the PP of ${N(m, false)}'s ${a[4] || 'move'} by ${a[5] || '?'}!`;
			else if (what === 'Endure') text = `${n} endured the hit!`;
			else if (what === 'Focus Band') text = `${n} hung on using its Focus Band!`;
			else if (what === 'Attract') text = `${n} is in love with ${of ? N(of, false) : 'its foe'}!`;
			else if (what === 'Mist') text = `${n} is protected by the mist!`;
			else if (what === 'Safeguard') text = `${n} is protected by Safeguard!`;
			else if (what === 'Leppa Berry' || what === 'Mystery Berry') text = `${n} restored PP to its ${a[4] || 'move'} using its ${what}!`;
			else if (what === 'Lock-On' || what === 'Mind Reader') text = `${n} took aim at ${of ? N(of, false) : 'its foe'}!`;
			else if (what === 'Beat Up') text = `${a[4] || tag('of') || 'A teammate'}'s attack!`;
			else if (what === 'Bide') text = `${n} is storing energy!`;
			else if (what === 'Sturdy' || what === 'Damp' || what === 'Soundproof' || what === 'Sticky Hold' || what === 'Suction Cups' || what === 'Synchronize' || what === 'Shed Skin' || what === 'Forecast' || what === 'Pressure') text = `[${n}'s ${what}]`;
			else if (m && what) text = `[${n}: ${what}]`;
			if (text) row('note', m, text, { sub: true });
			return text ? out('note', m, text, { tag: what === 'Protect' || what === 'Detect' ? 'protect' : what === 'Substitute' ? 'sub' : '' }) : null;
		}
		case '-fieldactivate': { const what = clean(a[2]); const text = what === 'Perish Song' ? 'All Pokémon that heard the song will faint in three turns!' : `${what}!`; row('note', null, text, { sub: true }); return out('text', null, text); }
		case '-ability': { const m = find(a[2]); if (!m) return null;
			if (/Trace/.test(from)) { if (!m.tf && !m.ability) m.ability = 'Trace'; m.abilityNow = a[3]; if (of) { if (of.tf || of.abilityNow) of.abilityNow = a[3]; else of.ability = a[3]; } } // traced: its ability for now, and the other's own, shown
			else if (m.tf || m.abilityNow || /Role Play|Skill Swap/.test(from)) m.abilityNow = a[3]; else m.ability = a[3];
			const text = /Trace/.test(from) ? `${N(m)} traced ${of ? N(of, false) + "'s " : ''}${a[3]}!` : `[${N(m)}'s ${a[3]}]`; row('note', m, text, { sub: true }); return out('note', m, text, { tag: 'ability' }); }
		case '-endability': return null;
		case '-item': { const m = find(a[2]); if (!m) return null; m.item = a[3]; m.lostItem = ''; m.lostHow = ''; const text = /Thief|Covet|Trick/.test(from) ? `${N(m)} obtained ${a[3]}!` : `${N(m)} has ${a[3]}!`; row('note', m, text, { sub: true }); return out('note', m, text, {}); }
		case '-enditem': { const m = find(a[2]); if (!m) return null; m.item = ''; m.lostItem = a[3]; m.lostHow = a.includes('[eat]') ? 'eaten' : /Knock Off/.test(from) ? 'knocked off' : /Thief|Covet|Trick/.test(from) ? 'taken' : 'used up'; const text = a.includes('[eat]') ? `${N(m)} ate its ${a[3]}!` : /Knock Off/.test(from) ? `${N(m)} lost its ${a[3]}!` : `${N(m)} used its ${a[3]}!`; if (!a.includes('[silent]')) row('note', m, text, { sub: true }); return a.includes('[silent]') ? null : out('note', m, text, {}); }
		case '-crit': { critFor = (a[2] && find(a[2])) || true; if (lastMove) lastMove.tags.push('critical hit'); row('note', lastMove && lastMove.user, 'A critical hit!', { sub: true }); return out('note', a[2] ? find(a[2]) : null, 'A critical hit!', { tag: 'crit' }); }
		case '-supereffective': { if (lastMove) lastMove.tags.push('super effective'); row('note', lastMove && lastMove.user, "It's super effective!", { sub: true }); return out('note', a[2] ? find(a[2]) : null, "It's super effective!", { tag: 'se' }); }
		case '-resisted': { if (lastMove) lastMove.tags.push('resisted'); row('note', lastMove && lastMove.user, "It's not very effective\u2026", { sub: true }); return out('note', a[2] ? find(a[2]) : null, "It's not very effective\u2026", { tag: 'nve' }); }
		case '-immune': { const m = find(a[2]); learn(m, from); const text = m ? `It doesn't affect ${N(m, false)}\u2026` : "It had no effect\u2026"; row('note', lastMove && lastMove.user, text, { sub: true }); return out('note', m, text, { tag: 'immune' }); }
		case '-miss': { const t = a[3] ? find(a[3]) : null, text = t ? `${N(t)} avoided the attack!` : `${a[2] ? N(find(a[2])) : 'It'}'s attack missed!`; row('note', lastMove && lastMove.user, text, { sub: true }); return out('note', t, text, { tag: 'miss' }); }
		case '-fail': { if (lastMove && lastMove.move === 'Wish' && lastMove.user) { const side = S.sides[lastMove.user.side]; if (side.wish && side.wish.at === S.turn && side.wish.by === lastMove.user.name) side.wish = side.wish.was; } const text = 'But it failed!'; row('note', lastMove && lastMove.user, text, { sub: true }); return out('note', a[2] ? find(a[2]) : null, text, { tag: 'fail' }); }
		case '-notarget': { row('note', null, 'But there was no target\u2026', { sub: true }); return out('note', null, 'But there was no target\u2026', { tag: 'fail' }); }
		case '-nothing': { row('note', null, 'But nothing happened!', { sub: true }); return out('note', null, 'But nothing happened!', { tag: 'fail' }); }
		case '-ohko': { row('note', null, "It's a one-hit KO!", { sub: true }); return out('note', null, "It's a one-hit KO!", { tag: 'crit' }); }
		case '-hitcount': { const text = `Hit ${a[3]} time${a[3] === '1' ? '' : 's'}!`; row('note', lastMove && lastMove.user, text, { sub: true }); return out('note', null, text, {}); }
		case '-prepare': {
			const m = find(a[2]); if (!m) return null; const n = N(m);
			const text = { 'Solar Beam': `${n} absorbed light!`, 'Sky Attack': `${n} became cloaked in a harsh light!`, 'Razor Wind': `${n} whipped up a whirlwind!`, 'Skull Bash': `${n} tucked in its head!`, Fly: `${n} flew up high!`, Dig: `${n} burrowed its way under the ground!`, Dive: `${n} hid underwater!`, Bounce: `${n} sprang up!` }[a[3]] || `${n} is preparing ${a[3]}!`;
			if (lastMove) { lastMove.text = text; lastMove.bold = null; }
			if (!m.vols.includes('Charging')) m.vols.push('Charging'); m.vd.Charging = { at: S.turn, move: moveInfo(a[3]).name };
			return out('note', m, text, { tag: 'prepare', replace: true });
		}
		case '-anim': { // a two-turn move going off at once (Solar Beam in the sun): the move itself, now
			const m = find(a[2]); if (!m) return null; const info = moveInfo(a[3]), target = a[4] && a[4].includes(': ') ? find(a[4]) : null, text = `${N(m)} used ${info.name}!`;
			if (lastMove && lastMove.user === m) { lastMove.text = text; lastMove.bold = info.name; } m.vols = m.vols.filter((v) => v !== 'Charging');
			return out('move', m, text, { move: info, target: target && target !== m ? target : null, miss: false, still: false });
		}
		case '-mustrecharge': { const m = find(a[2]); if (m && !m.vols.includes('Must recharge')) { m.vols.push('Must recharge'); m.vd['Must recharge'] = { at: S.turn }; } return null; }
		case '-center': case '-hint': return null;
		case '-message': case 'message': { const text = a.slice(2).join('|'); if (!text) return null; row('note', null, text, { sub: true }); return out('text', null, text); }
		// THE TURN LIMIT. From turn 500 the simulator warns that the battle will be a tie at turn 1000 (at 500, 600, 700,
		// 800 and 900, then every ten turns, then every turn from 990), in a `bigerror` line after the turn's own. It is
		// said in a sentence and kept in History each time; any other such line is the simulator's talk and is left out.
		case 'bigerror': { const t = /auto-tie if the battle doesn't end in (\d+) turns? \(on turn (\d+)\)/.exec(a.slice(2).join('|')); if (!t) return null; const left = Number(t[1]), text = left === 0 ? 'This battle ends in a tie at the end of this turn.' : `This battle will end in a tie at turn ${t[2]}: ${left} ${left === 1 ? 'turn' : 'turns'} left.`; /* the last warning says 0 turns: the turn it comes in is the last */ S.tieAt = Number(t[2]); S.tieLeft = left; S.tieSay = text; S.tieTurn = upkept ? S.turn + 1 : S.turn; row('note', null, text, { sub: true, turn: S.tieTurn }); /* said between two turns (the simulator's order: upkeep, the warning, then the turn's line), of the turn about to begin: History keeps it under that turn, and the screen says it again at that turn's choice */ return out('text', null, text, { limit: true }); }
		case 'win': { S.over = { winner: a[2] }; row('end', null, `${a[2]} won the battle!`); return out('win', null, `${a[2]} won the battle!`, { winner: a[2] }); }
		case 'tie': { S.over = { winner: null }; row('end', null, 'The battle ended in a tie.'); return out('win', null, 'The battle ended in a tie.', { winner: null }); }
		case '': case 't:': case 'gametype': case 'gen': case 'tier': case 'rule': case 'rated': case 'clearpoke': case 'poke': case 'teampreview': case 'seed': case 'inactive': case 'inactiveoff': case 'request': case 'debug': case 'init': case 'title': case 'j': case 'J': case 'l': case 'L': case 'n': case 'N': case 'c': case 'c:': case 'raw': case 'html': case 'uhtml': case 'uhtmlchange': case 'split': case 'error': case 'done': case 'sentchoice': case 'choice':
			return null;
		default:
			S.unknown.push(line); return null;
		}
	}

	// What the visitor's own copy of it shows of the other side's Pokemon: its four moves (so its Hidden Power's type,
	// and whether it has an attack that needs Attack). Shown to him by his own request; not a guess.
	function known(t, moves) {
		if (!t || mine(t)) return;
		for (const id of moves) { const v = moveInfo(id), typed = v.id.startsWith('hiddenpower') && v.id.length > 11, key = typed ? 'hiddenpower' : v.id; if (typed) t.hpType = v.type; if (!(key in t.seen)) t.seen[key] = 0; }
		t.movesKnown = true;
	}
	// A request says which side the visitor is, and everything about their own six.
	function request(req) {
		if (!req || !req.side) return;
		S.me = req.side.id; if (req.side.name) S.names[S.me] = req.side.name;
		const side = S.sides[S.me];
		req.side.pokemon.forEach((p, slot) => {
			const name = p.ident.slice(p.ident.indexOf(': ') + 2), m = mon(S.me, name, p.details);
			const [h] = p.condition.split(' ');
			if (h.includes('/')) { const [x, y] = h.split('/').map(Number); m.cur = x; m.max = y; m.hp = y ? x / y : 0; m.exact = true; m.status = p.condition.split(' ')[1] || ''; } else { m.cur = 0; m.hp = 0; m.fainted = true; m.status = ''; if (!m.exact) { m.exact = true; m.max = 0; } }
			m.slot = slot; m.stats = p.stats; m.item = p.item ? itemName(p.item) : ''; m.ability = abilityName(p.baseAbility || p.ability); // the stats are its own even while it is a copy (the simulator gives them so)
			const tf = p.active ? m.tf : null, pp = tf ? tf.pp : m.pp; // (a Gen 3 request names its own ability only, never the one it has for now: that comes from the lines)
			if (tf) { tf.moves = p.moves.slice(); known(tf.target, p.moves); } // a copy: these four are its target's, with 5 PP each
			else m.moves = p.moves;
			// PP: full, less what the lines have shown it use (a battle brought back has only the lines for the ones on the bench); the request says it exactly for the one that is in
			for (const id of p.moves) if (!(id in pp)) pp[id] = tf ? 5 : Math.max(0, moveInfo(id).pp - Object.entries(m.seen).reduce((n, [k, used]) => n + (plain(k) === plain(id) ? used : 0), 0));
			if (p.active && req.active && req.active[0]) for (const mv of req.active[0].moves) if (mv.maxpp) { const id = moveInfo(mv.move || mv.id).id, key = p.moves.find((x) => moveInfo(x).id === id); if (key) pp[key] = mv.pp; }
		});
		side.size = req.side.pokemon.length;
		// The other side's copy of one of his own: its moves are that Pokemon's, known from this request even when the
		// battle was brought back and the lines came first. Each has 5 PP, less what the lines have shown the copy use.
		for (const sd of Object.values(S.sides)) { const c = sd.active, tf = c && c.tf; if (!tf || tf.moves || !mine(tf.target) || !tf.target.moves) continue;
			tf.moves = tf.target.moves.slice(); for (const id of tf.moves) tf.pp[id] = Math.max(0, 5 - Object.entries(tf.used).reduce((n, [k, used]) => n + (plain(k) === plain(id) ? used : 0), 0)); }
	}

	// One short line for a turn, for the turning points.
	function story(turn) {
		const t = S.turns[turn] || { faints: [], big: null };
		if (t.faints.length) return t.faints.map((f) => `${f.name} falls${f.by ? ' to ' + f.by : ''}`).join('; ');
		if (t.big) return `${t.big.move} takes ${Math.round(t.big.d)}% off ${t.big.name}`;
		const rows = rowsOf(S.history, turn).filter((x) => x.text && x.kind !== 'refused');
		const r = rows.find((x) => x.kind === 'status' || x.kind === 'boost' || x.kind === 'weather') || rows.find((x) => x.kind === 'move') || rows.filter((x) => x.kind === 'switch').pop() || rows[0];
		return r ? r.text.replace(/[!.\u2026]+$/, '') : '';
	}

	// A line of the screen's own for the record: a choice refused for something he could not know. It is in no line of
	// the simulator's, so a battle brought back does not have it; and it is never a turning point's line.
	function said(text, side) { S.history.push({ turn: S.turn, side: side || '', kind: 'refused', text, group }); }

	// A sentence the screen itself says of this battle (not a line of the simulator's): History keeps it, under the turn it is said in.
	function told(text) { row('note', null, String(text), { sub: true }); }
	return { state: S, apply, request, story, said, told };
}
