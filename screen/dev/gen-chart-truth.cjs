// gen-chart-truth.cjs OUT.json : what the simulator ITSELF answers, for the model test to hold the screen to.
//   pairs    every attacking type against every type and every pair of types, by the simulator's own functions
//            (getImmunity, getEffectiveness): 0, 0.25, 0.5, 1, 2 or 4
//   battles  one-turn battles on the simulator: a move used on a Pokemon, and whether the simulator let it land
//            (a status on a type that cannot have it, a fixed amount on a Ghost, an ability that takes the hit)
// Run as gen-data.cjs is:  SHOWDOWN_SIM=/path/to/pokemon-showdown/dist/sim SHOWDOWN_COMMIT=<40 hex> node gen-chart-truth.cjs OUT.json
const SIM = process.env.SHOWDOWN_SIM || 'pokemon-showdown'; const { Dex, Battle, Teams } = require(SIM); const fs = require('node:fs');
const dex = Dex.mod('gen3');
const TYPES = [...new Set(dex.species.all().filter((s) => s.gen <= 3 && s.num >= 1 && s.num <= 386).flatMap((s) => s.types))].sort();
const pairs = {}; for (const atk of TYPES) { pairs[atk] = {}; for (let i = 0; i < TYPES.length; i++) for (let j = i; j < TYPES.length; j++) { const types = i === j ? [TYPES[i]] : [TYPES[i], TYPES[j]]; pairs[atk][types.join('/')] = dex.getImmunity(atk, types) ? 2 ** dex.getEffectiveness(atk, types) : 0; } }
const set = (species, ability, moves) => ({ name: species, species, level: 100, item: '', ability, moves, gender: '', nature: 'Serious', evs: { hp: 85, atk: 85, def: 85, spa: 85, spd: 85, spe: 85 }, ivs: { hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 31 } });
// [the move, who uses it, on whom, the ability that one has]
const CASES = [
	['earthquake', 'Snorlax', 'Zapdos', 'Pressure'], ['thunderbolt', 'Raikou', 'Sandslash', 'Sand Veil'], ['psychic', 'Mewtwo', 'Umbreon', 'Synchronize'], ['shadowball', 'Gengar', 'Snorlax', 'Immunity'], ['bodyslam', 'Snorlax', 'Gengar', 'Insomnia'], ['sludgebomb', 'Muk', 'Registeel', 'Clear Body'], ['brickbreak', 'Hitmonlee', 'Gengar', 'Insomnia'], ['surf', 'Blastoise', 'Arcanine', 'Intimidate'],
	['toxic', 'Snorlax', 'Muk', 'Sticky Hold'], ['toxic', 'Snorlax', 'Registeel', 'Clear Body'], ['toxic', 'Snorlax', 'Blastoise', 'Torrent'], ['poisonpowder', 'Tangela', 'Muk', 'Sticky Hold'],
	['willowisp', 'Gengar', 'Arcanine', 'Intimidate'], ['willowisp', 'Gengar', 'Snorlax', 'Thick Fat'],
	['thunderwave', 'Raikou', 'Sandslash', 'Sand Veil'], ['thunderwave', 'Raikou', 'Jolteon', 'Static'], ['thunderwave', 'Raikou', 'Lanturn', 'Volt Absorb'], ['thunderwave', 'Raikou', 'Snorlax', 'Thick Fat'],
	['glare', 'Dunsparce', 'Gengar', 'Insomnia'], ['glare', 'Dunsparce', 'Snorlax', 'Thick Fat'], ['stunspore', 'Tangela', 'Vileplume', 'Chlorophyll'],
	['leechseed', 'Tangela', 'Vileplume', 'Chlorophyll'], ['leechseed', 'Tangela', 'Snorlax', 'Thick Fat'], ['sandattack', 'Snorlax', 'Zapdos', 'Pressure'], ['meanlook', 'Umbreon', 'Gengar', 'Insomnia'], ['confuseray', 'Gengar', 'Snorlax', 'Thick Fat'],
	['seismictoss', 'Blissey', 'Gengar', 'Insomnia'], ['seismictoss', 'Blissey', 'Sudowoodo', 'Rock Head'], ['nightshade', 'Gengar', 'Snorlax', 'Thick Fat'], ['nightshade', 'Gengar', 'Umbreon', 'Synchronize'], ['sonicboom', 'Magneton', 'Gengar', 'Insomnia'], ['dragonrage', 'Charizard', 'Registeel', 'Clear Body'], ['superfang', 'Raticate', 'Gengar', 'Insomnia'], ['psywave', 'Mewtwo', 'Umbreon', 'Synchronize'],
	['fissure', 'Dugtrio', 'Zapdos', 'Pressure'], ['horndrill', 'Rhydon', 'Gengar', 'Insomnia'], ['guillotine', 'Pinsir', 'Skarmory', 'Sturdy'],
	['earthquake', 'Snorlax', 'Weezing', 'Levitate'], ['thunderbolt', 'Raikou', 'Lanturn', 'Volt Absorb'], ['surf', 'Blastoise', 'Vaporeon', 'Water Absorb'], ['flamethrower', 'Charizard', 'Rapidash', 'Flash Fire'], ['hypervoice', 'Exploud', 'Mr. Mime', 'Soundproof'], ['explosion', 'Snorlax', 'Golduck', 'Damp'],
	['tackle', 'Snorlax', 'Shedinja', 'Wonder Guard'], ['shadowball', 'Snorlax', 'Shedinja', 'Wonder Guard'], ['flamethrower', 'Charizard', 'Snorlax', 'Thick Fat'],
];
const battles = [];
for (const [move, user, target, ability] of CASES) {
	let lines = [], stopped = null;
	for (let seed = 1; seed <= 40 && stopped === null; seed++) { // a miss says nothing: another roll
		const battle = new Battle({ formatid: 'gen3customgame', seed: [seed, 2, 3, 4] });
		battle.setPlayer('p1', { name: 'a', team: Teams.pack([set(user, '', [move])]) }); battle.setPlayer('p2', { name: 'b', team: Teams.pack([set(target, ability, ['splash'])]) });
		const at = battle.log.length; const hp0 = battle.p2.active[0].hp, st0 = battle.p2.active[0].status;
		battle.choose('p1', 'move 1'); battle.choose('p2', 'move 1');
		lines = battle.log.slice(at).filter((l) => /^\|(-|move|cant)/.test(l) && !/Splash|\|-nothing/.test(l));
		if (lines.some((l) => l.startsWith('|-miss'))) continue;
		const t = battle.p2.active[0], no = lines.some((l) => /^\|-immune\|p2a/.test(l) || /^\|-fail\|/.test(l) || /^\|cant\|p\da[^|]*\|ability: Damp/.test(l) || /^\|-(heal|start|activate)\|p2a[^|]*\|.*ability: (Volt Absorb|Water Absorb|Flash Fire)/.test(l) || /\[from\] ability: (Sturdy|Soundproof|Wonder Guard|Levitate|Volt Absorb|Water Absorb|Flash Fire|Damp)/.test(l));
		stopped = no; void hp0; void st0; void t;
	}
	battles.push({ move, user, target, ability, types: dex.species.get(target).types.join('/'), stopped: !!stopped, lines: lines.slice(0, 5) });
}
const out = { from: process.env.SHOWDOWN_SIM ? `at commit ${process.env.SHOWDOWN_COMMIT || 'unknown'}` : `pokemon-showdown ${require('pokemon-showdown/package.json').version}`, types: TYPES, pairs, battles };
fs.writeFileSync(process.argv[2], JSON.stringify(out)); console.log(TYPES.length, 'types', Object.keys(pairs).length * Object.keys(pairs[TYPES[0]]).length, 'answers', battles.length, 'battles');
for (const b of battles) console.log((b.stopped ? 'STOPPED ' : 'lands   ') + b.move.padEnd(13) + (b.target + ' (' + b.types + ', ' + b.ability + ')').padEnd(44) + b.lines.map((l) => l.slice(0, 60)).join('  '));
