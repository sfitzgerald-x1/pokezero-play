// board.js: the leaderboard as a sheet that can be opened at any time. Text only (no DOM): it runs in Node.
//
// A board belongs to a lineage (one line of training). It says how the network is doing against visitors over time:
// its share of wins over the 20 games before each game, with a band that is wide while the games are few; and under
// that the last games, one row a game, newest first. A name in the list (or typed) shows that player's games with
// their record in one line. No one signs in: a name is simply a name.
// `boardFigures(answer)` is the arithmetic; `boardHtml(answer, more)` the sheet.
// The answer is the engine's `board({ line, rows, name })` (engine/board.js): its wins are the VISITORS' wins.

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const day = (at) => { const d = new Date(at); return Number.isNaN(d.getTime()) ? '' : `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`; };
const pct = (x) => Math.round(100 * x);
const WINDOW = 20;

// The network's side of the same numbers. A game the visitor lost is one the network won; a tie is neither's.
export function boardFigures(b) {
	const games = b.games || 0, won = b.losses || 0, lost = b.wins || 0, ties = b.ties || 0;
	const old = (b.recent || []).slice().reverse(); // oldest first
	// A point a game: the network's wins among the (at most) 20 games up to it. The engine's own count where it gives
	// one (`net`); else counted from the games themselves where they are all here; else one less the visitors' share.
	const whole = old.length === (b.rolling || []).length;
	const points = (b.rolling || []).map((p, i) => {
		let rate;
		if (typeof p.net === 'number' && p.n) rate = p.net / p.n;
		else if (whole) { const w = old.slice(Math.max(0, i - WINDOW + 1), i + 1); rate = w.filter((r) => r.result === 'loss').length / w.length; } else rate = 1 - p.rate;
		const se = Math.sqrt(Math.max(0, rate * (1 - rate)) / Math.max(1, p.n)); // one standard error of a share of n games
		return { at: p.at, n: p.n, rate, lo: Math.max(0, rate - se), hi: Math.min(1, rate + se) };
	});
	// where each later checkpoint began: the first point at or after its `from`
	const changes = (b.checkpoints || []).slice(1).map((c) => ({ model: c.model, games: c.games, at: c.from, i: points.findIndex((p) => p.at >= c.from) })).filter((c) => c.i >= 0);
	const firstCk = (b.checkpoints || [])[0] || null, latest = (b.checkpoints || [])[(b.checkpoints || []).length - 1] || null;
	const last = points[points.length - 1] || null;
	return { games, won, lost, ties, share: games ? won / games : 0, points, changes, firstCk, latest, last, whole, several: (b.checkpoints || []).length > 1 };
}

// Which checkpoint the games were against, in words to be read with the headline figure: a lineage's figure is not
// its newest checkpoint's unless the games were played against that one. `newest` is the checkpoint the lineage
// offers now (the board's own `lines[].latest`, or the caller's); with no games against it yet, that is said.
// Each part is a fact: [words, the checkpoint's name].
export function against(b, newest) {
	const cks = (b.checkpoints || []).filter((c) => c.played > 0), mine = (b.lines || []).find((l) => l.id === b.line), now = newest || (mine && mine.latest && mine.latest.model) || '';
	const parts = cks.length === 1 ? [['all against', cks[0].model]] : cks.map((c) => [`${c.played} against`, c.model]);
	if (now && cks.length && !cks.some((c) => c.model === now)) parts.push(['none yet against', now]);
	return parts;
}

// One player's games and record. From the engine's answer to `board({ name })` where it gives one (`player`, with
// `recent` holding that name's games); else from the list in hand, by the name, whatever its case.
export function playerOf(b, name) {
	const fold = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, ''), want = fold(name); // as the server matches names: letters and digits only, any case
	if (b.player !== undefined) { const p = b.player; return p && p.games ? { name: p.name, games: p.games, wins: p.wins || 0, losses: p.losses || 0, ties: p.ties || 0, rows: b.recent || [] } : { name: String(name || '').trim(), games: 0, wins: 0, losses: 0, ties: 0, rows: [] }; }
	const rows = want ? (b.recent || []).filter((r) => fold(r.name) === want) : [], n = (k) => rows.filter((r) => r.result === k).length;
	return { name: rows.length ? rows[0].name : String(name || '').trim(), games: rows.length, wins: n('win'), losses: n('loss'), ties: n('tie'), rows };
}

// The chart, as SVG: the network's rolling share of wins, a band of one standard error about it, a rule at 50%, and
// a mark where a newer checkpoint took over.
export function boardChart(f, w = 400, h = 150, title = (id) => id) {
	const n = f.points.length; if (!n) return '';
	const padL = 38, padR = 8, padT = 22, padB = 18, iw = w - padL - padR, ih = h - padT - padB;
	const x = (i) => padL + (n === 1 ? iw / 2 : (i * iw) / (n - 1)), y = (v) => padT + (1 - v) * ih, at = (i, v) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`;
	const band = `M${f.points.map((p, i) => at(i, p.hi)).join('L')}L${f.points.map((p, i) => at(i, p.lo)).reverse().join('L')}Z`;
	const full = f.points.findIndex((p) => p.n >= WINDOW), cut = full < 0 ? n - 1 : full; // before `cut` a point stands on fewer than 20 games
	const early = `M${f.points.slice(0, cut + 1).map((p, i) => at(i, p.rate)).join('L')}`, late = cut < n - 1 ? `M${f.points.slice(cut).map((p, i) => at(cut + i, p.rate)).join('L')}` : '';
	const grid = [0, 0.5, 1].map((v) => `<line class="${v === 0.5 ? 'half' : 'grid'}" x1="${padL}" x2="${w - padR}" y1="${y(v).toFixed(1)}" y2="${y(v).toFixed(1)}"/><text class="ax" x="${padL - 6}" y="${(y(v) + 3.5).toFixed(1)}" text-anchor="end">${pct(v)}%</text>`).join('');
	const marks = f.changes.map((c) => `<line class="ck" x1="${x(c.i).toFixed(1)}" x2="${x(c.i).toFixed(1)}" y1="${padT - 8}" y2="${h - padB}"/>${(() => { const t = title(c.model), left = x(c.i) + 5 + t.length * 8.3 > w - padR; return `<text class="ckt" x="${(x(c.i) + (left ? -5 : 5)).toFixed(1)}" y="${padT - 9}"${left ? ' text-anchor="end"' : ''}>${esc(t)}</text>`; })()}`).join('');
	const firstName = f.firstCk && f.changes.length ? `<text class="ckt" x="${padL}" y="${padT - 9}">${esc(title(f.firstCk.model))}</text>` : '';
	const lastP = f.points[n - 1];
	return `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="PokeZero's share of wins over the 20 games before each game">${grid}<path class="band" d="${band}"/>${marks}${firstName}<path class="few" d="${early}"/>${late ? `<path class="rate" d="${late}"/>` : ''}<circle class="now" cx="${x(n - 1).toFixed(1)}" cy="${y(lastP.rate).toFixed(1)}" r="3"/><text class="ax" x="${padL}" y="${h - 4}">${day(f.points[0].at)}</text><text class="ax" x="${w - padR}" y="${h - 4}" text-anchor="end">${day(lastP.at)}</text></svg>`;
}

// One game, one row: when, who (a press shows that player's games), who won, the turns or that it was given up, and
// the checkpoint it was played against when the lineage has had more than one. A hollow mark: played in a browser.
const two = (n) => String(n).padStart(2, '0');
export const when = (at) => { const d = new Date(at); return Number.isNaN(d.getTime()) ? '' : `${d.getDate()} ${MONTHS[d.getMonth()]} ${two(d.getHours())}:${two(d.getMinutes())}`; };
const won = (r) => (r.result === 'loss' ? ['n', 'lost'] : r.result === 'win' ? ['v', 'won'] : ['t', 'tie']); // the player's side of it: amber where the player won, teal where PokeZero did
// Which checkpoint a list's games were against, where the lineage has had more than one: said once, in a heading over
// the games played against it, wherever down the list that changes (a title is too long to stand in every row: it
// left a player's name no room).
const withHeads = (rows, o, title) => { let was; return rows.map((r) => { const head = o.heads && r.model !== was ? `<div class="gh lab">against <b>${esc(title(r.model || ''))}</b></div>` : ''; was = r.model; return head + gameRow(r, o); }).join(''); };
function gameRow(r, o) {
	const [cls, word] = won(r), mark = `<i class="g ${cls}${r.engine === 'browser' ? ' b' : ''}"></i>`;
	return `<div class="gm ${cls} ${o.you && r.name === o.you ? 'you' : ''}"><span class="at">${when(r.at)}</span>${o.names ? `<button type="button" class="who" data-name="${esc(r.name)}">${esc(r.name)}</button>` : ''}<span class="res">${mark}${word}</span><span class="tn">${r.end === 'forfeit' ? `gave up, ${r.turns}` : `${r.turns} turns`}</span></div>`;
}
const key = (rows) => `<span class="key"><i class="g v"></i>won <i class="g n"></i>lost${rows.some((r) => r.engine === 'browser') ? ' <i class="g n b"></i>in a browser' : ''}</span>`; // as the rows say it: from the player's side

// more: { lines: the lineages to choose between when there are several (each { id, name, facts }), rows: 'all' |
//         'server', you: the visitor's name, name: a player whose games to show (else the last games of all),
//         newest: the checkpoint the lineage offers now, when the caller knows it better than the board's answer }
// The side panel's head: its tabs (History, and Leaderboard where a page has one) and its one Close. The same in
// both of its parts, so a press changes over in place.
export const tabsHtml = (kind, board = true) => `<div class="tabs" role="tablist" aria-label="Side panel"><button type="button" role="tab" class="tab ${kind === 'hist' ? 'on' : ''}" data-tab="hist" aria-selected="${kind === 'hist'}">History<span class="keycap">H</span></button>${board ? `<button type="button" role="tab" class="tab ${kind === 'board' ? 'on' : ''}" data-tab="board" aria-selected="${kind === 'board'}">Leaderboard<span class="keycap">L</span></button>` : ''}<button type="button" class="chip" ${kind === 'board' ? 'data-board-close' : 'data-el="histClose"'} aria-label="Close the panel">Close<span class="keycap">Esc</span></button></div>`;
export function boardHtml(b, more = {}) {
	const f = boardFigures(b), lines = (more.lines || []).length > 1 ? more.lines : [], rows = more.rows === 'server' ? 'server' : 'all';
	// a checkpoint is called by its title where one is given (by the caller's list of models, or by the board's own answer), else by its id
	const T = (id) => (more.titles && more.titles[id]) || ((b.checkpoints || []).find((c) => c.model === id) || {}).title || id;
	const head = tabsHtml('board');
	// one board for each lineage: when there are several, a row to choose between them, each told by its facts
	const which = lines.length ? `<div class="lines">${lines.map((l) => `<button type="button" class="chip ${l.id === b.line ? 'on' : ''}" data-line="${esc(l.id)}" aria-pressed="${l.id === b.line}"><span class="ln">${esc(l.name)}</span>${l.facts ? `<span class="lf">${esc(l.facts)}</span>` : ''}</button>`).join('')}</div>` : '';
	const find = `<input class="find" data-find maxlength="18" autocomplete="off" spellcheck="false" placeholder="Find a player" aria-label="Find a player by name" value="${more.name ? esc(more.name) : ''}">`;
	// the small print: where the page says its games are checked (more.checked), that; else what a hollow mark means
	const fine = more.checked ? '<p class="fine">Games are checked to be legal before they count.</p>' : rows === 'all' && (b.recent || []).some((r) => r.engine === 'browser') ? '<p class="fine">A game played in a browser counts once the server has played it again and every move agrees.</p>' : '';
	if (more.name) { // one player's games
		const p = playerOf(b, more.name), rec = p.games ? `${p.wins} won, ${p.losses} lost${p.ties ? `, ${p.ties} tied` : ''} of ${p.games}` : 'No games under that name.';
		return `${head}<div class="bd" tabindex="0">${which}<div class="who-h"><button type="button" class="chip" data-name="">\u2190 All games</button>${find}</div><div class="pname ${more.you && p.name === more.you ? 'you' : ''}">${esc(p.name)}</div><div class="prec">${rec}</div>${p.games ? `<div class="lab ct">${p.rows.length < p.games ? `Last ${p.rows.length} of ${p.games} games` : `${p.games} game${p.games === 1 ? '' : 's'}`}${key(p.rows)}</div><div class="games">${withHeads(p.rows, { heads: f.several, you: more.you }, T)}</div>` : ''}${fine}</div>`;
	}
	if (!f.games) return `${head}<div class="bd">${which}<p class="none">No games yet.</p></div>`;
	// the headline: its share, of how many, and against which checkpoint, each line at a size to be read with the figure
	const sum = `<div class="sum"><b>${pct(f.share)}%</b><span><span class="big">PokeZero won ${f.won} of ${f.games}${f.ties ? `, ${f.ties} tied` : ''}</span>${against(b, more.newest).map(([w, m]) => `<span class="ag">${w} <b>${esc(T(m))}</b></span>`).join('')}</span><span class="seg"><button type="button" class="chip ${rows === 'all' ? 'on' : ''}" data-rows="all" aria-pressed="${rows === 'all'}">All</button><button type="button" class="chip ${rows === 'server' ? 'on' : ''}" data-rows="server" aria-pressed="${rows === 'server'}" title="Only games played on the server">Server</button></span></div>`;
	const chart = `<div class="lab ct">Its wins in the last ${WINDOW} games${f.last ? ` <b>${pct(f.last.rate)}%</b>` : ''}</div><div class="chart">${boardChart(f, 400, 150, T)}</div>`;
	const list = b.recent || [], games = `<div class="lab ct">${list.length < f.games ? `Last ${list.length} of ${f.games} games` : `Last ${list.length} games`}${key(list)}</div><div class="who-h">${find}</div><div class="games">${withHeads(list, { names: true, heads: f.several, you: more.you }, T)}</div>`;
	return `${head}<div class="bd" tabindex="0">${which}${sum}${chart}${games}${fine}</div>`;
}
