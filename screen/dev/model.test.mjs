// model.test.mjs : every fixture through the model, with no page.  node --test screen/dev/
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { boardFigures, boardChart, boardHtml, playerOf, when, against } from '../board.js';
import { runsOn, megabytes, trained, count, setsDate, facts, factsLine, needsFetch, playing, offerHtml, modelsHtml, titleOf, titlesOf, creditsAddress, homeLink, askHtml, nameGames, nameRefused, sizeWord, shortOf, notLoaded, playWord, progressOf, stripKey, isNews, newsMark } from '../first.js';
import { createBattle, called, percentOf, hpLeft, moveInfo, speciesInfo, workedOut, statNow, standing, before, faster, soleAbility, typesOf, typesChanged, abilityOf, STATS, nextToxic, turnsAsleep, heldBy, BINDS, conditionsOf, bindTurn, wishLeft, restLeft, abilityHold, weatherIdle, weatherMayIdle, weatherNow, sleepLasts, LASTS } from '../model.js';
import { MOVES, SPECIES, HPIVS } from '../data.js';
import { chart, versus, timesText } from '../model.js';
import { rowsOf } from '../model.js';
import { rollScene, isScene, drawTerrain, PLACE_NAMES, HOUR_NAMES } from '../terrain.js';
import { footing, AIR } from '../ground.js';
import { FEET } from '../feet.js';

const here = new URL('.', import.meta.url);
const index = JSON.parse(fs.readFileSync(new URL('../../engine/fixtures/index.json', here)));
const files = [...index.fixtures.map((f) => new URL('../../engine/fixtures/' + f.file, here)), ...['sim-win', 'sim-weather', 'sim-mirror', 'sim-substitute', 'sim-kit', 'sim-versus', 'sim-skies', 'sim-spikes', 'sim-toxic', 'sim-spikesfar', 'sim-seed', 'sim-trap', 'sim-screens', 'sim-sleep', 'sim-place', 'sim-types', 'sim-ditto', 'sim-castform'].map((id) => new URL(`fixtures/${id}.json`, here))];

test('a battle stands in one place at one hour, rolled from its own id', () => {
	const ids = Array.from({ length: 300 }, (_, i) => 'battle-gen3randombattle-' + (100 + i)), seen = new Map();
	for (const id of ids) { const a = rollScene(id), b = rollScene(id); assert.deepEqual(a, b, 'the same id, the same scene'); assert.ok(isScene(a)); seen.set(a.place + ' ' + a.hour, (seen.get(a.place + ' ' + a.hour) || 0) + 1); }
	assert.equal(seen.size, PLACE_NAMES.length * HOUR_NAMES.length, 'every place at every hour comes up among 300 neighbouring ids');
	assert.ok(Math.max(...seen.values()) <= 40, 'and none comes up far more than its share (20 of 300)');
	let same = 0; for (let i = 1; i < ids.length; i++) { const a = rollScene(ids[i - 1]), b = rollScene(ids[i]); if (a.place === b.place && a.hour === b.hour) same++; }
	assert.ok(same <= 45, 'neighbouring ids do not roll alike more than chance would have it: ' + same);
	assert.ok(isScene(rollScene('local-0a1b2c3d')) && isScene(rollScene('')) && !isScene({ place: 'moon', hour: 'day' }));
});

test('the moon and the sun keep out from behind words', () => {
	// the terrain is drawn into a plain array here: no page is needed
	const paper = () => { const c = { width: 0, height: 0, style: {}, getContext: () => ({ createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }), putImageData: (img) => { c.px = img.data; } }) }; return c; };
	const moonAt = (o) => { const c = paper(), r = drawTerrain(c, { net: [o.W * 0.7, o.H * 0.57], you: [o.W * 0.24, o.H * 0.9], un: 4, uy: 5, place: 'meadow', hour: 'night', weather: '', top: 36, ...o }); let sum = 0, n = 0, lo = 1e9, hi = -1;
		for (let y = 0; y < r.h * 0.45; y++) for (let x = 0; x < r.w; x++) { const k = (y * r.w + x) * 4; if (c.px[k] === 226 && c.px[k + 1] === 232 && c.px[k + 2] === 240) { sum += x; n++; lo = Math.min(lo, x); hi = Math.max(hi, x); } } return { x: n ? sum / n : null, lo: lo * r.p, hi: hi * r.p }; };
	const desk = { W: 1440, H: 860, p: 4, horizon: 404 }, open = moonAt({ ...desk, quiet: [] }), withPlate = moonAt({ ...desk, quiet: [[432, 138, 835, 327]] });
	assert.ok(open.x !== null, 'a moon is drawn at night'); assert.equal(withPlate.x, open.x, 'on the desktop the far plate is clear of it and nothing moves');
	const tall = moonAt({ W: 390, H: 420, p: 2, horizon: 200, quiet: [[0, 0, 170, 230]] });
	assert.ok(tall.lo > 170, 'behind a plate that covers the upper left it moves right, clear of the plate: its left edge at ' + tall.lo);
	assert.ok(tall.hi < 390, 'and stays in the picture');
});

test('every Pokemon the format deals has its feet measured, and who is in the air is a short list', () => {
	const format = JSON.parse(fs.readFileSync(new URL('./format-species.json', here))).sprites; assert.equal(format.length, 220);
	for (const name of format) { assert.ok(FEET[name], 'feet for ' + name); for (const back of [false, true]) { const f = footing(name, back); assert.ok(f.b >= f.t && f.r >= f.l && f.c >= f.l && f.c <= f.r && f.b <= 95, name + ' has a box'); } }
	for (const name of Object.keys(AIR)) { assert.ok(FEET[name], name + ' in the air list is a picture we have'); assert.ok(Number.isInteger(AIR[name]) && AIR[name] >= 4 && AIR[name] <= 12, name + ' is 4 to 12 up'); }
	// the rule with no exceptions: whatever levitates in this format is in the air, clearly (5 of its pixels or more), however it is drawn
	const levitates = Object.values(SPECIES).filter((sp) => (sp[4] || []).includes('Levitate')).map((sp) => sp[1]).filter((id) => format.includes(id));
	assert.deepEqual(levitates.sort(), ['chimecho', 'claydol', 'flygon', 'gengar', 'latias', 'latios', 'lunatone', 'misdreavus', 'solrock', 'unown', 'weezing'], 'the species of the 220 whose ability is Levitate');
	for (const id of levitates) assert.ok(AIR[id] >= 5, id + ' levitates, so it is in the air: ' + AIR[id]);
	assert.equal(footing('dusclops', false).air, 0, 'Dusclops has Pressure in this generation and stands');
	assert.equal(format.filter((n) => AIR[n]).length, 56, 'of the 220');
	assert.equal(footing('slaking', false).air, 0, 'Slaking lies on the ground'); assert.equal(footing('claydol', false).air, 8, 'Claydol floats');
	assert.equal(footing('skarmory', false).air, 0, 'a bird drawn perched stands'); assert.ok(footing('pidgeot', false).air > 0, 'one drawn in flight flies'); assert.equal(footing('dugtrio', false).air, 0);
	assert.deepEqual(footing('no-such-name', false), { l: 16, t: 16, r: 79, b: 79, c: 48, air: 0 }, 'a picture not in the table is placed as a full drawing');
});

test('a move is physical, special or status, and never two of them', () => {
	const cat = (name) => moveInfo(name).cat;
	for (const name of ['Substitute', 'Protect', 'Toxic', 'Rain Dance', 'Taunt', 'Swords Dance', 'Spikes', 'Thunder Wave']) assert.equal(cat(name), 'Z', name + ' is a status move');
	for (const name of ['Surf', 'Ice Beam', 'Razor Leaf', 'Thunderbolt', 'Crunch', 'Hidden Power Ice 70', 'hiddenpowerfire']) assert.equal(cat(name), 'S', name + ' is special');
	for (const name of ['Earthquake', 'Shadow Ball', 'Sludge Bomb', 'Return 102', 'Hidden Power Bug 70', 'hiddenpowerghost']) assert.equal(cat(name), 'P', name + ' is physical'); // Gen 3: the type decides
	for (const id of Object.keys(MOVES)) { const m = MOVES[id]; assert.ok(['P', 'S', 'Z'].includes(m[2]), id); if (m[2] === 'Z') assert.equal(m[3], 0, id + ': a status move has no power'); }
	assert.equal(moveInfo('Toxic').acc, 85); assert.equal(moveInfo('Substitute').acc, 0); assert.equal(moveInfo('Substitute').target, 's'); assert.equal(moveInfo('Hidden Power').name, 'Hidden Power');
});

// a battle of lines written by hand, for what no recording holds in one place
const script = (lines, me = 'p1') => { const b = createBattle(); b.state.me = me; const out = []; for (const l of ['|player|p1|Visitor|1|', '|player|p2|PokeZero|2|', '|teamsize|p1|6', '|teamsize|p2|6', '|gen|3', '|start', ...lines]) { const e = b.apply(l); if (e) out.push(e); } return { b, S: b.state, out }; };
const flat = (out) => out.flat().filter(Boolean);

test('a substitute: put up, hit, broken, passed on, and gone with its Pokemon', () => {
	const { b, S } = script(['|switch|p1a: Ninjask|Ninjask, L80, M|211/211', '|switch|p2a: Blissey|Blissey, L76, F|100/100', '|turn|1',
		'|move|p1a: Ninjask|Substitute|p1a: Ninjask', '|-start|p1a: Ninjask|Substitute', '|-damage|p1a: Ninjask|159/211']);
	const mine = () => S.sides.p1.active, has = (m) => m.vols.includes('Substitute');
	assert.ok(has(mine()), 'the substitute is up'); assert.equal(mine().cur, 159);
	const hit = flat([b.apply('|move|p2a: Blissey|Seismic Toss|p1a: Ninjask'), b.apply('|-activate|p1a: Ninjask|Substitute|[damage]')]);
	assert.ok(hit.some((e) => e.kind === 'note' && e.tag === 'sub' && /substitute took damage/.test(e.text)), 'the doll takes the hit, in words'); assert.equal(mine().cur, 159, 'and its Pokemon loses nothing');
	b.apply('|-boost|p1a: Ninjask|spe|1'); b.apply('|move|p1a: Ninjask|Baton Pass|p1a: Ninjask'); b.apply('|switch|p1a: Marowak|Marowak, L79, M|230/230|[from] Baton Pass');
	assert.equal(mine().name, 'Marowak'); assert.ok(has(mine()), 'Baton Pass hands the substitute on'); assert.equal(mine().boosts.spe, 1, 'and the stat changes');
	assert.ok(!has(S.sides.p1.mons.find((m) => m.name === 'Ninjask')), 'the one that left keeps nothing');
	b.apply('|move|p2a: Blissey|Seismic Toss|p1a: Marowak'); const end = flat([b.apply('|-end|p1a: Marowak|Substitute')]);
	assert.ok(!has(mine()), 'broken'); assert.ok(end.some((e) => e.kind === 'vol' && e.what === 'Substitute' && e.on === false));
	b.apply('|move|p1a: Marowak|Substitute|p1a: Marowak'); b.apply('|-start|p1a: Marowak|Substitute'); b.apply('|-damage|p1a: Marowak|173/230'); assert.ok(has(mine()));
	b.apply('|switch|p1a: Ninjask|Ninjask, L80, M|159/211'); assert.ok(!has(mine()) && !has(S.sides.p1.mons.find((m) => m.name === 'Marowak')), 'an ordinary switch leaves it behind');
});

test('what it holds: an item shown, eaten, knocked off, tricked away', () => {
	const { b, S } = script(['|switch|p1a: Snorlax|Snorlax, L71, F|345/345', '|switch|p2a: Hariyama|Hariyama, L81, F|100/100', '|turn|1']);
	const mine = S.sides.p1.active, theirs = S.sides.p2.active;
	assert.equal(theirs.item, '', 'the other side\'s item is not known until the battle shows it');
	b.apply('|-damage|p2a: Hariyama|80/100'); b.apply('|-heal|p2a: Hariyama|86/100|[from] item: Leftovers'); assert.equal(theirs.item, 'Leftovers', 'shown by its healing');
	b.apply('|-item|p1a: Snorlax|Leftovers'); b.apply('|-enditem|p1a: Snorlax|Leftovers|[from] move: Knock Off|[of] p2a: Hariyama');
	assert.equal(mine.item, ''); assert.equal(mine.lostItem, 'Leftovers'); assert.equal(mine.lostHow, 'knocked off');
	b.apply('|-item|p2a: Hariyama|Salac Berry'); b.apply('|-enditem|p2a: Hariyama|Salac Berry|[eat]'); assert.equal(theirs.item, ''); assert.equal(theirs.lostItem, 'Salac Berry'); assert.equal(theirs.lostHow, 'eaten');
	b.apply('|-item|p2a: Hariyama|Choice Band|[from] move: Trick'); assert.equal(theirs.item, 'Choice Band', 'tricked onto it'); assert.equal(theirs.lostItem, '', 'and what it lost before is no longer the news');
	b.apply('|-item|p1a: Snorlax|Leftovers|[from] move: Trick'); assert.equal(mine.item, 'Leftovers'); assert.equal(mine.lostItem, '');
	b.apply('|-enditem|p1a: Snorlax|Leftovers|[silent]|[from] move: Thief|[of] p2a: Hariyama'); assert.equal(mine.lostHow, 'taken');
});

test('stats: his own as they stand, the other side\'s worked out and no more certain than they are', () => {
	// the other side's Speed is the second of the two figures Showdown's own client gives in a random battle: EV 85, IV 31, no nature
	const base = (name) => SPECIES[name][2], foe = (species, level, seen = {}) => ({ species, look: species, level, seen, boosts: {}, status: '', ability: '' });
	for (const [name, level] of [['Blissey', 76], ['Zapdos', 76], ['Snorlax', 71], ['Ninjask', 80], ['Shuckle', 98]]) assert.equal(workedOut(foe(name, level)).spe.hi, Math.floor((2 * base(name)[5] + 52) * level / 100 + 5), name);
	assert.equal(workedOut(foe('Blissey', 76)).spe.hi, 128); assert.equal(workedOut(foe('Zapdos', 76)).spe.hi, 196);
	// a species whose sets can hold a Hidden Power that needs a Speed IV of 30: a pair one apart, until four moves are seen with no Hidden Power among them
	const slow = Object.keys(SPECIES).find((n) => (SPECIES[n][3] || []).some((t) => HPIVS[t] && HPIVS[t].spe !== undefined) && Math.floor((2 * SPECIES[n][2][5] + 51) * 80 / 100 + 5) < Math.floor((2 * SPECIES[n][2][5] + 52) * 80 / 100 + 5));
	assert.ok(slow, 'there is such a species'); const pair = workedOut(foe(slow, 80)).spe; assert.equal(pair.hi - pair.lo, 1, slow + ': one apart');
	const four = workedOut(foe(slow, 80, { surf: 1, icebeam: 1, toxic: 1, rest: 1 })).spe; assert.equal(four.lo, four.hi, slow + ': exact once four moves are seen and none is a Hidden Power');
	// a species with no Hidden Power in any set is exact from the start
	const plain = Object.keys(SPECIES).find((n) => SPECIES[n][3] && !SPECIES[n][3].length && SPECIES[n][4] && SPECIES[n][4].length); const ex = workedOut(foe(plain, 80)); for (const k of ['def', 'spa', 'spd', 'spe']) assert.equal(ex[k].lo, ex[k].hi, `${plain} ${k}`);
	// Attack is not claimed until a physical move is seen (a set with none is given no Attack at all)
	assert.equal(workedOut(foe('Blissey', 76)).atk, null); assert.equal(workedOut(foe('Blissey', 76, { icebeam: 1, softboiled: 1 })).atk, null); assert.equal(workedOut(foe('Blissey', 76, { seismictoss: 1, counter: 1 })).atk, null, 'a move that does a set amount of damage is no sign of Attack'); assert.ok(workedOut(foe('Blissey', 76, { bodyslam: 1 })).atk);
	// as they stand: a stage up or down (rounded down), paralysis a quarter, Swift Swim doubled in rain, and the simulator's rounding of the two together
	const mon = (boosts, status = '') => ({ boosts, status });
	assert.equal(statNow(200, mon({ spe: 1 }), 'spe'), 300); assert.equal(statNow(200, mon({ spe: -1 }), 'spe'), 133); assert.equal(statNow(200, mon({ spe: 6 }), 'spe'), 800); assert.equal(statNow(200, mon({ spe: -6 }), 'spe'), 50);
	assert.equal(statNow(196, mon({}, 'par'), 'spe'), 49); assert.equal(statNow(202, mon({}, 'par'), 'spe'), 50, 'a half rounds down'); assert.equal(statNow(203, mon({}, 'par'), 'spe'), 51);
	assert.equal(statNow(182, mon({}), 'spe', 'RainDance', 'Swift Swim'), 364); assert.equal(statNow(182, mon({}), 'spe', 'SunnyDay', 'Swift Swim'), 182); assert.equal(statNow(182, mon({}, 'par'), 'spe', 'RainDance', 'Swift Swim'), 91);
	assert.equal(statNow(249, mon({ atk: 1 }, 'par'), 'atk'), 373, 'paralysis touches Speed alone');
	// his own: the request's figures, exact; who is faster only when the two cannot overlap
	const own = { species: 'Snorlax', look: 'Snorlax', level: 71, seen: {}, boosts: { spe: -1 }, status: '', ability: 'Thick Fat', stats: { atk: 198, def: 134, spa: 134, spd: 198, spe: 84 } };
	const mine = standing(own, true, null); assert.deepEqual([mine.spe.lo, mine.spe.hi, mine.spe.was.hi], [56, 56, 84]); assert.equal(mine.atk.hi, 198);
	assert.equal(faster(mine, standing(foe('Blissey', 76), false, null)), 'net'); assert.equal(faster(standing({ ...own, boosts: { spe: 2 } }, true, null), standing(foe('Blissey', 76), false, null)), 'you');
	assert.equal(faster(standing({ ...own, boosts: {}, stats: { ...own.stats, spe: 128 } }, true, null), standing(foe('Blissey', 76), false, null)), 'tie');
	assert.equal(faster(standing({ ...own, boosts: {}, stats: { ...own.stats, spe: pair.lo } }, true, null), standing(foe(slow, 80), false, null)), null, 'inside the other\'s pair: not said');
	// an ability not yet shown that its sets always give it is counted: Kingdra in rain
	assert.equal(soleAbility(foe('Kingdra', 80)), 'Swift Swim'); assert.equal(soleAbility({ ...foe('Kingdra', 80), ability: 'Swift Swim' }), '', 'once seen it is no longer worked out');
	assert.deepEqual(SPECIES.Kingdra[4], ['Swift Swim']); const k = standing(foe('Kingdra', 80), false, 'RainDance').spe; assert.equal(k.lo, 364); assert.equal(k.hi, 364);
});

test('weather: how long it lasts, counted from the lines as Showdown\'s client counts it', () => {
	const start = ['|switch|p1a: Milotic|Milotic, L80, F|300/300', '|switch|p2a: Claydol|Claydol, L80|100/100'];
	// set by a move on turn 3: five turns; one fewer at each end-of-turn line
	const turn3 = [...start, '|turn|3', '|move|p1a: Milotic|Rain Dance|p1a: Milotic', '|-weather|RainDance', '|-weather|RainDance|[upkeep]', '|turn|4'];
	let { b, S } = script(turn3); assert.equal(S.weather, 'RainDance'); assert.equal(S.weatherLeft, 4); assert.equal(S.weatherStays, false);
	// a battle brought back on turn 5 has the same lines again from the first: three left
	({ b, S } = script([...turn3, '|-weather|RainDance|[upkeep]', '|turn|5'])); assert.equal(S.weatherLeft, 3, 'set on turn 3, looked at on turn 5');
	b.apply('|-weather|RainDance|[upkeep]'); b.apply('|turn|6'); b.apply('|-weather|RainDance|[upkeep]'); b.apply('|turn|7'); assert.equal(S.weatherLeft, 1, 'its last turn');
	b.apply('|-weather|none'); assert.equal(S.weather, null); assert.equal(S.weatherLeft, null);
	// another move's weather takes its place and starts its own five
	b.apply('|-weather|RainDance'); b.apply('|-weather|RainDance|[upkeep]'); b.apply('|move|p2a: Claydol|Sunny Day|p2a: Claydol'); b.apply('|-weather|SunnyDay'); assert.equal(S.weather, 'SunnyDay'); assert.equal(S.weatherLeft, 5);
	// an ability's weather does not end by itself: no number is invented, however many turns pass
	const ev = b.apply('|-weather|Sandstorm|[from] ability: Sand Stream|[of] p2a: Tyranitar'); assert.equal(S.weatherLeft, null); assert.equal(S.weatherStays, true);
	assert.ok([ev].flat().some((e) => e && e.kind === 'weather' && e.stays === true && e.left === null));
	for (let i = 0; i < 7; i++) b.apply('|-weather|Sandstorm|[upkeep]'); assert.equal(S.weatherLeft, null); assert.equal(S.weatherStays, true);
	// and a move's weather over an ability's is counted again
	b.apply('|-weather|Hail'); assert.equal(S.weatherLeft, 5); assert.equal(S.weatherStays, false);
});

test('Spikes: the layers are on the side the line names, three at most, and Rapid Spin clears its own side only', () => {
	const lines = ['|switch|p1a: Milotic|Milotic, L80, F|300/300', '|switch|p2a: Skarmory|Skarmory, L80, M|100/100', '|turn|1'];
	const { b, S } = script(lines), on = (side) => S.sides[side].conds.Spikes || 0;
	// the other side's Skarmory throws them: they lie on HIS side, which is the side the line names
	for (let n = 1; n <= 3; n++) { b.apply('|move|p2a: Skarmory|Spikes|p1a: Milotic'); const ev = [b.apply('|-sidestart|p1: Visitor|Spikes')].flat().find((e) => e && e.kind === 'side');
		assert.equal(on('p1'), n, `layer ${n} on his side`); assert.equal(on('p2'), 0, 'and none on the thrower\'s'); assert.deepEqual([ev.side, ev.cond, ev.on], ['p1', 'Spikes', true]); }
	// a fourth use fails: the simulator sends no new layer, and none is drawn
	b.apply('|move|p2a: Skarmory|Spikes|p1a: Milotic'); b.apply('|-fail|p2a: Skarmory'); assert.equal(on('p1'), 3);
	// one layer onto the other side, then his Rapid Spin sweeps his own side and leaves theirs
	b.apply('|move|p1a: Milotic|Spikes|p2a: Skarmory'); b.apply('|-sidestart|p2: PokeZero|Spikes'); assert.equal(on('p2'), 1);
	const off = [b.apply('|-sideend|p1: Visitor|Spikes|[from] move: Rapid Spin|[of] p1a: Milotic')].flat().find((e) => e && e.kind === 'side');
	assert.equal(on('p1'), 0); assert.equal(on('p2'), 1); assert.deepEqual([off.side, off.cond, off.on], ['p1', 'Spikes', false]);
	// a battle brought back has the same lines again from the first: the layers are there at once
	const again = script([...lines, '|-sidestart|p1: Visitor|Spikes', '|-sidestart|p1: Visitor|Spikes', '|-sidestart|p2: PokeZero|Spikes', '|turn|4']).S;
	assert.equal(again.sides.p1.conds.Spikes, 2); assert.equal(again.sides.p2.conds.Spikes, 1);
});

test('Spikes, from the simulator\'s own lines: one use is one line is one layer', () => {
	// The lines of a scripted battle of our own on the simulator (dev/fixtures/sim-spikesfar.json, made by dev/scripted.cjs):
	// the visitor's Skarmory throws Spikes onto the bot's side on turns 1, 2 and 3, a fourth use fails, and a Milotic comes
	// in onto the three layers.
	const real = JSON.parse(fs.readFileSync(new URL('fixtures/sim-spikesfar.json', here), 'utf8')).events.filter((e) => e.type === 'lines').flatMap((e) => e.lines).filter(Boolean);
	const { b, S } = script([]), on = (side) => S.sides[side].conds.Spikes || 0, seen = []; let uses = 0, hurt = null;
	for (const l of real) { const ev = [b.apply(l)].flat().filter(Boolean); if (/^\|move\|p1a: [^|]+\|Spikes\|/.test(l)) uses++;
		if (l.startsWith('|-sidestart|') && l.endsWith('|Spikes')) { seen.push([S.turn, on('p2')]); assert.equal(on('p2'), uses, `after use ${uses}: ${on('p2')} on the bot's side`); assert.ok(ev.some((e) => e.kind === 'side' && e.side === 'p2' && e.cond === 'Spikes' && e.on)); }
		assert.equal(on('p1'), 0, 'never any on his own side'); assert.ok(on('p2') <= uses);
		if (l.includes('[from] Spikes') && !hurt) hurt = l; }
	assert.equal(uses, 4, 'three uses that land and a fourth that fails'); assert.deepEqual(seen, [[1, 1], [2, 2], [3, 3]], 'one layer more at each use, never three at once, and none from the use that fails'); assert.equal(on('p2'), 3);
	assert.match(hurt, /Milotic\|213\/283/, 'three layers take a quarter from the Pokemon that comes in');
	// brought back part-way (the same lines again, as a resume gives them): the count is the number of uses so far, no more
	const cut = real.findIndex((l) => l === '|turn|3'), again = script(real.slice(0, cut + 1)).S; assert.equal(again.sides.p2.conds.Spikes, 2); assert.equal(again.sides.p1.conds.Spikes, undefined);
});

test('turns asleep: counted from the "fast asleep" lines, as Showdown\'s client counts', () => {
	const start = ['|switch|p1a: Snorlax|Snorlax, L71, F|345/345', '|switch|p2a: Breloom|Breloom, L79, M|100/100', '|turn|1'];
	const { b, S } = script(start), mine = () => S.sides.p1.active, snorlax = () => S.sides.p1.mons.find((m) => m.name === 'Snorlax');
	assert.equal(turnsAsleep(mine()), null, 'awake: nothing is said');
	// put to sleep by a move: 0 until it has spent a turn asleep
	b.apply('|move|p2a: Breloom|Spore|p1a: Snorlax'); b.apply('|-status|p1a: Snorlax|slp|[from] move: Spore'); assert.equal(turnsAsleep(mine()), 0);
	b.apply('|cant|p1a: Snorlax|slp'); b.apply('|turn|2'); assert.equal(turnsAsleep(mine()), 1); b.apply('|cant|p1a: Snorlax|slp'); b.apply('|turn|3'); assert.equal(turnsAsleep(mine()), 2);
	// a turn lost to something else is not a turn asleep
	b.apply('|cant|p1a: Snorlax|flinch'); assert.equal(turnsAsleep(mine()), 2);
	// switched out asleep and back: in Gen 3 the count is kept (only Gen 5 starts it again)
	b.apply('|switch|p1a: Starmie|Starmie, L77|219/219'); assert.equal(turnsAsleep(mine()), null, 'the one that came in is awake'); assert.equal(turnsAsleep(snorlax()), 2, 'and the sleeper on the bench keeps its count');
	b.apply('|turn|4'); b.apply('|switch|p1a: Snorlax|Snorlax, L71, F|345/345 slp'); assert.equal(turnsAsleep(mine()), 2);
	// a battle brought back at this point has the same lines again: the same count
	assert.equal(turnsAsleep(script([...start, '|-status|p1a: Snorlax|slp|[from] move: Spore', '|cant|p1a: Snorlax|slp', '|turn|2', '|cant|p1a: Snorlax|slp', '|turn|3', '|switch|p1a: Starmie|Starmie, L77|219/219', '|turn|4', '|switch|p1a: Snorlax|Snorlax, L71, F|345/345 slp']).S.sides.p1.active), 2);
	// asleep and using Sleep Talk is still a turn asleep (the line comes all the same)
	b.apply('|cant|p1a: Snorlax|slp'); b.apply('|move|p1a: Snorlax|Sleep Talk|p1a: Snorlax'); assert.equal(turnsAsleep(mine()), 3);
	// woken: nothing is said, and the next sleep starts from 0
	b.apply('|-curestatus|p1a: Snorlax|slp|[msg]'); assert.equal(turnsAsleep(mine()), null);
	// Rest: 0 again, whatever came before
	b.apply('|-damage|p1a: Snorlax|200/345'); b.apply('|move|p1a: Snorlax|Rest|p1a: Snorlax'); b.apply('|-status|p1a: Snorlax|slp|[from] move: Rest'); b.apply('|-heal|p1a: Snorlax|345/345 slp|[silent]'); assert.equal(turnsAsleep(mine()), 0);
	b.apply('|cant|p1a: Snorlax|slp'); b.apply('|cant|p1a: Snorlax|slp'); assert.equal(turnsAsleep(mine()), 2); b.apply('|-curestatus|p1a: Snorlax|slp|[msg]'); assert.equal(turnsAsleep(mine()), null);
	// the other side's is counted the same way; a team cure ends it
	b.apply('|-status|p2a: Breloom|slp'); b.apply('|cant|p2a: Breloom|slp'); assert.equal(turnsAsleep(S.sides.p2.active), 1); b.apply('|-cureteam|p2a: Breloom|[from] move: Heal Bell'); assert.equal(turnsAsleep(S.sides.p2.active), null);
});

test('turns asleep: against the simulator (a scripted battle): Rest is two turns asleep in Gen 3, and a switch keeps the count', () => {
	const f = JSON.parse(fs.readFileSync(new URL('fixtures/sim-sleep.json', here))), b = createBattle(), S = b.state, naps = []; let open = {}, kept = false;
	for (const e of f.events) { if (e.type === 'request') b.request(e.request); if (e.type !== 'lines') continue;
		for (const l of e.lines) { if (!S.me && l.startsWith('|player|') && l.split('|')[3] === f.name) S.me = l.split('|')[2];
			const a = l.split('|'), id = a[2] || '', mon = () => S.sides[id.slice(0, 2)].mons.find((m) => m.name === id.slice(5));
			if (a[1] === 'cant' && a[3] === 'slp') { const was = turnsAsleep(mon()); b.apply(l); assert.equal(turnsAsleep(mon()), was + 1, l); open[id].cants++; continue; }
			if (a[1] === 'switch' && / slp$/.test(a[4] || '')) { const before = S.sides[id.slice(0, 2)].mons.find((m) => m.name === id.slice(5)).sleepN; b.apply(l); assert.equal(turnsAsleep(mon()), before, 'back in asleep with the count it left with'); if (before > 0) kept = true; continue; }
			b.apply(l);
			if (a[1] === '-status' && a[3] === 'slp') { open[id] = { rest: /Rest/.test(l), cants: 0 }; assert.equal(turnsAsleep(mon()), 0, l); }
			if (a[1] === '-curestatus' && a[3] === 'slp') { naps.push(open[id]); assert.equal(turnsAsleep(mon()), null); } } }
	const rests = naps.filter((n) => n.rest), others = naps.filter((n) => !n.rest);
	assert.ok(rests.length >= 2 && rests.every((n) => n.cants === 2), `Rest: ${rests.map((n) => n.cants).join(', ')} turns asleep (two, each time)`);
	assert.ok(others.length >= 1 && others.every((n) => n.cants >= 1 && n.cants <= 4), `a move's sleep: ${others.map((n) => n.cants).join(', ')} (one to four)`); assert.ok(kept, 'a count was carried through a switch');
});

test('bad poison: what it takes next, counted from the lines', () => {
	const start = ['|switch|p1a: Snorlax|Snorlax, L71, F|345/345', '|switch|p2a: Skarmory|Skarmory, L80, M|100/100', '|turn|1'];
	const { b, S } = script(start), mine = () => S.sides.p1.active, next = (m) => { const t = nextToxic(m); return t && [t.n, t.pct, t.hp]; };
	assert.equal(nextToxic(mine()), null, 'not poisoned: nothing is said');
	// poisoned on turn 1: it is hurt that same end of turn, by a sixteenth (345 / 16 rounds down to 21)
	b.apply('|move|p2a: Skarmory|Toxic|p1a: Snorlax'); b.apply('|-status|p1a: Snorlax|tox'); assert.deepEqual(next(mine()), [1, 6, 21]);
	b.apply('|-damage|p1a: Snorlax|324/345 tox|[from] psn'); b.apply('|turn|2'); assert.deepEqual(next(mine()), [2, 12, 42]);
	b.apply('|-damage|p1a: Snorlax|282/345 tox|[from] psn'); b.apply('|turn|3'); assert.deepEqual(next(mine()), [3, 18, 63], 'Showdown\'s "Next damage: 18%"');
	// a battle brought back on turn 3 has the same lines again: the same count
	assert.deepEqual(next(script([...start, '|-status|p1a: Snorlax|tox', '|-damage|p1a: Snorlax|324/345 tox|[from] psn', '|turn|2', '|-damage|p1a: Snorlax|282/345 tox|[from] psn', '|turn|3']).S.sides.p1.active), [3, 18, 63]);
	// other damage does not move the count; Leftovers does not either
	b.apply('|-damage|p1a: Snorlax|250/345 tox'); b.apply('|-heal|p1a: Snorlax|271/345 tox|[from] item: Leftovers'); assert.deepEqual(next(mine()), [3, 18, 63]);
	// it switches out and comes back: still badly poisoned, and the count starts again at a sixteenth
	b.apply('|switch|p1a: Milotic|Milotic, L80, F|283/283'); assert.equal(nextToxic(mine()), null); b.apply('|switch|p1a: Snorlax|Snorlax, L71, F|271/345 tox'); assert.equal(mine().status, 'tox'); assert.deepEqual(next(mine()), [1, 6, 21]);
	b.apply('|-damage|p1a: Snorlax|250/345 tox|[from] psn'); assert.deepEqual(next(mine()), [2, 12, 42]);
	// Rest ends it; so does a cure
	b.apply('|-status|p1a: Snorlax|slp|[from] move: Rest'); assert.equal(nextToxic(mine()), null);
	b.apply('|-curestatus|p1a: Snorlax|slp|[msg]'); b.apply('|-status|p1a: Snorlax|tox'); b.apply('|-damage|p1a: Snorlax|300/345 tox|[from] psn'); assert.deepEqual(next(mine()), [2, 12, 42]); b.apply('|-curestatus|p1a: Snorlax|tox|[msg]'); assert.equal(nextToxic(mine()), null);
	// plain poison is not bad poison: nothing is said, and its damage moves no count
	b.apply('|-status|p1a: Snorlax|psn'); b.apply('|-damage|p1a: Snorlax|260/345 psn|[from] psn'); assert.equal(nextToxic(mine()), null);
	// the other side's: the percent Showdown's client shows, and no HP figure; it stops growing at fifteen sixteenths
	b.apply('|-status|p2a: Skarmory|tox'); const foe = S.sides.p2.active; assert.deepEqual(next(foe), [1, 6, null]);
	for (let i = 0; i < 20; i++) b.apply('|-damage|p2a: Skarmory|50/100 tox|[from] psn'); assert.deepEqual(next(foe), [15, 93, null]);
});

test('bad poison: the figure shown before each turn is what the simulator then takes (a scripted battle)', () => {
	const f = JSON.parse(fs.readFileSync(new URL('fixtures/sim-toxic.json', here))), b = createBattle(), S = b.state; let checked = 0, restarted = false, grew = false;
	for (const e of f.events) { if (e.type === 'request') b.request(e.request); if (e.type !== 'lines') continue;
		for (const l of e.lines) { if (!S.me && l.startsWith('|player|') && l.split('|')[3] === f.name) S.me = l.split('|')[2];
			const a = l.split('|'), mon = a[1] === '-damage' && a.includes('[from] psn') ? S.sides[a[2].slice(0, 2)].mons.find((m) => m.name === a[2].slice(5)) : null, said = mon ? nextToxic(mon) : null, was = mon ? mon.cur : 0;
			b.apply(l);
			if (said && mon.side === S.me && mon.cur > 0) { assert.equal(was - mon.cur, said.hp, `${mon.name}: said ${said.hp}, took ${was - mon.cur} (${l})`);
				// what the screen says is the percent (Showdown's "Next damage"): a sixteenth for each turn, rounded down; the line's own loss is within the rounding of a sixteenth of its HP
				const took = 100 * (was - mon.cur) / mon.max; assert.equal(said.pct, Math.floor(100 / 16 * said.n)); assert.ok(took <= said.pct + 1 && took >= said.pct - 100 * said.n / mon.max - 1, `${mon.name}: said ${said.pct}%, the line took ${took.toFixed(1)}%`); checked++; if (said.n > 1) grew = true; if (said.n === 1 && checked > 1) restarted = true; } } }
	assert.ok(checked >= 5, `${checked} of his own Pokemon's poison damage lines checked`); assert.ok(grew, 'it grew'); assert.ok(restarted, 'and started again after a switch');
});

test('Leech Seed: on the seeded one until it leaves, is spun off, or is passed on', () => {
	const start = ['|switch|p1a: Snorlax|Snorlax, L71, F|345/345', '|switch|p2a: Venusaur|Venusaur, L81, M|100/100', '|turn|1'];
	const { b, S } = script(start), mine = () => S.sides.p1.active, theirs = () => S.sides.p2.active, seeded = (m) => m.vols.includes('Leech Seed');
	b.apply('|move|p2a: Venusaur|Leech Seed|p1a: Snorlax'); const on = [b.apply('|-start|p1a: Snorlax|move: Leech Seed')].flat().find((e) => e && e.kind === 'vol');
	assert.ok(seeded(mine())); assert.ok(!seeded(theirs()), 'on the one named, not on the one that threw them'); assert.deepEqual([on.what, on.on], ['Leech Seed', true]);
	// the drain at the end of the turn: HP leaves the seeded one, by the line, and the other is healed
	const drain = [b.apply('|-damage|p1a: Snorlax|302/345|[from] Leech Seed|[of] p2a: Venusaur')].flat().find((e) => e && e.kind === 'damage'); assert.equal(drain.from, 'Leech Seed'); assert.equal(mine().cur, 302); assert.ok(seeded(mine()));
	// a grass type cannot be seeded: the simulator says immune and nothing is set
	b.apply('|move|p1a: Snorlax|Leech Seed|p2a: Venusaur'); b.apply('|-immune|p2a: Venusaur'); assert.ok(!seeded(theirs()));
	// brought back mid-way: the same lines again, the seed is there
	assert.ok(script([...start, '|-start|p1a: Snorlax|move: Leech Seed', '|turn|2', '|turn|3']).S.sides.p1.active.vols.includes('Leech Seed'));
	// Rapid Spin frees it
	const off = [b.apply('|-end|p1a: Snorlax|Leech Seed|[from] move: Rapid Spin|[of] p1a: Snorlax')].flat().find((e) => e && e.kind === 'vol'); assert.ok(!seeded(mine())); assert.deepEqual([off.what, off.on], ['Leech Seed', false]);
	// seeded again, it is left behind by a switch, but handed on by Baton Pass
	b.apply('|-start|p1a: Snorlax|move: Leech Seed'); b.apply('|switch|p1a: Starmie|Starmie, L77|219/219'); assert.ok(!seeded(mine())); assert.ok(!seeded(S.sides.p1.mons.find((m) => m.name === 'Snorlax')));
	b.apply('|-start|p1a: Starmie|move: Leech Seed'); b.apply('|switch|p1a: Snorlax|Snorlax, L71, F|302/345|[from] Baton Pass'); assert.ok(seeded(mine()), 'Baton Pass hands the seed on');
});

test('held in: a binding move, Mean Look, and the freedom that comes when the holder leaves', () => {
	const start = ['|switch|p1a: Snorlax|Snorlax, L71, F|345/345', '|switch|p2a: Cloyster|Cloyster, L80, M|100/100', '|switch|p2a: Umbreon|Umbreon, L78, M|100/100', '|switch|p2a: Cloyster|Cloyster, L80, M|100/100', '|turn|1'];
	const { b, S } = script(start), mine = () => S.sides.p1.active, theirs = () => S.sides.p2.active;
	assert.equal(heldBy(mine()), '', 'nothing holds it and nothing is guessed');
	// Clamp: named by its line, hurts at the end of each turn, ends by its own line
	b.apply('|move|p2a: Cloyster|Clamp|p1a: Snorlax'); b.apply('|-damage|p1a: Snorlax|330/345'); b.apply('|-activate|p1a: Snorlax|move: Clamp|[of] p2a: Cloyster');
	assert.equal(heldBy(mine()), 'Clamp'); assert.equal(heldBy(theirs()), '', 'the one that clamps is not held');
	const hurt = [b.apply('|-damage|p1a: Snorlax|309/345|[from] move: Clamp|[partiallytrapped]')].flat().find((e) => e && e.kind === 'damage'); assert.equal(hurt.from, 'Clamp'); assert.equal(heldBy(mine()), 'Clamp');
	assert.equal(heldBy(script([...start, '|-activate|p1a: Snorlax|move: Clamp|[of] p2a: Cloyster', '|turn|2']).S.sides.p1.active), 'Clamp', 'brought back mid-way: still held');
	b.apply('|-end|p1a: Snorlax|Clamp|[partiallytrapped]'); assert.equal(heldBy(mine()), '', 'freed by its line');
	// held again; the holder switches out: free at once, though no line says so
	b.apply('|-activate|p1a: Snorlax|move: Clamp|[of] p2a: Cloyster'); assert.equal(heldBy(mine()), 'Clamp'); b.apply('|switch|p2a: Umbreon|Umbreon, L78, M|100/100'); assert.equal(heldBy(mine()), '', 'the holder left');
	// Mean Look: the line says only "trapped"; the move before it gives the name
	b.apply('|move|p2a: Umbreon|Mean Look|p1a: Snorlax'); b.apply('|-activate|p1a: Snorlax|trapped'); assert.equal(heldBy(mine()), 'Mean Look');
	b.apply('|turn|2'); b.apply('|turn|3'); assert.equal(heldBy(mine()), 'Mean Look', 'it does not wear off');
	b.apply('|faint|p2a: Umbreon'); assert.equal(heldBy(mine()), '', 'the holder fainted');
	// his own Pokemon holding the other side's: shown for it the same way, from the same lines
	b.apply('|switch|p2a: Cloyster|Cloyster, L80, M|100/100'); b.apply('|move|p1a: Snorlax|Block|p2a: Cloyster'); b.apply('|-activate|p2a: Cloyster|trapped'); assert.equal(heldBy(theirs()), 'Block');
	b.apply('|switch|p1a: Starmie|Starmie, L77|219/219'); assert.equal(heldBy(theirs()), '', 'and it is free when his holder leaves');
});

test('the screens: five turns, counted down at each new turn, ended by their line or broken', () => {
	const start = ['|switch|p1a: Snorlax|Snorlax, L71, F|345/345', '|switch|p2a: Alakazam|Alakazam, L80, M|100/100', '|turn|4'];
	const { b, S } = script(start), left = (side, c) => S.sides[side].left[c];
	b.apply('|move|p2a: Alakazam|Reflect|p2a: Alakazam'); const up = [b.apply('|-sidestart|p2: PokeZero|Reflect')].flat().find((e) => e && e.kind === 'side');
	assert.deepEqual([up.side, up.cond, up.on], ['p2', 'Reflect', true]); assert.equal(left('p2', 'Reflect'), 5); assert.equal(left('p1', 'Reflect'), undefined, 'on the side the line names, and no other');
	b.apply('|turn|5'); assert.equal(left('p2', 'Reflect'), 4); b.apply('|-sidestart|p2: PokeZero|move: Light Screen'); assert.equal(left('p2', 'Light Screen'), 5);
	b.apply('|turn|6'); b.apply('|turn|7'); assert.equal(left('p2', 'Reflect'), 2); assert.equal(left('p2', 'Light Screen'), 3);
	// brought back on turn 7: the same lines again give the same counts
	const again = script([...start, '|-sidestart|p2: PokeZero|Reflect', '|turn|5', '|-sidestart|p2: PokeZero|move: Light Screen', '|turn|6', '|turn|7']).S; assert.equal(again.sides.p2.left.Reflect, 2); assert.equal(again.sides.p2.left['Light Screen'], 3);
	b.apply('|turn|8'); assert.equal(left('p2', 'Reflect'), 1, 'its last turn'); const off = [b.apply('|-sideend|p2: PokeZero|Reflect')].flat().find((e) => e && e.kind === 'side');
	assert.equal(left('p2', 'Reflect'), undefined); assert.equal(S.sides.p2.conds.Reflect, undefined); assert.deepEqual([off.cond, off.on, off.broken], ['Reflect', false, false]);
	// Brick Break breaks what is left
	b.apply('|move|p1a: Snorlax|Brick Break|p2a: Alakazam'); const broke = [b.apply('|-sideend|p2: PokeZero|move: Light Screen')].flat().find((e) => e && e.kind === 'side'); assert.equal(left('p2', 'Light Screen'), undefined); assert.equal(broke.broken, true, 'ended while Brick Break was the move being used');
	// other things on a side are not counted
	b.apply('|-sidestart|p1: Visitor|Spikes'); b.apply('|-sidestart|p1: Visitor|Safeguard'); b.apply('|turn|9'); assert.deepEqual(S.sides.p1.left, {});
});

for (const file of files) {
	test(`the model reads ${file.pathname.split('/').pop()}`, () => {
		const f = JSON.parse(fs.readFileSync(file)), b = createBattle(), S = b.state;
		let lines = 0, effects = 0, end = null;
		for (const e of f.events) {
			if (e.type === 'lines') for (const l of e.lines) { lines++; if (!S.me && l.startsWith('|player|') && l.split('|')[3] === f.name) S.me = l.split('|')[2]; if (b.apply(l)) effects++; }
			if (e.type === 'request') {
				b.request(e.request);
				assert.equal(S.me, e.request.side.id);
				for (const p of e.request.side.pokemon) { // what the lines said of the visitor's own six is what the request says
					const m = S.sides[S.me].mons.find((x) => x.name === p.ident.slice(4)); assert.ok(m, p.ident);
					assert.equal(m.fainted, p.condition.endsWith('fnt'), p.ident + ' fainted');
					for (const id of p.moves) assert.ok(moveInfo(id).pp > 0, 'a move the table knows: ' + id);
					assert.ok(speciesInfo(m.species).types.length, 'a species the table knows: ' + m.species);
				}
			}
			if (e.type === 'end') end = e;
		}
		assert.deepEqual(S.unknown, [], 'lines with no words');
		assert.ok(end, 'an end'); assert.ok(S.over, 'a win or tie line');
		assert.equal(end.record.result.turns, S.turn, 'turns');
		const fainted = (side) => side.mons.filter((m) => m.fainted).length;
		if (end.reason === 'normal' && end.winner !== 'tie') { const loser = S.sides[end.winner === 'visitor' ? (S.me === 'p1' ? 'p2' : 'p1') : S.me]; assert.equal(fainted(loser), loser.size, 'the loser has none left'); }
		for (const r of S.history) if (r.num) { assert.match(r.num.now, /^\d+%$/, 'what is left is a percent, on both sides'); assert.match(r.num.delta, /^[+\u2212]\d+(\.\d)?%$/, 'and so is what was lost or gained'); assert.match(r.num.rise, /^[+\u2212]\d+%$/); if (r.num.side === 'net') assert.match(r.num.delta, /^[+\u2212]\d+%$/, 'the other side\'s is whole'); }
		assert.ok(S.history.some((r) => r.hit && r.num), 'hits with their damage');
		for (let t = 1; t <= S.turn; t++) if (S.history.some((r) => r.turn === t && r.text)) assert.ok(b.story(t), 'a line for turn ' + t);
		console.log(`  ${lines} lines, ${effects} effects, ${S.history.length} history rows, ${S.turn} turns`);
	});
}

// ---------- what a Pokemon is NOW: its types, a copy's everything, against what the simulator itself holds ----------
// Three scripted battles on the pinned simulator, each with a file beside it of what the simulator held of every
// Pokemon at every choice (scripted.cjs, `truth`). The model is given the same events and must agree at each.
const plain = (id) => { const v = moveInfo(id).id; return v.startsWith('hiddenpower') ? 'hiddenpower' : v; };
function agree(S, t, at) {
	for (const sideId of ['p1', 'p2']) for (const s of t[sideId]) {
		const m = S.sides[sideId].mons.find((x) => x.name === s.name), own = sideId === S.me, who = `${at}: ${sideId} ${s.name}`; if (!m) { assert.ok(!own, who + ' is known'); continue; }
		assert.equal(m.look, s.species, who + ': what it looks like');
		assert.deepEqual(typesOf(m), s.types, who + ': its types');
		assert.deepEqual(Object.fromEntries(Object.entries(m.boosts).filter(([, n]) => n)), s.boosts, who + ': its stat changes');
		assert.equal(!!m.tf, s.transformed, who + ': transformed or not');
		assert.equal(m.name, s.name); if (own) { assert.equal(m.cur, s.hp, who + ': its HP is its own'); if (!s.fainted) assert.equal(m.max, s.maxhp); }
		// its ability: his own Pokemon's always, unless it is a copy (a Gen 3 request does not say what a copy has: then only what the lines or the target's sets show); never a wrong one
		const a = abilityOf(m) || soleAbility(m); if (own && !m.tf) assert.equal(abilityOf(m), s.ability, who + ': its ability'); else if (a) assert.equal(a, s.ability, who + ': its ability, where the screen names one');
		const [figs, exact] = before(m, own);
		for (const k of STATS) { const v = figs && figs[k]; if (!v) { assert.ok(!own || m.tf, `${who}: ${k} has a figure`); continue; }
			assert.ok(v.lo <= s.stats[k] && s.stats[k] <= v.hi, `${who} ${k}: the simulator ${s.stats[k]}, the screen ${v.lo}-${v.hi}`); assert.ok(v.hi - v.lo <= 1, `${who} ${k}: a pair no more than one apart`); if (exact) assert.equal(v.lo, v.hi, `${who} ${k}: said to be exact`); }
		if (s.active && !s.fainted) { const st = standing(m, own, S.weather); if (st && st.spe) assert.ok(st.spe.lo <= s.speed && s.speed <= st.spe.hi, `${who}: Speed as it stands, the simulator ${s.speed}, the screen ${st.spe.lo}-${st.spe.hi}`); }
		const list = m.tf ? m.tf.moves : own ? m.moves : null, pp = m.tf ? m.tf.pp : m.pp;
		if (list) { assert.deepEqual(list.map(plain), s.moves.map((x) => x.id), who + ': its moves'); for (const id of list) assert.equal(pp[id], s.moves.find((x) => x.id === plain(id)).pp, `${who}: PP of ${id}`); }
		else for (const [id, used] of Object.entries(m.seen)) { const slot = s.moves.find((x) => x.id === plain(id)); assert.ok(slot, `${who}: ${id}, which the screen lists, is a move it has`); assert.equal(slot.maxpp - used, slot.pp, `${who}: PP of ${id} from what was seen`); }
	}
}
function withTruth(id, each) {
	const fx = JSON.parse(fs.readFileSync(new URL(`fixtures/${id}.json`, here))), truth = JSON.parse(fs.readFileSync(new URL(`fixtures/${id}.truth.json`, here))), b = createBattle(); let n = 0, seen = [];
	for (const ev of fx.events) { if (ev.type === 'lines') { for (const l of ev.lines) b.apply(l); seen.push(...ev.lines); }
		else if (ev.type === 'request') { b.request(ev.request); const t = truth.find((x) => x.rqid === ev.rqid); assert.ok(t, 'the simulator\'s state at request ' + ev.rqid); agree(b.state, t, `${id}, request ${ev.rqid}, turn ${t.turn}`); if (each) each(b.state, t, ev); n++;
			// the same battle brought back at this choice: every line so far at once, then this request alone
			const again = createBattle(); for (const l of seen) again.apply(l); again.request(ev.request); agree(again.state, t, `${id} brought back at request ${ev.rqid}, turn ${t.turn}`); } }
	assert.deepEqual(b.state.unknown, [], 'no line the model has no words for');
	return { n, S: b.state };
}
const monOf = (S, side, name) => S.sides[side].mons.find((m) => m.name === name);

test('a changed type: Color Change on each side, a traced one, Camouflage, Conversion and Conversion 2, against the simulator', () => {
	const said = {}, texts = [];
	const { n, S } = withTruth('sim-types', (S, t) => { const mine = S.sides.p1.active, theirs = S.sides.p2.active; said[t.turn] = { mine: `${mine.name} ${typesOf(mine).join('/')}`, theirs: `${theirs.name} ${typesOf(theirs).join('/')}`, changed: [typesChanged(mine), typesChanged(theirs)], theirAbility: abilityOf(theirs), own: theirs.ability }; });
	assert.ok(n >= 12, 'a dozen choices or more were checked: ' + n);
	assert.deepEqual(said[2], { mine: 'Kecleon Water', theirs: 'Starmie Water/Psychic', changed: [true, false], theirAbility: '', own: '' }, 'hit by Surf, his Kecleon is Water');
	assert.equal(said[3].mine, 'Kecleon Electric', 'hit by Thunderbolt, Electric');
	assert.equal(said[4].theirs, 'Starmie Normal', 'Camouflage: Normal');
	assert.equal(said[5].theirs, 'Porygon2 Normal', 'the one that came in is its own type; Starmie on the bench is Water/Psychic again'); assert.deepEqual(typesOf(monOf(S, 'p2', 'Starmie')), ['Water', 'Psychic']);
	assert.equal(said[5].theirAbility, 'Color Change', 'Porygon2 traced Color Change: its ability for now'); assert.equal(said[5].own, 'Trace', 'and its own is Trace');
	assert.equal(said[6].theirs, 'Porygon2 Electric', 'Conversion made it Ice, then the traced Color Change made it Electric');
	assert.equal(said[7].theirs, 'Porygon2 Ice', 'Conversion 2, then Color Change again');
	assert.equal(said[8].mine, 'Kecleon Normal', 'his Kecleon\'s Camouflage: Normal again, and not said to be changed'); assert.equal(said[8].changed[0], false);
	assert.equal(abilityOf(monOf(S, 'p2', 'Porygon2')), 'Trace', 'off the field, Porygon2\'s ability is its own again');
	for (const r of S.history) if (/type/.test(r.text) && r.kind === 'vol') texts.push(r.text);
	assert.ok(texts.includes('Kecleon\'s Color Change made it the Water type!') && texts.includes('The opposing Starmie\'s type changed to Normal!') && texts.includes('The opposing Porygon2\'s Color Change made it the Electric type!'), 'the simulator\'s own words for each: ' + texts.slice(0, 4).join(' | '));
});

test('Transform, against the simulator: the copy has its target\'s picture, types, ability, moves at 5 PP and stats; its name and HP stay; all of it ends when it leaves', () => {
	const at = {};
	const { S } = withTruth('sim-ditto', (S, t, ev) => { const mine = S.sides.p1.active, theirs = S.sides.p2.active, st = standing(mine, true, S.weather), so = standing(theirs, false, S.weather);
		at[t.turn] = { mine: mine.name, as: mine.look, types: typesOf(mine).join('/'), ability: abilityOf(mine), moves: mine.tf ? mine.tf.moves.join(',') : mine.moves.join(','), pp: mine.tf ? Object.values(mine.tf.pp).join(',') : '', exact: st && st.exact, pair: st && STATS.every((k) => st[k] && st[k].was.lo === st[k].was.hi),
			theirs: theirs.name, theirAs: theirs.look, theirTypes: typesOf(theirs).join('/'), theirAbility: abilityOf(theirs), theirMoves: theirs.tf ? theirs.tf.moves.join(',') : '', theirPp: theirs.tf ? Object.values(theirs.tf.pp).join(',') : '', theirExact: so && so.exact, faster: faster(st, so), tray: ev.request.active ? ev.request.active[0].moves.map((m) => `${m.id} ${m.pp}`).join(',') : '' }; });
	// his Ditto into a Zapdos that had just raised its Speed
	assert.deepEqual({ ...at[2], theirs: 0, theirAs: 0, theirTypes: 0, theirAbility: 0, theirMoves: 0, theirPp: 0, theirExact: 0, faster: 0 }, { mine: 'Ditto', as: 'Zapdos', types: 'Electric/Flying', ability: '', moves: 'thunderbolt,hiddenpowerice,agility,substitute', pp: '5,5,5,5', exact: false, pair: true,
		theirs: 0, theirAs: 0, theirTypes: 0, theirAbility: 0, theirMoves: 0, theirPp: 0, theirExact: 0, faster: 0, tray: 'thunderbolt 5,hiddenpower 5,agility 5,substitute 5' }, 'his Ditto as Zapdos: worked out, but to a single figure each, since his own tray now shows all four of its moves');
	assert.equal(soleAbility({ ...monOf(S, 'p1', 'Ditto'), ability: '', abilityNow: '', tf: { target: monOf(S, 'p2', 'Zapdos') } }), 'Pressure', 'the copy\'s ability is not in his request: it is named as worked out when every set of its target has the same one');
	assert.equal(at[2].faster, 'tie', 'a copy with the same Speed and the same +2: neither is faster');
	const zap = monOf(S, 'p2', 'Zapdos'); assert.equal(zap.hpType, 'Ice', 'the Zapdos\'s Hidden Power is known to be Ice from his own copy of it'); assert.ok(['thunderbolt', 'hiddenpower', 'agility', 'substitute'].every((id) => id in zap.seen), 'and its four moves');
	assert.equal(at[3].pp, '3,5,5,5', 'a copied move used on a Pokemon with Pressure: two of its five PP');
	assert.deepEqual([at[4].mine, at[4].as], ['Claydol', 'Claydol']); const ditto = monOf(S, 'p1', 'Ditto');
	assert.deepEqual([at[5].mine, at[5].as, at[5].types, at[5].ability, at[5].moves, at[5].exact], ['Ditto', 'Ditto', 'Normal', 'Limber', 'transform', true], 'back in, it is itself: Normal, Limber, Transform, its own exact stats');
	assert.deepEqual([at[6].as, at[6].types, at[6].pp], ['Zapdos', 'Electric/Flying', '5,5,5,5'], 'Transform reaches a Pokemon behind its substitute, and the copy is the Pokemon, not the doll');
	// the other side's Ditto into his Claydol
	assert.deepEqual([at[8].theirs, at[8].theirAs, at[8].theirTypes, at[8].theirAbility, at[8].theirMoves, at[8].theirPp, at[8].theirExact], ['Ditto', 'Claydol', 'Ground/Psychic', 'Levitate', 'earthquake,psychic,cosmicpower,rapidspin', '5,5,5,5', true], 'the other side\'s Ditto as his Claydol: every figure exact, they are his own Pokemon\'s');
	assert.equal(at[8].faster, 'tie'); assert.equal(at[9].theirPp, '5,4,5,5', 'its Psychic used: 4 of 5');
	const far = monOf(S, 'p2', 'Ditto'); assert.equal(far.ability, '', 'the copy\'s Levitate was never written down as Ditto\'s own');
	assert.deepEqual([at[18].theirs, at[18].theirAs, at[18].theirTypes, at[18].theirAbility, at[18].theirMoves], ['Ditto', 'Ditto', 'Normal', '', ''], 'when it comes in again it is itself: Normal, no copied ability, no copied moves'); assert.equal(far.seen.transform, 2, 'its own Transform: used twice');
	// his Ditto into a Kecleon whose Color Change had already made it Psychic, and is then changed itself
	assert.deepEqual([at[13].mine, at[13].as, at[13].types, at[13].ability, at[13].moves], ['Ditto', 'Kecleon', 'Ghost', 'Color Change', 'brickbreak,return102,shadowball,recover'], 'a copy of a changed Kecleon, then changed again by its copied Color Change');
	assert.equal(ditto.ability, 'Limber', 'and Ditto\'s own ability is still Limber');
});

test('Castform: its form and type follow the weather on each side, and it is plain again on the bench (against the simulator)', () => {
	const at = {};
	withTruth('sim-castform', (S, t) => { const mine = S.sides.p1.active, theirs = S.sides.p2.active; at[t.turn] = [mine.look, typesOf(mine).join('/'), theirs.look, typesOf(theirs).join('/'), !!standing(mine, true, S.weather), !!standing(theirs, false, S.weather)]; });
	assert.deepEqual(at[2], ['Castform-Sunny', 'Fire', 'Castform-Sunny', 'Fire', true, true], 'sun: both are the sunny form, Fire, and keep their figures');
	assert.deepEqual(at[3].slice(0, 4), ['Castform-Rainy', 'Water', 'Castform-Rainy', 'Water']);
	assert.deepEqual(at[4].slice(0, 4), ['Castform-Snowy', 'Ice', 'Castform-Snowy', 'Ice']);
});

// What PokeZero would have played in his place comes from the engine or not at all. The development page can make such
// events up, for building and proving the screen; nothing outside dev/ can.
test('the screen itself never makes up the network\'s odds: only the development page can', () => {
	for (const f of fs.readdirSync(new URL('..', here))) { if (!/\.(js|css)$/.test(f)) continue; const text = fs.readFileSync(new URL('../' + f, here), 'utf8');
		assert.ok(!/seatsMade|withSeats|seatLate|kind: 'seat'/.test(text), `${f} makes no "seat" event of its own`); }
	assert.ok(/withSeats/.test(fs.readFileSync(new URL('index.html', here), 'utf8')), 'the generator lives in dev/index.html');
});

test('damage and healing are percents of full HP on both sides, worded and rounded as Showdown\'s client does', () => {
	// the client's own rule (getFormattedRange): a whole percent as it is, otherwise to the decimals asked
	assert.equal(percentOf(89 / 283, 1), '31.4%'); assert.equal(percentOf(89 / 283, 0), '31%'); assert.equal(percentOf(0.5, 1), '50%'); assert.equal(percentOf(1 / 345, 1), '0.3%'); assert.equal(percentOf(1 / 345, 0), '0%'); assert.equal(percentOf(0.315, 0), '32%');
	// what is left (its hpWidth(100)): never 0 while it stands, never 100 unless full
	assert.equal(hpLeft({ exact: true, cur: 344, max: 345, hp: 344 / 345 }), 99); assert.equal(hpLeft({ exact: true, cur: 1, max: 345, hp: 1 / 345 }), 1); assert.equal(hpLeft({ exact: true, cur: 345, max: 345, hp: 1 }), 100); assert.equal(hpLeft({ exact: true, cur: 194, max: 283, hp: 194 / 283 }), 69); assert.equal(hpLeft({ exact: false, hp: 0.004 }), 1); assert.equal(hpLeft({ fainted: true, hp: 0 }), 0);
	const b = createBattle(), S = b.state; S.me = 'p1';
	for (const l of ['|player|p1|Visitor|', '|player|p2|PokeZero|', '|switch|p1a: Milotic|Milotic, L80, F|283/283', '|switch|p2a: Skarmory|Skarmory, L78, M|100/100', '|turn|1']) b.apply(l);
	const last = () => S.history.filter((r) => r.num).pop().num;
	// a hit on his own: the history to one decimal, the rising number whole, what is left a percent; no HP figure anywhere in it
	b.apply('|move|p2a: Skarmory|Drill Peck|p1a: Milotic'); let e = b.apply('|-damage|p1a: Milotic|194/283');
	assert.deepEqual([last().delta, last().rise, last().now], ['\u221231.4%', '\u221231%', '69%']); assert.equal(e.num.rise, '\u221231%');
	// a hit on the other side's: whole, as the simulator gives it
	b.apply('|move|p1a: Milotic|Surf|p2a: Skarmory'); b.apply('|-damage|p2a: Skarmory|58/100');
	assert.deepEqual([last().delta, last().rise, last().now], ['\u221242%', '\u221242%', '58%']);
	// healing, recoil, the weather, Leech Seed and Spikes go the same way
	b.apply('|-heal|p1a: Milotic|211/283|[from] item: Leftovers'); assert.deepEqual([last().delta, last().now, last().up], ['+6.0%', '75%', true]); // 17 of 283 is 6.007: to one decimal "6.0%", as the client writes it
	b.apply('|-damage|p1a: Milotic|194/283|[from] Sandstorm'); assert.equal(last().delta, '\u22126.0%');
	b.apply('|-damage|p2a: Skarmory|52/100|[from] Recoil'); assert.equal(last().delta, '\u22126%');
	b.apply('|-damage|p1a: Milotic|159/283|[from] Leech Seed|[of] p2a: Skarmory'); assert.equal(last().delta, '\u221212.4%');
	// a loss with no cause given is said in the client's words, with its percent
	const said = () => S.history[S.history.length - 1].text;
	b.apply('|turn|2'); b.apply('|-damage|p1a: Milotic|89/283'); assert.equal(said(), 'Milotic lost 24.7% of its health!');
	b.apply('|-damage|p2a: Skarmory|27/100'); assert.equal(said(), 'The opposing Skarmory lost 25% of its health!');
	// all of it off one that still stands (Endure, a Focus Band) rises as 99%; a sliver rises as 0%
	b.apply('|-heal|p1a: Milotic|283/283|[silent]'); b.apply('|move|p2a: Skarmory|Drill Peck|p1a: Milotic'); e = b.apply('|-damage|p1a: Milotic|1/283'); assert.equal(e.num.rise, '\u221299%'); assert.equal(e.num.now, '1%');
	for (const r of S.history) if (r.num) assert.doesNotMatch(r.num.delta + r.num.now + r.num.rise, /\//, 'no HP figure in a damage figure');
});

test('the leaderboard: how the network is doing over recent games, and under it the last games one row a game; a name shows that player\'s games', () => {
	const file = new URL('../../engine/fixtures/board.json', here); if (!fs.existsSync(file)) return; // the recorded board is the engine's; without it there is nothing to hold this to
	const b = JSON.parse(fs.readFileSync(file)), f = boardFigures(b);
	assert.equal(f.games, b.games); assert.equal(f.won, b.losses, 'a game a visitor lost is one the network won'); assert.equal(f.lost, b.wins); assert.equal(f.won + f.lost + f.ties, f.games);
	assert.equal(f.points.length, b.rolling.length);
	// each point: the network's wins among the (at most) 20 games up to it: the engine's own count, which is also what the games themselves give
	const old = b.recent.slice().reverse();
	f.points.forEach((p, i) => { const w = old.slice(Math.max(0, i - 19), i + 1); assert.equal(p.n, w.length); assert.ok(Math.abs(p.rate - b.rolling[i].net / b.rolling[i].n) < 1e-9); assert.ok(Math.abs(p.rate - w.filter((r) => r.result === 'loss').length / w.length) < 1e-9); });
	// without the engine's count, and with the list cut short, it falls back to one less the visitors' share
	const cut = boardFigures({ ...b, recent: b.recent.slice(0, 10), rolling: b.rolling.map(({ net, ties, ...p }) => p) }); assert.ok(!cut.whole); assert.ok(Math.abs(cut.points[50].rate - (1 - b.rolling[50].rate)) < 1e-9);
	// the band is one standard error of a share of n games: wide while the games are few, and never outside 0 to 1
	assert.ok(f.points.every((p) => p.lo >= 0 && p.hi <= 1 && p.lo <= p.rate && p.hi >= p.rate)); const wide = (p) => p.hi - p.lo, two = boardFigures({ games: 24, wins: 12, losses: 12, recent: [], rolling: [{ at: 'a', n: 4, rate: 0.5 }, { at: 'b', n: 20, rate: 0.5 }] }).points;
	assert.ok(Math.abs(wide(two[0]) - 0.5) < 1e-9 && Math.abs(wide(two[1]) - 2 * Math.sqrt(0.25 / 20)) < 1e-9, 'a point standing on four games has a band of half the chart; one on twenty, under a quarter');
	// the change of checkpoint: at the first game played against the newer one
	assert.equal(f.changes.length, b.checkpoints.length - 1); const c = f.changes[0]; assert.equal(c.model, b.checkpoints[1].model); assert.equal(old[c.i].model, c.model); assert.notEqual(old[c.i - 1].model, c.model);
	const svg = boardChart(f); assert.ok(svg.includes(c.model) && svg.includes('class="band"') && svg.includes('class="few"') && svg.includes('class="rate"'));

	// THE HEADLINE says which checkpoint its games were against: a lineage's figure is not its newest checkpoint's unless the games were against that one
	assert.deepEqual(against(b), b.checkpoints.map((c) => [`${c.played} against`, c.model]), 'games against two checkpoints: how many against each');
	const oldOnly = { ...b, checkpoints: [{ ...b.checkpoints[0], played: 28 }], lines: [{ id: b.line, latest: { model: 'g165', games: 165000000 } }] };
	assert.deepEqual(against(oldOnly), [['all against', 'older'], ['none yet against', 'g165']], 'every game against the older checkpoint: said, and that the newest has none yet');
	assert.deepEqual(against({ ...oldOnly, lines: [] }, 'g165'), [['all against', 'older'], ['none yet against', 'g165']], 'the newest by the caller\'s word when the board does not say');
	assert.deepEqual(against({ ...oldOnly, checkpoints: [{ model: 'g165', played: 9 }] }), [['all against', 'g165']]); assert.deepEqual(against({ ...b, checkpoints: [] }), []);
	const headline = boardHtml(oldOnly).split('class="sum"')[1].split('class="seg"')[0]; assert.ok(headline.includes('all against <b>older</b>') && headline.includes('none yet against <b>g165</b>') && !headline.includes('class="lab"'), 'in the headline, in words of the headline\'s own size, not a small label');
	// THE LIST: every game the engine gives, newest first, one row each: when, who, who won, the turns or that it was given up, the checkpoint
	const html = boardHtml(b, { rows: 'all', you: b.recent[0].name }), rowsOf = (h) => h.split('<div class="gm ').slice(1);
	const rows = rowsOf(html); assert.equal(rows.length, b.recent.length); assert.ok(html.includes(`PokeZero won ${f.won} of ${f.games}`) && html.includes(`Last ${b.recent.length} games`));
	rows.forEach((r, i) => { const g = b.recent[i]; assert.ok(r.includes(`data-name="${g.name}"`) && r.includes(when(g.at)) && r.includes(g.end === 'forfeit' ? `gave up, ${g.turns}` : `${g.turns} turns`), `row ${i}`);
		assert.ok(r.includes(g.result === 'loss' ? 'lost' : g.result === 'win' ? 'won' : 'tie')); assert.equal(/class="g [nvt] b"/.test(r), g.engine === 'browser', 'a hollow mark: played in a browser'); assert.equal(r.startsWith(`${g.result === 'loss' ? 'n' : g.result === 'win' ? 'v' : 't'} you`), g.name === b.recent[0].name); });
	assert.ok(!html.includes('class="pl') && !html.includes('class="strip"'), 'no table of players, no strip of squares');
	assert.ok(html.includes('data-find') && !/sign|imperson|anyone can/i.test(html), 'a name can be typed; nothing is said about who may use a name');
	assert.ok(/played it again/.test(html)); assert.ok(!boardHtml({ ...b, recent: b.recent.filter((r) => r.engine === 'server') }, { rows: 'server' }).includes('played it again'));
	assert.ok(boardHtml({ ...b, games: 300 }).includes(`Last ${b.recent.length} of 300 games`), 'when there are more games than rows, it says how many of how many');
	{ const said = 'Games are checked to be legal before they count.', on = boardHtml(b, { rows: 'all', checked: true }), server = boardHtml({ ...b, recent: b.recent.filter((r) => r.engine === 'server') }, { rows: 'server', checked: true });
		assert.ok(on.includes(`<p class="fine">${said}</p>`) && !on.includes('played it again') && on.split('class="fine"').length === 2, 'where the page says its games are checked, the small print says that, once, in place of the older line');
		assert.ok(server.includes(said), 'and under the server\'s rows too'); assert.ok(!html.includes(said) && !boardHtml(b, { rows: 'all', checked: false }).includes(said), 'a page that does not say so shows nothing of it'); }
	// one lineage, one checkpoint: no row to choose and no checkpoint column
	assert.ok(!html.includes('data-line=')); assert.ok(!boardHtml({ ...b, checkpoints: b.checkpoints.slice(0, 1) }).includes('class="gh'), 'a lineage with one checkpoint has no heading');
	// with several checkpoints, which one a game was against is said in a heading over the games against it, wherever that changes down the list; no row says it
	{ const heads = html.split('<div class="gh lab">against <b>').slice(1).map((h) => h.split('</b>')[0]), want = b.recent.filter((g, i) => !i || g.model !== b.recent[i - 1].model).map((g) => g.model); assert.deepEqual(heads, want); assert.ok(want.length >= 2); assert.ok(!html.includes('<span class="ck">'));
		const under = html.split('<div class="gh lab">against <b>').slice(1).map((h) => h.split('<div class="gm ').length - 1); let k = 0; want.forEach((m, j) => { for (let n = 0; n < under[j]; n++) assert.equal(b.recent[k++].model, m, 'each game stands under its own checkpoint'); }); assert.equal(k, b.recent.length); }
	const chooser = boardHtml(b, { lines: [{ id: 'g', name: 'PokeZero', facts: '165M games · 42 MB' }, { id: 'x', name: 'Another', facts: '40M games' }] }); assert.ok(chooser.includes('data-line="x"') && chooser.includes('165M games · 42 MB'));

	// ONE PLAYER: by a press on a name or by typing it. From the list in hand when the engine's answer has no `player` (as the server matches names: letters and digits, any case)
	const who = b.recent[0].name, mine = b.recent.filter((r) => r.name === who), p = playerOf(b, ` ${who.toUpperCase()}. `);
	assert.equal(p.name, who); assert.equal(p.games, mine.length); assert.equal(p.wins + p.losses + p.ties, p.games); assert.equal(p.wins, mine.filter((r) => r.result === 'win').length); assert.deepEqual(p.rows, mine);
	const one = boardHtml(b, { name: who, you: who }); assert.equal(rowsOf(one).length, mine.length); assert.ok(one.includes(`${p.wins} won, ${p.losses} lost`) && one.includes(`of ${p.games}`) && one.includes('data-name=""') && one.includes('All games') && one.includes('class="pname you"'));
	assert.ok(!one.includes('class="who"') && !one.includes('class="chart"'), 'that player\'s rows carry no name, and the chart is the lineage\'s, not theirs');
	// from the engine's own answer when it gives one: its record counts every game of that name, not only the rows it sends
	const served = boardHtml({ ...b, recent: mine.slice(0, 5), player: { name: who, games: 40, wins: 11, losses: 28, ties: 1 } }, { name: 'whatever was typed' }); assert.ok(served.includes('11 won, 28 lost, 1 tied of 40') && served.includes('Last 5 of 40 games') && served.includes(`class="pname ">${who}`)); assert.equal(rowsOf(served).length, 5);
	const none = boardHtml({ ...b, recent: [], player: { name: 'Nobody', games: 0, wins: 0, losses: 0, ties: 0 } }, { name: 'Nobody' }); assert.ok(none.includes('No games under that name.') && none.includes('All games') && rowsOf(none).length === 0);
	assert.equal(playerOf(b, '').games, 0); assert.equal(playerOf(b, 'no such player').games, 0);
	// names are typed by visitors: they are drawn as text
	const bad = boardHtml({ ...b, recent: [{ ...b.recent[0], name: '<img src=x onerror=1>' }] }); assert.ok(!bad.includes('<img src=x')); assert.ok(bad.includes('&lt;img src=x'));
	assert.ok(boardHtml({ ...b, games: 0, recent: [], rolling: [] }).includes('No games yet'));
});

test('a model is told by its facts and no sentence: games of self-play, the download, its score against Foul Play, the date of its sets', () => {
	assert.equal(megabytes(42288924), '42 MB'); assert.equal(megabytes(8400000), '8.4 MB'); assert.equal(trained(165000000), '165M games'); assert.equal(trained(0), ''); assert.equal(count(1999), '1,999'); assert.equal(count(40000000), '40M');
	assert.equal(setsDate('2026-04-16'), 'April 2026'); assert.equal(setsDate('2025-11'), 'November 2025'); assert.equal(setsDate(''), ''); assert.equal(setsDate(null), ''); assert.equal(setsDate('soon'), '');
	const g = (state, where = 'device', more = {}) => ({ id: 'g', name: 'PokeZero', line: 'A SENTENCE THAT MUST NOT SHOW', checkpoint: { model: 'g165', games: 165000000 }, parameters: null, score: null, meta: null, where, ...(where === 'device' ? { bytes: 42288924, state, has: state === 'newer' ? 'older' : undefined, from: 'this site' } : {}), ...more });
	const full = g('absent', 'device', { score: { against: 'Foul Play', wins: 1491, games: 1999, rate: 0.746, by: 'training' }, meta: { format: 'gen3randombattle', date: '2026-04-16', commit: 'abc' } });
	// the four facts, in order; one not known is said to be being measured (the score) or left out (the date), never guessed
	assert.deepEqual(facts(full).map((f) => [f.n, f.k, f.more || '']), [['165M', 'games of self-play', ''], ['42 MB', 'download', ''], ['74.6%', 'vs Foul Play', '1,999 games'], ['April 2026', 'Gen 3 random battle sets', '']]);
	assert.deepEqual(facts(g('absent')).map((f) => [f.n, f.k, !!f.dim]), [['165M', 'games of self-play', false], ['42 MB', 'download', false], ['being measured', 'vs Foul Play', true]]);
	assert.deepEqual(facts(g('kept', 'server')).map((f) => f.k), ['games of self-play', 'vs Foul Play'], 'a model that plays on a server has no download to state');
	assert.equal(factsLine(full), '165M games · 42 MB · 74.6% vs Foul Play · April 2026 sets'); assert.equal(factsLine(g('absent')), '165M games · 42 MB');
	assert.ok(needsFetch(g('absent'))); assert.ok(!needsFetch(g('kept'))); assert.ok(!needsFetch(g('newer')), 'an older checkpoint still plays'); assert.ok(!needsFetch(g('kept', 'server')), 'a model on a server is never fetched'); assert.ok(!needsFetch(null));
	assert.equal(playing(g('kept')), 'g165'); assert.equal(playing(g('newer')), 'older', 'until it is updated, the kept checkpoint plays');
	const offer = offerHtml(full); assert.ok(/Download · 42 MB/.test(offer) && /From this site\./.test(offer) && /Kept on this device until you remove it/.test(offer) && /Not now/.test(offer) && offer.includes('74.6%') && offer.includes('1,999 games') && offer.includes('April 2026') && offer.includes('g165'));
	assert.ok(offerHtml(g('absent')).includes('being measured') && !offerHtml(g('absent')).includes('%</b>'));
	const noSource = offerHtml(g('absent', 'device', { from: undefined })); assert.ok(!/From /.test(noSource) && /Kept on this device/.test(noSource), 'no source given: none is said');
	const update = offerHtml(g('newer'), { mode: 'update' }); assert.ok(/An update is out/.test(update) && /Takes the place of older/.test(update) && /Update · 42 MB/.test(update) && /Play older/.test(update));
	assert.deepEqual(progressOf(g('absent'), { received: 18200000, total: 42288924 }), { got: '18.2', total: '42.3', width: '43.0%' }); assert.deepEqual(progressOf(g('absent'), {}), { got: '0.0', total: '42.3', width: '0.0%' }); assert.deepEqual(progressOf(g('absent'), { received: 99e6, total: 42288924 }), { got: '99.0', total: '42.3', width: '100.0%' }); assert.deepEqual(progressOf(null, {}), { got: '0.0', total: '0.0', width: '0.0%' }); // the strip's three figures, from one place: what has come, the whole, the bar
	{ const l = g('absent'), k = stripKey(l, { received: 1, total: 42288924, keep: 'the 10M' }); assert.equal(k, stripKey(l, { received: 30e6, total: 42288924, keep: 'the 10M' })); // a strip is its download's own whatever has come: the same network, whole and words
		for (const other of [stripKey({ ...l, id: 'other' }, { total: 42288924, keep: 'the 10M' }), stripKey(l, { total: 50e6, keep: 'the 10M' }), stripKey(l, { total: 42288924 }), stripKey(l, { total: 42288924, keep: 'the 47M' })]) assert.notEqual(k, other);
		assert.ok(offerHtml(l, { mode: 'progress', received: 1, total: 42288924, keep: 'the 10M' }).includes(` data-strip="${k}"`) && !offerHtml(l, { mode: 'failed' }).includes('data-strip')); }
	const run = offerHtml(g('absent'), { mode: 'progress', received: 18200000, total: 42288924 }); assert.ok(/<b>18\.2<\/b> of 42\.3 MB/.test(run) && /width:43\.0%/.test(run) && /Cancel/.test(run));
	assert.ok(/did not arrive\. It could not be reached\./.test(offerHtml(g('absent'), { mode: 'failed', code: 'unreachable' })));
	const eg = { id: 'x', name: 'Another <b>', checkpoint: { model: 'x40', games: 40000000 }, bytes: 18400000, where: 'device', state: 'absent', score: null, meta: null, example: true };
	const list = modelsHtml([g('newer'), eg], 'g'); assert.ok(/Update out · has older/.test(list) && /Update · 42 MB/.test(list) && /Remove/.test(list) && /Playing/.test(list));
	assert.ok(/Example, not a real model/.test(list) && /Not on this device/.test(list) && /Download · 18 MB/.test(list) && /Play this/.test(list)); assert.ok(list.includes('Another &lt;b&gt;') && !list.includes('Another <b>'));
	const server = modelsHtml([g('kept', 'server'), eg], 'x'); assert.ok(!/class="ml[^"]*"><span class="hd"><span class="t">PokeZero</.test(server) && (server.match(/class="ml /g) || []).length === 1 && !/server|undefined/i.test(server), 'one that plays on a server is not a visitor\'s choice: it is not listed');
	assert.deepEqual(runsOn('browser'), { words: 'runs on this device', label: 'on this device', dev: false }); assert.ok(!('label' in runsOn('server')) && !('label' in runsOn('replay'))); assert.ok(runsOn('server').dev && /development/.test(runsOn('server').words) && runsOn('replay').dev && /development/.test(runsOn('replay').words)); assert.equal(runsOn(undefined).words, '');
	// no sentence about the model anywhere: not the engine's, not ours
	for (const h of [offer, update, list, server, offerHtml(g('absent'))]) { assert.ok(!h.includes('SENTENCE'), 'the entry\'s sentence is not shown'); assert.ok(!/<p>/.test(h), 'no paragraph of prose'); assert.ok(!/Taught|from nothing|leaderboard/i.test(h)); }
});

test('a forme that is another Pokemon in all but name is called by its forme; the lines keep their own words', () => {
	const b = createBattle(); for (const l of ['|player|p1|Trainer 9150', '|player|p2|PokeZero', '|teamsize|p1|6', '|teamsize|p2|6', '|start', '|switch|p1a: Deoxys|Deoxys-Attack, L73|201/201', '|switch|p2a: Deoxys|Deoxys-Speed, L76|100/100', '|turn|1']) b.apply(l);
	const mine = b.state.sides.p1.mons[0], theirs = b.state.sides.p2.mons[0];
	assert.equal(mine.name, 'Deoxys'); assert.equal(called(mine), 'Deoxys-Attack'); assert.equal(called(theirs), 'Deoxys-Speed');
	const c = createBattle(); for (const l of ['|player|p1|Trainer 9150', '|player|p2|PokeZero', '|start', '|switch|p1a: Castform|Castform, L80|200/200', '|switch|p2a: Ho-Oh|Ho-Oh, L70|100/100', '|-formechange|p1a: Castform|Castform-Rainy', '|turn|1']) c.apply(l);
	assert.equal(called(c.state.sides.p1.mons[0]), 'Castform', 'a look that comes and goes is not its name'); assert.equal(called(c.state.sides.p2.mons[0]), 'Ho-Oh');
	const d = createBattle(); for (const l of ['|player|p1|Trainer 9150', '|player|p2|PokeZero', '|start', '|switch|p1a: Unown|Unown-Q, L100|200/200', '|switch|p2a: Nidoran-F|Nidoran-F, L90|100/100']) d.apply(l);
	assert.equal(called(d.state.sides.p1.mons[0]), 'Unown', 'a letter is not another Pokemon'); assert.equal(called(d.state.sides.p2.mons[0]), 'Nidoran-F');
	assert.equal(called(null), '');
});

test('a line of the screen\'s own (a choice refused for something he could not know) is kept under its turn, on his side, and is no turning point\'s line', () => {
	const b = createBattle(); b.state.me = 'p1';
	for (const l of ['|player|p1|Visitor|1|', '|player|p2|PokeZero|2|', '|teamsize|p1|6', '|teamsize|p2|6', '|gen|3', '|start', '|switch|p1a: Snorlax|Snorlax, L71, F|345/345', '|switch|p2a: Dugtrio|Dugtrio, L79, F|100/100', '|turn|1']) b.apply(l);
	b.said('Snorlax is held by Arena Trap and cannot switch.', 'you');
	const rows = b.state.history.filter((r) => r.kind === 'refused');
	assert.equal(rows.length, 1); assert.equal(rows[0].turn, 1); assert.equal(rows[0].side, 'you'); assert.equal(rows[0].text, 'Snorlax is held by Arena Trap and cannot switch.');
	assert.equal(b.story(1), ''); // nothing else has happened in the turn: the refusal is not its line
	b.apply('|move|p1a: Snorlax|Curse|p1a: Snorlax'); assert.match(b.story(1), /Curse/); assert.doesNotMatch(b.story(1), /cannot switch/);
});

test('how a move does against a Pokemon is the simulator\'s own answer: every type against every pair of types, and what stops a move outright', () => {
	const truth = JSON.parse(fs.readFileSync(new URL('./fixtures/chart.truth.json', here)));
	assert.match(truth.from, /f76228a1354b5d0f307ca2d16101294ad3a2308b/, 'the answers are the pinned simulator\'s');
	// every attacking type against every type and every pair of types: 17 x 153 answers, by the simulator's own functions
	let n = 0; const seen = new Set();
	for (const [atk, row] of Object.entries(truth.pairs)) for (const [types, x] of Object.entries(row)) { assert.equal(chart(atk, types.split('/')), x, `${atk} against ${types}`); assert.equal(chart(atk, types.split('/').reverse()), x, `${atk} against ${types}, the other way round`); n++; seen.add(x); }
	assert.equal(n, 17 * 153); assert.deepEqual([...seen].sort((a, b) => a - b), [0, 0.25, 0.5, 1, 2, 4], 'every answer there is comes up');
	// one-turn battles on the simulator: whether it let the move land, with the ability known
	const mon = (species, ability, more) => ({ species, ability: ability || '', status: '', ...more });
	let stopped = 0; for (const b of truth.battles) { const v = versus(moveInfo(b.move), mon(b.target, b.ability)); assert.equal(!!(v && v.x === 0), b.stopped, `${b.move} on ${b.target} (${b.types}, ${b.ability}): the simulator ${b.stopped ? 'stopped it' : 'let it land'}: ${b.lines.join(' ')}`); if (b.stopped) stopped++; }
	assert.ok(truth.battles.length >= 46 && stopped >= 28 && truth.battles.length - stopped >= 14, `${truth.battles.length} battles, ${stopped} stopped`);
	// the tiers, and nothing said where the chart says 1
	const x = (move, species, ability, more) => versus(moveInfo(move), mon(species, ability, more));
	assert.deepEqual(x('icebeam', 'Flygon'), { x: 4, by: '', unless: [] }); assert.deepEqual(x('surf', 'Arcanine'), { x: 2, by: '', unless: [] });
	assert.deepEqual(x('surf', 'Blastoise'), { x: 0.5, by: '', unless: [] }); assert.deepEqual(x('gigadrain', 'Skarmory'), { x: 0.25, by: '', unless: [] });
	assert.equal(x('surf', 'Snorlax'), null, 'at 1 nothing is said'); assert.equal(x('swordsdance', 'Gengar'), null, 'a move not aimed at it'); assert.equal(x('spikes', 'Skarmory'), null); assert.equal(x('rest', 'Gengar'), null);
	// Hidden Power by the type it deals; Weather Ball by the weather
	assert.equal(x('hiddenpowerfire', 'Skarmory').x, 2); assert.equal(x('hiddenpowergrass', 'Swampert').x, 4); assert.equal(x('hiddenpowerground', 'Skarmory').x, 0);
	assert.equal(versus(moveInfo('weatherball'), mon('Gengar')).x, 0, 'Normal with no weather'); assert.equal(versus(moveInfo('weatherball'), mon('Skarmory'), 'SunnyDay').x, 2); assert.equal(versus(moveInfo('weatherball'), mon('Arcanine'), 'RainDance').x, 2);
	// a set amount and a one-hit knockout: only whether it lands
	assert.equal(x('seismictoss', 'Tyranitar'), null); assert.equal(x('seismictoss', 'Gengar').x, 0); assert.equal(x('nightshade', 'Snorlax').x, 0); assert.equal(x('superfang', 'Aggron'), null); assert.equal(x('fissure', 'Aggron'), null, 'a knockout is not "super effective"'); assert.equal(x('fissure', 'Skarmory').x, 0);
	// a status move: nothing, unless a type stops it or the Pokemon already has a status
	assert.equal(x('toxic', 'Snorlax'), null); assert.equal(x('toxic', 'Skarmory').x, 0); assert.equal(x('willowisp', 'Charizard').x, 0); assert.equal(x('thunderwave', 'Swampert').x, 0); assert.equal(x('thunderwave', 'Jolteon'), null, 'in Gen 3 an Electric type can be paralysed, and Volt Absorb does not take a status move');
	assert.equal(x('leechseed', 'Venusaur').x, 0); assert.equal(x('glare', 'Gengar').x, 0); assert.equal(x('sandattack', 'Skarmory'), null, 'a status move of the Ground type lands on a Flying type');
	assert.deepEqual(x('toxic', 'Snorlax', '', { status: 'par' }), { x: 0, by: '', unless: [], has: 'par' }); assert.equal(x('confuseray', 'Snorlax', '', { status: 'par' }), null, 'confusion is not a status');
	// ONLY WHAT THE SCREEN KNOWS. An ability seen, or the one every set of the species has (its card names it in brackets), counts
	assert.deepEqual(x('earthquake', 'Gengar'), { x: 0, by: 'Levitate', unless: [] }, 'every Gengar has Levitate, and its card says so');
	assert.deepEqual(x('thunderbolt', 'Lanturn'), { x: 0, by: 'Volt Absorb', unless: [] }); assert.deepEqual(x('flamethrower', 'Snorlax', 'Thick Fat'), { x: 0.5, by: 'Thick Fat', unless: [] });
	// one it only MAY have does not: the chart's answer stands, and the ability is named as what would stop it
	assert.deepEqual(SPECIES.Mantine[4], ['Swift Swim', 'Water Absorb'], 'the one species of the format whose sets leave open an ability that stops a move');
	assert.deepEqual(x('surf', 'Mantine'), { x: 0.5, by: '', unless: ['Water Absorb'] }); assert.deepEqual(x('surf', 'Mantine', 'Swift Swim'), { x: 0.5, by: '', unless: [] }); assert.deepEqual(x('surf', 'Mantine', 'Water Absorb'), { x: 0, by: 'Water Absorb', unless: [] });
	assert.equal(x('flamethrower', 'Snorlax'), null, 'Thick Fat not seen: nothing is halved, and nothing said');
	// its types AS THEY STAND: a changed type, a Transform
	assert.equal(x('earthquake', 'Kecleon', 'Color Change', { types: ['Flying'] }).x, 0); assert.equal(x('surf', 'Kecleon', 'Color Change', { types: ['Fire'] }).x, 2);
	const ditto = mon('Ditto', 'Limber', { look: 'Skarmory', types: ['Steel', 'Flying'], tf: { target: mon('Skarmory', '') } }); assert.equal(versus(moveInfo('earthquake'), ditto).x, 0); assert.equal(versus(moveInfo('flamethrower'), ditto).x, 2);
	assert.equal(versus(moveInfo('surf'), mon('Arcanine', '', { fainted: true })), null);
});

test('a critical hit\'s figure is marked: the line before the damage says so, and only that hit carries it', () => {
	const { S, out } = script(['|switch|p1a: Claydol|Claydol, L80|230/230', '|switch|p2a: Butterfree|Butterfree, L85|100/100', '|turn|1',
		'|move|p2a: Butterfree|Hidden Power|p1a: Claydol', '|-crit|p1a: Claydol', '|-damage|p1a: Claydol|142/230', '|move|p1a: Claydol|Psychic|p2a: Butterfree', '|-damage|p2a: Butterfree|40/100',
		'|turn|2', '|move|p2a: Butterfree|Hidden Power|p1a: Claydol', '|-crit|p1a: Claydol', '|-activate|p1a: Claydol|Substitute|[damage]', '|move|p1a: Claydol|Psychic|p2a: Butterfree', '|-damage|p2a: Butterfree|10/100']);
	const hits = flat(out).filter((e) => e.kind === 'damage'), notes = flat(out).filter((e) => e.kind === 'note' && e.tag === 'crit');
	assert.equal(notes.length, 2); assert.equal(hits.length, 3);
	assert.equal(hits[0].crit, true, 'the hit after "A critical hit" is the critical one'); assert.equal(hits[0].num.crit, true);
	assert.ok(!hits[1].crit && !hits[1].num.crit, 'the next hit is not');
	assert.ok(!hits[2].crit && !hits[2].num.crit, 'a critical hit that a substitute took marks no figure, and not the next Pokemon\'s');
	const figures = S.history.filter((r) => r.num).map((r) => !!r.num.crit); assert.deepEqual(figures, [true, false, false], 'the history\'s figures: the first is marked, the others are not');
});

test('the times of how a move does are never a decimal: nothing at 1, a whole number above it, a fraction below (an eighth too: Thick Fat halves a quarter)', () => {
	assert.deepEqual([0, 0.125, 0.25, 0.5, 1, 2, 4].map(timesText), ['0\u00d7', '\u215b\u00d7', '\u00bc\u00d7', '\u00bd\u00d7', '', '2\u00d7', '4\u00d7']);
	// every value the rule can give: each attacking type against every pair of types in the simulator's chart, as it is and halved by Thick Fat
	const truth = JSON.parse(fs.readFileSync(new URL('./fixtures/chart.truth.json', import.meta.url))), seen = new Set(); let n = 0;
	for (const row of Object.values(truth.pairs)) for (const x of Object.values(row)) { for (const y of [x, x / 2]) { const t = timesText(y); n++; seen.add(t); assert.match(t, /^(|(0|\u215b|\u00bc|\u00bd|2|4)\u00d7)$/, `${y} reads "${t}"`); } }
	assert.ok(n > 5000, String(n)); assert.deepEqual([...seen].sort(), ['', '0\u00d7', '2\u00d7', '4\u00d7', '\u00bc\u00d7', '\u00bd\u00d7', '\u215b\u00d7'].sort());
	// and through the model: an Ice move on a Walrein, whose every set has Thick Fat
	const { S } = script(['|switch|p1a: Milotic|Milotic, L80, F|283/283', '|switch|p2a: Walrein|Walrein, L80, M|100/100', '|turn|1']), foe = S.sides.p2.mons.find((m) => m.active) || S.sides.p2.mons[0];
	const e = versus(moveInfo('Ice Beam'), foe, ''); assert.equal(e.x, 0.125); assert.equal(e.by, 'Thick Fat'); assert.equal(timesText(e.x), '\u215b\u00d7'); assert.equal(versus(moveInfo('Surf'), foe, '').x, 0.5);
});

test('a lettered Unown is an Unown: the format deals it as "Unown-J", and it has Unown\'s types, figures and only ability', () => {
	const { S } = script(['|switch|p1a: Rhydon|Rhydon, L80, F|299/299', '|switch|p2a: Unown|Unown-J, L100|100/100', '|turn|1']), foe = S.sides.p2.mons.find((m) => m.active) || S.sides.p2.mons[0];
	assert.equal(foe.species, 'Unown-J'); assert.equal(called(foe), 'Unown', 'a form with no row of its own is called by its name');
	assert.deepEqual(typesOf(foe), ['Psychic']); assert.equal(soleAbility(foe), 'Levitate'); assert.equal(speciesInfo('Unown-Exclamation').sprite, 'unown');
	const eq = versus(moveInfo('Earthquake'), foe, ''); assert.equal(eq.x, 0); assert.equal(eq.by, 'Levitate'); assert.equal(versus(moveInfo('Thunderbolt'), foe, ''), null, 'at 1 there is nothing to say');
	assert.ok(workedOut(foe), 'its figures are worked out from Unown\'s row');
	// a form that HAS a row keeps its own: Deoxys-Speed is not Deoxys, and Ho-Oh is not "Ho"
	assert.notDeepEqual(SPECIES['Deoxys-Speed'][2], SPECIES.Deoxys[2]); assert.equal(speciesInfo('Ho-Oh').sprite, SPECIES['Ho-Oh'][1]);
});

test('a checkpoint is called by the title its lineage gives, and by its id where none is given; its full name is said once, as a link only to an https address', () => {
	const l = (ck = {}, more = {}) => ({ id: 'g', name: 'PokeZero', checkpoint: { model: 'g165', games: 165000000, ...ck }, parameters: null, score: null, meta: null, where: 'device', bytes: 42288924, state: 'absent', from: 'this site', ...more });
	const T = { title: 'Gen 3 \u00b7 10M', name: 'gen3-rb-2026-04-v5-10m', url: 'https://huggingface.co/scottfitz/pokezero' }, titled = l(T), plain = l();
	assert.equal(titleOf(titled), 'Gen 3 \u00b7 10M'); assert.equal(titleOf(plain), 'g165'); assert.equal(titleOf(titled, 'older'), 'older', 'an older checkpoint with no title keeps its id'); assert.equal(titleOf(l(T, { titles: { older: 'Gen 3 \u00b7 early' } }), 'older'), 'Gen 3 \u00b7 early'); assert.equal(titleOf(null, 'g9'), 'g9'); assert.equal(titleOf(null), '');
	assert.deepEqual(titlesOf([titled, l({ model: 'x40' }, { id: 'x', titles: { x10: 'Ten' } })]), { g165: 'Gen 3 \u00b7 10M', x10: 'Ten' }); assert.deepEqual(titlesOf(null), {}); assert.deepEqual(titlesOf([plain]), {});
	// the panel: the title where the id stood, and the full name once, as a link
	const offer = offerHtml(titled), link = '<a class="pub" href="https://huggingface.co/scottfitz/pokezero" target="_blank" rel="noopener">gen3-rb-2026-04-v5-10m</a>';
	assert.ok(offer.includes('<span class="lab ckl">Gen 3 \u00b7 10M</span>') && !offer.includes('g165') && offer.split(link).length === 2, 'the offer');
	assert.ok(offerHtml(plain).includes('<span class="lab ckl">g165</span>') && !offerHtml(plain).includes('class="pub"'), 'no title given: the id, and no name');
	assert.ok(offerHtml(titled, { mode: 'progress', received: 1e6, total: 42288924 }).includes('<span class="lab">Gen 3 \u00b7 10M</span>') && !offerHtml(titled, { mode: 'progress' }).includes('g165'), 'the download strip');
	const update = offerHtml(l(T, { state: 'newer', has: 'older' }), { mode: 'update' }); assert.ok(update.includes('Takes the place of older on this device.') && update.includes('>Play older<') && update.split(link).length === 2);
	const upT = offerHtml(l(T, { state: 'newer', has: 'older', titles: { older: 'Gen 3 \u00b7 early' } }), { mode: 'update' }); assert.ok(upT.includes('Takes the place of Gen 3 \u00b7 early on this device.') && upT.includes('>Play Gen 3 \u00b7 early<'));
	const list = modelsHtml([l(T, { state: 'kept' })], 'g'); assert.ok(list.includes('<span class="lab ckl">Gen 3 \u00b7 10M</span>') && list.split(link).length === 2 && !list.includes('g165'), 'the Models list');
	assert.ok(modelsHtml([l(T, { state: 'newer', has: 'older' })], 'g').includes('Update out \u00b7 has older'));
	// an address that is not https is never made a link; what is given is escaped
	for (const url of ['javascript:alert(1)', 'http://example.com/x', 'https://a.b/"onmouseover="x', '', undefined]) { const h = offerHtml(l({ ...T, url })); assert.ok(!h.includes('<a ') && h.includes('<span class="pub">gen3-rb-2026-04-v5-10m</span>'), String(url)); }
	const odd = offerHtml(l({ title: '<b>x</b>', name: '<i>n</i>', url: T.url })); assert.ok(!odd.includes('<b>x</b>') && !odd.includes('<i>n</i>') && odd.includes('&lt;b&gt;x&lt;/b&gt;'));
	// the board: its headline, its chart's mark and its rows
	const file = new URL('../../engine/fixtures/board.json', import.meta.url); if (!fs.existsSync(file)) return;
	const b = JSON.parse(fs.readFileSync(file)), ids = boardHtml(b), named = boardHtml(b, { titles: titlesOf([titled]) }), newest = b.checkpoints[b.checkpoints.length - 1].model, old = b.checkpoints[0].model; assert.equal(newest, 'g165');
	assert.ok(ids.includes(`<span class="ag">29 against <b>${newest}</b></span>`) && ids.includes(`<div class="gh lab">against <b>${newest}</b></div>`), 'with no titles the ids stand');
	assert.ok(named.includes('<span class="ag">29 against <b>Gen 3 \u00b7 10M</b></span>') && named.includes('<div class="gh lab">against <b>Gen 3 \u00b7 10M</b></div>') && named.includes('>Gen 3 \u00b7 10M</text>') && !named.includes(`>${newest}<`), 'the title in the headline, the list\'s heading and the chart\'s mark');
	assert.ok(named.includes(`against <b>${old}</b>`) && named.includes(`<div class="gh lab">against <b>${old}</b></div>`), 'an older checkpoint with no title keeps its id');
	// a long title's mark on the chart is written to the LEFT of its line where it would run off the chart's right edge
	const long = boardHtml(b, { titles: { [newest]: 'Gen 3 \u00b7 Apr 2026 \u00b7 10M' } }); assert.ok(/text-anchor="end">Gen 3 \u00b7 Apr 2026 \u00b7 10M<\/text>/.test(long) && !/text-anchor="end">g1/.test(ids), 'a long mark turns to the left; a short one does not');
	assert.ok(boardHtml({ ...b, checkpoints: b.checkpoints.map((c) => (c.model === old ? { ...c, title: 'Early' } : c)) }).includes('against <b>Early</b>'), 'the board\'s own answer may give a title');
});

test('sound: the effects\' level is a gain over the one they have always had, held between nothing and that', async () => {
	const { createSound, musicLaw } = await import('../sound.js');
	const snd = createSound({ cry: () => '' });
	assert.equal(snd.state().effects, 1, 'one who has set none: as ever');
	assert.equal(musicLaw(100), 1, '100 is exactly as ever');
	snd.effectsLevel(musicLaw(50)); assert.ok(Math.abs(snd.state().effects - 0.3162) < 0.001, '50 is 10 dB less');
	snd.effectsLevel(0); assert.equal(snd.state().effects, 0); assert.equal(snd.play('hit'), false, 'at nothing no effect is made');
	snd.effectsLevel(7); assert.equal(snd.state().effects, 1, 'never above the loudness they have');
	snd.effectsLevel(-1); assert.equal(snd.state().effects, 0);
	snd.effectsLevel('x'); assert.equal(snd.state().effects, 1, 'a figure that is none leaves them as ever');
	for (const p of [0, 5, 20, 35, 50, 90, 100]) assert.ok(musicLaw(p) >= 0 && musicLaw(p) <= 1 && (p === 0) === (musicLaw(p) === 0), `the law at ${p}`);
});

// The play breakdown as data (breakdown.js): the engine's own lists for the five recorded battles, taken event by
// event as its stream gives them.
test('the play breakdown: the stream is kept as it arrives, and its counts are the engine\'s own', async () => {
	const BD = await import('../breakdown.js');
	const head = (e) => ({ rqid: e.rqid, turn: e.turn, decision: e.decision, forced: e.forced, ...(e.only ? { only: true } : {}), his: e.his, pick: e.pick, matched: e.matched, before: e.before });
	let lists = 0, entries = 0, solo = 0; const said = new Set();
	for (const id of ['win', 'loss-short', 'loss-trapped', 'loss-odds', 'loss-form-change']) {
		const f = JSON.parse(fs.readFileSync(new URL(`../../engine/fixtures/${id}.json`, here), 'utf8')), { entries: E, summary } = f.breakdown; lists++; entries += E.length;
		let b = BD.take(null, { type: 'choices', n: E.length, choices: E.map(head) });
		assert.ok(BD.isOn(b), `${id}: every choice has his chance from his seat`); assert.equal(b.over, false);
		// when the battle ends: which matched is known, and nothing else is counted
		const ones = E.filter((e) => e.only).length; solo += ones; assert.equal(ones, summary.only, `${id}: the entries marked as one option are the summary's`);
		let c = BD.counts(b); assert.equal(c.n, summary.n - summary.only, `${id}: the choices counted are those with more than one option`); assert.equal(c.only, summary.only, `${id}: the others are known at once`); assert.equal(c.same, summary.matched, `${id}: matched at once`); assert.equal(c.busy, E.length - ones); assert.equal(c.below + c.above + c.close + c.luck + c.lost, 0);
		assert.deepEqual(BD.seatMarks(b, []).map((m) => m.chance), E.map((e) => e.before), `${id}: the chart's marks are his chance at each request`);
		E.forEach((e, k) => { b = BD.take(b, { type: 'entry', k: k + 1, n: E.length, entry: e }); assert.equal(BD.counts(b).busy, E.slice(k + 1).filter((x) => !x.only).length); });
		b = BD.take(b, { type: 'done', summary }); c = BD.counts(b);
		assert.deepEqual([c.n, c.only, c.same, c.below, c.above, c.close, c.lost, c.busy], [summary.n - summary.only, summary.only, summary.matched, summary.below, summary.above, summary.none, summary.couldNot, 0], `${id}: the counts are the summary's`);
		assert.equal(c.same + c.below + c.above + c.close + c.lost, c.n, `${id}: every choice with more than one option is counted once`);
		assert.equal(c.luck, E.filter((e) => e.lucky).length); assert.ok(b.over);
		const cs = BD.cells(b); assert.ok(cs.length <= 4);
		if (summary.above) assert.ok(cs.some((x) => x.k === 'above'), `${id}: a choice graded above the pick has a cell`);
		for (const x of cs) { assert.ok(x.k === 'luck' ? BD.lucky(x.e) : !x.e.matched); assert.ok(!BD.only(x.e), `${id}: no cell is a choice with one option`); }
		for (const e of b.list) { assert.ok(BD.only(e) ? BD.kind(e) === '' : ['same', 'below', 'above', 'close'].includes(BD.kind(e))); assert.ok(BD.tip(e).length > 0); assert.match(BD.pts(BD.worth(e)), /^[+\u2212]\d+$/); }
		// a choice with one option: no figure, no grade, no luck, no mark; its words by what it was
		for (const e of b.list.filter(BD.only)) { assert.equal(e.state, 'only'); assert.equal(BD.lucky(e), false); assert.equal(BD.luck(e), null); assert.deepEqual(BD.shown(e), { his: null, pick: null, worth: 0, after: null, luck: null });
			assert.equal(BD.onlyWords(e), e.his.kind === 'switch' ? 'Your only Pok\u00e9mon left.' : 'Your only move.'); assert.equal(BD.tip(e), e.his.kind === 'switch' ? 'your only Pok\u00e9mon left' : 'your only move'); said.add(`${e.his.kind}${e.forced ? ' forced' : ''}`); }
		for (const t of new Set(E.map((e) => e.turn))) { const of = BD.ofTurn(b, t); assert.ok(of.length >= 1); assert.ok(!of[0].forced || of.every((e) => e.forced), `${id} turn ${t}: the turn's own choice comes first`); }
	}
	assert.deepEqual([lists, entries, solo, [...said].sort()], [5, 136, 10, ['move', 'switch forced']]);
	// the recorded win's last turn: graded below the pick, and luck's (his critical hit won it). Both stand.
	const win = JSON.parse(fs.readFileSync(new URL('../../engine/fixtures/win.json', here), 'utf8')).breakdown.entries, t26 = win.filter((e) => e.turn === 26).pop();
	assert.equal(BD.kind(t26), 'below'); assert.ok(BD.lucky(t26)); assert.equal(BD.pts(t26.worth), '\u221246'); assert.equal(BD.pts(t26.luck), '+65'); assert.equal(BD.luckWords(t26.marks), 'Your critical hit');
	assert.equal(BD.tip(t26), 'blunder \u221246; luck +65, your critical hit');
});
test('the play breakdown: a choice with one option is said at once, counted apart, and never graded, marked or called luck', async () => {
	const BD = await import('../breakdown.js');
	const ch = (rqid, turn, more = {}) => ({ rqid, turn, decision: 0, forced: false, his: { kind: 'move', name: 'Struggle' }, pick: { kind: 'move', name: 'Struggle' }, matched: true, before: 0.4, ...more });
	const choices = [ch(1, 1, { his: { kind: 'move', name: 'Surf' }, pick: { kind: 'move', name: 'Surf' } }), ch(2, 2, { only: true }), ch(3, 3, { only: true, forced: true, decision: 1, his: { kind: 'switch', name: 'Milotic' }, pick: { kind: 'switch', name: 'Milotic' } }), ch(4, 4, { matched: false, his: { kind: 'move', name: 'Surf' }, pick: { kind: 'move', name: 'Ice Beam' } }), ch(5, 5)];
	let b = BD.take(null, { type: 'choices', choices });
	assert.deepEqual(b.list.map((e) => e.state), ['working', 'only', 'only', 'working', 'working'], 'known when the battle ends, before any entry');
	let c = BD.counts(b); assert.deepEqual([c.n, c.only, c.same, c.busy], [3, 2, 2, 3], 'Matched 2 of 3; 2 with no choice; three to work out');
	assert.deepEqual(b.list.map(BD.kind), ['same', '', '', '', 'same'], 'no mark for a choice with one option, though the engine calls it matched');
	// its entry as the engine sends it: nothing but the head, and it changes nothing
	b = BD.take(b, { type: 'entry', entry: { ...choices[1], state: 'only', grade: null, after: 0.38 } }); assert.equal(b.list[1].state, 'only'); assert.equal(BD.counts(b).busy, 3);
	// an entry that says so of a choice the head did not mark is believed; one that says anything else of a marked choice is not
	b = BD.take(b, { type: 'entry', entry: { ...choices[4], state: 'only', only: true, grade: null, after: 0.2 } }); assert.equal(b.list[4].state, 'only'); assert.ok(BD.only(b.list[4]));
	b = BD.take(b, { type: 'entry', entry: { ...choices[2], only: undefined, state: 'done', expected: { his: 0.5 }, luck: 0.3, lucky: true, marks: [{ kind: 'crit', side: 'you' }], grade: 'below', after: 0.8 } }); assert.equal(b.list[2].state, 'only');
	c = BD.counts(b); assert.deepEqual([c.n, c.only, c.same, c.below, c.luck, c.busy], [2, 3, 1, 0, 0, 2]);
	assert.equal(BD.lucky(b.list[2]), false, 'no luck is said of a turn with one option'); assert.equal(BD.kind(b.list[2]), ''); assert.equal(BD.shown(b.list[2]).his, null);
	assert.deepEqual([BD.onlyWords(b.list[1]), BD.onlyWords(b.list[2]), BD.tip(b.list[1]), BD.tip(b.list[2])], ['Your only move.', 'Your only Pok\u00e9mon left.', 'your only move', 'your only Pok\u00e9mon left']);
	// the stream ending early, or ending, leaves them as they are; they are no cell and no chart mark's kind
	const done = { ...choices[0], state: 'done', expected: { his: 0.5 }, luck: 0.02, lucky: false, grade: null, after: 0.52 };
	for (const end of [{ type: 'done', summary: null }, { type: 'failed', code: 'error' }, { type: 'stopped' }]) { const z = BD.take(BD.take(b, { type: 'entry', entry: done }), end); assert.ok(z.over); assert.deepEqual(z.list.map((e) => e.state), ['done', 'only', 'only', 'could-not', 'only']); assert.equal(BD.counts(z).only, 3); assert.equal(BD.counts(z).lost, 1); assert.ok(BD.cells(z).every((x) => !BD.only(x.e))); }
	// the chart's line still passes through his chance at such a request
	assert.equal(BD.seatMarks(b, []).length, 5); assert.ok(BD.isOn(b));
	// a game of nothing but such choices: nothing is counted as matched
	const all = BD.take(null, { type: 'choices', choices: [ch(1, 1, { only: true }), ch(2, 2, { only: true })] }); assert.deepEqual([BD.counts(all).n, BD.counts(all).only, BD.counts(all).same, BD.counts(all).busy], [0, 2, 0, 0]);
});

test('the play breakdown: a stream that ends early, and one that never starts', async () => {
	const BD = await import('../breakdown.js');
	const E = JSON.parse(fs.readFileSync(new URL('../../engine/fixtures/win.json', here), 'utf8')).breakdown.entries, head = (e) => ({ rqid: e.rqid, turn: e.turn, decision: e.decision, forced: e.forced, his: e.his, pick: e.pick, matched: e.matched, before: e.before });
	const begun = () => BD.take(null, { type: 'choices', n: E.length, choices: E.map(head) });
	assert.equal(BD.take(null, null), null); assert.equal(BD.isOn(null), false);
	// nothing at all: there is none to show, and the code says why
	for (const ev of [{ type: 'failed', code: 'record' }, { type: 'stopped', why: 'model' }]) { const b = BD.take(null, ev); assert.equal(BD.isOn(b), false); assert.ok(b.failed); assert.ok(b.over); }
	assert.equal(BD.take(null, { type: 'failed', code: 'off' }).failed, 'off');
	assert.equal(BD.isOn(BD.take(begun(), { type: 'failed', code: 'error' })), false, 'failed before any entry: none to show');
	// some are in, then it breaks or is stopped: what is in stays, the rest could not be worked out
	for (const ev of [{ type: 'failed', code: 'error' }, { type: 'stopped', why: 'model' }]) {
		let b = begun(); for (const e of E.slice(0, 12)) b = BD.take(b, { type: 'entry', entry: e }); b = BD.take(b, ev);
		assert.ok(BD.isOn(b)); assert.ok(b.over); const c = BD.counts(b); assert.equal(c.busy, 0); assert.equal(c.same, E.filter((e) => e.matched).length, 'matched is the record\'s, worked out or not'); assert.equal(c.lost, E.slice(12).filter((e) => !e.matched).length);
		assert.equal(BD.take(b, { type: 'entry', entry: E[20] }), b, 'nothing more is taken once it is over');
	}
	// one that could not be worked out carries its head and nothing else
	{ let b = begun(); const e = E.find((x) => !x.matched); b = BD.take(b, { type: 'entry', entry: { ...head(e), state: 'could-not', why: 'stuck', grade: null } }); const got = b.list.find((x) => x.rqid === e.rqid); assert.equal(got.state, 'could-not'); assert.equal(BD.kind(got), ''); assert.equal(BD.luck(got), null); assert.equal(BD.tip(got), 'could not be worked out'); }
	// a record without his seat's figures has none to show: the end screen stays as it is
	assert.equal(BD.isOn(BD.take(null, { type: 'choices', n: 2, choices: E.slice(0, 2).map((e) => ({ ...head(e), before: null })) })), false);
	assert.equal(BD.isOn(BD.take(null, { type: 'choices', n: 0, choices: [] })), false);
	// the last choice before he gave up: no luck to speak of
	{ let b = begun(); b = BD.take(b, { type: 'entry', entry: { ...E[0], after: null, luck: null, lucky: false } }); assert.equal(BD.luck(b.list[0]), null); assert.equal(BD.lucky(b.list[0]), false); }
});
test('the play breakdown: the words for a turn\'s luck, for every kind the engine names', async () => {
	const BD = await import('../breakdown.js'), { markWords, luckWords, pts, WORDS } = BD;
	const whole = (E) => { let b = BD.take(null, { type: 'choices', n: E.length, choices: E }); for (const e of E) b = BD.take(b, { type: 'entry', entry: e }); return BD.take(b, { type: 'done', summary: null }); };
	const kinds = [['crit'], ['miss'], ['tie'], ...['brn', 'par', 'frz', 'psn', 'tox', 'slp', 'flinch'].map((w) => ['effect', w]), ...['par', 'slp', 'frz', 'confusion'].map((w) => ['lost', w])], seen = new Set(); let n = 0;
	for (const [kind, what] of kinds) { const you = markWords({ kind, side: 'you', what }), them = markWords({ kind, side: 'them', what }); n += 2;
		for (const w of [you, them]) { assert.ok(w.length >= 8 && w.length <= 24, `${kind} ${what || ''}: "${w}"`); assert.match(w, /^(You|Your|It|Its) /); assert.doesNotMatch(w, /undefined|[.!]/); }
		assert.notEqual(you, them, `${kind} ${what || ''}: whose it was is said`); seen.add(you); seen.add(them); }
	assert.equal(n, 28); assert.ok(seen.size >= 26, 'tox reads as psn; every other is its own');
	// a knockout is what came of the dice, not the dice; a kind or a side it does not know has no words
	for (const m of [{ kind: 'knockout', side: 'you' }, { kind: 'knockout', side: 'them' }, { kind: 'roll', side: 'you' }, { kind: 'crit', side: 'p1' }, { kind: 'effect', side: 'you', what: 'x' }, { kind: 'lost', side: 'them', what: 'x' }]) assert.equal(markWords(m), '');
	assert.equal(luckWords([]), ''); assert.equal(luckWords(undefined), ''); assert.equal(luckWords([{ kind: 'knockout', side: 'them' }]), '');
	assert.equal(luckWords([{ kind: 'crit', side: 'you' }, { kind: 'knockout', side: 'them' }]), 'Your critical hit');
	assert.equal(luckWords([{ kind: 'miss', side: 'them' }, { kind: 'effect', side: 'you', what: 'flinch' }, { kind: 'tie', side: 'you' }]), 'It missed, it flinched', 'two at most');
	assert.equal(luckWords([{ kind: 'crit', side: 'them' }, { kind: 'crit', side: 'them' }]), 'Its critical hit', 'said once');
	assert.deepEqual([pts(0.12), pts(-0.4606), pts(0), pts(-0.004), pts(0.6481)], ['+12', '\u221246', '+0', '+0', '+65']);
	// What is shown adds up: on every worked-out choice of the five lists the difference is the shown figure of his
	// choice less the pick's, and his figure and the luck make what his chance became. Rounded apart they did not, for
	// about one in four differences and one in nine lucks; that is counted here so that the rule is seen to matter.
	{ const R = (v) => Math.round(v * 100); let diffs = 0, apartD = 0, lucks = 0, apartL = 0; const edge = [];
		for (const id of ['win', 'loss-short', 'loss-trapped', 'loss-odds', 'loss-form-change']) { const E = JSON.parse(fs.readFileSync(new URL(`../../engine/fixtures/${id}.json`, here), 'utf8')).breakdown.entries;
			for (const e of E) { if (e.only) continue; /* nothing is worked out where he had one option */ const s = BD.shown(e); assert.equal(s.his, R(e.expected.his));
				if (e.matched) { assert.equal(s.pick, null); assert.equal(s.worth, 0); } else { diffs++; assert.equal(s.pick, R(e.expected.pick)); assert.equal(s.worth, s.his - s.pick, `${id} turn ${e.turn}`); if (s.worth !== R(e.worth)) apartD++; assert.ok(Math.abs(s.worth - e.worth * 100) <= 1, 'never more than a point from the true figure');
					const graded = e.grade === 'below' || e.grade === 'above'; if (graded !== (Math.abs(s.worth) >= 10)) edge.push(`${id} t${e.turn}: ${graded ? 'graded' : 'no grade'}, shown ${BD.signed(s.worth)}`); }
				if (typeof e.luck === 'number') { lucks++; assert.equal(s.after, R(e.after)); assert.equal(s.his + s.luck, s.after, `${id} turn ${e.turn}`); if (s.luck !== R(e.luck)) apartL++; assert.ok(Math.abs(s.luck - e.luck * 100) <= 1);
					if (!!e.lucky !== (Math.abs(s.luck) >= 10)) edge.push(`${id} t${e.turn}: ${e.lucky ? 'luck' : 'no luck mark'}, shown ${BD.signed(s.luck)}`); } else assert.equal(s.luck, null); }
			for (const x of BD.cells(whole(E))) assert.equal(x.n, x.k === 'luck' ? BD.shown(x.e).luck : BD.shown(x.e).worth); }
		assert.deepEqual([diffs, apartD, lucks, apartL], [99, 25, 126, 15]); // (126: the ten choices with one option have no figure)
		// at a threshold's edge a shown 10 can stand without a word (the mark is the engine's, from the true figure): once in the five lists
		assert.deepEqual(edge, ['win t15: no luck mark, shown +10']); }
	assert.deepEqual([0, 12, -46, -0, 65].map(BD.signed), ['+0', '+12', '\u221246', '+0', '+65']);
	assert.deepEqual(BD.shown({ state: 'working', matched: false }), { his: null, pick: null, worth: 0, after: null, luck: null });
	assert.deepEqual(BD.shown({ state: 'done', matched: false, expected: { his: 0.1449, pick: 0.3351 }, worth: -0.1902, after: 0.4151, luck: 0.2702 }), { his: 14, pick: 34, worth: -20, after: 42, luck: 28 });
	assert.deepEqual(BD.shown({ state: 'done', matched: true, expected: { his: 0.5 }, worth: 0, after: null, luck: null }), { his: 50, pick: null, worth: 0, after: null, luck: null });
	assert.deepEqual(WORDS, { same: 'Matched', below: 'Blunder', above: 'Genius', luck: 'Luck' });
});

// The page's credits: the option is an address. An http or https one is taken, a relative one read against the
// page's own; anything else is no address (and the screen then has no link).
test('the credits address: http or https only, a relative one against the page; anything else is none', () => {
	const page = 'https://example.org/play/index.html';
	assert.equal(creditsAddress('credits.txt', page), 'https://example.org/play/credits.txt');
	assert.equal(creditsAddress('/credits.txt', page), 'https://example.org/credits.txt');
	assert.equal(creditsAddress('  ../credits.txt ', page), 'https://example.org/credits.txt');
	assert.equal(creditsAddress('https://other.example/c.txt', page), 'https://other.example/c.txt');
	assert.equal(creditsAddress('http://other.example/c.txt', page), 'http://other.example/c.txt');
	assert.equal(creditsAddress('//other.example/c.txt', page), 'https://other.example/c.txt');
	for (const no of ['', '   ', undefined, null, 0, 1, true, {}, [], ['credits.txt'], { href: 'credits.txt' }, 'javascript:alert(1)', ' JavaScript:alert(1)', 'data:text/plain,credits', 'file:///etc/passwd', 'blob:https://example.org/1', 'mailto:someone@example.org', 'ftp://example.org/c.txt', 'http://', 'https://[bad'])
		assert.equal(creditsAddress(no, page), '', `${JSON.stringify(no)} is no address`);
	assert.equal(creditsAddress('credits.txt', 'not an address'), '', 'with no page to read it against, a relative one is none');
	assert.equal(creditsAddress('credits.txt'), '');
});

// Where the wordmark goes: the option `home` is an address, or { href, label, row }. The address is read as the
// credits' is; the label (the link's tooltip and name) and the row (its words as a row of a menu) are "Home" where
// none is given, one line, and no longer than forty letters. No address: no link at all.
test('the way home: an address or { href, label, row }; "Home" where no words are given; no address, no link', () => {
	const page = 'https://example.org/play/game/index.html';
	assert.deepEqual(homeLink('/', page), { href: 'https://example.org/', label: 'Home', row: 'Home' });
	assert.deepEqual(homeLink('../', page), { href: 'https://example.org/play/', label: 'Home', row: 'Home' });
	assert.deepEqual(homeLink('https://play.example/', page), { href: 'https://play.example/', label: 'Home', row: 'Home' });
	assert.deepEqual(homeLink({ href: 'https://play.example/', label: 'Back to Play', row: 'All games' }, page), { href: 'https://play.example/', label: 'Back to Play', row: 'All games' });
	assert.deepEqual(homeLink({ href: '/', label: 'Back to Play' }, page), { href: 'https://example.org/', label: 'Back to Play', row: 'Home' }, 'a row is not said in the tooltip\'s words');
	assert.deepEqual(homeLink({ href: '/', row: 'All games' }, page), { href: 'https://example.org/', label: 'Home', row: 'All games' });
	assert.deepEqual(homeLink({ href: '/', label: '  Back \n to\tPlay  ', row: '' }, page), { href: 'https://example.org/', label: 'Back to Play', row: 'Home' });
	assert.equal(homeLink({ href: '/', label: 'x'.repeat(90) }, page).label.length, 40);
	for (const words of [undefined, null, 0, 7, true, {}, [], ['Back'], '   ']) assert.deepEqual(homeLink({ href: '/', label: words, row: words }, page), { href: 'https://example.org/', label: 'Home', row: 'Home' }, `${JSON.stringify(words)} are no words`);
	for (const no of ['', '   ', undefined, null, 0, 1, true, {}, [], ['/'], { label: 'Back to Play' }, { href: '' }, { href: null }, { href: { href: '/' } }, 'javascript:alert(1)', { href: 'javascript:alert(1)', label: 'Back' }, { href: 'data:text/html,home' }, 'mailto:someone@example.org', 'file:///etc/passwd'])
		assert.equal(homeLink(no, page), null, `${JSON.stringify(no)} is no way home`);
	assert.equal(homeLink('/'), null, 'with no page to read it against, a relative one is none');
});

// ---------- conditions: the made positions, held to what the simulator itself holds ----------
// fixtures/made.truth.json is the simulator's own state at each step of each made position (dev/made-truth.mjs).
// What the screen's model reads from the lines the seat is sent must be the same, for everything the screen shows:
// nothing missing, nothing that is not there, each count that is certain equal to the simulator's.
const KEY = { 'Perish Song': 'perishsong', Encore: 'encore', Yawn: 'yawn', confusion: 'confusion', 'Destiny Bond': 'destinybond', 'Must recharge': 'mustrecharge', Charging: 'twoturnmove', Loafing: 'truantTurn', 'Flash Fire': 'flashfire', 'Leech Seed': 'leechseed', Substitute: 'substitute', Attract: 'attract' };
const NOT_SHOWN = new Set(['trapper', 'stall', 'focuspunch', 'choicelock', 'substitutebroken', 'solarbeam', 'status:fnt', 'status:tox', 'slp: turns given back when it next comes in']); // the holder's own mark; Protect's count of repeats; within one turn; his own request says it; a marker; the charging move's twin; major statuses
function seenOf(S) { const out = {};
	for (const id of ['p1', 'p2']) { const side = S.sides[id], m = side.active, v = {};
		if (m && !m.fainted) { for (const c of conditionsOf(S, m)) v[KEY[c.id] || 'unknown:' + c.id] = c.id === 'Perish Song' ? c.left : c.id === 'Yawn' ? c.left : true;
			const h = heldBy(m); if (h) v[BINDS.includes(h) ? 'partiallytrapped' : 'trapped'] = true; const r = restLeft(m); if (r !== null) v.rest = r;
			if (Object.keys(v).length) out[`${id}:${m.name}`] = v; }
		const sv = {}; if (side.conds.Spikes) sv.spikes = side.conds.Spikes; if (wishLeft(S, side)) sv['slot:wish'] = wishLeft(S, side); if (Object.keys(sv).length) out[`${id}:side`] = sv; }
	if (S.weather) out.weather = S.weatherStays ? 0 : S.weatherLeft; return out; }
function wantOf(hidden, got) { const out = {};
	for (const [who, v] of Object.entries(hidden)) { if (who === 'weather') { out.weather = Object.values(v)[0]; continue; } const w = {};
		for (const [k, x] of Object.entries(v)) { if (NOT_SHOWN.has(k)) continue; if (k === 'status:slp') { if (got[who] && got[who].rest !== undefined) w.rest = x - 1; continue; } // a sleep's length is hidden but for a Rest's: the simulator's count is one more than the turns it still cannot move
			w[k] = k === 'perishsong' || k === 'yawn' || k === 'spikes' || k === 'slot:wish' ? x : true; }
		if (Object.keys(w).length) out[who] = w; }
	return out; }
const canon = (o) => JSON.stringify(Object.keys(o).sort().map((k) => [k, o[k] && typeof o[k] === 'object' ? Object.keys(o[k]).sort().map((j) => [j, o[k][j]]) : o[k]]));
test('the made positions: what the simulator holds on each Pokemon, each side and the field, step by step', () => {
	const T = JSON.parse(fs.readFileSync(new URL('fixtures/made.truth.json', here), 'utf8')), ids = Object.keys(T), shown = {}, wrong = []; let steps = 0;
	assert.equal(ids.length, 52);
	for (const id of ids) { const f = JSON.parse(fs.readFileSync(new URL(`../../engine/fixtures/made/${id}.json`, here), 'utf8')), b = createBattle(), ev = f.events; let i = -1;
		for (let k = 0; k < ev.length && i + 1 < T[id].length; k++) { if (ev[k].type !== 'lines') continue; for (const l of ev[k].lines) b.apply(l); if (ev[k + 1] && ev[k + 1].type === 'request') b.request(ev[k + 1].request); i++; steps++;
			const got = seenOf(b.state), want = wantOf(T[id][i], got); for (const v of Object.values(got)) if (typeof v === 'object') for (const key of Object.keys(v)) shown[key] = (shown[key] || 0) + 1;
			if (canon(got) !== canon(want)) wrong.push(`${id} step ${i + 1}: the screen ${JSON.stringify(got)} / the simulator ${JSON.stringify(want)}`); } }
	assert.deepEqual(wrong, [], `${wrong.length} of ${steps} steps differ`);
	for (const key of ['perishsong', 'encore', 'yawn', 'confusion', 'destinybond', 'mustrecharge', 'twoturnmove', 'truantTurn', 'flashfire', 'leechseed', 'substitute', 'attract', 'partiallytrapped', 'trapped', 'rest', 'spikes', 'slot:wish']) assert.ok(shown[key] > 0, `no step shows ${key}`);
});

test('conditions: every one has its words, its rank and a sentence; a certain count is a figure, a hidden length a turn', () => {
	const T = JSON.parse(fs.readFileSync(new URL('fixtures/made.truth.json', here), 'utf8')), seen = new Map(), turns = { Encore: [], confusion: [] }, binds = []; let encoreMove = '', encoreUsed = '';
	for (const id of Object.keys(T)) { const f = JSON.parse(fs.readFileSync(new URL(`../../engine/fixtures/made/${id}.json`, here), 'utf8')), b = createBattle();
		for (const e of f.events) { if (e.type === 'request') b.request(e.request); if (e.type !== 'lines') continue;
			for (const l of e.lines) { if (id === 'made-encore' && encoreMove && !encoreUsed && /^\|move\|p1a: /.test(l)) encoreUsed = l.split('|')[3]; b.apply(l); }
			for (const sd of Object.values(b.state.sides)) { const m = sd.active; if (!m) continue; for (const c of conditionsOf(b.state, m)) { seen.set(c.id + '|' + c.name + '|' + (c.left ?? ''), c); if (turns[c.id]) turns[c.id].push(c.turn); if (c.id === 'Encore' && !encoreMove) encoreMove = c.name; } const bt = bindTurn(b.state, m); if (bt) binds.push(bt); } } }
	for (const c of seen.values()) { assert.ok(c.name && c.short && c.says, `${c.id}: name, short form and sentence`); assert.ok([1, 2, 3].includes(c.rank), `${c.id}: a rank`); assert.ok(!(c.left && c.turn), `${c.id}: a count of turns left or the turn it is in, never both`);
		if (c.left !== undefined && c.left !== null) assert.ok(Number.isInteger(c.left) && c.left >= 1 && c.left <= 3, `${c.id}: turns left ${c.left}`); assert.ok(c.short.length <= c.name.length, `${c.id}: the short form is no longer than the name`); }
	const ids = new Set([...seen.values()].map((c) => c.id)); for (const id of ['Perish Song', 'Encore', 'Yawn', 'confusion', 'Destiny Bond', 'Must recharge', 'Charging', 'Loafing', 'Flash Fire', 'Leech Seed', 'Substitute', 'Attract']) assert.ok(ids.has(id), `${id} arises in a made position`);
	assert.deepEqual([...seen.values()].filter((c) => c.id === 'Perish Song').map((c) => c.left).sort(), [1, 2, 3]); // as its lines state it
	assert.ok(/^Encore: \S/.test(encoreMove) && encoreMove === `Encore: ${encoreUsed}`, `the Encore names the move it binds to: "${encoreMove}", then it used ${encoreUsed}`);
	assert.ok(turns.Encore.length > 1 && turns.Encore.every((t, i) => t >= 1 && (!i || t >= turns.Encore[i - 1])), `an Encore's turns only rise: ${turns.Encore}`);
	assert.ok(binds.length > 1 && binds.every((t, i) => !i || t >= binds[i - 1] || t === 1 || t === 2), `a bind's turns: ${binds}`);
	assert.ok([...seen.values()].find((c) => c.id === 'Charging').name === 'Charging: Solar Beam');
});

test('conditions: confusion is told by its tries, and after the fourth it is known to end', () => {
	const b = createBattle(); for (const l of ['|switch|p1a: Snorlax|Snorlax, L80, M|100/100', '|switch|p2a: Gengar|Gengar, L80, M|100/100', '|turn|1', '|-start|p1a: Snorlax|confusion']) b.apply(l);
	const m = b.state.sides.p1.active, says = () => conditionsOf(b.state, m).map((c) => `${c.name}${c.turn ? ' turn ' + c.turn : ''}: ${c.says}`).join();
	const got = [says()]; for (let i = 0; i < 4; i++) { b.apply('|-activate|p1a: Snorlax|confusion'); b.apply(`|turn|${i + 2}`); got.push(says()); }
	assert.deepEqual(got, [0, 1, 2, 3].map((k) => `Confused turn ${k + 1}: May hurt itself when it moves. Lasts 1 to 4 tries; ${k} so far.`).concat('Confusion ends: Its confusion ends at its next move.'));
	b.apply('|-end|p1a: Snorlax|confusion'); assert.equal(says(), '');
});

test('conditions: a hold by Mean Look stays when its holder passes the baton, and ends when the newcomer leaves', () => {
	// the simulator's own lines for this (design notes: a scripted battle, the holder using Baton Pass)
	const b = createBattle(), held = () => heldBy(b.state.sides.p1.active);
	for (const l of ['|switch|p1a: Snorlax|Snorlax, L80, M|100/100', '|switch|p2a: Umbreon|Umbreon, L80, M|100/100', '|turn|1', '|move|p2a: Umbreon|Mean Look|p1a: Snorlax', '|-activate|p1a: Snorlax|trapped', '|turn|2']) b.apply(l);
	assert.equal(held(), 'Mean Look');
	for (const l of ['|move|p2a: Umbreon|Baton Pass|p2a: Umbreon', '|switch|p2a: Skarmory|Skarmory, L80, M|100/100|[from] Baton Pass', '|turn|3']) b.apply(l);
	assert.equal(held(), 'Mean Look', 'the newcomer holds it');
	for (const l of ['|switch|p2a: Blissey|Blissey, L80, F|100/100', '|turn|4']) b.apply(l);
	assert.equal(held(), '', 'free once the one that holds it has left');
});

test('conditions: held by an ability, by the rule and only from what is revealed', () => {
	const mon = (species, more = {}) => ({ species, name: species, fainted: false, vols: [], ...more }), hold = (a, t) => { const h = abilityHold(a, t); return h ? (h.maybe ? 'may be' : h.by) : ''; };
	const wob = mon('Wobbuffet'), dug = mon('Dugtrio', { ability: 'Arena Trap' }), mag = mon('Magneton', { ability: 'Magnet Pull' });
	assert.equal(soleAbility(wob), 'Shadow Tag'); assert.equal(hold(wob, mon('Snorlax')), 'Shadow Tag'); assert.equal(hold(wob, mon('Skarmory')), 'Shadow Tag');
	assert.equal(hold(mag, mon('Skarmory')), 'Magnet Pull'); assert.equal(hold(mag, mon('Snorlax')), '');
	assert.equal(hold(dug, mon('Snorlax')), 'Arena Trap'); assert.equal(hold(dug, mon('Skarmory')), '', 'a Flying type is not on the ground');
	assert.equal(soleAbility(mon('Gengar')), 'Levitate'); assert.equal(hold(dug, mon('Gengar')), '', 'a species whose only ability is Levitate');
	const may = Object.keys(SPECIES).find((sp) => { const row = SPECIES[sp]; return row[4] && row[4].length > 1 && row[4].includes('Levitate') && !speciesInfo(sp).types.includes('Flying'); });
	if (may) { assert.equal(hold(dug, mon(may)), 'may be', `${may} may have Levitate`); assert.equal(hold(dug, mon(may, { ability: 'Levitate' })), ''); assert.equal(hold(dug, mon(may, { ability: SPECIES[may][4].find((x) => x !== 'Levitate') })), 'Arena Trap'); }
	assert.equal(hold(mon('Snorlax'), mon('Skarmory')), ''); assert.equal(hold(dug, mon('Snorlax', { fainted: true })), '');
});

test('conditions: a weather has no effect while Cloud Nine or Air Lock is in, and acts again when it leaves; a Rest is counted', () => {
	const f = JSON.parse(fs.readFileSync(new URL('../../engine/fixtures/made/made-drizzle.json', here), 'utf8')), b = createBattle(), got = [];
	for (const e of f.events) { if (e.type === 'request') b.request(e.request); if (e.type !== 'lines') continue; for (const l of e.lines) b.apply(l); if (b.state.weather) got.push(`${b.state.weather}:${weatherIdle(b.state) || 'acts'}:${weatherNow(b.state) || 'none'}`); }
	assert.ok(got.some((g) => /:Golduck:none$/.test(g)), `idle while Golduck is in: ${got}`); assert.ok(got.some((g) => /:acts:(RainDance|Sandstorm)$/.test(g)), `acting otherwise: ${got}`);
	const r = JSON.parse(fs.readFileSync(new URL('../../engine/fixtures/made/made-rest.json', here), 'utf8')), c = createBattle(), rests = [];
	for (const e of r.events) { if (e.type === 'request') c.request(e.request); if (e.type !== 'lines') continue; for (const l of e.lines) c.apply(l); const v = restLeft(c.state.sides.p1.active); if (v !== null) rests.push(v); }
	assert.deepEqual(rests, [2, 1, 0], 'two turns it cannot move, then the turn it wakes');
	const s = JSON.parse(fs.readFileSync(new URL('../../engine/fixtures/made/made-sleep.json', here), 'utf8')), d = createBattle(); let any = false;
	for (const e of s.events) { if (e.type === 'request') d.request(e.request); if (e.type !== 'lines') continue; for (const l of e.lines) d.apply(l); if (restLeft(d.state.sides.p1.active) !== null) any = true; }
	assert.equal(any, false, 'a sleep that is not a Rest has no count');
});

test('conditions: how long a hidden length may last is what the simulator\'s clean harness gave; an Encore\'s by whether its target had acted', () => {
	const T = JSON.parse(fs.readFileSync(new URL('fixtures/lengths.truth.json', here), 'utf8')), span = (o) => { const k = Object.keys(o).map(Number); return [Math.min(...k), Math.max(...k)]; };
	assert.deepEqual(LASTS.encore, span(T.encoreFast.lengths)); assert.deepEqual(LASTS.encoreActed, span(T.encoreSlow.lengths)); assert.deepEqual(LASTS.bind, span(T.wrap.lengths)); assert.deepEqual(LASTS.bind, span(T.wrapFast.lengths));
	assert.deepEqual(LASTS.confusionTries, span(T.confFast.tries)); assert.deepEqual(LASTS.confusionTries, span(T.confSlow.tries)); assert.deepEqual(LASTS.sleepTries, span(T.sleepFast.tries)); assert.deepEqual(LASTS.sleepTries, span(T.sleepSlow.tries));
	assert.deepEqual(span(T.rest.tries), [2, 2]); for (const c of Object.values(T)) if (c.cases !== undefined) assert.ok(c.cases >= 2000, `${c.name}: ${c.cases} cases`);
	const start = ['|switch|p1a: Alakazam|Alakazam, L80, M|100/100', '|switch|p2a: Snorlax|Snorlax, L80, M|100/100', '|turn|1', '|move|p2a: Snorlax|Curse|p2a: Snorlax', '|move|p1a: Alakazam|Calm Mind|p1a: Alakazam', '|turn|2'];
	const says = (lines) => { const b = createBattle(); for (const l of [...start, ...lines]) b.apply(l); return conditionsOf(b.state, b.state.sides.p2.active).map((c) => `${c.name} turn ${c.turn}: ${c.says}`).join(); };
	assert.equal(says(['|move|p1a: Alakazam|Encore|p2a: Snorlax', '|-start|p2a: Snorlax|Encore', '|move|p2a: Snorlax|Curse|p2a: Snorlax', '|turn|3']), 'Encore: Curse turn 2: Must repeat it. Lasts 3 to 6 turns, or until its PP runs out.');
	assert.equal(says(['|move|p2a: Snorlax|Curse|p2a: Snorlax', '|move|p1a: Alakazam|Encore|p2a: Snorlax', '|-start|p2a: Snorlax|Encore', '|turn|3']), 'Encore: Curse turn 2: Must repeat it. Lasts 4 to 7 turns, or until its PP runs out.');
	assert.equal(says(['|cant|p2a: Snorlax|par', '|move|p1a: Alakazam|Encore|p2a: Snorlax', '|-start|p2a: Snorlax|Encore', '|turn|3']).endsWith('Lasts 4 to 7 turns, or until its PP runs out.'), true, 'a turn lost is acting too');
	const mon = (species, more = {}) => ({ species, name: species, fainted: false, vols: [], status: 'slp', ...more });
	assert.deepEqual(sleepLasts(mon('Snorlax')), [1, 4]); assert.equal(sleepLasts(mon('Snorlax', { rest: true })), null); assert.equal(sleepLasts(mon('Girafarig')), null, 'it may have Early Bird'); assert.equal(restLeft(mon('Girafarig', { rest: true })), null);
});

test('conditions: his own ability holds their Pokemon, and a weather is idle, in the made positions', () => {
	const play = (id, see) => { const f = JSON.parse(fs.readFileSync(new URL(`../../engine/fixtures/made/${id}.json`, here), 'utf8')), b = createBattle(), out = []; for (let k = 0; k < f.events.length; k++) { const e = f.events[k]; if (e.type === 'request') b.request(e.request); if (e.type !== 'lines') continue; for (const l of e.lines) b.apply(l); if (f.events[k + 1] && f.events[k + 1].type === 'request') { b.request(f.events[k + 1].request); out.push(see(b.state)); } } return out; };
	const held = (S) => { const h = abilityHold(S.sides.p1.active, S.sides.p2.active); return h ? (h.maybe ? 'may be' : h.by) : ''; };
	for (const [id, by] of [['made-arenatrap-yours', 'Arena Trap'], ['made-shadowtag-yours', 'Shadow Tag'], ['made-magnetpull-yours', 'Magnet Pull']]) { const got = play(id, held); assert.equal(got[0], by, `${id}: ${got}`); assert.ok(got.includes(''), `${id}: free once his Pokemon has left: ${got}`); }
	const air = play('made-airlock', (S) => `${S.weather || '-'}:${weatherIdle(S) || '-'}`); assert.ok(air.includes('RainDance:Rayquaza') && air.includes('RainDance:-'), `Air Lock is its species' only ability, so it is known: ${air}`);
	const cloud = play('made-cloudnine', (S) => `${S.weather || '-'}:${weatherIdle(S) || '-'}:${weatherMayIdle(S) || '-'}`); assert.ok(cloud.includes('RainDance:Golduck:-') && cloud.includes('RainDance:-:-'), `every Golduck this format deals has Cloud Nine, so it is known with no line: ${cloud}`);
	const may = Object.keys(SPECIES).filter((sp) => { const row = SPECIES[sp]; return row[4] && row[4].length > 1 && (row[4].includes('Cloud Nine') || row[4].includes('Air Lock')); }), S0 = (sp, ability) => ({ weather: 'RainDance', sides: { p1: { active: { species: 'Snorlax', name: 'Snorlax', fainted: false, vols: [], ability: 'Thick Fat' } }, p2: { active: { species: sp, name: sp, fainted: false, vols: [], ability } } } });
	for (const sp of may) { assert.equal(weatherIdle(S0(sp, '')), '', `${sp}: not known`); assert.equal(weatherMayIdle(S0(sp, '')), sp, `${sp}: may be`); } assert.equal(weatherMayIdle(S0('Snorlax', '')), ''); assert.equal(weatherIdle(S0('Snorlax', 'Cloud Nine')), 'Snorlax', 'an ability once seen');
	const own = play('made-drizzle', (S) => `${S.weather || '-'}:${weatherIdle(S) || '-'}`); assert.ok(own.some((c) => /:Golduck$/.test(c)), `his own Golduck's Cloud Nine is known: ${own}`);
});

test('the turn limit: each warning is a sentence and a row of History; other talk of the simulator is left out', () => {
	const b = createBattle(), say = (l) => { const e = b.apply(l); return e ? `${e.kind}: ${e.text}` : null; };
	for (const l of ['|switch|p1a: Wobbuffet|Wobbuffet, L80, M|100/100', '|switch|p2a: Wobbuffet|Wobbuffet, L80, F|100/100', '|turn|500']) b.apply(l);
	assert.equal(say('|bigerror|You will auto-tie if the battle doesn\'t end in 500 turns (on turn 1000).'), 'text: This battle will end in a tie at turn 1000: 500 turns left.');
	assert.equal(b.state.tieLeft, 500); b.apply('|turn|999');
	assert.equal(say('|bigerror|You will auto-tie if the battle doesn\'t end in 1 turn (on turn 1000).'), 'text: This battle will end in a tie at turn 1000: 1 turn left.');
	assert.equal(say('|bigerror|You will auto-tie if the battle doesn\'t end in 0 turns (on turn 1000).'), 'text: This battle ends in a tie at the end of this turn.', 'the last warning: no "0 turns left"'); assert.equal(b.state.tieLeft, 0);
	assert.equal(say('|bigerror|Something else the simulator says.'), null); assert.equal(say('|error|[Invalid choice] Can\'t move'), null); assert.deepEqual(b.state.unknown, []);
	const rows = b.state.history.filter((r) => /tie at turn 1000|ends in a tie/.test(r.text)); assert.equal(rows.length, 3); assert.ok(rows.every((r) => r.kind === 'note'));
	assert.equal(say('|message|It is turn 1000. You have hit the turn limit!'), 'text: It is turn 1000. You have hit the turn limit!'); assert.equal(say('|tie'), 'win: The battle ended in a tie.');
});

// The recorded 1,000-turn game (engine/fixtures/long): every line of it is read, each of the simulator's 24 warnings is
// said and kept, and its breakdown counts the 59 choices where he had more than one option.
test('the turn limit: the recorded 1,000-turn game: 24 warnings said in order, a tie at turn 1000, and "Matched 1 of 59" with 942 one-option choices', async () => {
	const f = JSON.parse(fs.readFileSync(new URL('../../engine/fixtures/long/limit-tie.json', here), 'utf8')), b = createBattle(), said = [];
	const begun = []; // the turns that began with a warning said of them: the simulator sends it as the last line of the turn before
	for (const ev of f.events) { if (ev.type === 'request') b.request(ev.request); if (ev.type !== 'lines') continue; for (const l of ev.lines) { const e = b.apply(l); if (e && e.kind === 'text' && /tie at/.test(e.text)) said.push(e.text); if (/^\|turn\|/.test(l) && b.state.tieTurn === b.state.turn) begun.push([b.state.turn, b.state.tieSay]); } }
	assert.deepEqual(begun.map((x) => x[0]), [500, 600, 700, 800, 900, 910, 920, 930, 940, 950, 960, 970, 980, 990, 991, 992, 993, 994, 995, 996, 997, 998, 999, 1000], 'each warning is of the turn that begins after it'); assert.deepEqual(begun.map((x) => x[1]), said);
	assert.deepEqual(b.state.unknown, [], 'no line of 1,000 turns is unknown to the model'); assert.equal(b.state.turn, 1000); assert.ok(b.state.over && !b.state.over.winner, 'a tie');
	const left = said.map((t) => (/: (\d+) turns? left\.$/.exec(t) || [0, t === 'This battle ends in a tie at the end of this turn.' ? 0 : -1])[1]).map(Number);
	assert.deepEqual(left, [500, 400, 300, 200, 100, 90, 80, 70, 60, 50, 40, 30, 20, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1, 0]); assert.equal(said[22], 'This battle will end in a tie at turn 1000: 1 turn left.');
	assert.deepEqual(b.state.history.filter((r) => r.kind === 'note' && /tie at/.test(r.text)).map((r) => r.turn), left.map((n) => 1000 - n), 'each is a row of History, under the turn that was about to begin when it was said');
	const BD = await import('../breakdown.js'), { entries: E, summary } = f.breakdown; let d = BD.take(null, { type: 'choices', choices: E.map((e) => ({ rqid: e.rqid, turn: e.turn, decision: e.decision, forced: e.forced, ...(e.only ? { only: true } : {}), his: e.his, pick: e.pick, matched: e.matched, before: e.before })) });
	let c = BD.counts(d); assert.deepEqual([c.n, c.only, c.same, c.busy], [59, 942, 1, 59], 'known when the battle ends');
	for (const e of E) d = BD.take(d, { type: 'entry', entry: e }); d = BD.take(d, { type: 'done', summary }); c = BD.counts(d);
	assert.deepEqual([c.n, c.only, c.same, c.below, c.above, c.luck, c.lost, c.busy], [summary.n - summary.only, summary.only, summary.matched, 0, 0, 0, 0, 0]); assert.equal(E.length, 1001); assert.ok(E.filter((e) => !e.only).every((e) => e.turn <= 77));
	assert.equal(BD.seatMarks(d, []).length, 1001, 'the chart\'s line passes through every request'); assert.ok(BD.cells(d).length <= 4);
});

test('conditions: a Rest\'s count with Sleep Talk: the turns talked through just before it left are given back', () => {
	// six courses as the pinned simulator played them (Rest, then each turn: a plain sleeping turn "z", a Sleep Talk turn "t", out and back "o")
	const run = (course) => { const b = createBattle(), X = 'p1a: Snorlax', got = []; let turn = 1; for (const l of ['|switch|' + X + '|Snorlax, L80, M|100/100', '|switch|p1a: Blissey|Blissey, L80, F|100/100', '|switch|' + X + '|Snorlax, L80, M|100/100', '|switch|p2a: Skarmory|Skarmory, L80, M|100/100', '|turn|1', '|move|' + X + '|Rest|' + X, '|-status|' + X + '|slp|[from] move: Rest', '|turn|2']) b.apply(l);
		const mon = () => b.state.sides.p1.mons.find((m) => m.name === 'Snorlax'); got.push(restLeft(mon()));
		for (const c of course) { if (c === 'o') { b.apply('|switch|p1a: Blissey|Blissey, L80, F|100/100'); b.apply(`|turn|${++turn + 1}`); b.apply('|switch|' + X + '|Snorlax, L80, M|100/100|[from] slp'.replace('|[from] slp', '')); b.apply(`|turn|${++turn + 1}`); }
			else { if (restLeft(mon()) === 0) { b.apply('|-curestatus|' + X + '|slp|[msg]'); got.push('awake'); break; } b.apply('|cant|' + X + '|slp'); if (c === 't') { b.apply('|move|' + X + '|Sleep Talk|' + X); b.apply('|move|' + X + '|Body Slam|p2a: Skarmory|[from] Sleep Talk'); } b.apply(`|turn|${++turn + 1}`); }
			got.push(restLeft(mon())); } return got.join(' '); };
	assert.equal(run('ttz'), '2 1 0 awake', 'A: Sleep Talk changes nothing while it stays');
	assert.equal(run('tozzz'), '2 1 2 1 0 awake', 'B: one turn talked through, out and back: two more');
	assert.equal(run('zozz'), '2 1 1 0 awake', 'C: a plain sleeping turn, out and back: one more');
	assert.equal(run('ottz'), '2 2 1 0 awake', 'D: out at once and back: two, as usual');
	assert.equal(run('ttozzz'), '2 1 0 2 1 0 awake', 'E: two turns talked through, both given back');
	assert.equal(run('ztozz'), '2 1 0 1 0 awake', 'F: only the Sleep Talk turn after the plain one is given back');
});

// The chart's turn numbers (chart.js): at any length of game no number runs into the next or into the word "turn".
test('the chart: the turns\' numbers keep apart from each other and from the word, from a 4-turn game to a 1,000-turn one', async () => {
	const { chart } = await import('../chart.js');
	const ticks = (turns, w, l = 10) => { const marks = Array.from({ length: turns }, (_, i) => ({ turn: i + 1, chance: 0.5, band: null })), svg = chart({ w, h: 200, marks, end: 0.5, pad: { l, r: 44, t: 12, b: 22 } });
		return [...svg.matchAll(/<text x="([\d.]+)" y="196" text-anchor="middle">(\d+)<\/text>/g)].map((m) => ({ x: Number(m[1]), t: Number(m[2]) })); };
	let read = 0;
	for (const turns of [4, 9, 16, 24, 30, 45, 61, 80, 120, 200, 350, 500, 999, 1000, 1001]) for (const w of [260, 300, 420, 600, 800, 1000, 1400]) for (const cw of [6.6, 8]) { const ts = ticks(turns, w), wide = (t) => String(t).length * cw; read++;
		assert.ok(ts.length >= 1 || turns < 5, `${turns} turns at ${w}: the axis has a number`);
		ts.forEach((a, i) => { const b = ts[i + 1]; if (b) assert.ok(b.x - wide(b.t) / 2 - (a.x + wide(a.t) / 2) >= cw, `${turns} turns at ${w} px: ${a.t} and ${b.t} stand ${(b.x - a.x).toFixed(0)} px apart`); });
		if (ts.length) assert.ok(ts[0].x - wide(ts[0].t) / 2 >= 10 + 4 * cw + 3, `${turns} turns at ${w} px: ${ts[0].t} stands clear of the word`);
		if (ts.length > 1) { const st = ts[1].t - ts[0].t; ts.forEach((a, i) => { if (i) assert.equal(a.t - ts[i - 1].t, st, 'the numbers are even steps'); assert.equal(a.t % st, 0); }); } }
	assert.equal(read, 15 * 7 * 2);
	// an ordinary game is numbered as it was: every 5 turns to 24, every 10 to 60, every 20 beyond, where there is room
	assert.deepEqual(ticks(16, 800).map((a) => a.t), [5, 10, 15]); assert.deepEqual(ticks(30, 800).map((a) => a.t), [10, 20, 30]); assert.deepEqual(ticks(80, 800).map((a) => a.t), [20, 40, 60, 80]);
	// a 1,000-turn game: every 50 turns on a wide chart, every 100 on a desk's, wider still on a narrow one; never every 20
	assert.deepEqual(ticks(1000, 1400).map((a) => a.t).slice(0, 3), [50, 100, 150]); assert.equal(ticks(1000, 1400).length, 20); assert.deepEqual(ticks(1000, 1000).map((a) => a.t), [100, 200, 300, 400, 500, 600, 700, 800, 900, 1000]); assert.deepEqual(ticks(1000, 420).map((a) => a.t), [200, 400, 600, 800, 1000]);
});

test('History: the rows of a turn, kept as they come, are the rows a walk of the whole list gives, at every line of every recorded battle', () => {
	const files = [...index.fixtures.map((x) => `../../engine/fixtures/${x.file}`), '../../engine/fixtures/long/limit-tie.json', ...fs.readdirSync(new URL('../../engine/fixtures/made/', here)).filter((n) => n.endsWith('.json') && !n.startsWith('.') && n !== 'index.json').map((n) => `../../engine/fixtures/made/${n}`), ...fs.readdirSync(new URL('fixtures/', here)).filter((n) => /^sim-.*\.json$/.test(n) && !n.includes('truth')).map((n) => `fixtures/${n}`)];
	let lines = 0, rows = 0, late = 0; const count = {};
	for (const file of files) { const f = JSON.parse(fs.readFileSync(new URL(file, here), 'utf8')), b = createBattle(), walk = (t) => b.state.history.filter((r) => r.turn === t);
		for (const ev of f.events || []) { if (ev.type === 'request') b.request(ev.request); if (ev.type !== 'lines') continue;
			for (const l of ev.lines) { const n0 = b.state.history.length, t0 = b.state.turn; b.apply(l); lines++; const t = b.state.turn; if (t === t0) late += b.state.history.slice(n0).filter((r) => r.turn > t0).length; for (const u of [t - 1, t, t + 1]) { const got = rowsOf(b.state.history, u), want = walk(u); assert.ok(got.length === want.length && got.every((r, i) => r === want[i]), `${file}, turn ${u} after "${l}": ${got.length} rows kept, ${want.length} in the list`); } } }
		const H = b.state.history, turns = [...new Set(H.map((r) => r.turn))]; let n = 0;
		for (const t of turns) { const got = rowsOf(H, t), want = walk(t); assert.ok(got.length === want.length && got.every((r, i) => r === want[i]), `${file}, turn ${t} at the end`); n += got.length; }
		assert.equal(n, H.length, `${file}: every row once`); assert.equal(new Set(turns.flatMap((t) => rowsOf(H, t))).size, H.length, `${file}: no row twice`);
		rows += H.length; count[file.split('/').pop()] = H.length; }
	assert.equal(rowsOf([], 3).length, 0); { const h = [{ turn: 1 }, { turn: 2 }]; assert.equal(rowsOf(h, 2).length, 1); h.length = 1; assert.equal(rowsOf(h, 2).length, 0, 'a list cut short is sorted again'); assert.equal(rowsOf(h, 1).length, 1); }
	assert.equal(count['limit-tie.json'], 6780, 'the 1,000-turn game has 6,780 rows'); assert.ok(late >= 24, 'rows filed under the turn after the one they came in (the turn limit\'s warnings) are met: ' + late); assert.ok(files.length >= 70 && lines > 20000 && rows > 8000, `${files.length} battles, ${lines} lines, ${rows} rows`);
});

test('the name, asked once: the two refusals, the line for a name that has games, and the panel', () => {
	const LETTER = 'That name has no letters or digits the board can show: type another, or go on as the guest.', NET = "PokeZero is the bot's name: type another, or go on as the guest.";
	// the two refusals, whatever else the engine says with them; an engine that names neither is quoted; none says a name is taken
	for (const [why, said, want] of [['letter', undefined, LETTER], ['letter', 'x', LETTER], ['network', undefined, NET], ['network', 'x', NET], [undefined, undefined, LETTER], [undefined, '', LETTER], [undefined, '   ', LETTER], [null, null, LETTER], ['other', undefined, LETTER], [undefined, ' The engine will not take it. ', 'The engine will not take it.'], ['other', 'Its own words.', 'Its own words.']]) assert.equal(nameRefused(why, said), want, `${why} / ${said}`);
	assert.ok(![LETTER, NET].some((s) => /taken|in use/i.test(s)));
	// the line: only for a whole number of games above 0, and a name; the name as typed; never "your games"
	for (const [name, games, want] of [['Scott', 37, 'Scott has 37 games on the board: yours will be added to them'], ['Scott', 1, 'Scott has 1 game on the board: yours will be added to them'], [' Ash K ', 1200, 'Ash K has 1200 games on the board: yours will be added to them'], ['scott', 2, 'scott has 2 games on the board: yours will be added to them'], ['Scott', 0, null], ['Scott', undefined, null], ['Scott', null, null], ['Scott', -3, null], ['Scott', 2.5, null], ['Scott', '37', null], ['Scott', NaN, null], ['Scott', Infinity, null], ['Scott', true, null], ['', 37, null], ['   ', 5, null], [null, 5, null]]) { const g = nameGames(name, games); assert.equal(g ? g.name + g.rest : null, want, `${name} / ${games}`); }
	assert.ok(!/your games|you have/i.test(nameGames('Scott', 37).rest));
	// the panel: a dialog with the name in its field, 18 at most, and the way on; a refusal shown and described; busy while a deal is asked
	const h = askHtml('Guest 12345678');
	for (const part of ['role="dialog"', 'aria-modal="true"', '>Your name on the public leaderboard</h2>', 'value="Guest 12345678"', 'maxlength="18"', 'aria-label="Your name"', 'aria-describedby="pz-ask-fine"', '>Deal my team</button>', 'Letters, digits and spaces, up to 18. Asked once.', 'role="alert" hidden>', 'enterkeyhint="go"', 'autocapitalize="off"', '<span class="bykey">: <span class="keycap">Enter</span></span>']) assert.ok(h.includes(part), part);
	assert.ok(!h.includes('readonly') && !h.includes('disabled'));
	const r = askHtml('<b>"x"', { why: NET }); assert.ok(!r.includes('<b>"x"') && r.includes('value="&lt;b&gt;&quot;x&quot;"') && r.includes("PokeZero is the bot's name") && r.includes('aria-describedby="pz-ask-fine pz-ask-why"') && !r.includes('role="alert" hidden'));
	const b = askHtml('Scott', { busy: true }); assert.ok(b.includes(' readonly>') && b.includes(' disabled>'));
});
test('more than one network: an entry\'s plain word is from its own size and never says stronger; a network in a few letters; one this device could not load', () => {
	const T10 = 'Gen 3 \u00b7 Apr 2026 \u00b7 10M', T47 = 'Gen 3 \u00b7 Apr 2026 \u00b7 47M';
	const a = { id: 'g', name: 'PokeZero', checkpoint: { model: 'g165', games: 165000000, title: T10 }, parameters: 10000000, bytes: 42288924, where: 'device', state: 'kept', score: null, meta: null };
	const b = { id: 'g47', name: 'PokeZero', checkpoint: { model: 'g175', games: 175000000, title: T47 }, parameters: 46669771, bytes: 187405909, where: 'device', state: 'absent', score: null, meta: null };
	const c = { ...b, id: 'k', parameters: 20000000, bytes: 90000000 }, bare = (x) => { const y = { ...x }; delete y.parameters; return y; };
	// two: the smaller file and the larger network, each with its megabytes
	assert.equal(sizeWord([a, b], a), 'Smaller download'); assert.equal(sizeWord([a, b], b), 'Larger network'); assert.equal(sizeWord([b, a], a), 'Smaller download');
	// one alone, one not in the list, none: no word
	for (const [list, l] of [[[a], a], [[a, b], c], [[], a], [null, a], [[a, b], null]]) assert.equal(sizeWord(list, l), '');
	// two of a size: neither; a count missing on one: by the files; one that plays on a server is not counted
	assert.equal(sizeWord([a, { ...b, bytes: a.bytes, parameters: a.parameters }], a), ''); assert.equal(sizeWord([bare(a), b], b), 'Larger network'); assert.equal(sizeWord([bare(a), b], bare(a)), 'Smaller download');
	assert.equal(sizeWord([a, { ...b, where: 'server' }], a), ''); assert.equal(sizeWord([a, { ...b, bytes: 0 }], a), '');
	// three: the smallest and the largest have a word, the one between has none
	assert.deepEqual([a, c, b].map((l) => sizeWord([a, c, b], l)), ['Smallest download', '', 'Largest network']);
	// the smallest file with the most parameters: no word is certain of either
	assert.deepEqual([a, b].map((l) => sizeWord([{ ...a, parameters: 99000000 }, b], l)), ['', '']);
	// never "stronger", whatever the entries hold
	for (const list of [[a, b], [a, c, b], [{ ...a, score: { against: 'Foul Play', rate: 0.5 } }, { ...b, score: { against: 'Foul Play', rate: 0.9 }, stronger: { than: 'g', rate: 0.58 } }]]) for (const l of list) assert.ok(!/strong/i.test(sizeWord(list, l)) && !/\d/.test(sizeWord(list, l))); // and no figure: an entry's megabytes stand once, among its facts
	// the list: the word stands on each entry of two, and on none of one
	const two = modelsHtml([a, b], 'g', {}), one = modelsHtml([a], 'g', {});
	assert.ok(two.includes('<span class="lab szw">Smaller download</span>') && two.includes('<span class="lab szw">Larger network</span>') && !/strong/i.test(two) && !one.includes('szw'));
	// a network in a few letters: its count where given, else its title, else its id
	assert.equal(shortOf(a), 'the 10M'); assert.equal(shortOf(b), 'the 47M'); assert.equal(shortOf(bare(a)), T10); assert.equal(shortOf({ id: 'q', checkpoint: { model: 'q9' } }), 'q9'); assert.equal(shortOf(null), '');
	// the strip's way out says what stopping keeps, where something is kept
	assert.ok(offerHtml(b, { mode: 'progress', received: 1e7, keep: shortOf(a) }).includes('data-model="cancel">Stop \u00b7 keep the 10M</button>'));
	assert.ok(offerHtml(b, { mode: 'progress', received: 1e7, keep: shortOf(bare(a)) }).includes(`data-model="cancel">Stop \u00b7 keep ${T10}</button>`));
	assert.ok(offerHtml(b, { mode: 'progress', received: 1e7 }).includes('data-model="cancel">Cancel</button>'));
	// a network this device could not load: at its download, and after it where the engine went on with another
	for (const code of ['memory', 'device']) assert.ok(offerHtml(b, { mode: 'failed', code }).includes('PokeZero did not arrive. This device could not load it.'));
	assert.equal(notLoaded(b, a), `This device could not load ${T47}. The 10M plays.`); assert.equal(notLoaded(b, bare(a)), `This device could not load ${T47}. ${T10} plays.`); assert.equal(notLoaded(null, a), 'This device could not load it. The 10M plays.'); assert.equal(notLoaded(b, null), `This device could not load ${T47}.`);
	// and where a battle in hand on it could not be brought back: one note says both
	assert.equal(notLoaded(b, a, true), `This device could not load ${T47}, so your last battle could not be brought back. This is a new one against the 10M.`); assert.equal(notLoaded(b, bare(a), true), `This device could not load ${T47}, so your last battle could not be brought back. This is a new one against ${T10}.`);
	assert.equal(notLoaded(null, a, true), 'This device could not load it, so your last battle could not be brought back. This is a new one against the 10M.'); assert.equal(notLoaded(b, null, true), `This device could not load ${T47}, so your last battle could not be brought back. This is a new one.`); assert.equal(notLoaded(b, a, false), notLoaded(b, a));
});
test('the first screen\'s button says a download\'s size; a chosen network is "Chosen" until it is here; a sentence the screen tells is kept in History', () => {
	const a = { id: 'g', name: 'PokeZero', checkpoint: { model: 'g165', games: 165000000 }, parameters: 10000000, bytes: 42288924, where: 'device', state: 'kept', score: null, meta: null };
	const b = { id: 'g47', name: 'PokeZero', checkpoint: { model: 'g175', games: 175000000 }, parameters: 46669771, bytes: 187405909, where: 'device', state: 'absent', score: null, meta: null };
	// the button: Play where nothing is to come down; else the download, with its size where the entry gives one
	assert.equal(playWord(a), 'Play'); assert.equal(playWord(b), 'Download and play \u00b7 187 MB'); assert.equal(playWord({ ...a, state: 'absent' }), 'Download and play \u00b7 42 MB');
	assert.equal(playWord({ ...b, bytes: 0 }), 'Download and play'); assert.equal(playWord({ ...b, bytes: undefined }), 'Download and play'); assert.equal(playWord({ ...b, bytes: 1500000000 }), 'Download and play \u00b7 1.5 GB');
	for (const l of [null, undefined, { ...b, where: 'server' }, { ...b, state: 'newer' }, { ...b, state: 'kept' }]) assert.equal(playWord(l), 'Play');
	// the list: the chosen entry is "Chosen" where it is not on the device, "Playing" where it is (an older one kept counts)
	const lab = (html) => (html.match(/<span class="lab using">([^<]*)<\/span>/g) || []).map((x) => x.replace(/<[^>]*>/g, ''));
	assert.deepEqual(lab(modelsHtml([a, b], 'g47', {})), ['Chosen']); assert.deepEqual(lab(modelsHtml([a, b], 'g', {})), ['Playing']);
	assert.deepEqual(lab(modelsHtml([a, { ...b, state: 'kept' }], 'g47', {})), ['Playing']); assert.deepEqual(lab(modelsHtml([a, { ...b, state: 'newer', has: 'older' }], 'g47', {})), ['Playing']); assert.deepEqual(lab(modelsHtml([{ ...a, state: 'absent' }], 'g', {})), ['Chosen']);
	// a sentence the screen tells of a battle is a row of History, under the turn it is said in, and the turn's rows hold it
	const m = createBattle(); m.told('This device could not load it. The 10M plays.');
	assert.deepEqual(m.state.history.map((r) => [r.turn, r.kind, r.side, r.text, r.sub]), [[0, 'note', '', 'This device could not load it. The 10M plays.', true]]);
	assert.deepEqual(rowsOf(m.state.history, 0).map((r) => r.text), ['This device could not load it. The 10M plays.']);
});
test('what is new since his last visit: the line\'s words for a new model and a newer checkpoint, the count on the chip, the entry\'s mark', () => {
	const T47 = 'Gen 3 \u00b7 Apr 2026 \u00b7 47M', T10 = 'Gen 3 \u00b7 Apr 2026 \u00b7 10M';
	const a = { id: 'g', name: 'PokeZero', checkpoint: { model: 'g165', games: 165000000, title: T10 }, parameters: 10000000, bytes: 42288924, where: 'device', state: 'kept', score: null, meta: null };
	const b = { id: 'g47', name: 'PokeZero', checkpoint: { model: 'g175', games: 175000000, title: T47 }, parameters: 46669771, bytes: 187405909, where: 'device', state: 'absent', score: null, meta: null };
	const text = (html) => html.replace(/<[^>]*>/g, '|').replace(/\|+/g, '|').replace(/^\||\|$/g, '');
	// a new model: its title and megabytes from the entry, "See it" and "Not now"; no word the entry does not give
	const n = offerHtml({ ...b, news: 'line' }, { mode: 'news' });
	assert.equal(text(n), `New model|${T47}|187 MB|See it|Not now`); assert.ok(n.includes('class="dl news"') && n.includes('data-model="see" data-id="g47"') && n.includes('data-model="notnow"') && !/strong|larg|fast|better/i.test(n));
	// a newer checkpoint of one he has: "Update" fetches it, as the list's own button does
	const u = offerHtml({ ...a, state: 'newer', has: 'older', news: 'checkpoint' }, { mode: 'news' });
	assert.equal(text(u), `Updated model|${T10}|42 MB|Update|Not now`); assert.ok(u.includes('data-model="fetch" data-id="g"') && u.includes('data-model="notnow"'));
	// no megabytes where the entry gives none; an id where it gives no title; a title is written as text
	assert.equal(text(offerHtml({ ...b, bytes: 0, news: 'line' }, { mode: 'news' })), `New model|${T47}|See it|Not now`);
	assert.equal(text(offerHtml({ id: 'x', name: 'N', checkpoint: { model: 'x9' }, bytes: 5e6, where: 'device', news: 'line' }, { mode: 'news' })), 'New model|x9|5.0 MB|See it|Not now');
	assert.ok(offerHtml({ ...b, checkpoint: { model: 'm', title: '<b>"x"' }, news: 'line' }, { mode: 'news' }).includes('&lt;b&gt;&quot;x&quot;'));
	// the count on the chip: of what is new, whatever else the list holds; updates only where all of it is updates
	const L = { ...b, news: 'line' }, C = { ...a, news: 'checkpoint' };
	for (const [list, says] of [[[], ''], [null, ''], [[a, b], ''], [[a, L], '1 new'], [[L, { ...L, id: 'k' }], '2 new'], [[C], '1 update'], [[C, { ...C, id: 'k' }], '2 updates'], [[C, L], '2 new'], [[{ ...a, news: 'other' }, { ...b, news: true }], '']]) assert.equal(newsMark(list), says);
	assert.ok(isNews(L) && isNews(C) && !isNews(a) && !isNews(null) && !isNews({ news: 'yes' }));
	// the list: the entry that is a new model is marked "New"; a newer checkpoint is said by its state, as before
	const list = modelsHtml([a, L], 'g', {}); assert.equal((list.match(/<span class="nwm">New<\/span>/g) || []).length, 1); assert.ok(list.indexOf('class="nwm"') > list.indexOf(T47));
	assert.ok(!modelsHtml([a, b], 'g', {}).includes('nwm') && !modelsHtml([{ ...C, state: 'newer', has: 'older' }], 'g', {}).includes('nwm') && modelsHtml([{ ...C, state: 'newer', has: 'older' }], 'g', {}).includes('Update out'));
});
