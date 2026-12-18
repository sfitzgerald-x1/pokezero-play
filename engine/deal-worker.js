// deal-worker.js: the team a battle's seeds deal, with nothing but the simulator. browser-engine.js asks it before
// anything else of the engine is on the device (the network, Python, the bot), so a visitor can see the six they
// will play with while those arrive. A classic worker.
//   in:  { key, sim, format, name, botName, seeds: { battle, p1, p2 } }
//   out: { type: 'dealt', key, team }   team: the visitor's first request's `side.pokemon`, the six in order
//        { type: 'failed', key, message }
// The battle opened here is thrown away; the engine opens its own from the same seeds, which deal the same team.
'use strict';
self.onmessage = async (message) => {
	const m = message.data;
	if (m.hello) self.postMessage({ type: 'up', key: m.key }); // (this file came and runs: said only to an engine that asks, so a page from before it is told nothing new)
	try {
		if (!self.PSSim) importScripts(m.sim);
		const stream = new self.PSSim.BattleStream(), players = self.PSSim.getPlayerStreams(stream);
		players.omniscient.write(`>start ${JSON.stringify({ formatid: m.format, seed: m.seeds.battle })}`);
		players.omniscient.write(`>player p1 ${JSON.stringify({ name: m.name, seed: m.seeds.p1 })}`);
		players.omniscient.write(`>player p2 ${JSON.stringify({ name: m.botName, seed: m.seeds.p2 })}`);
		for await (const chunk of players.p1) {
			const line = chunk.split('\n').find((l) => l.startsWith('|request|'));
			if (!line) continue;
			self.postMessage({ type: 'dealt', key: m.key, team: JSON.parse(line.slice(9)).side.pokemon });
			return;
		}
		throw new Error('the simulator gave no request');
	} catch (error) { self.postMessage({ type: 'failed', key: m.key, message: String((error && error.message) || error) }); }
};
