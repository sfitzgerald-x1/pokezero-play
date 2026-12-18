// scripted.cjs SCENE OUT.json : a short battle from the simulator, played to a script, in the form of the engine's
// fixtures (engine/README.md). For what no recorded battle holds in one place: a substitute put up, hit and broken;
// each weather and a change of weather. Run where the pokemon-showdown package is installed.
// The "chance" events are stand-ins shaped from the HP balance, not a network's.
const { Battle, Teams } = require(process.env.SHOWDOWN_SIM || 'pokemon-showdown'); const fs = require('node:fs');
const set = (species, level, item, ability, moves, more = {}) => ({ name: species, species, level, item, ability, moves, gender: '', nature: 'Serious', evs: { hp: 85, atk: 85, def: 85, spa: 85, spd: 85, spe: 85 }, ivs: { hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 31 }, ...more });
const NO_ATK = { evs: { hp: 85, atk: 0, def: 85, spa: 85, spd: 85, spe: 85 }, ivs: { hp: 31, atk: 0, def: 31, spa: 31, spd: 31, spe: 31 } }; // the format's rule for a set with no physical attack
const SCENES = {
	// The visitor's Snorlax puts up a substitute; the opposing Blissey's Seismic Toss (a fixed 76) hits it once and
	// breaks it with the second, while Snorlax behind it uses Curse; then Blissey puts one up and Snorlax breaks it,
	// so both views of the doll are seen. Two more on each bench, so the screen has its usual furniture.
	substitute: {
		title: 'A scripted battle: a substitute put up, hit and broken, on each side',
		p1: [set('Snorlax', 71, 'Leftovers', 'Thick Fat', ['substitute', 'bodyslam', 'curse', 'rest']), set('Flygon', 80, 'Choice Band', 'Levitate', ['earthquake', 'rockslide', 'fireblast', 'quickattack']), set('Raikou', 76, 'Leftovers', 'Pressure', ['thunderbolt', 'calmmind', 'crunch', 'substitute'])],
		p2: [set('Blissey', 76, 'Leftovers', 'Natural Cure', ['seismictoss', 'substitute', 'softboiled', 'icebeam']), set('Skarmory', 80, 'Leftovers', 'Sturdy', ['spikes', 'drillpeck', 'toxic', 'protect']), set('Gengar', 78, 'Leftovers', 'Levitate', ['thunderbolt', 'icepunch', 'firepunch', 'substitute'])],
		turns: [['move substitute', 'move seismictoss'], ['move curse', 'move seismictoss'], ['move curse', 'move seismictoss'], ['move curse', 'move substitute'], ['move bodyslam', 'move seismictoss']],
		then: ['move bodyslam', 'move icebeam'],
	},
	// What each holds, and how fast each is: an item knocked off, an item shown by its healing, a Speed lowered by a
	// move and then quartered by paralysis, and a Pokemon whose sets include a Hidden Power.
	kit: {
		title: 'A scripted battle: an item knocked off and one shown; Speed lowered, then paralysed',
		p1: [set('Snorlax', 71, 'Leftovers', 'Thick Fat', ['curse', 'bodyslam', 'earthquake', 'rest']), set('Starmie', 77, 'Leftovers', 'Natural Cure', ['surf', 'thunderbolt', 'recover', 'rapidspin']), set('Flygon', 80, 'Choice Band', 'Levitate', ['earthquake', 'rockslide', 'fireblast', 'quickattack'])],
		p2: [set('Hariyama', 81, 'Leftovers', 'Thick Fat', ['knockoff', 'crosschop', 'rockslide', 'bulkup']), set('Zapdos', 76, 'Leftovers', 'Pressure', ['thunderwave', 'thunderbolt', 'hiddenpowergrass', 'rest']), set('Kingdra', 80, 'Chesto Berry', 'Swift Swim', ['raindance', 'surf', 'icebeam', 'rest'])],
		turns: [['move curse', 'move knockoff'], ['move bodyslam', 'move bulkup'], ['move bodyslam', 'switch 2'], ['move bodyslam', 'move thunderwave'], ['move bodyslam', 'move thunderbolt'], ['move rest', 'switch 3'], ['move bodyslam', 'move raindance'], ['move bodyslam', 'move surf']],
		then: ['move bodyslam', 'move surf'],
	},
	// The four weathers of Gen 3, each over a real turn, and the changes between them: rain from a move (five turns,
	// counted down), sun taking its place, hail, a sandstorm, then a sandstorm from an ability, which does not end by
	// itself, and rain over that.
	skies: {
		title: 'A scripted battle: rain, sun, hail and sandstorm, from moves and from an ability',
		p1: [set('Milotic', 80, 'Leftovers', 'Marvel Scale', ['raindance', 'hail', 'surf', 'recover']), set('Flygon', 80, 'Leftovers', 'Levitate', ['earthquake', 'rockslide', 'fireblast', 'quickattack']), set('Raikou', 76, 'Leftovers', 'Pressure', ['thunderbolt', 'calmmind', 'crunch', 'substitute'])],
		p2: [set('Claydol', 80, 'Leftovers', 'Levitate', ['sunnyday', 'sandstorm', 'rapidspin', 'psychic']), set('Tyranitar', 78, 'Leftovers', 'Sand Stream', ['rockslide', 'crunch', 'earthquake', 'dragondance']), set('Blissey', 76, 'Leftovers', 'Natural Cure', ['seismictoss', 'softboiled', 'toxic', 'icebeam'])],
		turns: [['move raindance', 'move rapidspin'], ['move recover', 'move rapidspin'], ['move recover', 'move sunnyday'], ['move hail', 'move rapidspin'], ['move recover', 'move sandstorm'], ['move recover', 'switch 2'], ['move recover', 'move dragondance'], ['move raindance', 'move rockslide'], ['move surf', 'move rockslide']],
		then: ['move surf', 'move rockslide'],
	},
	// Spikes thrown three times onto his side, a fourth that fails, a Pokemon coming in onto them, and a Rapid Spin
	// that sweeps them away; then one layer onto the other side.
	spikes: {
		title: 'A scripted battle: Spikes in three layers, a switch in onto them, and a Rapid Spin',
		p1: [set('Milotic', 80, 'Leftovers', 'Marvel Scale', ['recover', 'surf', 'toxic', 'icebeam']), set('Starmie', 77, 'Leftovers', 'Natural Cure', ['rapidspin', 'surf', 'recover', 'thunderbolt']), set('Raikou', 76, 'Leftovers', 'Pressure', ['thunderbolt', 'calmmind', 'crunch', 'substitute']), set('Cloyster', 80, 'Leftovers', 'Shell Armor', ['spikes', 'surf', 'icebeam', 'explosion'])],
		p2: [set('Skarmory', 80, 'Leftovers', 'Keen Eye', ['spikes', 'toxic', 'protect', 'drillpeck']), set('Blissey', 76, 'Leftovers', 'Natural Cure', ['seismictoss', 'softboiled', 'toxic', 'icebeam']), set('Gengar', 78, 'Leftovers', 'Levitate', ['thunderbolt', 'icepunch', 'firepunch', 'substitute'])],
		turns: [['move recover', 'move spikes'], ['move recover', 'move spikes'], ['move recover', 'move spikes'], ['move recover', 'move spikes'], ['switch 3', 'move protect'], ['switch 2', 'move protect'], ['move rapidspin', 'move drillpeck'], ['switch 4', 'move protect'], ['move spikes', 'move drillpeck'], ['move surf', 'switch 2']],
		then: ['move surf', 'move seismictoss'],
	},
	// Spikes onto the other side: three layers one after another and a fourth that fails, so the far bed is seen with
	// one, two and three; then the other side's next Pokemon comes in onto them.
	spikesfar: {
		title: 'A scripted battle: three layers of Spikes onto the other side, a fourth that fails, a switch in onto them',
		p1: [set('Skarmory', 80, 'Leftovers', 'Keen Eye', ['spikes', 'toxic', 'protect', 'drillpeck']), set('Snorlax', 71, 'Leftovers', 'Thick Fat', ['curse', 'bodyslam', 'rest', 'earthquake'])],
		p2: [set('Blissey', 76, 'Leftovers', 'Natural Cure', ['softboiled', 'seismictoss', 'toxic', 'icebeam']), set('Milotic', 80, 'Leftovers', 'Marvel Scale', ['recover', 'surf', 'toxic', 'icebeam'])],
		turns: [['move spikes', 'move softboiled'], ['move spikes', 'move softboiled'], ['move spikes', 'move softboiled'], ['move spikes', 'move softboiled'], ['move protect', 'switch 2'], ['move drillpeck', 'move recover']],
		then: ['move drillpeck', 'move surf'],
	},
	// Sleep: his Snorlax put to sleep by Spore, switched out asleep and back (in Gen 3 the count is kept), woken; the
	// other side's Milotic sleeps by Rest (two turns, then it wakes); then his Snorlax rests too.
	sleep: {
		title: 'A scripted battle: asleep by a move, through a switch out and back, and by Rest on each side',
		seed: [1, 2, 3, 4], // with this seed the Spore's sleep lasts through the switch out and back
		p1: [set('Snorlax', 71, 'Leftovers', 'Thick Fat', ['curse', 'bodyslam', 'rest', 'earthquake']), set('Starmie', 77, 'Leftovers', 'Natural Cure', ['surf', 'recover', 'thunderbolt', 'rapidspin'])],
		p2: [set('Breloom', 79, 'Leftovers', 'Effect Spore', ['spore', 'machpunch', 'swordsdance', 'leechseed']), set('Milotic', 80, 'Leftovers', 'Marvel Scale', ['rest', 'surf', 'toxic', 'icebeam'])],
		turns: [['move curse', 'move spore'], ['move bodyslam', 'move swordsdance'], ['switch 2', 'move swordsdance'], ['switch 2', 'move swordsdance'], ['move bodyslam', 'move swordsdance'], ['move bodyslam', 'move swordsdance'], ['move bodyslam', 'move swordsdance'], ['move bodyslam', 'switch 2'], ['move bodyslam', 'move rest'], ['move curse', 'move surf'], ['move curse', 'move surf'], ['move curse', 'move surf'], ['move rest', 'move surf'], ['move curse', 'move surf'], ['move curse', 'move surf'], ['move curse', 'move surf']],
		then: ['move bodyslam', 'move surf'],
	},
	// For the terrain drafts: his Raikou behind a substitute with two layers of Spikes at its feet, then a Thunderbolt
	// that is super effective on the other side's Skarmory.
	place: {
		title: 'A scripted battle: a substitute up, Spikes down, and a super effective hit',
		p1: [set('Raikou', 76, 'Leftovers', 'Pressure', ['substitute', 'thunderbolt', 'calmmind', 'crunch']), set('Milotic', 80, 'Leftovers', 'Marvel Scale', ['recover', 'surf', 'toxic', 'icebeam'])],
		p2: [set('Skarmory', 80, 'Leftovers', 'Keen Eye', ['spikes', 'toxic', 'protect', 'drillpeck']), set('Blissey', 76, 'Leftovers', 'Natural Cure', ['softboiled', 'seismictoss', 'toxic', 'icebeam'])],
		turns: [['move substitute', 'move spikes'], ['move calmmind', 'move spikes'], ['move thunderbolt', 'move drillpeck'], ['move thunderbolt', 'move drillpeck']],
		then: ['move thunderbolt', 'move seismictoss'],
	},
	// Bad poison: it grows by a sixteenth each turn, starts again from one sixteenth when the Pokemon comes back in,
	// and Rest ends it. On both sides, so his exact figure and the other side's percent are both seen.
	toxic: {
		title: 'A scripted battle: bad poison growing, starting again after a switch, ended by Rest',
		p1: [set('Snorlax', 71, 'Leftovers', 'Thick Fat', ['curse', 'bodyslam', 'rest', 'earthquake']), set('Milotic', 80, 'Leftovers', 'Marvel Scale', ['toxic', 'surf', 'recover', 'icebeam'])],
		p2: [set('Skarmory', 80, 'Leftovers', 'Keen Eye', ['toxic', 'protect', 'drillpeck', 'spikes']), set('Blissey', 76, 'Leftovers', 'Natural Cure', ['softboiled', 'seismictoss', 'toxic', 'icebeam'])],
		turns: [['move curse', 'move toxic'], ['move curse', 'move spikes'], ['move curse', 'move spikes'], ['switch 2', 'switch 2'], ['move toxic', 'move softboiled'], ['move recover', 'move softboiled'], ['switch 2', 'move softboiled'], ['move curse', 'move softboiled'], ['move rest', 'move softboiled'], ['move curse', 'move softboiled']],
		then: ['move bodyslam', 'move softboiled'],
	},
	// Leech Seed: his Snorlax seeded and sapped; left behind by a switch; put on Starmie and spun off; thrown at a
	// Grass type, which cannot be seeded; then his Sceptile seeds the other side's Blissey, so both views are seen.
	seed: {
		title: 'A scripted battle: Leech Seed set, sapping, spun off, refused by a Grass type, and on the other side',
		p1: [set('Snorlax', 71, 'Leftovers', 'Thick Fat', ['curse', 'bodyslam', 'rest', 'earthquake']), set('Starmie', 77, 'Leftovers', 'Natural Cure', ['rapidspin', 'surf', 'recover', 'thunderbolt']), set('Sceptile', 79, 'Leftovers', 'Overgrow', ['leechseed', 'leafblade', 'substitute', 'hiddenpowerice'])],
		p2: [set('Venusaur', 81, 'Leftovers', 'Overgrow', ['leechseed', 'synthesis', 'sludgebomb', 'gigadrain']), set('Blissey', 76, 'Leftovers', 'Natural Cure', ['softboiled', 'seismictoss', 'toxic', 'icebeam'])],
		turns: [['move curse', 'move leechseed'], ['move curse', 'move synthesis'], ['switch 2', 'move leechseed'], ['move rapidspin', 'move synthesis'], ['switch 3', 'move leechseed'], ['move leafblade', 'switch 2'], ['move leechseed', 'move softboiled'], ['move leafblade', 'move softboiled']],
		then: ['move leafblade', 'move icebeam'],
	},
	// Held in: Wrap by a Shuckle (it hurts each turn, and ends at once when the Shuckle leaves), Mean Look by a
	// Misdreavus, then a Dugtrio whose Arena Trap the request can only call "maybe"; then his Umbreon holds the other
	// side's Blissey with Mean Look.
	trap: {
		title: 'A scripted battle: Wrap, Mean Look, a hidden Arena Trap, and Mean Look on the other side',
		p1: [set('Snorlax', 71, 'Leftovers', 'Thick Fat', ['curse', 'bodyslam', 'rest', 'earthquake']), set('Umbreon', 78, 'Leftovers', 'Synchronize', ['meanlook', 'toxic', 'moonlight', 'pursuit'])],
		p2: [set('Shuckle', 98, 'Leftovers', 'Sturdy', ['wrap', 'toxic', 'rest', 'encore']), set('Misdreavus', 82, 'Leftovers', 'Levitate', ['meanlook', 'calmmind', 'shadowball', 'thunderbolt']), set('Dugtrio', 79, 'Choice Band', 'Arena Trap', ['earthquake', 'rockslide', 'aerialace', 'hiddenpowerbug']), set('Blissey', 76, 'Leftovers', 'Natural Cure', ['softboiled', 'seismictoss', 'toxic', 'icebeam'])],
		turns: [['move curse', 'move wrap'], ['move curse', 'move wrap'], ['move curse', 'switch 2'], ['move curse', 'move meanlook'], ['move rest', 'move calmmind'], ['move curse', 'switch 3'], ['move rest', 'move rockslide'], ['move curse', 'switch 4'], ['switch 2', 'move softboiled'], ['move meanlook', 'move softboiled'], ['move toxic', 'move softboiled']],
		then: ['move pursuit', 'move seismictoss'],
	},
	// The two screens. No Gen 3 random-battle set has Reflect or Light Screen, so this scripted battle is the only
	// place they can be seen: put up, counted down, broken by Brick Break, and run out on the other side.
	screens: {
		title: 'A scripted battle: Reflect and Light Screen on each side, counted down, broken and run out',
		p1: [set('Alakazam', 80, 'Leftovers', 'Synchronize', ['reflect', 'lightscreen', 'psychic', 'recover']), set('Snorlax', 71, 'Leftovers', 'Thick Fat', ['curse', 'bodyslam', 'rest', 'earthquake'])],
		p2: [set('Hariyama', 81, 'Leftovers', 'Thick Fat', ['brickbreak', 'bulkup', 'rockslide', 'knockoff']), set('Alakazam', 80, 'Leftovers', 'Synchronize', ['reflect', 'lightscreen', 'psychic', 'recover'])],
		turns: [['move reflect', 'move bulkup'], ['move lightscreen', 'move bulkup'], ['move recover', 'move brickbreak'], ['move reflect', 'switch 2'], ['move recover', 'move reflect'], ['move recover', 'move lightscreen'], ['move recover', 'move recover'], ['move recover', 'move recover'], ['move recover', 'move recover'], ['move recover', 'move recover']],
		then: ['move psychic', 'move recover'],
	},
	// A type that changes. Color Change on each side (Kecleon is the one species of this format that has it), a
	// traced Color Change, and the three moves that change a type, which no set of this format has: Camouflage,
	// Conversion and Conversion 2. Each change ends when the Pokemon leaves. `truth`: what the simulator itself holds
	// at every choice is written beside the fixture, for the model test.
	types: {
		title: 'A scripted battle: Color Change on each side, a traced one, Camouflage, Conversion and Conversion 2',
		truth: true,
		p1: [set('Kecleon', 92, 'Leftovers', 'Color Change', ['icebeam', 'thunderbolt', 'recover', 'camouflage'], NO_ATK), set('Snorlax', 71, 'Leftovers', 'Thick Fat', ['bodyslam', 'earthquake', 'shadowball', 'rest'])],
		p2: [set('Starmie', 77, 'Leftovers', 'Natural Cure', ['surf', 'thunderbolt', 'camouflage', 'recover'], NO_ATK), set('Porygon2', 80, 'Leftovers', 'Trace', ['conversion', 'conversion2', 'icebeam', 'recover'], NO_ATK), set('Kecleon', 92, 'Leftovers', 'Color Change', ['brickbreak', 'return', 'shadowball', 'thunderwave'])],
		turns: [['move recover', 'move surf'], ['move icebeam', 'move thunderbolt'], ['move recover', 'move camouflage'], ['move recover', 'switch 2'], ['move thunderbolt', 'move conversion'], ['move icebeam', 'move conversion2'], ['move camouflage', 'move recover'], ['switch 2', 'switch 3'], ['move earthquake', 'move brickbreak'], ['move shadowball', 'move brickbreak']],
		then: ['move earthquake', 'move brickbreak'],
	},
	// Transform on each side. His Ditto into a Zapdos that has just raised its Speed, out and in again (itself once
	// more), then into the same Zapdos behind its substitute; the other side's Ditto into his Claydol, which hangs in
	// the air and has raised its defences, and is then immune to Earthquake by the copied Levitate; and his Ditto
	// into a Kecleon whose Color Change has already made it another type, and is then changed again itself.
	ditto: {
		title: 'A scripted battle: Transform on each side, through a switch, behind a substitute, and into a changed type',
		truth: true,
		p1: [set('Ditto', 100, 'Leftovers', 'Limber', ['transform']), set('Claydol', 82, 'Leftovers', 'Levitate', ['earthquake', 'psychic', 'cosmicpower', 'rapidspin'])],
		p2: [set('Zapdos', 76, 'Leftovers', 'Pressure', ['thunderbolt', 'hiddenpowerice', 'agility', 'substitute'], { evs: { hp: 85, atk: 0, def: 85, spa: 85, spd: 85, spe: 85 }, ivs: { hp: 31, atk: 2, def: 30, spa: 31, spd: 31, spe: 31 } }), set('Ditto', 100, 'Leftovers', 'Limber', ['transform']), set('Kecleon', 92, 'Leftovers', 'Color Change', ['brickbreak', 'return', 'shadowball', 'recover'])],
		turns: [['move transform', 'move agility'], ['move thunderbolt', 'move substitute'], ['switch 2', 'move hiddenpower'], ['switch 2', 'move agility'], ['move transform', 'move agility'], ['switch 2', 'switch 2'], ['move cosmicpower', 'move transform'], ['move cosmicpower', 'move psychic'], ['move earthquake', 'move rapidspin'], ['move psychic', 'switch 3'], ['switch 2', 'move recover'], ['move transform', 'move shadowball'], ['move recover', 'move shadowball']],
		then: [['move shadowball', 'move psychic', 'move thunderbolt'], ['move shadowball', 'move hiddenpower', 'move psychic', 'move transform']],
	},
	// Castform's Forecast: its form and its type follow the weather (sun, rain, hail), on each side, and it is plain
	// again when it leaves. Then rain from the other side's Kyogre changes his.
	castform: {
		title: 'A scripted battle: Castform in sun, rain and hail on each side, and under a Kyogre\'s rain',
		truth: true,
		p1: [set('Castform', 90, 'Leftovers', 'Forecast', ['sunnyday', 'raindance', 'hail', 'fireblast'], NO_ATK), set('Snorlax', 71, 'Leftovers', 'Thick Fat', ['bodyslam', 'earthquake', 'shadowball', 'rest'])],
		p2: [set('Castform', 90, 'Leftovers', 'Forecast', ['return', 'icebeam', 'thunderbolt', 'thunderwave']), set('Kyogre', 72, 'Leftovers', 'Drizzle', ['surf', 'icebeam', 'thunder', 'calmmind'], NO_ATK)],
		turns: [['move sunnyday', 'move icebeam'], ['move raindance', 'move icebeam'], ['move hail', 'move return'], ['move fireblast', 'switch 2'], ['switch 2', 'move surf']],
		then: ['move bodyslam', 'move surf'],
	},
	// His Rhydon's four moves do four things to the Gyarados in front of it: Thunderbolt four times, Rock Slide twice,
	// Surf half, Earthquake nothing. Then a Mantine, whose two abilities in this format are Swift Swim and Water Absorb
	// (not shown, so not known), and a Gengar, whose only one is Levitate. For how a move's card says what it does.
	versus: {
		title: 'A scripted battle: one Pokemon\'s four moves against a Gyarados, a Mantine and a Gengar',
		p1: [set('Rhydon', 80, 'Leftovers', 'Rock Head', ['thunderbolt', 'rockslide', 'surf', 'earthquake']), set('Snorlax', 71, 'Leftovers', 'Thick Fat', ['bodyslam', 'earthquake', 'shadowball', 'rest']), set('Starmie', 77, 'Leftovers', 'Natural Cure', ['surf', 'thunderbolt', 'recover', 'rapidspin'])],
		p2: [set('Gyarados', 75, '', 'Intimidate', ['dragondance', 'haze']), set('Mantine', 84, '', 'Swift Swim', ['haze', 'agility']), set('Gengar', 75, '', 'Levitate', ['haze', 'meanlook'])],
		turns: [['move rockslide', 'switch 2'], ['move rockslide', 'switch 3'], ['move thunderbolt', 'move haze']],
		then: ['move thunderbolt', 'move haze'],
	},
};
const [name, out] = process.argv.slice(2), scene = SCENES[name]; if (!scene) { console.error('scenes:', Object.keys(SCENES).join(', ')); process.exit(1); }
const NAMES = ['Trainer 9150', 'PokeZero'];
const battle = new Battle({ formatid: 'gen3customgame', seed: process.env.SEED ? process.env.SEED.split(',').map(Number) : scene.seed || [3, 1, 4, 1] });
battle.setPlayer('p1', { name: NAMES[0], team: Teams.pack(scene.p1) }); battle.setPlayer('p2', { name: NAMES[1], team: Teams.pack(scene.p2) });
const events = [], truth = []; let at = 0, rq = 0, decision = 0, guard = 0;
// what the simulator itself holds of every Pokemon, at a choice
const snap = (p) => ({ name: p.name, species: p.species.name, active: p.isActive, fainted: p.fainted, hp: p.hp, maxhp: p.maxhp, status: p.status, types: p.getTypes(), ability: battle.dex.abilities.get(p.ability).name, baseAbility: battle.dex.abilities.get(p.baseAbility).name,
	boosts: Object.fromEntries(Object.entries(p.boosts).filter(([, n]) => n)), stats: { ...p.storedStats }, own: { ...p.baseStoredStats }, speed: p.isActive && !p.fainted ? p.getStat('spe') : null, transformed: !!p.transformed, substitute: !!p.volatiles.substitute,
	moves: p.moveSlots.map((m) => ({ id: m.id, pp: m.pp, maxpp: m.maxpp })) });
function flush() { const raw = battle.log.slice(at); at = battle.log.length; const lines = [];
	for (let k = 0; k < raw.length; k++) { const l = raw[k]; if (l.startsWith('|split|')) { lines.push(l === '|split|p1' ? raw[k + 1] : raw[k + 2]); k += 2; } else if (l && !l.startsWith('|t:|') && !l.startsWith('|debug|')) lines.push(l); }
	if (lines.length) events.push({ type: 'lines', lines: lines.map((l) => l.replace('[Gen 3] Custom Game', '[Gen 3] Random Battle')) }); }
function chance() { let a = 0, b = 0; for (const p of battle.sides[0].pokemon) a += p.hp / p.maxhp; for (const p of battle.sides[1].pokemon) b += p.hp / p.maxhp; const n = battle.sides[0].pokemon.length;
	const c = Math.min(0.97, Math.max(0.03, 1 / (1 + Math.exp(-(a - b) * 3 / n)))), w = 0.12; return { chance: +c.toFixed(3), band: [+Math.max(0.005, c - w).toFixed(3), +Math.min(0.995, c + w).toFixed(3)] }; }
let step = 0;
while (!battle.ended && guard++ < 200) { flush(); const r1 = battle.sides[0].activeRequest, r2 = battle.sides[1].activeRequest; let rqid = 0;
	if (r1) { const request = JSON.parse(JSON.stringify(r1)); rqid = request.rqid = ++rq; events.push({ type: 'request', rqid, request }); truth.push({ rqid, turn: battle.turn, weather: battle.field.weather, p1: battle.sides[0].pokemon.map(snap), p2: battle.sides[1].pokemon.map(snap) }); }
	const forced = (r1 && r1.forceSwitch) || (r2 && r2.forceSwitch), pair = forced ? ['default', 'default'] : scene.turns[step] || scene.then; if (!forced) step++;
	const think = r2 && !r2.wait ? { type: 'thinking', kind: 'chance', turn: battle.turn, decision: ++decision, data: chance() } : null;
	for (const i of [0, 1]) { const r = i ? r2 : r1; if (!r || r.wait) continue; const first = 1 + r.side.pokemon.findIndex((p, k) => k && !/ fnt$/.test(p.condition)); /* what "default" sends in at a forced switch: read before the choice is made, since making it changes the order */
		let c; for (c of [].concat(pair[i], 'default')) if (battle.choose(i ? 'p2' : 'p1', c)) break; /* a step may name several choices: the first that can be made is */ if (i === 0) events.push({ type: 'choice', choice: c === 'default' ? (r.forceSwitch ? 'switch ' + first : 'move 1') : c.replace(/^move (\D.*)$/, (m, id) => 'move ' + (1 + r.active[0].moves.findIndex((x) => x.id === id))), rqid }); }
	if (think) events.push(think); }
flush(); const winner = battle.winner === NAMES[0] ? 'visitor' : battle.winner ? 'bot' : 'tie';
events.push({ type: 'end', winner, reason: 'normal', record: { v: 1, format: 'gen3randombattle', model: { name: 'stand-in' }, simulator: null, seed: null, inputLog: null, thinking: events.filter((e) => e.type === 'thinking'), result: { winner, turns: battle.turn } } });
fs.writeFileSync(out, JSON.stringify({ v: 1, id: 'sim-' + name, title: scene.title, bot: NAMES[1], note: 'A scripted simulator battle. The chance events are stand-ins, not a network\'s.', name: NAMES[0], describe: { kind: 'browser', format: 'gen3randombattle', model: { name: 'stand-in' }, shows: { chance: 'live', policy: 'never', beliefs: 'never', time: 'never' } }, events }));
if (scene.truth) fs.writeFileSync(out.replace(/\.json$/, '.truth.json'), JSON.stringify(truth));
const lines = events.filter((e) => e.type === 'lines').flatMap((e) => e.lines);
console.log(name, 'turns', battle.turn, winner, events.filter((e) => e.type === 'choice').map((e) => e.choice).join(', '));
for (const l of lines.slice(0, 400)) if (/\|-status|curestatus|psn|\|-miss|\|cant\|/.test(l) || /Substitute|weather|\|turn\||item|status|boost|switch|cant|side|Spikes|fail|Leech|activate|-end|immune|partially|typechange|transform|formechange|-ability|-start/.test(l)) console.log('  ', l);
