// board.js: the board, for a sheet that can open at any time. Used by the engines that have a host with one.
//
// boardFrom(address, base) returns board(query): a plain request beside the battle, never through it, so asking
// while a battle is open changes nothing in the battle.
//
//   board({ line, rows, name })   line:  a lineage's id (default: that of the model the host is running)
//                            rows:  'all' (default) or 'server' (only games played on the server)
//                            name:  one name's games: `recent` then holds only that name's, and `player` its record
//   -> { v: 2, line, rows,
//        lines:       [{ id, latest: { model, games }, games, wins, losses, ties }],   every lineage with games
//        checkpoints: [{ model, games, from, to, played, wins }],   this lineage's checkpoints in the order they
//                                                         came; `from` is where a chart marks the change
//        games, wins, losses, ties,                       this lineage's; wins are the VISITORS' wins
//        players: [{ name, games, wins, losses, ties, last }],                        the first twenty
//        recent:  [{ at, name, result: 'win' | 'loss' | 'tie', turns, end, engine: 'server' | 'browser', model, seeds }],
//                                                         seeds: on a browser row 'issued' (the host dealt it) or
//                                                         'own'; null on a server row
//        player:  { name, games, wins, losses, ties },    only when a name was asked for: ALL of that name's games in
//                                                         the lineage (not only those in `recent`), the name as last
//                                                         filed; games 0 when there is none. A name is matched by its
//                                                         letters and digits, any case; the whole name, never a part
//                                                         newest first, 200 at most; result is the visitor's;
//                                                         model is the checkpoint the game was played against
//        rolling: [{ at, n, rate, net, ties }],                      oldest first, a point a game: the visitors' share of
//                                                         wins over the last n (20 at most) games up to it
//        days:    [{ day, games, wins }] }
//
// A lineage is one line of training; a newer checkpoint of it takes the older one's place on the page, and the board
// stays the lineage's. `checkpoints[].games` is how many games that checkpoint was trained on (null if not known).
// A game played in a browser is a row only after the host has played it again with its own model and every move of
// the bot's and the result agreed; such a row has engine 'browser'. Names are typed by visitors: draw them as text.
// Rejects with an Error whose code is 'board' when the host has no board or does not answer.
export function boardFrom(address, base) {
	return async function board(query = {}) {
		const fail = (why) => { const e = new Error(why); e.code = 'board'; throw e; };
		if (!address) fail('This page has no board.');
		const url = new URL(address, base);
		url.searchParams.set('v', '2');
		if (typeof query.line === 'string' && query.line) url.searchParams.set('line', query.line);
		else if (typeof query.model === 'string' && query.model) url.searchParams.set('model', query.model); // a model's lineage
		if (query.rows === 'server') url.searchParams.set('rows', 'server');
		if (typeof query.name === 'string') url.searchParams.set('name', query.name.slice(0, 40)); // one name's games
		let answer;
		try { const r = await fetch(url, { cache: 'no-store' }); if (!r.ok) throw new Error(String(r.status)); answer = await r.json(); } catch { fail('The board is not answering.'); }
		if (!answer || answer.v !== 2 || !Array.isArray(answer.recent)) fail('The board is not answering.');
		return answer;
	};
}

// modelsFrom(address, base) returns models(): what a host's server plays, for a list (the same entries a browser
// engine's models() gives, with where: 'server' and nothing to download). Facts only; what is not known is null.
//   -> [{ id, name, checkpoint: { model, games }, where: 'server', parameters,
//         score: { against, wins, games, rate, by } | null,    its score against Foul Play on the meta it trained on
//         meta:  { format, date, commit } | null }]             the date of the sets it trained on
export function modelsFrom(address, base) {
	return async function models() {
		if (!address) return [];
		try { const r = await fetch(new URL(address, base), { cache: 'no-store' }); const list = r.ok ? await r.json() : []; return Array.isArray(list) ? list : []; } catch { return []; }
	};
}
