// statcheck.mjs [TEAMS] : the screen's worked-out stats against the simulator's own, on generated Gen 3 random-battle
// teams, and its Speed-as-it-stands against the simulator's for every stage, paralysed or not, in rain or not.
// Run where the pokemon-showdown package is installed, or with SHOWDOWN_SIM=/path/to/pokemon-showdown/dist/sim.
import { createRequire } from 'node:module';
import { workedOut, statNow, STATS } from '../model.js';
const require = createRequire(import.meta.url), { Battle, Teams } = require(process.env.SHOWDOWN_SIM || 'pokemon-showdown');
const teams = Number(process.argv[2] || 300); let mons = 0, bad = [], exact = 0, pairs = 0, noAtk = 0, atkKnown = 0;
for (let t = 0; t < teams; t++) {
	const team = Teams.generate('gen3randombattle', { seed: [t + 1, 2, 3, 4] }), battle = new Battle({ formatid: 'gen3randombattle', seed: [1, 2, 3, 4] });
	battle.setPlayer('p1', { name: 'a', team: Teams.pack(team) }); battle.setPlayer('p2', { name: 'b', team: Teams.pack(team) });
	for (const p of battle.sides[0].pokemon) { mons++;
		const ids = p.moveSlots.map((s) => (s.id.startsWith('hiddenpower') ? 'hiddenpower' : s.id)); // the other side sees a Hidden Power without its type
		const m = { species: p.species.name, look: p.species.name, level: p.level, seen: {} };
		// the third stage: his own Pokemon has transformed into it, so his request names its Hidden Power's type
		for (const stage of ['nothing seen', 'all four seen', 'copied by his own']) { if (stage !== 'nothing seen') for (const id of ids) m.seen[id] = 1; if (stage === 'copied by his own') { m.movesKnown = true; if (ids.includes('hiddenpower')) m.hpType = p.hpType; }
			const w = workedOut(m); if (!w) { bad.push(`${m.species}: no figures`); continue; }
			for (const k of STATS) { const real = p.storedStats[k], v = w[k];
				if (k === 'atk' && !v) { if (stage === 'all four seen') noAtk++; if (stage === 'copied by his own') bad.push(`${m.species} atk: no figure though every move and the Hidden Power's type are known`); continue; }
				if (k === 'atk' && stage === 'all four seen') atkKnown++;
				if (stage === 'copied by his own' && (v.lo !== v.hi || v.lo !== real)) bad.push(`${m.species} L${p.level} ${k} copied: real ${real}, worked out ${v.lo}-${v.hi} [${ids.join(',')}] ${p.hpType}`);
				if (real < v.lo || real > v.hi) bad.push(`${m.species} L${p.level} ${k} ${stage}: real ${real}, worked out ${v.lo}-${v.hi} [${ids.join(',')}]`);
				else if (stage === 'all four seen') { if (v.lo === v.hi) exact++; else pairs++; if (v.hi - v.lo > 1) bad.push(`${m.species} ${k}: a pair more than one apart, ${v.lo}-${v.hi}`); } } }
	}
}
console.log(`${mons} Pokemon of ${teams} teams: with all four moves seen ${exact} figures exact, ${pairs} a pair one apart, Attack known for ${atkKnown} and unknown for ${noAtk}`);
// Speed as it stands
const set = (species, ability) => ({ name: species, species, level: 80, item: '', ability, moves: ['surf'], nature: 'Serious', evs: { hp: 85, atk: 85, def: 85, spa: 85, spd: 85, spe: 85 }, ivs: { hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 31 } });
let checked = 0;
for (const [species, ability] of [['Kingdra', 'Swift Swim'], ['Ninjask', 'Speed Boost'], ['Snorlax', 'Thick Fat'], ['Ludicolo', 'Swift Swim'], ['Shuckle', 'Sturdy'], ['Jolteon', 'Volt Absorb']]) for (const rain of [false, true]) for (const par of [false, true]) for (let n = -6; n <= 6; n++) {
	const battle = new Battle({ formatid: 'gen3customgame', seed: [1, 2, 3, 4] }); battle.setPlayer('p1', { name: 'a', team: Teams.pack([set(species, ability)]) }); battle.setPlayer('p2', { name: 'b', team: Teams.pack([set('Blissey', 'Natural Cure')]) });
	const p = battle.sides[0].active[0]; if (rain) battle.field.setWeather('raindance', p); if (par) p.setStatus('par'); p.boosts.spe = n;
	const real = p.getStat('spe'), mine = statNow(p.storedStats.spe, { boosts: { spe: n }, status: par ? 'par' : '' }, 'spe', rain ? 'RainDance' : null, ability === 'Swift Swim' ? 'Swift Swim' : ability); checked++;
	if (real !== mine) bad.push(`${species} stage ${n}${par ? ' paralysed' : ''}${rain ? ' in rain' : ''}: the simulator ${real}, the screen ${mine}`);
}
console.log(`Speed as it stands: ${checked} cases against the simulator`);
const kinds = {}; for (const b of bad) { const k = / (atk|def|spa|spd|spe) /.test(b) ? RegExp.$1 : /stage/.test(b) ? 'speed as it stands' : 'other'; kinds[k] = (kinds[k] || 0) + 1; }
console.log(bad.length ? `${bad.length} WRONG ${JSON.stringify(kinds)}\n` + bad.slice(0, 12).join('\n') + '\n' + bad.filter((b) => /stage/.test(b)).slice(0, 12).join('\n') : 'all agree'); process.exit(bad.length ? 1 : 0);
