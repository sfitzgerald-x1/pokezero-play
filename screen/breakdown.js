// The play breakdown, as plain data (no page here). After a battle an engine may work out, for each choice the
// visitor locked, how it compares with the network's own first choice from his seat, with the dice taken out
// (engine/README.md, "The breakdown"). This file keeps what that stream says as it arrives, and says what the end
// screen reads from it. The engine grades a choice and says which turns were luck's (entry.grade, entry.lucky):
// nothing here holds a threshold.
//
//   take(b, event) -> b    the state after one event of the stream. null, or
//     { list,      one for each locked choice, in order: the choice's head ({ rqid, turn, decision, forced, his, pick,
//                  matched, before }) with state 'working' until its entry comes; then the entry, 'done' or 'could-not'.
//                  A choice with ONE option (`only`) is 'only' from the first: nothing is worked out for it
//       over,      no more will come
//       failed,    '' or the code, where nothing at all could be worked out (then list is empty)
//       summary }  the engine's own, once it is done
//
// The words. The three grades are the owner's, as a chess engine grades a move; luck is its own thing, so that a
// critical hit earns no grade and costs none. A choice between the grades has figures and no word.
export const WORDS = { same: 'Matched', below: 'Blunder', above: 'Genius', luck: 'Luck' };

// A choice with one option: a lone Struggle, a move he was locked into, a turn of recharging, the last Pokémon sent
// in. There was nothing to weigh, so it has no figure, grade, luck or mark, and is not among the choices counted.
export const only = (e) => !!e && (e.only === true || e.state === 'only');
const onlyWhat = (e) => (e.forced || (e.his && e.his.kind === 'switch') ? 'only Pokémon left' : 'only move');
export const onlyWords = (e) => `Your ${onlyWhat(e)}.`;

const failedWhole = (code) => ({ list: [], over: true, failed: code || 'error', summary: null });
// the stream ended early: what is in stays, and what never came could not be worked out
const settle = (b, code, summary = null) => (b && b.list.some((e) => e.state === 'done')
	? { ...b, over: true, summary, list: b.list.map((e) => (e.state === 'working' ? { ...e, state: 'could-not', why: code } : e)) }
	: failedWhole(code));

export function take(b, ev) {
	if (!ev) return null;
	if (ev.type === 'choices') return { list: (ev.choices || []).map((c) => ({ ...c, state: c.only === true ? 'only' : 'working' })), over: !(ev.choices || []).length, failed: '', summary: null };
	if (b && b.over) return b;
	if (ev.type === 'entry') {
		if (!b || !ev.entry) return b;
		const e = ev.entry; let i = b.list.findIndex((c) => c.rqid === e.rqid && (c.decision ?? 0) === (e.decision ?? 0)); if (i < 0) i = b.list.findIndex((c) => c.rqid === e.rqid);
		if (i < 0) return b;
		const list = b.list.slice(), one = only(list[i]) || e.state === 'only'; list[i] = { ...list[i], ...e, ...(one ? { only: true } : {}), state: one ? 'only' : e.state === 'done' ? 'done' : 'could-not' }; return { ...b, list };
	}
	if (ev.type === 'done') return b ? { ...b, over: true, summary: ev.summary || null, list: b.list.map((e) => (e.state === 'working' ? { ...e, state: 'could-not', why: 'missing' } : e)) } : failedWhole('error');
	if (ev.type === 'failed') return settle(b, ev.code || 'error');
	if (ev.type === 'stopped') return settle(b, 'stopped');
	return b;
}

// There is one to show: every choice has his chance at its request, from his seat. The end screen's chart is drawn
// from those, so that the screen holds one kind of figure; a record without them has no breakdown on the screen.
export const isOn = (b) => !!b && !b.failed && b.list.length > 0 && b.list.every((c) => typeof c.before === 'number');

// what a choice is: 'same' (he played the pick), 'below' or 'above' (the engine's grade), 'close' (worked out, no
// grade), '' (not worked out and not the pick, or one where he had no choice)
export const kind = (e) => (only(e) ? '' : e.matched ? 'same' : e.state !== 'done' ? '' : e.grade === 'below' ? 'below' : e.grade === 'above' ? 'above' : 'close');
export const luck = (e) => (e.state === 'done' && typeof e.luck === 'number' ? e.luck : null);
export const lucky = (e) => e.state === 'done' && e.lucky === true && typeof e.luck === 'number';
export const worth = (e) => (e.state === 'done' && !e.matched && typeof e.worth === 'number' ? e.worth : 0);

// (n: the choices where he had more than one option; only: the others, counted nowhere else)
export function counts(b) {
	const c = { n: 0, only: 0, same: 0, below: 0, above: 0, close: 0, luck: 0, lost: 0, busy: 0 };
	for (const e of b.list) { if (only(e)) { c.only++; continue; } c.n++; const k = kind(e); if (k) c[k]++; if (lucky(e)) c.luck++; if (e.state === 'working') c.busy++; if (e.state === 'could-not' && !e.matched) c.lost++; }
	return c;
}

// a turn's choices, the one the turn is about first: his move (or the switch he chose), then a Pokemon he had to send in
export function ofTurn(b, t) {
	const all = b.list.filter((e) => e.turn === t).sort((x, y) => (x.decision ?? 0) - (y.decision ?? 0)), main = all.find((e) => !e.forced) || all[0];
	return main ? [main, ...all.filter((e) => e !== main)] : [];
}

// (each with `n`, its figure as shown: whole points that add up with the open turn's)
// Under the chart, four at most: the choices furthest from the pick, graded or not, and the turns luck moved most
// (two at most). Where a choice was graded above the pick, the largest such always has a place.
export function cells(b, most = 4) {
	const done = b.list.filter((e) => e.state === 'done'), size = (x, y) => Math.abs(y.worth) - Math.abs(x.worth);
	const lk = done.filter(lucky).sort((x, y) => Math.abs(y.luck) - Math.abs(x.luck)).slice(0, 2);
	const by = done.filter((e) => !e.matched && typeof e.worth === 'number').sort(size), pick = by.slice(0, most - lk.length), top = by.find((e) => e.grade === 'above');
	if (top && pick.length && !pick.includes(top)) pick[pick.length - 1] = top;
	return [...pick.sort(size).map((e) => ({ e, k: kind(e), v: e.worth, n: shown(e).worth })), ...lk.map((e) => ({ e, k: 'luck', v: e.luck, n: shown(e).luck }))];
}

// the chart's marks from his seat: one for each choice, at his chance at that request; its band is the seat's own
export function seatMarks(b, seats = []) {
	return b.list.map((c) => ({ turn: c.turn, chance: c.before, band: (seats.find((s) => s.rqid === c.rqid && Array.isArray(s.band)) || {}).band || null }));
}

// What is shown adds up. Every figure on the screen is a whole number of points, and a difference or a luck is taken
// from the whole numbers that stand beside it, never rounded apart from them: the difference is his figure less the
// pick's; the luck is what his chance became less his figure. (Rounded apart, "14%" and "34%" stood beside "−19".)
// The grade and the luck's mark stay the engine's, from the true figures: at a threshold's edge a shown 10 can
// stand without a word.
//   shown(e) -> { his, pick, worth, after, luck }   whole points; null where there is none (worth 0 where matched)
export const pc = (v) => Math.round(v * 100);
export function shown(e) {
	const done = e.state === 'done' && !!e.expected && typeof e.expected.his === 'number', his = done ? pc(e.expected.his) : null;
	const pick = done && !e.matched && typeof e.expected.pick === 'number' ? pc(e.expected.pick) : null, lk = done && typeof e.luck === 'number';
	const after = lk && typeof e.after === 'number' ? pc(e.after) : null;
	return { his, pick, worth: pick === null ? 0 : his - pick, after, luck: after !== null ? after - his : lk ? pc(e.luck) : null };
}
// points with their sign: "+12", "−46", "+0"
export const signed = (n) => `${n >= 0 ? '+' : '\u2212'}${Math.abs(n)}`;
export const pts = (v) => signed(pc(v));

// What a turn's luck was, in words, from the engine's marks: only the kinds that are dice (a knockout is what came of
// them, and a damage roll has no mark). `side` is whose move it was ('you' is the visitor; a turn lost: whose
// Pokemon). Two at most. A kind this does not know has no words: the figure stands alone.
const EFFECT = { brn: ['You burned it', 'It burned you'], par: ['You paralyzed it', 'It paralyzed you'], frz: ['You froze it', 'It froze you'], psn: ['You poisoned it', 'It poisoned you'], tox: ['You poisoned it', 'It poisoned you'], slp: ['You put it to sleep', 'It put you to sleep'], flinch: ['It flinched', 'You flinched'] };
const LOST = { par: ['You were paralyzed', 'It was paralyzed'], slp: ['You stayed asleep', 'It stayed asleep'], frz: ['You stayed frozen', 'It stayed frozen'], confusion: ['You hit yourself', 'It hit itself'] };
export function markWords(m) {
	const you = m.side === 'you' ? 0 : m.side === 'them' ? 1 : -1; if (you < 0) return '';
	if (m.kind === 'crit') return ['Your critical hit', 'Its critical hit'][you];
	if (m.kind === 'miss') return ['You missed', 'It missed'][you];
	if (m.kind === 'effect') return (EFFECT[m.what] || [])[you] || '';
	if (m.kind === 'lost') return (LOST[m.what] || [])[you] || '';
	if (m.kind === 'tie') return ['You moved first on a tie', 'It moved first on a tie'][you];
	return '';
}
export function luckWords(marks) {
	const w = [...new Set((marks || []).map(markWords).filter(Boolean))].slice(0, 2);
	return w.map((s, i) => (i ? s[0].toLowerCase() + s.slice(1) : s)).join(', ');
}

// one choice in plain words, for a title
export function tip(e) {
	if (only(e)) return `your ${onlyWhat(e)}`;
	const k = kind(e); if (e.state === 'working') return k === 'same' ? 'matched' : 'working this out'; if (e.state !== 'done') return k === 'same' ? 'matched' : 'could not be worked out';
	const sh = shown(e), l = sh.luck, w = lucky(e) ? luckWords(e.marks) : '';
	return `${k === 'same' ? 'matched' : k === 'close' ? `${signed(sh.worth)} against its pick` : `${WORDS[k].toLowerCase()} ${signed(sh.worth)}`}${l === null ? '' : `; luck ${signed(l)}${w ? ', ' + w[0].toLowerCase() + w.slice(1) : ''}`}`;
}
