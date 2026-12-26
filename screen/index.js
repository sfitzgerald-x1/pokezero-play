// index.js: the Stage, a battle screen. It talks to an engine (engine/README.md) and to nothing else.
//
//   import { mountStage } from './screen/index.js';
//   const stage = mountStage(element, { engine, name, onName, onLeaderboard });
//   stage.destroy();
//
//   element        a positioned box the screen fills (the whole window, usually). Its stylesheet is screen/stage.css.
//   engine         anything that keeps the engine contract
//   name           the visitor's name; it can be changed in the bar between battles
//   onName(name)   told the name each time a battle starts under it, as the engine has it
//   askName        optional: true where the name is one the page made and this device was never asked (and no
//                  battle is in hand). The name is then asked once, in a panel, BEFORE any six is dealt: nothing is
//                  dealt and nothing asked of the board until he has gone on. He can always go on without typing.
//   onAsked(name)  told ONCE, when the first deal after that panel is given, the name it was dealt under: the
//                  page keeps the name and that it asked
//   onLeaderboard  if given, a Leaderboard button is shown when a battle is over and calls it
//   sprites        optional: (sprite, back) => address, for a page that keeps its own pictures
//   games          optional: { checked: true } where the page's games are checked to be legal before they count;
//                  the board's small print says so
//
// The screen is built for a window at least MIN_WIDTH wide; a page should keep something else below that.
import { createBattle, toId, called } from './model.js';
import { createView, turningPoints } from './view.js';
import { rollScene, isScene } from './terrain.js';
import { pickTrack } from './sound.js';
import { needsFetch, playing, factsLine, runsOn, titlesOf, titleOf, creditsAddress, homeLink, nameRefused, shortOf, notLoaded, playWord, isNews, newsMark } from './first.js';
import { setSpriteSource } from './sprites.js';

export const MIN_WIDTH = 900;
const store = { get(k) { try { return localStorage.getItem('pz-stage-' + k); } catch { return null; } }, set(k, v) { try { localStorage.setItem('pz-stage-' + k, v); } catch { /* private mode */ } } };

export function mountStage(root, options) {
	const { engine } = options;
	if (options.sprites) setSpriteSource(options.sprites);
	let name = String(options.name || '').trim(), battle = null, model = null, token = 0, info = null;
	// The name, asked once: 'ask' while the panel waits for him, 'going' once he has gone on and until a deal is given.
	const guest = name; let asking = options.askName ? 'ask' : '', askText = null, askWhy = '', boardAfter = false;
	let pending = null, presented = false, sent = false, marks = [], destroyed = false;
	let bdRun = null; // the play breakdown of the battle that has just ended: the engine's stream, stopped when he plays again
	let seats = [], lockedRqid = 0; // what the network would have played from his seat, one for each of his locked choices; and the request his last choice answered
	let sound = store.get('sound') === 'on', fast = store.get('fast') === 'on', pick = store.get('pick') !== 'off';
	// The battle's music, where the page gives any (options.music: the address of a list { tracks: [{ name, file,
	// loopStart, loopEnd }] }, loop points in milliseconds, files beside it; or the list itself with `url`s). The list
	// and the one track are fetched only when sound and music are both on. Which track: from the battle's id.
	// A list may hold more than one SET of tracks (each track's `set`; their names in `sets: [{ id, name }]`): he
	// chooses between them by name where there is more than one. Within a set, a battle's track is picked by its id.
	// The effects' level, his: 100 for a visitor who has set none, which is the loudness they have always had.
	let effects = (() => { const v = store.get('effects'), n = v === null || v === '' ? 100 : Number(v); return Number.isFinite(n) ? Math.max(0, Math.min(100, Math.round(n))) : 100; })();
	const MUSIC_AT = 20; // the music's level for a visitor who has set none (Showdown's own is 50, where its music is as loud as a cry)
	let music = (() => { const v = store.get('music'), n = v === null || v === '' ? MUSIC_AT : Number(v); return Number.isFinite(n) ? Math.max(0, Math.min(100, Math.round(n))) : MUSIC_AT; })(), musicSet = store.get('musicSet') || '', trackList = null, trackAsk = null;
	const tracksOf = (j, base) => { const tracks = ((j && j.tracks) || []).filter((t) => t && (t.file || t.url)).map((t) => ({ name: String(t.name || t.file || ''), set: String(t.set || ''), url: t.url || new URL(t.file, base).href, loopStart: (Number(t.loopStart) || 0) / 1000, loopEnd: (Number(t.loopEnd) || 0) / 1000 })), ids = [...new Set(tracks.map((t) => t.set))], said = new Map(((j && j.sets) || []).map((s) => [String(s.id), s]));
		// the sets in the list's order; one marked `offered: false` is a fixture: it is in no chooser, and is played only where the list offers no set at all
		const all = [...[...said.keys()].filter((id) => ids.includes(id)), ...ids.filter((id) => !said.has(id))].map((id) => ({ id, name: String((said.get(id) && said.get(id).name) || (id ? id[0].toUpperCase() + id.slice(1) : 'Music')), offered: !(said.get(id) && said.get(id).offered === false) })), offered = all.filter((s) => s.offered);
		return { tracks, sets: offered.length ? offered : all.slice(0, 1) }; };
	const setNow = () => (trackList && trackList.sets.length ? (trackList.sets.find((s) => s.id === musicSet) || trackList.sets[0]).id : '');
	const showMusic = () => view.setMusic(music, !!options.music, trackList ? trackList.sets : null, setNow());
	function tracks() {
		if (!trackAsk) trackAsk = (async () => { try { if (typeof options.music !== 'string') return tracksOf(options.music, location.href); const at = new URL(options.music, location.href), r = await fetch(at); return r.ok ? tracksOf(await r.json(), at) : tracksOf(null); } catch { return tracksOf(null); } })().then((list) => { trackList = list; if (!list.tracks.length) trackAsk = null; /* asked again another time */ showMusic(); return list; });
		return trackAsk;
	}
	async function tune() {
		if (!options.music || !sound || !music || !battle || ['first', 'over'].includes(view.getPhase())) return; // none on the first screen, none after the end
		const b = battle, list = trackList || await tracks();
		if (battle !== b || destroyed || !sound || !music || !list.tracks.length || view.getPhase() === 'over') return;
		// How it is played. On a desk the whole track is decoded and looped exactly; on a phone, where the decoded sound
		// (about 40 MB for two minutes, held about twice over) is a lot beside the rest of the page, it is played as it
		// came by media elements, whose take-over at the loop is some 25 ms late. A page may say (`musicBy`).
		view.setMusicBy(options.musicBy || (root.firstElementChild.dataset.phone ? 'element' : 'buffer'));
		view.setTrack(pickTrack(list.tracks.filter((t) => t.set === setNow()), b.id));
	}
	const seatLive = () => !!(info && info.shows && info.shows.seat === 'locked');
	const setPick = (now) => { pick = now; store.set('pick', pick ? 'on' : 'off'); view.setPick(pick); const s = seats.find((x) => x.rqid === lockedRqid); if (pick && seatLive() && s) view.seat(s); };

	// The first screen and the leaderboard's sheet are used only when the page asks for them and its engine can serve them.
	//   options.first   before a battle, the place with his dealt six on show (needs engine.deal; engine.models if it has models)
	//   options.board   a Leaderboard sheet that opens at any time (needs engine.board)
	const firstLive = () => options.first === true && typeof engine.deal === 'function', boardLive = () => options.board === true && typeof engine.board === 'function';
	let lines = null, using = store.get('line') || '', held = '', before = '', fetching = null, offered = false, boardQuery = { line: '', rows: 'all', name: '' }, boardKept = null, boardKey = '';
	const lineId = () => (lineNow() ? lineNow().id : undefined); // the lineage that plays: given to deal() and start()
	// "Leave" is said only while nothing of his has been taken in this battle, on an engine where giving up then costs
	// nothing. Taken: a choice he sent here that was not refused; or, in a battle brought back, what the engine says of
	// it (battle.chosen) or a turn past the first, which no battle reaches without a choice of his.
	let taken = 0;
	const canLeave = () => !!(info && info.leave) && !taken && !(battle && battle.chosen) && !(model && model.state.turn > 1);
	// The network that plays. A battle plays on its own (`held`: from its start, or from the deal that brought it back,
	// until the next first screen), whatever is chosen now; else it is the one kept as his choice, else the first
	// listed. `before` is the one he had before he last chose: where the chosen one's download is stopped or declined,
	// or the chosen one is removed, the choice goes back to it if it is on the device, else to the first that is.
	const lineNow = () => (lines && lines.length ? lines.find((l) => l.id === (held || using)) || lines[0] : null);
	const onHand = (l) => !!l && l.where === 'device' && l.state !== 'absent';
	const backTo = (not) => (!lines ? null : lines.find((x) => x.id === before && x.id !== not && onHand(x)) || lines.find((x) => x.id !== not && onHand(x)) || null);
	function fallBack() { const l = lineNow(); if (held || !needsFetch(l)) return false; const to = backTo(l.id); if (!to) return false; using = to.id; store.set('line', to.id); boardKept = null; return true; }
	const statsMode = options.stats === 'all' ? 'all' : 'speed'; // what the plates carry: the item and Speed alone (the default), or every stat
	const view = createView(root, {
		move(n) { choose('move', n); },
		switch(n) { choose('switch', n); },
		forfeit() { if (battle && model && !model.state.over) { gaveUp = true; controlsCheck(); view.musicEnd(); /* the battle is over for him at this press: the music stops now, not when the lines of the forfeit have played */ battle.forfeit(); } }, // from here the controls are not "on show" again: the lines of a forfeit are followed by its end
		again(text) { bdStop(); const wanted = String(text || '').trim(); if (wanted) name = wanted; if (firstLive()) firstScreen(); else begin(); },
		board(query) { openBoard(query); },
		panel(kind) { store.set('panel', kind); },
		play() { playNow(); },
		rename(text) { const wanted = String(text || '').trim(); if (wanted && wanted !== name) { name = wanted; firstScreen(); } },
		asked(text) { goOn(text); },
		model(act, id, from) { modelAct(act, id, from); },
		sound() { sound = !sound; store.set('sound', sound ? 'on' : 'off'); view.setSound(sound); tune(); if (sound && store.get('levels') !== 'seen') { store.set('levels', 'seen'); view.soundOpen(true); } }, // the first time it is turned on its panel opens, so that the two levels are found
		effectsLevel(v) { effects = Math.max(0, Math.min(100, Math.round(Number(v) || 0))); store.set('effects', String(effects)); view.setEffects(effects); },
		musicLevel(v) { music = Math.max(0, Math.min(100, Math.round(Number(v) || 0))); store.set('music', String(music)); showMusic(); tune(); },
		musicSet(id) { musicSet = String(id); store.set('musicSet', musicSet); showMusic(); tune(); },
		musicOpen() { if (options.music && !trackList) tracks(); }, // the list is asked for when he opens the panel, so that its sets can be named
		fast() { fast = !fast; store.set('fast', fast ? 'on' : 'off'); view.setFast(fast); },
		pick() { setPick(!pick); },
	});
	view.setCredits(creditsAddress(options.credits, location.href)); view.setAbout(creditsAddress(options.about, location.href)); view.setHome(homeLink(options.home, location.href));
	view.setFoe(options.foe); view.setBoard(boardLive()); view.setMusicBy(options.musicBy); showMusic(); view.setEffects(effects); view.setSound(sound);
	// The side panel comes back as he left it: open on History or on the Leaderboard, or shut.
	{ const kept = root.firstElementChild.dataset.phone ? null : store.get('panel'); /* [phone] a sheet does not open by itself on a phone */ if (kept === 'hist') view.sheet(true, 'hist'); else if (kept === 'board' && boardLive()) { view.sheet(true, 'board'); openBoard({}); } } view.setFast(fast); view.setPick(pick, false); view.setStats(statsMode); view.setLayout(options.layout || 'desk');

	// The network's estimates, in the order it made them: by turn, then by decision, never by when they arrived.
	// "The last estimate" in words and the last mark on the chart are then the same one.
	function addMark(ev) {
		const mark = { turn: ev.turn, decision: ev.decision ?? 0, chance: ev.data.chance, band: ev.data.band || null };
		const same = marks.findIndex((m) => m.turn === mark.turn && m.decision === mark.decision && mark.decision);
		if (same >= 0) marks[same] = mark; else marks.push(mark);
		marks.sort((a, b) => a.turn - b.turn || a.decision - b.decision);
	}

	// A refused choice is said a moment after the refusal, not at it: some refusals are followed at once by a fresh
	// request that says why (a switch against an ability that traps, which the request had only called "maybe"). Then
	// the sentence is the screen's own, said once that request is shown, and the moment gets a line in the history. A
	// refusal that nothing follows is said in the engine's words.
	let refusal = null, lastChoice = '';
	function sayRefusal() { const r = refusal; r.said = true; const w = view.refusedWhy(r.choice); if (w) { model.said(w.line, 'you'); view.retold(); } view.toast(w ? w.note : r.message); }
	// THE MOMENT A REQUEST'S CONTROLS ARE ON SHOW AND CAN BE PRESSED, for an engine or a page that times a choice (the
	// request reaches the page before the turn before it has finished playing). Told to the battle (`battle.controls`,
	// if it has one) and to the page (`options.onControls`) as { rqid, shown, at }, `at` being Date.now(): `shown: true`
	// when they come up; and, while that request stands, `shown: false` when they are covered or the page is hidden,
	// and `shown: true` again when they are back. Nothing is said when he chooses.
	let controls = { rqid: 0, shown: false }; const controlLog = [];
	let gaveUp = false; // he has given the battle up (or left it): what is drawn until its end comes is not a choice
	const controlsUp = () => !!(battle && pending && presented && !sent && !gaveUp && view.getPhase() === 'choose' && !document.hidden && !view.isModalOpen() && !view.isTeamOpen() && !(root.firstElementChild.dataset.phone && view.isSheetOpen()));
	function controlsTell(rqid, shown) { const e = { rqid, shown, at: Date.now() }; controlLog.push(e); if (controlLog.length > 400) controlLog.shift(); try { battle.controls?.(e); } catch { /* the engine's own */ } try { options.onControls?.(e); } catch { /* the page's own */ } }
	function controlsCheck() {
		const up = controlsUp(), rqid = pending ? pending.rqid : 0;
		if (up) { if (controls.rqid === rqid && controls.shown) return; // said already, or about to be
			// "on show" is said when the tray has stopped moving and stands inside the window: where it slides in (a phone held sideways), not before a move can be pressed
			const mine = controls = { rqid, shown: 'coming' }; view.traySteady().then(() => { if (controls !== mine) return; if (!controlsUp() || (pending ? pending.rqid : 0) !== rqid) { controls = { rqid: 0, shown: false }; return; } controls = { rqid, shown: true }; controlsTell(rqid, true); }); return; }
		const stands = !!(battle && pending && pending.rqid === controls.rqid && presented && !sent && !gaveUp && view.getPhase() === 'choose'); // the request is still his to answer: the controls are only covered
		if (controls.shown === true && stands) { controls = { rqid: controls.rqid, shown: false }; controlsTell(controls.rqid, false); } else if (!stands || controls.shown === 'coming') controls = { rqid: 0, shown: false }; // answered, replaced or over: nothing to say
	}
	function choose(kind, n) {
		if (!battle || !pending || !presented || sent) return;
		refusal = null; lastChoice = `${kind} ${n}`; sent = true; controlsCheck(); lockedRqid = pending.rqid; taken++; view.setLeave(false); view.seat(null); view.chosen(kind, n);
		battle.choose(`${kind} ${n}`, pending.rqid);
	}

	// What the lines after a move hold, so its shot can be framed before it lands.
	function peekAfter(lines, i) {
		const peek = { crit: false, se: false, nve: false, miss: false, immune: false, fail: false, ko: false, minor: 0 };
		const user = (lines[i].split('|')[2] || '').slice(0, 2);
		for (let j = i + 1; j < lines.length; j++) {
			const a = lines[j].split('|'), c = a[1];
			if (!c || !c.startsWith('-') && c !== 'faint') break;
			peek.minor++;
			if (c === '-crit') peek.crit = true; else if (c === '-supereffective') peek.se = true; else if (c === '-resisted') peek.nve = true; else if (c === '-miss') peek.miss = true; else if (c === '-immune') peek.immune = true; else if (c === '-fail' || c === '-notarget') peek.fail = true;
			else if (c === 'faint' && (a[2] || '').slice(0, 2) !== user) peek.ko = true;
		}
		return peek;
	}

	async function playLines(lines, my) {
		const S = model.state;
		if (!S.me) { // before the first request: the side whose name is the visitor's
			for (const l of lines) { const a = l.split('|'); if (a[1] === 'player' && toId(a[3]) === toId(battle.name)) S.me = a[2]; }
			if (!S.me && lines.some((l) => l.startsWith('|switch|'))) S.me = 'p1';
		}
		if (view.getPhase() !== 'play') view.phase('play');
		for (let i = 0; i < lines.length; i++) {
			const peek = lines[i].startsWith('|move|') || lines[i].startsWith('|-anim|') ? peekAfter(lines, i) : null;
			const effect = model.apply(lines[i]);
			if (my !== token) return;
			if (effect) await view.play(effect, peek);
			if (my !== token) return;
		}
	}

	// One of the network's answers from his seat, checked: a list of his options with their odds, which it would have
	// played (`top`) and which he did (`played`, or null). The newest for a request takes the older one's place.
	function addSeat(ev) {
		const d = ev.data; if (!d || !Array.isArray(d.options) || !d.options.length || !d.options.every((o) => o && typeof o.p === 'number' && o.name) || !Number.isInteger(d.top) || !d.options[d.top]) return null;
		const s = { turn: ev.turn, decision: ev.decision ?? 0, rqid: d.rqid, options: d.options, top: d.top, played: Number.isInteger(d.played) && d.options[d.played] ? d.played : null, forced: !!d.forced, chance: typeof d.chance === 'number' ? d.chance : null, band: d.band || null }; /* chance, band: his chance as the network sees it from his seat; kept, shown nowhere */
		const i = seats.findIndex((x) => x.rqid === s.rqid && x.decision === s.decision); if (i >= 0) seats[i] = s; else seats.push(s);
		seats.sort((a, b) => a.turn - b.turn || a.decision - b.decision); return s;
	}
	function finish(ev) {
		const S = model.state, record = ev.record || {};
		for (const t of record.thinking || []) if (t.kind === 'seat') addSeat(t); /* the record holds every one that was given, also where the engine gives them only now */
		const held = (record.thinking || []).filter((t) => t.kind === 'chance' && t.data);
		if (held.length > marks.length) { marks = []; for (const t of held) addMark(t); } // what the engine held back until now
		const end = ev.winner === 'visitor' ? 1 : ev.winner === 'bot' ? 0 : 0.5, last = marks[marks.length - 1];
		const mine = S.sides[S.me] || S.sides.p1, theirs = S.sides[S.me === 'p1' ? 'p2' : 'p1'];
		const alive = (side) => side.size - side.mons.filter((m) => m.fainted).length;
		view.finish({
			name: battle.name || name, board: boardLive() || !!options.onLeaderboard, marks, end,
			kicker: `${S.turn} turn${S.turn === 1 ? '' : 's'} \u00b7 ${alive(mine)}\u2013${alive(theirs)}`,
			headline: ev.reason === 'forfeit' && ev.winner === 'bot' ? 'You forfeited.' : ev.winner === 'visitor' ? 'You won.' : ev.winner === 'bot' ? 'PokeZero won.' : 'A tie.',
			sub: last ? `Its last estimate of your chance was ${Math.round(last.chance * 100)}%.` : '',
			points: turningPoints(marks, end).map((p) => ({ ...p, text: model.story(p.turn) })), turns: S.turn,
			// what the network thought of its options at each decision: sent only now, if the engine sends it at all
			policy: (record.thinking || []).filter((t) => t.kind === 'policy' && t.data && Array.isArray(t.data.options)).map((t) => ({ turn: t.turn, decision: t.decision, ...t.data })),
			seat: seats,
			you: [...mine.mons].sort((a, b) => (a.slot ?? 9) - (b.slot ?? 9)), net: theirs.mons, netSize: theirs.size,
		});
		bdStart(ev.record);
	}
	// The play breakdown (engine/README.md, "The breakdown"): where the engine offers one, it is asked for when the end
	// screen comes up, and each event is drawn as it arrives. The end screen is whole without it; it never holds up
	// anything, and playing again stops it.
	function bdStop() { const r = bdRun; bdRun = null; if (r) { try { r.stop(); } catch { /* an engine's stop is its own */ } } }
	function bdStart(record) {
		bdStop(); if (!record || !info || !info.shows || info.shows.breakdown !== true || typeof engine.breakdown !== 'function') return;
		let run = null; try { run = engine.breakdown(record); } catch { run = null; } if (!run || !run.events) return;
		bdRun = run;
		(async () => { try { for await (const e of run.events) { if (bdRun !== run || destroyed) return; view.breakdown(e); } } catch { if (bdRun === run && !destroyed) view.breakdown({ type: 'failed', code: 'error' }); } })();
	}

	async function run(my, b) {
		const queue = []; let wake = null, done = false;
		// What the network would have played from his seat does not wait its turn behind the lines being played: it is tied
		// to its request, not to a place in the battle, and is wanted on screen while the turn it belongs to still plays.
		const seatCame = (ev) => { if (my !== token) return; const s = addSeat(ev); if (s && pick && seatLive() && s.rqid === lockedRqid) view.seat(s); };
		(async () => { try { for await (const ev of b.events) { if (ev.type === 'thinking' && ev.kind === 'seat') seatCame(ev); else { queue.push(ev); wake?.(); } } } catch { /* the engine's stream broke: treated as its end */ } done = true; wake?.(); })();
		const next = async (ms) => {
			if (!queue.length && !done) await new Promise((resolve) => { wake = resolve; if (ms) setTimeout(resolve, ms); });
			wake = null;
			return queue.length ? queue.shift() : done ? undefined : null;
		};
		if (b.resumed) view.skip(true); // an unfinished battle: its lines come again from the first, and are not played again
		for (;;) {
			// a request in hand is shown once nothing more has come for a moment (some engines send it ahead of its lines)
			const ev = await next(pending && !presented ? 70 : refusal && !refusal.said ? 90 : 0);
			if (my !== token) return;
			if (ev === undefined) return;
			if (ev === null) {
				if (pending && !presented) { presented = true; sent = false; view.skip(false); await view.release(); view.present(pending.request); controlsCheck(); }
				if (refusal && !refusal.said) sayRefusal(); // after the request that followed it, if one did
				continue;
			}
			if (ev.type === 'lines') { refusal = null; await playLines(ev.lines, my); if (my !== token) return; if (presented && !sent && pending) { view.present(pending.request); controlsCheck(); } else if (!queue.length) await view.release(); }
			else if (ev.type === 'request') { model.request(ev.request); pending = ev; presented = false; sent = false; controlsCheck(); view.setLeave(canLeave()); }
			else if (ev.type === 'left') { view.skip(false); if (firstLive()) firstScreen(); else begin(); return; } // he left before a choice of his was taken: nothing was given up, and the deal stands
			else if (ev.type === 'refused') { sent = false; lockedRqid = 0; taken = Math.max(0, taken - 1); view.setLeave(canLeave()); if (pending) { presented = true; view.present(pending.request); controlsCheck(); } refusal = { choice: lastChoice, message: String(ev.message || 'That cannot be chosen.').replace(/^\[[^\]]*\]\s*/, ''), said: false }; }
			else if (ev.type === 'thinking') { if (ev.kind === 'chance' && ev.data) { addMark(ev); view.chance(marks, info.shows.chance); } }
			else if (ev.type === 'end') { view.skip(false); await view.release(); finish(ev); return; }
			else if (ev.type === 'failed') { view.skip(false);
				// A battle that can be gone back into: said in the screen's own plain words, whatever the engine is (a phone
				// drops its link whenever it sleeps; nothing is lost, and no server need be spoken of).
				{ const [said, why] = ev.resumable ? [view.isPhone() ? 'Your phone lost its link to the battle. Nothing is lost.' : 'The link to the battle dropped. Nothing is lost.', ''] : failure(ev, 'The battle cannot go on.'); view.message(said, [{ label: ev.resumable ? 'Go back in' : 'Start again', run: begin }], why); } return; }
		}
	}

	// ---------- the first screen ----------
	// The engine deals the six this name will play before the model is on the device. They stand in the place the
	// battle will be in. If the model is not on the device a panel offers it; Play starts the dealt battle.
	const firstMons = () => (model && model.state.me ? model.state.sides[model.state.me].mons.slice().sort((a, b) => a.slot - b.slot) : []);
	function showFirst(why) {
		const l = lineNow(); view.setModel(l, canList());
		view.first(firstMons(), { name, why, play: needsFetch(l) ? 'Download and play' : 'Play', versus: [l ? `against ${l.name} · ${titleOf(l, playing(l))}` : '', runsOn(info && info.kind).words].filter(Boolean).join(' · '), wait: !!fetching || !firstMons().length, title: l ? titleOf(l, playing(l)) : '', where: runsOn(info && info.kind).words /* [phone] the title and where it runs by themselves: a phone keeps the title whole, and upright says where it runs in the bar only */ });
	}
	// What a failure is called: [the sentence, what the engine said]. A file that did not download is said in the
	// screen's own words. Which failure is one: an engine that says why (`error.reason`, a word, beside the code
	// 'unreachable') is believed, at a start and at a deal alike: 'download' is one, any other word is not. An engine
	// that gives no reason (those before) is read as it was: 'unreachable' while the game was being made ready on the
	// device. Otherwise an engine's "lead: raw error" is told apart
	// at its colon, the raw part small under the lead; a plain sentence of the engine's stands whole.
	function failure(error, fallback, loading) {
		const m = String((error && error.message) || '').trim(), i = m.indexOf(': ');
		if (m) console.warn('[stage]', m);
		const says = !!error && typeof error.reason === 'string';
		if (error && error.code === 'unreachable' && (says ? error.reason === 'download' : loading && !(info && info.kind === 'server'))) return ['Part of the game did not download. Check your connection and try again.', m];
		return i > 0 ? [m.slice(0, i) + '.', m.slice(i + 2)] : [m || fallback, ''];
	}

	// He goes on from the name's panel: under what stands in the field (Enter, the button), or as the guest (Esc: null).
	// A name the engine will not take is known before anything is asked where the engine can say (cleanName); it is
	// said in the panel and the panel stays.
	async function goOn(text) {
		if (asking !== 'ask') return;
		const typed = text == null ? guest : String(text); let wanted = typed.trim();
		if (typeof engine.cleanName === 'function') { let c = null; try { c = await engine.cleanName(typed); } catch { c = null; } if (destroyed || asking !== 'ask') return;
			if (c && !c.name) { askText = typed; askWhy = nameRefused(c.why); view.ask(typed, { why: askWhy }); return; } if (c && c.name) wanted = String(c.name); }
		askText = typed; askWhy = ''; name = wanted; asking = 'going'; view.ask(typed, { busy: true }); firstScreen();
	}
	async function firstScreen() {
		const my = ++token; held = '';
		if (battle) { try { battle.close(); } catch { /* already gone */ } battle = null; }
		if (asking === 'ask') { // nothing is dealt, and nothing asked of the board, until he has gone on: the scene with no six, and the panel
			try { info = await engine.describe(); } catch { info = null; } if (my !== token || destroyed) return;
			view.setWhere(runsOn(info && info.kind)); model = createBattle(); marks = []; seats = []; pending = null; view.reset(model.state, { name: guest, shows: 'never' });
			view.setScene(options.terrain === false ? null : isScene(options.scene) ? options.scene : { place: 'meadow', hour: 'day' }); // a field by day waits behind the panel; the deal brings its own place and hour
			if (view.isBoardOpen()) { boardAfter = true; view.sheet(false); }
			view.first([], { name: guest, play: 'Play', versus: '', wait: true }); view.ask(askText == null ? guest : askText, { why: askWhy });
			return; }
		try {
			info = await engine.describe(); view.setWhere(runsOn(info.kind)); // at each start: it speaks of the model that would play now, and of where it runs
			if (typeof engine.models === 'function') lines = await engine.models();
			const d = await engine.deal({ name, line: lineId() });
			if (my !== token || destroyed) return;
			const went = !!asking, games = Number.isInteger(d.games) ? d.games : null; // how many games the NAME has on the board, where the host says
			if (went) { asking = ''; askText = null; view.modal(''); try { options.onAsked?.(name); } catch { /* the page's own */ } if (boardAfter) { boardAfter = false; view.sheet(true, 'board'); openBoard({}); } }
			if (d.started) { if (d.line && lines && lines.some((x) => x.id === d.line)) held = d.line; /* a battle in hand plays on its own network */ begin(); return; } // he has already chosen in this battle: it is brought back where it stood
			model = createBattle(); model.request({ side: { id: 'p1', name, pokemon: d.team } }); marks = []; seats = []; pending = null;
			view.reset(model.state, { name, shows: 'never' });
			view.setScene(options.terrain === false ? null : isScene(options.scene) ? options.scene : rollScene(d.id)); // the same place and hour the battle will stand in
			showFirst(); view.nameGames(name, games); if (went) view.focusPlay();
			const l = lineNow(), several = !!lines && lines.length > 1;
			if (l && !offered && (needsFetch(l) || (l.where === 'device' && l.state === 'newer' && !(info && info.news === true)))) { offered = true; setTimeout(() => { if (my === token && view.getPhase() === 'first' && !fetching) { view.offer(l, { mode: needsFetch(l) ? 'offer' : 'update', several }); newsLine(); } }, options.offerAfter ?? 900); } /* an engine that tells what is new (`describe().news`) has a newer checkpoint said by the line, once: the panel does not come up unasked there */ // his team first, then the offer
		} catch (error) {
			if (my !== token) return;
			if (asking && error && error.code === 'name') { asking = 'ask'; askWhy = nameRefused(error.why, error.message); name = guest; firstScreen(); return; } // refused from the panel: said there, and the panel stays
			if (asking) view.modal(''); // any other failure is said as it always is; "Try again" deals under the name he went on with
			view.nameGames('', null);
			// The engine will not deal under that name (in use, or one it does not take): the first screen with the name
			// in the bar to change and the engine's reason beside it, and no six: none were dealt under it. Play waits.
			if (error && error.code === 'name') { model = createBattle(); marks = []; seats = []; pending = null; view.reset(model.state, { name, shows: 'never' }); showFirst(error.message); return; }
			{ const [said, why] = failure(error, 'The battle could not be dealt.'); view.caption(''); view.message(said, [{ label: 'Try again', run: firstScreen }], why); }
		}
	}
	// A download that Play started carries on into the battle when it arrives, and so does its "Try again" after it
	// failed: he pressed Play once and never took it back. "Not now" takes it back.
	let failedPlay = '';
	async function fetchLine(id, thenPlay) {
		const l = lines && lines.find((x) => x.id === id); if (!l || fetching) return;
		const stay = (() => { const now = lineNow(), to = now && now.id === id ? backTo(id) : now; return onHand(to) && to.id !== id ? shortOf(to) : ''; })(); // what stopping keeps: the network that will play then, where one is on the device
		failedPlay = ''; fetching = new AbortController(); view.modal(''); showFirst(); view.progress(l, { mode: 'progress', received: 0, total: l.bytes, keep: stay });
		try {
			const got = await engine.fetchModel(id, { onProgress: (p) => view.progress(l, { mode: 'progress', received: p.received, total: p.total, keep: stay }), signal: fetching.signal });
			fetching = null; lines = await engine.models(); if (view.getPhase() !== 'first') return;
			view.progress(null); showFirst();
			if (got && got.kept === false) view.note('This device would not keep it. It will play now and be fetched again next time.');
			if (thenPlay) begin();
		} catch (error) {
			fetching = null; try { lines = await engine.models(); } catch { /* the list as it was */ } if (view.getPhase() !== 'first') return;
			if (error && error.code === 'aborted') fallBack(); /* stopped: the choice is back with one that is on the device */ showFirst(); if (error && error.code !== 'aborted') { if (thenPlay) failedPlay = id; view.progress(l, { mode: 'failed', code: error.code }); }
		}
	}
	function playNow() { const l = lineNow(); if (fetching || !firstMons().length) return; if (newsUp) noteNews('told', untold()); /* he played past the line: it is not said again */ if (needsFetch(l)) fetchLine(l.id, true); else begin(); }
	const canList = () => !!lines && lines.some((x) => x.where === 'device'); // a list is of models that play on the device
	const choices = () => !!lines && lines.filter((x) => x.where === 'device').length > 1; // more than one network to choose between
	const inHand = () => !!held && choices(); // a battle with a choice beside it: nothing is chosen or removed until the next first screen, and the chip is a label
	// WHAT IS NEW SINCE HIS LAST VISIT (README, "What is new"). The engine marks an entry `news`. The newest listed (the
	// last) is said once, in one quiet line in the strip's place, on the first screen with the six: never in a battle,
	// with a panel or the list up, or while a download's strip stands. What he does with it is told to the engine
	// (`noted`): 'seen' when the list is opened (the line and the chip's count are gone for good), 'told' when the line
	// is put away or played past (the count stays until the list is opened). `newsSaid` is what this visit has told.
	const newsSaid = new Map(); let newsUp = '', stripUp = '';
	const news = () => (lines || []).filter((l) => l.where === 'device' && isNews(l) && newsSaid.get(l.id) !== 'seen');
	const untold = () => news().filter((l) => !l.told && newsSaid.get(l.id) !== 'told');
	function noteNews(how, list) { for (const l of list) { newsSaid.set(l.id, how); try { Promise.resolve(typeof engine.noted === 'function' ? engine.noted(l.id, how) : null).catch(() => {}); } catch { /* not kept: he is told once more at his next visit */ } } }
	function newsLine() {
		const due = !held && asking !== 'ask' && view.getPhase() === 'first' && firstMons().length > 0 && !fetching && !stripUp && !view.isModalOpen(), l = due ? untold().pop() : null;
		if (l) { newsUp = l.id; view.progress(l, { mode: 'news' }); } else if (newsUp) { newsUp = ''; if (!stripUp) view.progress(null); }
		view.setModel(lineNow(), canList());
	}
	{ const write = view.progress; view.progress = (line, s) => { const news = !!line && !!s && s.mode === 'news'; stripUp = line && s && !news ? String(s.mode || 'strip') : ''; if (!news) newsUp = ''; if (!view.progressKeep(line, s)) write(line, s); }; } // a strip that stands keeps its elements as progress comes
	{ const first0 = view.first; view.first = (mons, s) => { first0(mons, s && s.play && s.play !== 'Play' ? { ...s, play: playWord(lineNow()) } : s); if (!fetching) stripUp = ''; newsLine(); }; } // where the button is a download it says the download's size
	{ const set = view.setModel; view.setModel = (l, list = true) => set(l, list && !inHand(), choices(), held || newsUp ? '' : newsMark(news())); } // the chip that names the network: a label in such a battle, and marked where it opens a choice
	async function modelAct(act, id, from) {
		const l = lineNow(), several = !!lines && lines.length > 1, list = () => view.models(lines, lineNow().id, {});
		if (act === 'list' || act === 'see') { if (canList() && !inHand()) { noteNews('seen', news()); list(); newsLine(); } return; } // the list opened is what is new seen: the entries are still marked in it
		if (act === 'notnow') { noteNews('told', untold()); newsLine(); return; }
		if (act === 'close' || act === 'later') { view.modal(''); if (act === 'later') { failedPlay = ''; view.progress(null); if (fallBack() && view.getPhase() === 'first') showFirst(); } newsLine(); return; }
		if (act === 'cancel') { fetching?.abort(); return; }
		if (act === 'fetch') { const want = id || (l && l.id); noteNews('seen', news().filter((x) => x.id === want)); if (newsUp) noteNews('told', untold()); fetchLine(want, from === 'strip' && failedPlay === want); return; }
		if (act === 'use') { if (inHand()) return; { const was = lineNow(); if (onHand(was) && was.id !== id) before = was.id; } using = id; store.set('line', id); boardKept = null; if (view.getPhase() === 'first') showFirst(); else view.setModel(lineNow(), canList()); list(); return; }
		if (act === 'remove' && !inHand() && typeof engine.removeModel === 'function') { await engine.removeModel(id); lines = await engine.models(); fallBack(); if (view.getPhase() === 'first') showFirst(); list(); }
		void several;
	}

	// ---------- the leaderboard ----------
	// Asked of the engine beside the battle. The last answer stays up while the next is fetched.
	async function openBoard(query) {
		if (asking) return; // nothing is asked of the board before he has gone on from the name's panel
		if (!boardLive()) { options.onLeaderboard?.(); return; }
		if (query) Object.assign(boardQuery, query); else if (!view.sheet(undefined, 'board')) return;
		const q = { line: boardQuery.line || lineId(), rows: boardQuery.rows, ...(boardQuery.name ? { name: boardQuery.name } : {}) }, key = JSON.stringify(q);
		// each lineage in the row to choose between them is told by its facts, from the engine's list of models
		const draw = (b, keep) => view.board(b, { rows: boardQuery.rows, you: name, name: boardQuery.name, keep, checked: !!(options.games && options.games.checked), titles: titlesOf(lines), newest: (() => { const l = lines && lines.find((y) => y.id === b.line); return l ? l.checkpoint.model : ''; })(), /* the checkpoint this lineage offers now, by the engine's list of models */
			lines: (b.lines || []).filter((x) => !lines || lines.some((y) => y.id === x.id)).map((x) => { const l = lines && lines.find((y) => y.id === x.id); return { id: x.id, name: l ? l.name : x.id, facts: l ? factsLine(l) : '' }; }) }); /* a lineage that is not offered to play has no chip */
		if (boardKept && boardKey === key) draw(boardKept, true); else if (!boardKept) view.board('wait');
		try { const b = await engine.board(q); boardKept = b; draw(b, boardKey === key); boardKey = key; }
		catch (error) { view.board((error && error.message) || 'The board is not answering.'); }
	}

	async function begin() {
		const my = ++token;
		if (battle) { try { battle.close(); } catch { /* already gone */ } battle = null; }
		model = createBattle(); marks = []; seats = []; lockedRqid = 0; taken = 0; pending = null; presented = false; sent = false; gaveUp = false; controls = { rqid: 0, shown: false };
		view.reset(model.state, { name, shows: info ? info.shows.chance : 'never' });
		view.caption('Starting\u2026');
		let loading = false, failed = false, fell = ''; // loading: the engine is being made ready; failed: this start has failed, and its loading words are put away
		try {
			info = await engine.describe(); view.setWhere(runsOn(info.kind)); view.setLeave(canLeave());
			view.chance(marks, info.shows.chance); view.setPick(pick, seatLive());
			loading = true; await engine.ready((p) => { if (my === token && !failed && p && p.total > 1) view.caption(`${p.again ? 'Trying again:' : 'Loading'} ${p.what} ${Math.round(100 * p.done / p.total)}%`); }); /* `again`: the engine is trying a piece again, and says so */ loading = false;
			const b = await engine.start(lineId() ? { name, line: lineId() } : { name });
			if (my !== token || destroyed) { b.close(); return; }
			// The battle's own network from here to the next first screen: the one the engine says it plays on, else the one
			// asked for. Where the one asked for would not load on this device and the engine went on with another, the kept
			// choice goes back to that one and it is said once.
			{ const asked = lineNow(), on = lines && b.line ? lines.find((x) => x.id === b.line) : null; held = on ? on.id : asked ? asked.id : '';
				if (on && b.fell && asked && on.id !== asked.id) { using = on.id; store.set('line', on.id); boardKept = null; fell = notLoaded((lines.find((x) => x.id === b.fell.from)) || asked, on, b.fell.lost === true); }
				newsUp = ''; view.setModel(lineNow(), canList()); }
			battle = b; name = b.name || name; view.setName(name); options.onName?.(name); view.setLeave(canLeave());
			view.setScene(options.terrain === false ? null : isScene(options.scene) ? options.scene : rollScene(b.id)); // the place and hour are rolled from the battle's own id: the same when it is brought back
			tune(); // and its music, if sound and music are on
		} catch (error) {
			if (my !== token) return;
			if (error && error.code === 'name') { view.askName(name, error.message); return; } // the engine will not take that name: it is asked for again, in the bar
			{ const [said, why] = failure(error, 'The battle could not start.', loading); failed = true; view.caption(''); view.chance([], 'never'); /* a battle that never began has no chance to show */ view.message(said, [{ label: 'Try again', run: begin }], why); } // the words "Loading … 0%" are put away: nothing is loading now
			return;
		}
		view.caption('');
		if (fell) { model.told(fell); view.retold(); view.noteStay(fell); } /* a thing he must not miss: it stays until his next choice, and History keeps it */ else if (battle.note) view.note(String(battle.note)); // e.g. that a battle was brought back after a reload
		run(my, battle);
	}

	// ---------- keys ----------
	function keydown(ev) {
		if (destroyed || ev.metaKey || ev.ctrlKey || ev.altKey) return;
		const typing = ev.target instanceof HTMLInputElement || ev.target instanceof HTMLTextAreaElement, phase = view.getPhase(), k = ev.key;
		if (k === 'Escape') { if (view.isSoundOpen()) view.soundOpen(false, true); else if (asking && view.isModalOpen()) { if (asking === 'ask') goOn(null); } else if (view.isModalOpen()) view.modal(''); else if (view.isTeamOpen()) view.team(false); else if (view.isSheetOpen()) view.sheet(false); else return; ev.preventDefault(); return; }
		if (typing || asking) return; // while the name is asked, the keys are the panel's
		if ((k === 'l' || k === 'L') && boardLive()) { openBoard(); ev.preventDefault(); return; }
		if (phase === 'first') { if (k === 'Enter' && !view.isModalOpen() && !(ev.target instanceof HTMLButtonElement || ev.target instanceof HTMLAnchorElement)) { playNow(); ev.preventDefault(); } return; } // Enter plays, unless a control or a link has the focus: then it is that one's
		if (k === 'h' || k === 'H') { view.sheet(); ev.preventDefault(); return; }
		if (phase === 'over' && (k === 'ArrowLeft' || k === 'ArrowRight')) { view.stepTurn(k === 'ArrowRight' ? 1 : -1); ev.preventDefault(); return; }
		if (phase === 'over' || phase === 'load') return;
		if (k === 't' || k === 'T') { view.team(); ev.preventDefault(); return; }
		if (k === 'f' || k === 'F') { fast = !fast; store.set('fast', fast ? 'on' : 'off'); view.setFast(fast); return; }
		if ((k === 'p' || k === 'P') && seatLive()) { setPick(!pick); return; }
		if (phase === 'play' || phase === 'sent') {
			if (k === ' ') { view.setHurry(true); ev.preventDefault(); }
			else if (k === 's' || k === 'S') { view.skip(true); ev.preventDefault(); }
			return;
		}
		if (phase !== 'choose') return;
		if (k >= '1' && k <= '4' && !view.isTeamOpen()) { const b = view.el.querySelector(`.tray [data-move="${k}"]`); if (b && !b.disabled) { choose('move', Number(k)); ev.preventDefault(); } return; }
		if (k === 'b' || k === 'B') { view.focusBench(); ev.preventDefault(); return; }
		if (k === 'm' || k === 'M') { view.focusMoves(); ev.preventDefault(); return; }
		if (k === 'ArrowRight' || k === 'ArrowLeft') { // along the tray: the moves, then the bench
			const all = [...view.el.querySelectorAll('.tray button:not(:disabled)')], i = all.indexOf(document.activeElement);
			if (all.length) { all[(i + (k === 'ArrowRight' ? 1 : all.length - 1) + (i < 0 && k === 'ArrowLeft' ? 1 : 0)) % all.length].focus(); ev.preventDefault(); }
		}
	}
	function keyup(ev) { if (ev.key === ' ') view.setHurry(false); }
	document.addEventListener('keydown', keydown); document.addEventListener('keyup', keyup);
	// what can cover the controls or bring them back: the page hidden, a message, the team panel, a phone's sheet, the phase
	document.addEventListener('visibilitychange', controlsCheck);
	const covers = new MutationObserver(controlsCheck); covers.observe(root.firstElementChild, { attributes: true, attributeFilter: ['data-phase', 'data-modal', 'data-sheet', 'data-phone'] }); { const tp = root.querySelector('[data-el=teamp]'); if (tp) covers.observe(tp, { childList: true }); }

	if (firstLive()) firstScreen(); else begin();
	return {
		destroy() { destroyed = true; bdStop(); token++; document.removeEventListener('keydown', keydown); document.removeEventListener('keyup', keyup); document.removeEventListener('visibilitychange', controlsCheck); covers.disconnect(); if (battle) { try { battle.close(); } catch { /* gone */ } } view.destroy(); },
		// for a development page and for tests: what the screen is doing now, and what the moving weather costs
		weatherCost: () => view.weatherCost(),
		critPose: (key, scale, first) => view.critPose(key, scale, first), // development: a critical hit's star held at its largest, for a proof to measure
		scene: (next) => { if (next) view.setScene(next); return view.getScene(); }, // { place, hour } of the battle that is on, or null; given one, the battle is stood there instead (development and the proof: a battle's own is rolled from its id)
		pose: (key, name) => view.pose(key, name), // development: stand a picture in a place
		numberTest: (key, text, cls) => view.numberTest(key, text, cls), // [phone] development: a damage figure made as a turn makes one
		poseFirst: (names) => view.poseFirst(names), // [phone] development: stand six pictures in the first screen's places
		note: (text) => view.note(text), // development: say a quiet note now, wherever the screen stands
		sound: () => view.sound(), soundTap: () => view.soundTap(), soundTest: (name, more) => view.soundTest(name, more), soundMeter: () => view.soundMeter(), controls: () => controlLog.slice(), /* each time a request's controls came on show or were covered */ /* for tests and recordings: what sounded, and a stream of it */
		peek() { return { phase: view.getPhase(), turn: model ? model.state.turn : 0, rqid: pending ? pending.rqid : 0, request: presented && !sent && pending ? pending.request : null, over: model ? model.state.over : null, unknown: model ? model.state.unknown.slice() : [], battle, their: model && model.state.me ? (() => { const side = model.state.sides[model.state.me === 'p1' ? 'p2' : 'p1']; return Array.from({ length: side.size }, (_, i) => { const m = side.mons[i]; return m ? { called: called(m), hp: m.hp, status: m.status, fainted: m.fainted, active: m.active } : null; }); })() : [] }; },
	};
}
