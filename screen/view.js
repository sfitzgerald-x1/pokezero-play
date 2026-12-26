// view.js: everything the visitor sees. It is told what happened (one effect at a time, from model.js) and plays it;
// it is told what may be chosen and reports the choice. It knows nothing of engines.
import { timesText, called, hpLeft, moveInfo, speciesInfo, STATS, before, standing, faster, soleAbility, typesOf, typesChanged, abilityOf, nextToxic, turnsAsleep, heldBy, BINDS, SCREENS, versus, conditionsOf, leftText, bindTurn, wishLeft, restLeft, abilityHold, weatherIdle, weatherMayIdle, weatherNow, sideSays, sleepLasts, LASTS, rowsOf } from './model.js';
import { spriteUrl } from './sprites.js';
import { createSound, musicLaw } from './sound.js';
import { tabsHtml, boardHtml } from './board.js';
import * as BD from './breakdown.js';
import { offerHtml, modelsHtml, playing, titleOf, askHtml, nameGames } from './first.js';
import { progressOf, stripKey } from './first.js';
import { footing } from './ground.js';
import { drawTerrain, isScene } from './terrain.js';
import { chart, turningPoints } from './chart.js';
import { phoneMode, phoneLayout, phoneClear, phoneCard, phoneList } from './phone.js'; // [phone]

const TYPE = { Normal: '#a8a878', Fire: '#f08030', Water: '#6890f0', Electric: '#f8d030', Grass: '#78c850', Ice: '#98d8d8', Fighting: '#d0483c', Poison: '#b060c0', Ground: '#e0c068', Flying: '#a890f0', Psychic: '#f85888', Bug: '#a8b820', Rock: '#b8a038', Ghost: '#8a70b8', Dragon: '#8058f8', Dark: '#8a7060', Steel: '#b8b8d0' };
// One of the other side's Pokemon that has not been seen yet: a small ball, drawn here (two halves, a band, a button), in the other side's teal.
const BALL = '<svg class="ball" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10" fill="#e6ebf3"/><path d="M2 12a10 10 0 0 1 20 0z" fill="#58a3b6"/><rect x="2" y="10.9" width="20" height="2.2" fill="#0a0e15"/><circle cx="12" cy="12" r="3.7" fill="#0a0e15"/><circle cx="12" cy="12" r="1.9" fill="#e6ebf3"/><circle cx="12" cy="12" r="10" fill="none" stroke="#0a0e15" stroke-width="1.3"/></svg>';
const STATUS_COLOR = { psn: '#c58be0', tox: '#c58be0', brn: '#f0875a', par: '#e8c66a', slp: '#9aa6bd', frz: '#9ad6e4' };
const WEATHER = { SunnyDay: ['Harsh sunlight', '#ffb060'], RainDance: ['Rain', '#6890f0'], Sandstorm: ['Sandstorm', '#d8c08a'], Hail: ['Hail', '#bfe4f0'] };
const STAT = { atk: 'Atk', def: 'Def', spa: 'SpA', spd: 'SpD', spe: 'Spe', accuracy: 'Acc', evasion: 'Eva' };
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const vsHtml = (v, t, w) => { let e = esc(v || ''), tail = ''; const k = t ? esc(t) : '', q = w ? ` · ${esc(w)}` : ''; if (q && e.endsWith(q)) { e = e.slice(0, -q.length); tail = `<span class="vw"><span class="vd"> · </span>${esc(w)}</span>`; } const i = k ? e.indexOf(k) : -1; return (i < 0 ? e : `${e.slice(0, i)}<span class="ckt">${k}</span>${e.slice(i + k.length)}`) + tail; }; // [phone] the line under Play, with the checkpoint's title and where it runs in elements of their own (a phone keeps the title whole on its line)
const pct = (hp) => (hp <= 0 ? 0 : Math.max(1, Math.round(hp * 100)));
const hpClass = (hp) => (hp > 0.5 ? '' : hp > 0.2 ? 'mid' : 'low');
const sprite = (m, back) => spriteUrl(speciesInfo(m.look || m.species).sprite, back);
const dot = (type) => `<span class="tdot" style="--t:${TYPE[type] || '#888'}"></span>`;

export function createView(root, on) {
	root.innerHTML = `<div class="pz" data-phase="load" data-sheet="shut" data-cine="off">
		<div class="scene"><div class="world">
			<div class="sky"><i class="sun"></i><i class="rain"></i><i class="sand"></i><i class="hail"></i></div>
			<div class="floorwrap"><div class="floor"></div></div><div class="floorfade"></div><div class="horizon"></div>
			<canvas class="terrain"></canvas><canvas class="terrain"></canvas>
			<div class="pad net empty"></div><div class="pad you empty"></div><i class="shadow net" hidden></i><i class="shadow you" hidden></i>
			<div class="hold net" hidden></div><div class="spikes you" data-n="0"></div><div class="slot net"><img alt="" hidden><img class="doll" alt="" hidden><span class="hit" data-key="net" role="button" tabindex="0" hidden></span><span class="hit d"></span></div><div class="spikes net" data-n="0"></div><div class="seed net" hidden></div><div class="panes net"></div><div class="slot you"><img alt="" hidden><img class="doll" alt="" hidden><span class="hit" data-key="you" role="button" tabindex="0" hidden></span><span class="hit d"></span></div>
			<div class="hold you" hidden></div><div class="seed you" hidden></div><div class="panes you"></div><canvas class="wx"></canvas><div class="fx"></div><div class="wash"></div><div class="flash"></div>
		</div><div class="fx nums" data-el="nums"></div><div class="vig"></div></div>
		<div class="bar t"></div><div class="bar b"></div>
		<div class="first" data-el="first"></div><a class="homerow" data-el="homeRow" hidden></a><a class="about" data-el="about" target="_blank" rel="noopener" hidden>About PokeZero</a><a class="credits" data-el="credits" target="_blank" rel="noopener" hidden>Credits</a>
		<div class="top">
			<a class="title" data-el="title">PokeZero</a><span class="lab runs" data-el="where"></span><span class="me quiet" data-el="me"></span><input class="me" data-el="name" maxlength="18" autocomplete="off" spellcheck="false" aria-label="Your name" hidden><span class="namewhy" data-el="namewhy"></span><span class="namegames" data-el="namegames" hidden></span>
			<div class="chance" data-el="chance"><span class="lab">Your chance</span><div class="line" data-el="line"></div><span class="n" data-el="n"></span><span class="band quiet" data-el="band"></span></div>
			<span class="grow" data-el="grow" hidden></span>
			<button type="button" class="chip" data-el="histEnd" hidden>History<span class="keycap">H</span></button>
			<button type="button" class="chip" data-el="modelBtn" aria-haspopup="dialog" title="Models" hidden></button>
			<button type="button" class="chip quiet" data-el="pick" aria-pressed="true" title="After each choice, what PokeZero would have played in your place" hidden>Its pick on<span class="keycap">P</span></button>
			<button type="button" class="chip quiet" data-el="sound" aria-pressed="false" aria-haspopup="dialog" aria-expanded="false">Sound off</button>
			<button type="button" class="chip quiet" data-el="fast" aria-pressed="false" title="Fast turns">Fast off<span class="keycap">F</span></button>
			<button type="button" class="chip quiet" data-el="forfeit">Forfeit</button>
			<button type="button" class="chip" data-el="more" aria-expanded="false" aria-label="Menu: sound, fast turns, forfeit" hidden>Menu</button>
			<button type="button" class="btn primary" data-el="again" hidden>Play again</button><button type="button" class="btn" data-el="board" hidden>Leaderboard</button>
		</div>
		<div class="seat" data-el="seat" aria-live="polite" hidden></div>
		<div class="weather" data-el="weather" hidden><i></i><span class="lab w"></span><b class="n"></b><span class="lab t"></span></div>
		<div class="hud net gone" data-el="hudNet"><div class="plate"></div><div class="pips" data-el="pips"></div><div class="card" data-el="cardNet"></div></div>
		<div class="hud you gone" data-el="hudYou"><div class="plate"></div><div class="card" data-el="cardYou"></div></div>
		<div class="caption" aria-live="polite"><div class="main" data-el="cap"></div><div class="subl lab" data-el="sub"></div></div>
		<div class="corner l lab" data-el="turn"></div>
		<div class="corner r"><button type="button" class="chip" data-el="boardBtn" aria-expanded="false" hidden>Board<span class="keycap">L</span></button><button type="button" class="chip" data-el="histBtn" aria-expanded="false">History<span class="keycap">H</span></button><button type="button" class="chip" data-el="teamBtn" aria-expanded="false">Team<span class="keycap">T</span></button></div>
		<div class="hint"><span class="lab"><span class="kb">Hold Space to hurry</span><span class="tc">Tap the scene to hurry</span></span><button type="button" class="chip" data-el="skip">Skip<span class="keycap">S</span></button></div>
		<div class="toast" data-el="toast" role="status"></div>
		<div class="tray" data-el="tray"></div>
		<aside class="sheet" aria-label="History" data-el="histSheet"><div data-el="histTabs">${tabsHtml('hist', false)}</div><div class="hist-h"><span class="seg"><button type="button" class="chip on" data-el="all" aria-pressed="true">All</button><button type="button" class="chip" data-el="hits" aria-pressed="false">Hits</button></span></div><div class="hist" data-el="hist" tabindex="0"></div></aside>
		<aside class="sheet board" aria-label="Leaderboard" data-el="boardSheet"></aside>
		<div class="soundpop" data-el="soundPop" role="dialog" aria-label="Sound" hidden></div>
		<div data-el="over"></div><div data-el="teamp"></div><div class="card pipcard" data-el="pipCard"></div><div class="modal" data-el="modal"></div><div data-el="msg"></div>
	</div>`;
	const pz = root.firstElementChild, $ = (sel) => pz.querySelector(sel), el = {};
	for (const e of pz.querySelectorAll('[data-el]')) el[e.dataset.el] = e;
	const world = $('.world'), fx = $('.fx'), wash = $('.wash'), flash = $('.flash');
	const wx = $('.wx'), wctx = wx.getContext('2d'), wxCost = { frames: 0, ms: 0 }; let wxLayers = [], wxRaf = 0, wxLast = 0; // the weather's canvas (drawn further down)
	const slots = { net: $('.slot.net'), you: $('.slot.you') }, imgs = { net: $('.slot.net img'), you: $('.slot.you img') }, pads = { net: $('.pad.net'), you: $('.pad.you') }, dolls = { net: $('.slot.net .doll'), you: $('.slot.you .doll') };
	const spikeBeds = { net: $('.spikes.net'), you: $('.spikes.you') }, seeds = { net: $('.seed.net'), you: $('.seed.you') }, holds = { net: $('.hold.net'), you: $('.hold.you') }, panes = { net: $('.panes.net'), you: $('.panes.you') };
	const terr = [...pz.querySelectorAll('canvas.terrain')], shades = { net: $('.shadow.net'), you: $('.shadow.you') }, foot = { net: footing('', false), you: footing('', true) }, stood = { net: '', you: '' };
	let scene = null, terrOn = 0, terrKey = '', terrTimer = 0; // the place and hour this battle stands in, and which of the two canvases shows it
	const hits = { net: $('.slot.net .hit'), you: $('.slot.you .hit') }, dollHits = { net: $('.slot.net .hit.d'), you: $('.slot.you .hit.d') };
	const huds = { net: el.hudNet, you: el.hudYou }, plates = { net: el.hudNet.querySelector('.plate'), you: el.hudYou.querySelector('.plate') }, cards = { net: el.cardNet, you: el.cardYou };

	let S = null, request = null, reqPair = null, marks = [], shows = 'never', end = null; // reqPair: the two Pokemon that were in when the request came
	let L = { W: 1440, H: 900, r: 16, kn: 6, ky: 7.5, sheet: 0, free: 1440, hz: 423, base: { net: [1008, 513], you: [346, 822] }, pos: { net: [0, 0], you: [0, 0] } };
	const shown = { net: null, you: null }, hpShown = { net: 1, you: 1 }; // what the plates show (HP lags the state while a bar drains)
	let framed = false, histFilter = 'all', histTurnEl = null, histTurn = -1, stick = true, teamOpen = false, forfeitTimer = 0;

	// ---------- time: everything waits through these, so a turn can be hurried or skipped ----------
	let fast = false, hurry = false, tapHurry = false, skipping = false;
	const live = new Set(), sleepers = new Set();
	const D = (ms) => (skipping ? 0 : ms / ((fast ? 1.8 : 1) * (hurry || tapHurry ? 3.5 : 1)));
	const sleep = (ms) => (skipping ? Promise.resolve() : new Promise((resolve) => { const s = { resolve, id: setTimeout(() => { sleepers.delete(s); resolve(); }, D(ms)) }; sleepers.add(s); }));
	async function anim(target, frames, ms, more = {}) {
		if (skipping) return;
		const a = target.animate(frames, { duration: Math.max(1, D(ms)), easing: more.easing || 'ease', fill: more.fill || 'none', delay: D(more.delay || 0) });
		live.add(a); try { await a.finished; } catch { /* cancelled */ } live.delete(a);
	}
	const setTapHurry = (yes) => { tapHurry = yes; pz.dataset.hurry = yes ? 'on' : 'off'; };
	// ---------- sound ----------
	// Effects made in the page and each Pokémon's cry (sound.js), on only when the visitor has turned it on. Each
	// sound is asked for where its motion starts; a skipped turn makes none, a hurried one shorter ones. `asked` is
	// what the screen asked for, for a test to set beside what really sounded.
	const snd = createSound({ cry: (name) => spriteUrl(name, false, 'cry') }), asked = [];
	const sfx = (name, more) => { if (skipping || !snd.awake()) return; snd.setRate((fast ? 1.8 : 1) * (hurry || tapHurry ? 3.5 : 1)); asked.push(name); if (asked.length > 4000) asked.splice(0, 1000); snd.play(name, more); };
	const cryName = (m) => speciesInfo(m.look || m.species).sprite;
	const cryOf = (m, faint) => { if (skipping || !snd.awake() || !m) return; asked.push((faint ? 'cry-faint:' : 'cry:') + cryName(m)); snd.cry(cryName(m), { faint }); };
	const unlock = () => snd.unlock(); pz.addEventListener('pointerdown', unlock, true); pz.ownerDocument.addEventListener('keydown', unlock, true); // a browser lets sound start only from a press
	let soundOn = false; // what the visitor chose; a hidden page is silent whatever it is
	// SOUND IS ONE CHIP. Off: a press turns it on. On: a press opens a small panel under the chip that holds two levels,
	// each his and remembered (0 to 100): Effects, which is every effect, cry and weather's loop (100 is the loudness they
	// have always had; 0 is none of them), and Music, where the page gives any (0 is none), with the sets of tracks by
	// name if there is more than one; and the way to turn sound off. Nothing of it is there while sound is off.
	let musicNow = 0, musicGiven = false, musicSets = [], musicSet = '', fxNow = 100, heardAt = 100, sampled = 0; // heardAt: the effects' figure last let go at
	const lvl = (v) => (v > 0 ? String(v) : 'off');
	const lvlRow = (key, name, v) => `<label class="mrow"><span class="lab">${name}</span><input type="range" min="0" max="100" step="5" value="${v}" data-level="${key}" aria-label="${name} volume"><span class="n" data-n="${key}">${lvl(v)}</span></label>`;
	// Drawn again when the page's sets of tracks arrive: what he was on (a slider, a set) is still what he is on after.
	const soundDraw = () => { const a = document.activeElement, at = a && el.soundPop.contains(a) ? (a.dataset.level ? `[data-level=${a.dataset.level}]` : a.dataset.musicSet ? `[data-music-set="${a.dataset.musicSet}"]` : '[data-sound]') : ''; soundFill(); if (at) el.soundPop.querySelector(at)?.focus({ preventScroll: true }); };
	const soundFill = () => { el.soundPop.innerHTML = lvlRow('effects', 'Effects', fxNow) + (musicGiven ? lvlRow('music', 'Music', musicNow) + (musicSets.length > 1 ? `<div class="msets" role="radiogroup" aria-label="Which music">${musicSets.map((x) => `<button type="button" class="chip quiet" role="radio" aria-checked="${x.id === musicSet}" data-music-set="${esc(x.id)}">${esc(x.name)}</button>`).join('')}</div>` : '') : '') + '<div class="soff"><button type="button" class="chip quiet" data-sound="off">Turn sound off</button></div>'; };
	function soundOpen(yes, back) {
		yes = !!yes && soundOn; const was = !el.soundPop.hidden; if (yes === was) return; el.soundPop.hidden = !yes; el.sound.setAttribute('aria-expanded', String(yes)); if (!yes) { if (back) el.sound.focus({ preventScroll: true }); return; }
		heardAt = fxNow; soundDraw(); on.musicOpen?.(); const box = pz.getBoundingClientRect(), c = el.sound.getBoundingClientRect(), w = el.soundPop.offsetWidth, pad = L.r * 0.6;
		const col = pz.dataset.foe ? el.pips.getBoundingClientRect() : null, room = col && col.width ? col.left - box.left - w - pad : box.width - w - pad, /* it opens leftwards where their bench stands, so that it covers none of their marks */
			over = !pz.dataset.phone && L.sheet >= w + pad * 2; /* beside the open docked panel the scene is at its narrowest: it stands over that panel, under its chip, and covers nothing of the battle */
		el.soundPop.style.left = `${Math.round(over ? Math.max(box.width - L.sheet + pad, Math.min(c.left - box.left, box.width - w - pad)) : Math.max(pad, Math.min(c.left - box.left, room, box.width - w - pad)))}px`; el.soundPop.style.top = `${Math.round(c.bottom - box.top + L.r * 0.4)}px`; el.soundPop.querySelector('input').focus({ preventScroll: true });
	}
	new MutationObserver(() => { if (['load', 'first', 'over'].includes(pz.dataset.phase)) soundOpen(false); }).observe(pz, { attributes: true, attributeFilter: ['data-phase'] });
	pz.ownerDocument.addEventListener('visibilitychange', () => { if (soundOn) snd.setOn(!pz.ownerDocument.hidden).then(() => { if (!pz.ownerDocument.hidden) snd.loop(S && pz.dataset.phase !== 'over' ? S.weather : ''); }); });
	function setSkipping(yes) {
		skipping = yes; if (yes) snd.hush();
		if (yes) { for (const a of live) { try { a.finish(); } catch { /* gone */ } } for (const s of sleepers) { clearTimeout(s.id); s.resolve(); } sleepers.clear(); }
	}

	// ---------- layout: whole sprite multiples from the height and the free width ----------
	// What must follow every layout, whatever arranged it: sized from the scene's own box (L.W by L.H), not the window's.
	function fit() { for (const [key, k, part] of [['net', L.kn, 12], ['you', L.ky, 18]]) spikeBeds[key].style.setProperty('--m', Math.max(1, Math.round(k * part / 40))); /* a caltrop is 12 of the far Pokemon's pixels across and 18 of the near one's, as in Showdown's client */ const w = Math.max(1, Math.round(L.W)), h = Math.max(1, Math.round(L.H)); if (wx.width !== w || wx.height !== h) { wx.width = w; wx.height = h; }
		// His picture runs down behind the tray. Where it does, it is not a place to point: a mouse left on a move
		// would otherwise open his card the moment the tray goes and the turn plays.
		stand('net'); stand('you'); paint(false); }
	// ---------- standing on the ground ----------
	// A picture is 96 x 96 with empty space round the drawing, different for each, so nothing is placed by the
	// picture's edge. The drawing's lowest row goes on the ground line and its middle over the base (ground.js); one
	// that is drawn in the air is raised by its own height (air.js) and hovers; each has a shadow on its base. His own,
	// seen from the back, is cut off at the foot as the games draw a back; that cut lies on the edge of the tray's dark
	// band, so all of the drawing shows above the tray, however short it is.
	function stand(key) {
		const back = key === 'you', f = footing(stood[key], back), u = (back ? L.ky : L.kn) / 1.5, slot = slots[key], [bx0, by] = L.base[key], nud = L.nudge ? L.nudge(key, f, u) : 0, bx = bx0 + nud * u; foot[key] = f; // [phone] nud: on a phone a drawing that would leave the scene's side is moved in, by whole pixels of its own
		const gx = 48 - f.c + nud, gy = 95 - f.b - (back ? 0 : f.air); // the picture's shift, in its own pixels: its lowest row to the line (less its height in the air; his own is cut at the foot and is not raised)
		slot.style.setProperty('--gx', gx); slot.style.setProperty('--gy', gy); slot.classList.toggle('air', f.air > 0); slot.dataset.air = f.air;
		// where to point for its card: the drawing's box and a little more; his own stops at the tray line
		const top = by - 96 * u + (f.t + gy - 4) * u, floor = back ? by : by - (f.air - 4) * u, hit = hits[key].style;
		hit.inset = 'auto'; hit.left = `${((f.l + gx - 4) * u).toFixed(1)}px`; hit.top = `${((f.t + gy - 4) * u).toFixed(1)}px`; hit.width = `${((f.r - f.l + 9) * u).toFixed(1)}px`; hit.height = `${Math.max(u * 8, floor - top).toFixed(1)}px`;
		fitSoon(); // the plates' chips are fitted to the picture that now stands here (a Pokemon coming in is stood before or after its plate is drawn)
		// its shadow on the base: as wide as most of the drawing, smaller and fainter under one in the air
		const sh = shades[key].style, sw = Math.max(18, (f.r - f.l + 1) * 0.74) * (f.air ? Math.max(0.6, 1 - f.air * 0.03) : 1);
		sh.left = `${(bx + ((f.l + f.r + 1) / 2 - f.c) * u).toFixed(1)}px`; sh.top = `${by.toFixed(1)}px`; sh.width = `${(sw * u).toFixed(1)}px`; sh.height = `${(sw * u * (back ? 0.2 : 0.17)).toFixed(1)}px`; sh.opacity = f.air ? Math.max(0.6, 0.95 - f.air * 0.03) : 1;
		// the middle of what is seen of it: where numbers, rings and the camera aim
		const x = bx + ((f.l + f.r + 1) / 2 - f.c) * u, low = back ? by : by - f.air * u, high = by - (f.b - f.t + 1 + (back ? 0 : f.air)) * u;
		L.pos[key] = [x, (low + high) / 2];
	}
	// ---------- the place it stands in ----------
	// One still picture behind everything (terrain.js): the place and the hour rolled for this battle, with the
	// weather's cast drawn into it. Painted when the layout, the scene or the weather changes, never each frame. Two
	// canvases: a change of weather is painted on the hidden one and shown over the other. If it cannot be painted,
	// the plain dark ground of before stays.
	function paint(fade) {
		if (!scene) return;
		const o = { W: L.W, H: L.H, p: Math.max(2, Math.round(L.kn / 1.5)), horizon: L.hz, top: L.top ?? L.r * 4, quiet: L.quiet || [[L.free * 0.3, L.H * 0.16, L.free * 0.58, L.H * 0.38]], // top: the bar's foot; quiet: where the far plate is (no star is drawn behind either). Another arrangement sets L.top and L.quiet.
			 net: L.base.net, you: L.base.you, un: L.kn / 1.5, uy: L.ky / 1.5, place: scene.place, hour: scene.hour, weather: (S && S.weather) || '', bare: pz.dataset.phase === 'first' }, key = JSON.stringify(o);
		if (key === terrKey) { backs(null); return; }
		try {
			const swap = fade && terrKey && !calm, next = swap ? 1 - terrOn : terrOn, info = drawTerrain(terr[next], o);
			if (swap) { const old = terr[terrOn]; old.classList.remove('on'); old.classList.add('under'); terr[next].classList.add('on'); clearTimeout(terrTimer); terrTimer = setTimeout(() => old.classList.remove('under'), 700); terrOn = next; } else terr[next].classList.add('on');
			terrKey = key; pz.dataset.terrain = 'on'; pz.dataset.place = scene.place; pz.dataset.hour = scene.hour; backs(info.light);
		} catch { delete pz.dataset.terrain; terrKey = ''; for (const c of terr) c.classList.remove('on', 'under'); }
	}
	// Words were drawn for a dark scene. Behind each thing that carries them the picture is measured, and where it is
	// too light for them a dark back is put behind that thing: by day behind all, at night behind none.
	let lightOf = null;
	function backs(light) {
		// Boxes are taken from the scene's corner, which is the picture's: not the window's (another arrangement may begin
		// the scene lower down) and not the canvas's own (the camera moves that with the world).
		if (light) lightOf = light; if (!lightOf || pz.dataset.terrain !== 'on') return;
		const box = world.parentElement.getBoundingClientRect(), behind = (e, pad = 0) => { const r = e.getBoundingClientRect(); return r.width ? lightOf(r.left - box.left - pad, r.top - box.top - pad, r.right - box.left + pad, r.bottom - box.top + pad).high : 0; };
		// by where the plate is, so another arrangement of the plates (a phone's) is measured where its plates are. The
		// figure itself goes on the plate's box as --behind (how light the lightest tenth of the picture behind it is, 0
		// to 1), for a stylesheet that wants a back only as dark as the picture needs.
		for (const k of ['net', 'you']) { const v = behind(huds[k].querySelector('.plate') || huds[k], L.r); huds[k].classList.toggle('backed', v > 0.012); huds[k].style.setProperty('--behind', v.toFixed(3)); }
		pz.dataset.sky = lightOf(0, 0, L.W, L.r * 7).high > 0.012 ? 'light' : 'dark'; pz.dataset.ground = lightOf(0, L.H * 0.55, L.W, L.H).high > 0.012 ? 'light' : 'dark';
	}
	// Their six stand in a column of their own down the scene's far edge, and the plates are slim: the desktop's way.
	// A phone (pz.dataset.phone, set by its own arrangement) keeps the six under the plate.
	let foeWanted = 'column';
	function foe() {
		const want = pz.dataset.phone ? '' : foeWanted; if ((pz.dataset.foe || '') === want) return;
		if (want) { pz.dataset.foe = want; pz.append(el.pips); } else { delete pz.dataset.foe; huds.net.insertBefore(el.pips, cards.net); pipCard(null); }
		if (S) pips();
	}
	function layout() {
		const b = pz.getBoundingClientRect(); if (!b.width) return;
		// [phone] a small window has its own arrangement (phone.js, phone.css); the desktop's is below, as it was
		const typing = document.activeElement === el.name || (!!document.activeElement && document.activeElement === el.modal.querySelector('[data-el=askName]')); // [phone] in the bar's name field or the name panel's: where a keyboard makes the window itself shorter, the arrangement he was in is kept (360 x 322 is not a phone held sideways)
		const mode = typing && L.mode ? L.mode : phoneMode(pz, b.width, b.height); el.more.hidden = !mode;
		if (mode) { if (L.mode && L.mode !== mode) { hideCard('net'); hideCard('you'); } pz.dataset.phone = mode; foe(); L = phoneLayout(pz, mode, b.width, b.height, layout); fit(); placeFirst(); drawChance(); if (end) drawEnd(); replaceToast(); return; } // turned over: a card placed for the other arrangement is put away
		if (L.mode) phoneClear(pz);
		foe(); // after the phone's arrangement is set (above: before phone.js measures the six under the plate) or cleared: a phone keeps the six under the plate
		const W = b.width, H = b.height, scale = Math.max(0.55, Math.min(W / 1440, H / 900)), r = 16 * scale;
		const sheet = pz.dataset.sheet === 'open' ? Math.round(28 * r) : 0, free = W - sheet;
		// A picture is 96 pixels across and its place 64 k: k is a multiple of one and a half, so that one pixel of a picture is a whole number of the screen's.
		const whole = (k) => Math.max(1.5, Math.round(k / 1.5 - 0.01) * 1.5), kn = whole(Math.min(H * 0.42 / 64, free * 0.34 / 64)), ky = whole(Math.min(H * 0.56 / 64, free * 0.46 / 64));
		// The far Pokémon stands clear of its own plate. A drawing reaches at most 38 of its pixels left of its middle and
		// 36 right (the widest of all the pictures), so its middle is kept that far, and a little more, from the plate's
		// right edge and from the scene's. With the history open the scene is narrower and it moves right; with it shut
		// there is room at every size the screen is drawn for, and nothing moves.
		// With their six in a column down the far edge, the far Pokemon keeps clear of the column too, even when it
		// stands back behind a substitute (8 of its pixels further right); with the panel open their plate starts
		// further left to make the room (a quarter of the way across the free scene, not a third).
		const bench = !!pz.dataset.foe, un0 = kn / 1.5, plateRight = (bench && sheet ? 0.25 : 0.34) * free + (bench ? 17.8 : 17) * r, rightRoom = bench ? 6.2 * r + 8 * un0 : 0.8 * r;
		const netMid = Math.max(0.70 * free, Math.min(plateRight + 0.8 * r + 40 * un0, free - rightRoom - 37 * un0));
		const netX = netMid / W, netY = 0.57, youX = 0.24 * free / W, youY = (H - 8 * r) / H; // each is the line that side's Pokemon stands on: the far one's on its base; his own, whose picture is cut off at the foot as the games draw a back, at the edge of the tray's dark band
		L = { W, H, r, kn, ky, sheet, free, hz: Math.round(H * 0.47), base: { net: [netX * W, netY * H], you: [youX * W, youY * H] }, pos: { net: [netX * W, netY * H - 21 * kn], you: [youX * W, youY * H - 15 * ky] } };
		fit(); placeFirst(); for (const key of ['net', 'you']) oneLine(key); /* the plates' widths may have changed */
		const st = pz.style;
		st.setProperty('--r', r.toFixed(3) + 'px'); st.setProperty('--rs', (r / 16).toFixed(4)); st.setProperty('--kn', kn); st.setProperty('--ky', ky); st.setProperty('--un', kn / 1.5); st.setProperty('--uy', ky / 1.5); st.setProperty('--kdn', Math.round(kn)); st.setProperty('--kdy', Math.max(1, Math.round(ky) - 1));
		fitSoon(); // the plates are fitted where they will stand: after the figures below are set, and again when they have come to rest
		st.setProperty('--sheet', sheet + 'px'); st.setProperty('--free', (free / W).toFixed(4));
		st.setProperty('--net-x', (netX * 100).toFixed(3) + '%'); st.setProperty('--net-y', (netY * 100) + '%'); st.setProperty('--you-x', (youX * 100).toFixed(3) + '%'); st.setProperty('--you-y', (youY * 100).toFixed(3) + '%');
		fitAbout(); // the corner's links are placed by the panel's width, set just above
		drawChance(); if (end) { drawEnd(); const open = el.over.querySelector('[data-el=detail]'); if (open) fitHeads(open); /* the open turn's headings, by the columns' new width */ }
		replaceToast();
	}
	const observer = new ResizeObserver(layout); observer.observe(pz);
	// "Your chance" is drawn at the width its line has: when that changes without the window changing (chips come into the bar: Sound on brings Music) it is drawn again
	let lineW = -1; const lineObserver = new ResizeObserver(() => { const w = el.line.clientWidth; if (w !== lineW) { lineW = w; drawChance(); } }); lineObserver.observe(el.line);
	// WHAT THE CHANCE GIVES UP AS THE BAR FILLS (a long title on the model's chip; Sound and Music on). Its line says
	// something only with room for it: LINE_MIN, about two screen pixels a turn over the 24 turns it spans. Where the
	// words "Your chance" would leave the line less than that, the WORDS go and the line has their room; where even
	// that leaves it less, the LINE and its band go, and the FIGURE stays, whole, with a dot of the line's colour
	// before it so that it still reads as the chance. The figure never gives. A pointer over it, and a reader of the
	// screen, are still told "Your chance". A phone arranges its own bar (phone.css), so this stands aside there.
	// BEFORE ITS WORDS GO, THE BAR'S CHIPS GIVE: first their key hints (the keys still work, and the corner chips keep
	// theirs), then a little of their side room (CHIP_GIVE each side). Worked out from the widths, not tried: the bar
	// says which with data-bar ('nokeys', 'close'), and stage.css does it.
	const LINE_MIN = 4, CHIP_GIVE = 0.2, labEl = el.chance.querySelector('.lab'), topEl = $('.top'); let labR = 0, capR = 1.5; el.chance.setAttribute('role', 'group'); el.chance.setAttribute('aria-label', 'Your chance');
	function fitChance() {
		const live = shows === 'live' && !end; let state = '', bar = '';
		if (live && !pz.dataset.phone) { const r = L.r, gap = parseFloat(getComputedStyle(el.chance).columnGap) || 0; if (labEl.offsetWidth) labR = labEl.offsetWidth / r;
			const chips = [...topEl.querySelectorAll('.chip')].filter((c) => c.offsetWidth), caps = chips.map((c) => c.querySelector('.keycap')).filter(Boolean); for (const k of caps) if (k.offsetWidth) { capR = (k.offsetWidth + (parseFloat(getComputedStyle(k).marginLeft) || 0)) / r; break; }
			const was = pz.dataset.bar || '', g1 = caps.length * capR * r, g2 = chips.length * 2 * CHIP_GIVE * r, C0 = el.chance.clientWidth - (was ? g1 : 0) - (was === 'close' ? g2 : 0); // its room with nothing given
			const rest = Math.max(r * 3.4, el.n.scrollWidth) + r * 2.6 + gap * 2, full = rest + labR * r + gap + LINE_MIN * r; // the figure and its band, at the widths they keep; and with the words and the least line
			bar = C0 >= full ? '' : C0 + g1 >= full ? 'nokeys' : 'close'; const C = C0 + (bar ? g1 : 0) + (bar === 'close' ? g2 : 0);
			state = C >= full ? '' : C - rest >= LINE_MIN * r ? 'line' : 'figure'; }
		if ((pz.dataset.bar || '') !== bar) { if (bar) pz.dataset.bar = bar; else delete pz.dataset.bar; }
		if ((pz.dataset.chance || '') !== state) { if (state) pz.dataset.chance = state; else delete pz.dataset.chance; }
		el.chance.title = state ? 'Your chance' : '';
	}
	const chanceObserver = new ResizeObserver(() => fitChance()); chanceObserver.observe(el.chance);
	// The corner chips ride above the tray whatever its height: each is told it (stage.css, `.corner`). A tray of
	// another width fits its moves again.
	let trayW = -1; const trayObserver = new ResizeObserver(() => { const h = el.tray.offsetHeight; if (h > 0) for (const c of pz.querySelectorAll('.corner')) c.style.setProperty('--tray-h', h + 'px'); const w = el.tray.clientWidth; if (w !== trayW) { trayW = w; fitMoves(); } }); trayObserver.observe(el.tray);
	pz.addEventListener('scroll', () => { pz.scrollLeft = 0; pz.scrollTop = 0; }); // it is a picture, never a page
	// a small picture that did not come: its place shows a dashed ring with the name's initial
	pz.addEventListener('error', (ev) => { const t = ev.target; if (!(t instanceof HTMLImageElement) || t.closest('.slot')) return; t.style.visibility = 'hidden'; const box = t.closest('.pip, .m, .spr'); if (box) { box.classList.add('nopic'); box.dataset.initial = (t.dataset.n || t.alt || '?').charAt(0).toUpperCase(); } }, true);

	// ---------- the plates, the pips, the weather ----------
	const sideOf = (m) => (m.side === S.me ? 'you' : 'net');
	const activeOf = (key) => { const id = key === 'you' ? S.me : (S.me === 'p1' ? 'p2' : 'p1'); return S.sides[id]; };
	// Stat changes of the same size share one chip ("+1 Atk Def SpA SpD Spe" for an Ancient Power), the largest rise
	// first: seven stats can stand at no more than a few sizes, and the plate stays slim. The card lists each.
	const ORDER = ['atk', 'def', 'spa', 'spd', 'spe', 'accuracy', 'evasion'], signed = (n) => `${n > 0 ? '+' : '\u2212'}${Math.abs(n)}`;
	function boostChips(m) {
		const by = new Map(); for (const k of ORDER) { const n = m.boosts[k]; if (n) by.set(n, [...(by.get(n) || []), k]); }
		return [...by.keys()].sort((a, b) => b - a).map((n) => `<span class="mod boost ${n > 0 ? 'up' : 'down'}" data-rank="2" data-s="${by.get(n).join(' ')}">${signed(n)} ${by.get(n).map((k) => STAT[k] || k).join(' ')}</span>`);
	}
	function mods(m, side) {
		const slug = (t) => String(t).toLowerCase().replace(/[^a-z0-9]/g, ''); // each chip says what kind it is, so another arrangement can choose which to keep
		// Its types lead, but only while they are not its species' own (Color Change, a copy, Castform's forms): the plate says what it is NOW.
		const out = m.tf || typesChanged(m) ? [...(m.tf ? [`<span class="mod copy" data-rank="2">Transformed</span>`] : []), ...typesOf(m).map((t) => `<span class="mod type" data-rank="2" data-t="${slug(t)}">${dot(t)}${t}</span>`)] : [];
		out.push(...boostChips(m));
		const held = holdOf(m === activeOf('you').active ? 'you' : 'net'); // one chip says what keeps it in, in words: the lines' reason, the request's, or "may be"
		if (held) { const bt = bindTurn(S, m); out.push(`<span class="mod held ${held.maybe ? 'maybe' : ''}" data-rank="1" data-short="${held.maybe ? 'Held?' : 'Held'}"><span class="t">${esc(held.words)}</span>${bt ? `<i> \u00b7 <span class="w">turn </span>${bt}</i>` : ''}</span>`); }
		// every condition from the one function the card reads too: its name, the move it names, and its count as it is known
		for (const c of conditionsOf(S, m)) out.push(`<span class="mod vol ${c.due ? 'due' : ''} ${c.due && c.left === 1 ? 'now' : ''}" data-v="${slug(c.id)}" data-rank="${c.rank}" data-short="${esc(c.short)}"${c.scene ? ' data-scene' : ''}><span class="t">${esc(c.name)}${c.left ? ` <b>${leftText(c.left)}</b>` : ''}</span>${c.turn ? `<i> \u00b7 <span class="w">turn </span>${c.turn}</i>` : ''}</span>`);
		if (wishLeft(S, side)) out.push(`<span class="mod side due" data-c="wish" data-rank="1" data-short="Wish">Wish <b>${wishLeft(S, side)}</b></span>`);
		for (const [c, n] of Object.entries(side.conds)) out.push(`<span class="mod side" data-rank="${c === 'Spikes' ? 3 : 2}"${c === 'Spikes' ? ' data-scene' : ''} data-c="${slug(c)}">${esc(c)}${n > 1 ? ' \u00d7' + n : ''}${side.left[c] ? ` <b>${side.left[c]}</b>` : ''}</span>`);
		return out.join('');
	}
	// What it holds, and its ability: always on the plate. For the other side only what the battle has shown.
	const SHORT = { spe: 'Spe', atk: 'Atk', def: 'Def', spa: 'SpA', spd: 'SpD' };
	const itemHtml = (m, own) => m.item ? esc(m.item) : m.lostItem ? `<s>${esc(m.lostItem)}</s> <span class="how went">${esc(m.lostHow || 'used up')}</span>` : own ? '<span class="how">no item</span>' : '<span class="how">item <span class="ns">not seen</span><span class="yet"> yet</span></span>';
	const kit = (m, own) => `<span class="it">${itemHtml(m, own)}</span>${abilityOf(m) ? `<span class="ab">${esc(abilityOf(m))}</span>` : (!own || m.tf) && soleAbility(m) ? `<span class="ab calc" title="worked out: the only ability its sets have">(${esc(soleAbility(m))})</span>` : ''}`; // in brackets: worked out, not seen
	// Its stats as they stand now, Speed first. His own are exact; the other side's are worked out and say so.
	const pair = (v) => (v ? (v.lo === v.hi ? String(v.hi) : `${v.lo}\u2013${v.hi}`) : '?');
	const statSpans = (st, cmp) => STATS.map((k) => { const v = st[k], dir = v && cmp && v.was ? (v.hi > v.was.hi ? 'up' : v.lo < v.was.lo ? 'down' : '') : ''; return `<span class="s ${k} ${dir}"><i>${SHORT[k]}</i><b>${pair(v)}</b></span>`; }).join('');
	function statLine(key) {
		const you = activeOf('you').active, net = activeOf('net').active, w = weatherNow(S), mine = you && !you.fainted ? standing(you, true, w) : null, theirs = net && !net.fainted ? standing(net, false, w) : null;
		const st = key === 'you' ? mine : theirs; if (!st) return '';
		const f = faster(mine, theirs), tag = f === key ? '<span class="first">faster</span>' : f === 'tie' ? '<span class="first tie">same speed</span>' : '';
		return statSpans(st, true).replace('</b></span>', `</b>${tag}</span>${st.exact ? '' : '<span class="calc">worked out</span>'}<i class="br"></i>`); // Speed has the first line: the tag and the mark follow it, the other four stand under it
	}
	// Bad poison's next bite, as Showdown's client says it ("Next damage"): his own in HP, exact; the other side's in percent.
	const toxWords = (tx) => `<span class="w">next </span><b>\u2212${tx.pct}%</b>`; // a percent of its full HP on both sides, as Showdown's client says it ("Next damage")
	function plate(key) {
		const side = activeOf(key), m = side.active, hud = huds[key];
		if (!m || m.fainted && shown[key] !== m) { hud.classList.add('gone'); return; }
		if (shown[key] !== m) { shown[key] = m; hpShown[key] = m.hp; plates[key].innerHTML = `<div class="who"><span class="nm"></span><span class="lv"></span><span class="cond"><span class="st" hidden></span><span class="next" hidden></span></span></div><div class="hp"><i></i><b></b></div><div class="nums"><b></b><span></span></div><div class="kit"></div><div class="stats"></div><div class="mods"></div>`; }
		const p = plates[key], st = p.querySelector('.st');
		p.querySelector('.nm').textContent = called(m); p.querySelector('.lv').textContent = 'L' + m.level;
		st.hidden = !m.status; st.className = 'st ' + m.status; st.textContent = m.status;
		const tx = nextToxic(m), zz = turnsAsleep(m), nx = p.querySelector('.next'); nx.hidden = !tx && zz === null; nx.classList.toggle('slp', zz !== null);
		const rl = restLeft(m); if (tx) nx.innerHTML = toxWords(tx); else if (rl !== null) nx.innerHTML = rl ? `Rest <b>${rl}</b>` : 'wakes this turn'; else if (zz !== null) nx.innerHTML = `<span class="w">turns </span>asleep <b>${zz}</b>`; // beside the tag: what bad poison takes at the end of this turn, or how long it has slept, each as Showdown's client says it
		p.querySelector('.mods').innerHTML = mods(m, side);
		p.querySelector('.kit').innerHTML = kit(m, key === 'you'); p.querySelector('.stats').innerHTML = statLine(key);
		hpPaint(key, hpShown[key]);
		cards[key].innerHTML = cardInner(m, key === 'you');
		oneLine(key);
	}
	// A slim plate keeps what it holds and its Speed on ONE line. Where they do not fit it leaves to the card, in this
	// order, what the card also says: first how a lost item went and the "yet" of "item not seen yet" (fit1), then
	// the words "worked out", the figure keeping a dotted rule under it (fit2), then the name "Spe" where "faster" or
	// "same speed" stands beside the figure and says what it is (fit3: a Speed that is a pair of figures is wide). Only
	// if they still do not fit does Speed take a line of its own (the plate says so: data-rows).
	// Before a name or a word of the Speed gives, an item NOT SEEN is said shorter: "item ?" (fitq; its card says it in
	// full). In a device's own fonts the word beside the figure is the widest small thing on the line: where the name's leaving
	// is still not enough (the longest items beside a pair of figures), the WORD becomes its typed mark, \u00bb for the
	// faster one and = for a tie, and the name is back (fit4): the fact is never dropped. A click on the mark says it in
	// a sentence (sayFaster()), and the card says it in words. Two more things are fitted here, each by measure: the name's row, where the
	// status and what it takes next would drop to a second line, loses the word "next" ("turns") (fitw); and chips that
	// would take a fourth row stand closer (fitm).
	// THE CHIPS GIVE WAY WHERE THE PLATE WOULD COME TO LIE ON SOMETHING. A plate grows by a row of chips at a time; it
	// may, until it would lie on what is DRAWN of a Pokemon (its picture's pixels, not the box round them), the
	// weather's label, the other plate, the corner's chips, the tray, the other side's column or the panel: any of
	// them that it does not touch with no chip at all (where a substitute stands in front, a plate may stand by the
	// pair as it is; that is not the chips' doing).
	// Then chips give way to one that says how many, "+N": the third rank first (what the scene itself shows), then
	// the second, the last of a rank before the first. The first rank never gives: a count that faints it or frees it,
	// a move it is bound to, a turn it cannot act. The card lists every one. (A phone's plate is its own stylesheet's.)
	const BY_A_PLATE = ['.slot.net .hit', '.slot.you .hit', '.weather', '.seat', '.corner.r', '.tray .move', ':scope > .pips', '.sheet'];
	function touched(key) { const a = huds[key].getBoundingClientRect(), box = pz.getBoundingClientRect(), out = new Map(), cs0 = getComputedStyle(pz), pad = { '.slot.net .hit': 4 * (parseFloat(cs0.getPropertyValue('--un')) || 0), '.slot.you .hit': 4 * (parseFloat(cs0.getPropertyValue('--uy')) || 0) }, /* a picture's box stands four of its pixels beyond what is drawn */ add = (n, v) => { if (v > 0) out.set(n, (out.get(n) || 0) + v); }; // how far it lies on each thing, as an area
		add('window', Math.max(0, box.left - a.left, a.right - box.right, box.top - a.top, a.bottom - box.bottom) * a.width);
		const on = (e) => { if (!e || e.hidden || !e.getClientRects().length) return 0; const cs = getComputedStyle(e); if (cs.visibility === 'hidden' || Number(cs.opacity) < 0.05) return 0; const r = e.getBoundingClientRect(), p = on.pad || 0; return r.width > 1 ? Math.max(0, Math.min(a.right, r.right - p) - Math.max(a.left, r.left + p)) * Math.max(0, Math.min(a.bottom, r.bottom) - Math.max(a.top, r.top + p)) : 0; };
		for (const sel of BY_A_PLATE) { on.pad = pad[sel] || 0; for (const e of pz.querySelectorAll(sel)) add(sel, on(e)); } on.pad = 0; add('plate', on(huds[key === 'net' ? 'you' : 'net'])); return out; }
	const chipRows = (box) => { const ys = []; for (const c of box.children) { if (c.classList.contains('away')) continue; const y = c.offsetTop + c.offsetHeight / 2; if (!ys.some((t) => Math.abs(t - y) < c.offsetHeight * 0.6)) ys.push(y); } return ys.length; };
	function unfitChips(key) { const box = plates[key].querySelector('.mods'); if (!box || pz.dataset.phone) return; /* a phone fits its own line of chips */ box.querySelector('.more')?.remove(); for (const c of box.children) c.classList.remove('away'); }
	function fitChips(key) { const box = plates[key].querySelector('.mods'); if (!box || pz.dataset.phone || chipRows(box) < 3) return; const chips = [...box.children], give = chips.filter((c) => c.dataset.rank !== '1').sort((p, q) => Number(q.dataset.rank || 2) - Number(p.dataset.rank || 2) || chips.indexOf(q) - chips.indexOf(p)); if (!give.length) return;
		box.style.display = 'none'; const bare = touched(key); box.style.display = ''; // what it lies on with no chip at all is not the chips' doing
		const onWhat = () => [...touched(key)].filter(([x, v]) => v > 4 && !bare.get(x)).map(([x, v]) => `${x} ${Math.round(v)}`), /* what it comes to lie on that it does not touch with no chip at all */ crowded = () => onWhat().length > 0; if (!crowded()) return; const more = document.createElement('span'); more.className = 'mod more'; more.dataset.for = onWhat().join('; '); box.appendChild(more); let n = 0; // data-for: what the plate would have lain on
		for (const c of give) { c.classList.add('away'); n++; more.textContent = `+${n}`; more.title = `${n} more on its card`; if (!crowded()) break; }
		// the count is said in a word ("2 more") where that keeps to the line: "+2" beside "+2 Atk" reads as a stat's. Only where the word would take a row more does the short form stand.
		const rows = chipRows(box); more.textContent = `${n} more`; if (chipRows(box) > rows) more.textContent = `+${n}`; }
	// A CARD IS WHOLE INSIDE THE WINDOW: where it would pass under the bar, the window's foot or a side, it is moved to stand inside.
	const keepIn = (key) => { const c = cards[key], box = pz.getBoundingClientRect(), hud = huds[key].getBoundingClientRect(), pad = L.r * 0.5, topMin = box.top + L.r * 4.4, botMax = box.bottom - pad; c.classList.remove('brief'); if (pz.dataset.phone) return;
		if (c.getBoundingClientRect().height > botMax - topMin) c.classList.add('brief'); const r = c.getBoundingClientRect(); if (!r.height) return; // taller than the window has room for: its conditions by name and count, as on the plate, without their sentences
		let top = r.top, left = r.left; if (r.bottom > botMax) top = botMax - r.height; if (top < topMin) top = topMin; if (r.right > box.right - pad) left = box.right - pad - r.width; if (left < box.left + pad) left = box.left + pad;
		if (Math.abs(top - r.top) > 0.5 || Math.abs(left - r.left) > 0.5) { c.style.left = `${Math.round(left - hud.left)}px`; c.style.top = `${Math.round(top - hud.top)}px`; c.style.bottom = 'auto'; } };
	let chipsAgain = 0; const fitSoon = () => { if (pz.dataset.phone) return; cancelAnimationFrame(chipsAgain); chipsAgain = requestAnimationFrame(() => { for (const key of ['net', 'you']) oneLine(key); }); };
	for (const e of [el.hudNet, el.hudYou, ...pz.querySelectorAll('.slot')]) e.addEventListener('transitionend', (ev) => { if (ev.target === e && (ev.propertyName === 'left' || ev.propertyName === 'top')) fitSoon(); });
	function oneLine(key) {
		const p = plates[key], kitEl = p.querySelector('.kit'), st = p.querySelector('.stats'); if (!kitEl || !st) return;
		p.classList.remove('fit1', 'fit2', 'fitq', 'fit3', 'fit4', 'fitw', 'fitm'); delete p.dataset.rows; unfitChips(key); if (!pz.dataset.foe || huds[key].classList.contains('gone')) return;
		{ const who = p.querySelector('.who'), nm = who && who.querySelector('.nm'), cond = who && who.querySelector('.cond'); if (cond && nm && cond.offsetTop > nm.offsetTop + nm.offsetHeight * 0.6) p.classList.add('fitw');
			const ms = p.querySelector('.mods'); if (ms && ms.children.length > 3 && chipRows(ms) > 3) p.classList.add('fitm'); }
		const two = () => st.offsetTop > kitEl.offsetTop + 2;
		if (two()) p.classList.add('fit1'); if (two()) p.classList.add('fit2'); if (two()) p.classList.add('fitq'); if (two()) { p.classList.add('fit3'); if (two()) { p.classList.replace('fit3', 'fit4'); if (two()) p.classList.remove('fit4'); } } p.dataset.rows = two() ? '2' : '1'; fitChips(key);
	}
	// WHO IS FASTER, IN A SENTENCE: the note a press on the mark for "faster" brings. One wording wherever the mark
	// stands (a desk's plate where the word does not fit; a phone's plate always). The note is a calm one, marked as
	// this help (data-help), so that it is put away when a turn begins.
	const fasterWords = (key) => { const o = shown[key === 'you' ? 'net' : 'you'], fm = plates[key].querySelector('.s .first'); if (!o || !shown[key] || !fm) return ''; const who = (k, m) => (k === 'you' ? 'your ' : 'the opposing ') + called(m), cap = (t) => t[0].toUpperCase() + t.slice(1);
		return fm.classList.contains('tie') ? `${cap(who('you', shown.you))} and ${who('net', shown.net)} have the same Speed: which moves first is chance each turn.` : `${cap(who(key, shown[key]))} is confirmed faster than ${who(key === 'you' ? 'net' : 'you', o)}. A move with priority can still go first.`; };
	const sayFaster = (key) => { const t = fasterWords(key); if (!t) return false; toast(t, true); el.toast.dataset.help = key; return true; };
	// On a desk the mark stands only where the word does not fit (fit4). A click on it says the sentence, a second puts
	// it away, and the click goes no further: anywhere else on the plate opens its card, as before.
	pz.addEventListener('click', (ev) => { if (pz.dataset.phone || !ev.target.closest) return; const fm = ev.target.closest('.plate.fit4 .s .first'); if (!fm) return; const key = fm.closest('.hud.net') ? 'net' : 'you'; if (el.toast.dataset.help === key && el.toast.classList.contains('on')) clearToast(); else sayFaster(key); ev.stopPropagation(); }, true);
	function hpPaint(key, hp) {
		const m = shown[key]; if (!m) return; const p = plates[key], bar = p.querySelector('.hp');
		bar.className = 'hp ' + hpClass(hp); bar.firstElementChild.style.width = (hp * 100).toFixed(2) + '%';
		p.querySelector('.nums b').textContent = (Math.abs(hp - m.hp) < 1e-6 ? hpLeft(m) : pct(hp)) + '%'; // at rest, the figure Showdown's client would show; while the bar drains, the bar's own
		p.querySelector('.nums span').textContent = m.exact && m.max ? Math.round(hp * m.max) + ' / ' + m.max : '';
	}
	// the bar drains over the real amount; what was just lost stays pale for a moment
	async function hpTo(key, to, ms) {
		const from = hpShown[key], bar = plates[key].querySelector('.hp'); if (!bar) return;
		const pale = bar.lastElementChild;
		if (to < from) { pale.style.transition = 'none'; pale.style.left = (to * 100) + '%'; pale.style.width = ((from - to) * 100) + '%'; }
		const t0 = performance.now(), dur = D(ms);
		await new Promise((resolve) => { const step = (now) => { const k = dur <= 0 ? 1 : Math.min(1, (now - t0) / dur); hpShown[key] = from + (to - from) * k; hpPaint(key, hpShown[key]); if (k < 1 && !skipping) requestAnimationFrame(step); else { hpShown[key] = to; hpPaint(key, to); resolve(); } }; requestAnimationFrame(step); });
		pale.style.transition = `width ${Math.round(D(350))}ms ease`; pale.style.width = '0';
	}
	// A mark's card stands BY the mark: to the left of the column, level with the mark, inside the scene.
	let pipOpen = null, pipPinned = false;
	function pipCard(i) {
		const c = el.pipCard, m = i === null || !S ? null : activeOf('net').mons[i], mark = m ? el.pips.querySelector(`.pip[data-mon="${i}"]`) : null;
		if (!m || !mark) { pipOpen = null; pipPinned = false; c.style.display = ''; c.innerHTML = ''; for (const p of el.pips.querySelectorAll('.pip.shown')) p.classList.remove('shown'); return; }
		pipOpen = i; for (const p of el.pips.querySelectorAll('.pip')) p.classList.toggle('shown', p === mark);
		c.className = `card pipcard ${m.fainted ? 'out' : ''}`; c.innerHTML = cardInner(m, false); c.style.display = 'block';
		const box = pz.getBoundingClientRect(), col = el.pips.getBoundingClientRect(), mr = mark.getBoundingClientRect(), r = c.getBoundingClientRect(), tray = el.tray.getBoundingClientRect(), foot = pz.dataset.phase === 'choose' && tray.height ? tray.top + L.r * 2.4 : box.bottom - L.r * 0.8;
		c.style.left = `${Math.round(Math.max(L.r, col.left - box.left - L.r * 0.6 - r.width))}px`; c.style.top = `${Math.round(Math.max(L.r * 4.4, Math.min(mr.top - box.top - L.r * 0.4, foot - box.top - r.height)))}px`;
	}
	function pips() {
		const side = activeOf('net'); let h = '', left = 0;
		// In a place of its own (their bench: pz.dataset.foe) each mark also carries a hairline of its HP as last seen and a dot for its status.
		const own = !!pz.dataset.foe, more = (m) => (own && !m.fainted ? `<i class="ph ${hpClass(m.hp)}"><i style="width:${Math.max(4, m.hp * 100).toFixed(0)}%"></i></i>${m.status ? `<i class="ps" style="background:${STATUS_COLOR[m.status] || '#fff'}" title="${m.status}"></i>` : ''}` : '');
		const say = (m) => `${called(m)}${m.fainted ? ', fainted' : `, ${hpLeft(m)}%${m.status ? ', ' + m.status : ''}${m.active ? ', in battle' : ''}`}`;
		const open = pipOpen, had = document.activeElement && document.activeElement.closest && document.activeElement.closest('.pip[data-mon]') && el.pips.contains(document.activeElement) ? document.activeElement.dataset.mon : null;
		for (let i = 0; i < side.size; i++) { const m = side.mons[i]; if (!m) { h += `<span class="pip q" role="img" aria-label="Not seen yet" title="Not seen yet">${BALL}</span>`; left++; continue; } if (!m.fainted) left++; h += `<span class="pip ${m.fainted ? 'out' : ''} ${m.active && !m.fainted ? 'on' : ''}" data-mon="${i}" ${own ? `tabindex="0" role="button" aria-label="${esc(say(m))}"` : ''}><span class="pic"><img src="${sprite(m)}" alt="${esc(called(m))}"></span>${more(m)}</span>`; }
		el.pips.innerHTML = (own ? `<span class="lab bn">${esc(S.names[S.me === 'p1' ? 'p2' : 'p1'] || 'Their team')}</span>` : '') + h + `<span class="lab left">${left} left</span>`;
		if (own) { if (had !== null) el.pips.querySelector(`.pip[data-mon="${had}"]`)?.focus({ preventScroll: true }); if (open !== null) { const m = side.mons[open]; if (m) pipCard(open); else pipCard(null); } }
	}
	function weather() {
		const w = WEATHER[S.weather]; pz.dataset.weather = S.weather || ''; paint(true);
		el.weather.hidden = !w; wxSet(w ? S.weather : null); snd.loop(w && pz.dataset.phase !== 'over' ? S.weather : ''); if (!w) return;
		el.weather.firstElementChild.style.cssText = `background:${w[1]};box-shadow:0 0 0.6rem ${w[1]}`; el.weather.querySelector('.w').textContent = w[0];
		// how long it lasts: a number when the lines let it be known, a word when it does not end by itself, nothing when neither
		const left = S.weatherLeft, n = el.weather.querySelector('.n'), t = el.weather.querySelector('.t');
		n.textContent = left ? String(left) : ''; n.hidden = !left; t.textContent = left ? (left === 1 ? 'turn left' : 'turns left') : S.weatherStays ? 'does not end' : ''; t.hidden = !t.textContent;
		const idle = weatherIdle(S); el.weather.dataset.idle = idle ? 'yes' : 'no'; if (idle) { n.hidden = true; t.textContent = `no effect while ${idle} is in`; t.hidden = false; } else { const may = weatherMayIdle(S); if (may) { t.textContent = `${t.textContent ? t.textContent + ' \u00b7 ' : ''}may have no effect while ${may} is in`; t.hidden = false; } } // it is still there and still counted; it acts again when that Pokemon leaves
		el.weather.dataset.last = left === 1 ? 'yes' : 'no';
	}
	// ---------- the weather, moving ----------
	// One canvas over the scene, at one canvas pixel to a CSS pixel so every mark is a whole pixel. It runs only while
	// there is weather, stops while the page is hidden, and is not started at all when the system asks for less
	// motion (the sky's wash and the word remain). A change crosses over: the old weather thins as the new one comes.
	const calm = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
	const rnd = (a, b) => a + Math.random() * (b - a);
	const WX = { RainDance: 11000, Sandstorm: 5200, Hail: 13000, SunnyDay: 36000 }; // one mark to this many square pixels
	function wxOne(kind, W, H, anywhere) {
		if (kind === 'RainDance') { const len = Math.round(rnd(10, 24)); return { x: rnd(0, W * 1.25), y: anywhere ? rnd(-H * 0.1, H) : -len, v: rnd(900, 1400), len, o: rnd(0.16, 0.4) }; }
		if (kind === 'Sandstorm') return { x: anywhere ? rnd(0, W) : -16, y: rnd(-H * 0.1, H), v: rnd(650, 1150), len: Math.round(rnd(4, 14)), o: rnd(0.22, 0.6), w: rnd(0, 6.28) };
		if (kind === 'Hail') return { x: rnd(0, W * 1.12), y: anywhere ? rnd(0, H) : -4, v: rnd(480, 820), len: Math.random() < 0.35 ? 4 : 3, o: rnd(0.5, 0.9) };
		return { x: rnd(0, W), y: anywhere ? rnd(0, H) : H + 2, v: rnd(6, 18), len: Math.random() < 0.25 ? 2 : 1, o: rnd(0.15, 0.5), w: rnd(0, 6.28) }; // sun: motes rising in the light
	}
	function wxSet(kind) {
		const top = wxLayers.find((l) => l.to === 1); if ((top ? top.kind : null) === (kind && !calm ? kind : null)) return;
		for (const l of wxLayers) l.to = 0;
		if (kind && !calm && WX[kind]) { const W = wx.width, H = wx.height, p = []; for (let i = Math.round(W * H / WX[kind]); i > 0; i--) p.push(wxOne(kind, W, H, true)); wxLayers.push({ kind, a: 0, to: 1, p }); }
		if (wxLayers.length && !wxRaf && !document.hidden) { wxLast = 0; wxRaf = requestAnimationFrame(wxDraw); }
	}
	function wxDraw(now) {
		wxRaf = 0; const t0 = performance.now(), dt = wxLast ? Math.min(0.05, (now - wxLast) / 1000) : 0.016, W = wx.width, H = wx.height, fade = Math.max(0.06, D(500) / 1000); wxLast = now;
		wctx.clearRect(0, 0, W, H);
		for (const l of wxLayers) { l.a = l.to > l.a ? Math.min(1, l.a + dt / fade) : Math.max(l.to, l.a - dt / fade); const a = l.a, k = l.kind;
			if (k === 'RainDance') { wctx.fillStyle = '#aec4ff'; for (const d of l.p) { d.y += d.v * dt; d.x -= d.v * 0.2 * dt; if (d.y > H) Object.assign(d, wxOne(k, W, H)); wctx.globalAlpha = a * d.o; for (let s = 0; s < d.len; s += 4) wctx.fillRect(Math.round(d.x - s * 0.2), Math.round(d.y - s), 1, 4); } }
			else if (k === 'Sandstorm') { const veil = wctx.createLinearGradient(0, 0, 0, H * 0.72); veil.addColorStop(0, 'rgba(200,170,110,0.10)'); veil.addColorStop(0.6, 'rgba(200,170,110,0.08)'); veil.addColorStop(1, 'rgba(200,170,110,0)'); wctx.globalAlpha = a; wctx.fillStyle = veil; wctx.fillRect(0, 0, W, Math.round(H * 0.72)); wctx.fillStyle = '#e2c48c'; // a thin veil over the far side, then the grains
				for (const d of l.p) { d.x += d.v * dt; d.y += (d.v * 0.1 + Math.sin(d.w + now / 380) * 26) * dt; if (d.x > W || d.y > H) Object.assign(d, wxOne(k, W, H)); wctx.globalAlpha = a * d.o; wctx.fillRect(Math.round(d.x), Math.round(d.y), d.len, 1); } }
			else if (k === 'Hail') { wctx.fillStyle = '#e1eeff'; for (const d of l.p) { d.y += d.v * dt; d.x -= d.v * 0.12 * dt; if (d.y > H) Object.assign(d, wxOne(k, W, H)); wctx.globalAlpha = a * d.o; wctx.fillRect(Math.round(d.x), Math.round(d.y), d.len, d.len); } }
			else { wctx.fillStyle = '#ffcd8c'; // sun: three slow shafts from the upper right, and motes
				for (let i = 0; i < 3; i++) { const x0 = W * (0.62 + i * 0.13), wd = W * (0.05 + i * 0.012); wctx.globalAlpha = a * (0.04 + 0.022 * Math.sin(now / 1700 + i * 2.1)); wctx.beginPath(); wctx.moveTo(x0, 0); wctx.lineTo(x0 + wd, 0); wctx.lineTo(x0 + wd - H * 0.55, H); wctx.lineTo(x0 - H * 0.55 - wd, H); wctx.closePath(); wctx.fill(); }
				for (const d of l.p) { d.y -= d.v * dt; d.x += Math.sin(d.w + now / 900) * 5 * dt; if (d.y < -2) Object.assign(d, wxOne(k, W, H)); wctx.globalAlpha = a * d.o * (0.6 + 0.4 * Math.sin(now / 700 + d.w)); wctx.fillRect(Math.round(d.x), Math.round(d.y), d.len, d.len); } }
		}
		wctx.globalAlpha = 1; wxLayers = wxLayers.filter((l) => l.a > 0 || l.to > 0);
		wxCost.frames++; wxCost.ms += performance.now() - t0;
		if (wxLayers.length && !document.hidden) wxRaf = requestAnimationFrame(wxDraw); else wctx.clearRect(0, 0, W, H);
	}
	const wxWake = () => { if (document.hidden) { cancelAnimationFrame(wxRaf); wxRaf = 0; } else if (wxLayers.length && !wxRaf) { wxLast = 0; wxRaf = requestAnimationFrame(wxDraw); } };
	document.addEventListener('visibilitychange', wxWake);
	// ---------- Spikes: on the ground, in layers ----------
	// One caltrop for each layer, as Showdown's own client draws them (battle-animations.ts: x - 25, x + 30 and x + 50
	// from the Pokemon's middle, at its feet, the second a little nearer; a picture of 24 px beside a far Pokemon drawn
	// 192 px wide, half as large again on the near side). In that side's sprite pixels from its pad that is -12.5, 15
	// and 25 on the far side, an eighth of the Pokemon's box each; and -19, 22.5 and 37.5 on the near side, three
	// sixteenths each, where ours are drawn in a little (16 and 29) so the third stays clear of his plate, and raised
	// to the tray's edge, since his feet are behind the tray. The picture is Showdown's caltrop at a whole multiple
	// of its 40 px (fit() sets it from the side's scale). Where the page gives no effect pictures (its source answers
	// nothing for kind 'fx') the piece is our own drawing outright, in the same box, and no file is asked for; if a
	// picture that was given does not come, our own stands in too.
	const SPOTS = { net: [[-12.5, 5], [15, 7.5], [25, 5]], you: [[-19, -6.5], [16, -5.5], [29, -6.5]] }; // his side's stand wholly above his line, which is the edge of the tray's band
	// Our own caltrop: three points, each with a lit face and a shaded one (three flat tones and an outline), light from the upper left.
	const OWN_CALTROP = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40" shape-rendering="crispEdges"><path d="M17 2 14 22 19 23ZM3 37 14 22 19 23Z" fill="#ded3d9"/><path d="M36 34 22 21 19 23Z" fill="#b3a4ab"/><path d="M17 2 22 21 19 23ZM36 34 20 27 19 23ZM3 37 20 27 19 23Z" fill="#84757e"/><path d="M17 2 22 21 36 34 20 27 3 37 14 22Z" fill="none" stroke="#463c44" stroke-width="1.5" stroke-linejoin="round"/></svg>')}`;
	function spikes(key) { // the pieces on the ground match the layers the model counts; returns the pieces just added
		const bed = spikeBeds[key], want = Math.min(3, activeOf(key).conds.Spikes || 0), added = []; // one piece a layer
		while (bed.children.length > want) bed.lastElementChild.remove();
		for (let i = bed.children.length; i < want; i++) { const img = document.createElement('img'), [x, y] = SPOTS[key][i]; img.alt = ''; img.style.setProperty('--x', x); img.style.setProperty('--y', y);
			const given = spriteUrl('caltrop', false, 'fx');
			if (given) { img.onerror = () => { img.onerror = null; img.src = OWN_CALTROP; }; img.src = given; } else img.src = OWN_CALTROP;
			bed.append(img); added.push(img); }
		bed.dataset.n = String(activeOf(key).conds.Spikes || 0); return added;
	}
	// ---------- Leech Seed: sprouts at the seeded Pokemon's feet ----------
	// Ours, since Showdown's client draws nothing lasting: three small sprouts, each a 9 x 9 picture of whole pixels,
	// standing over the foot of the seeded Pokemon and swaying by one of their pixels.
	const SPROUT = (() => { const rows = ['..gg.....', '.ggd..gg.', '.gd..ggd.', '..d..dg..', '...d.d...', '....d....', '...bbb...', '..bbdbb..', '...bbb...'], col = { g: '#8fd95f', d: '#4e8f3a', b: '#8a6a45' }; let r = '';
		rows.forEach((row, y) => [...row].forEach((ch, x) => { if (col[ch]) r += `<rect x="${x}" y="${y}" width="1" height="1" fill="${col[ch]}"/>`; }));
		return `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 9 9" shape-rendering="crispEdges">${r}</svg>`)}`; })();
	function seed(key) { const bed = seeds[key], m = activeOf(key).active, on = !!m && !m.fainted && m.vols.includes('Leech Seed');
		if (on && !bed.children.length) bed.innerHTML = [0, 1, 2].map((i) => `<img alt="" src="${SPROUT}" style="--i:${i}">`).join('');
		const was = !bed.hidden; bed.hidden = !on; return on && !was; }
	// ---------- held in: a ring around the feet of a Pokemon that cannot switch ----------
	// What is KNOWN keeps the ring: a binding move or Mean Look from the lines (either side), or, for his own, the
	// request saying he is trapped. When the request says only that he may be, the ring is dotted and says so.
	const HOLD_COLOR = { 'Fire Spin': '#f08030', Whirlpool: '#6890f0', Clamp: '#6890f0', 'Sand Tomb': '#d8c08a', Wrap: '#c9c2b4', Bind: '#c9c2b4' };
	function holdOf(key) { const m = activeOf(key).active; if (!m || m.fainted) return null;
		// The request speaks of the moment it was sent: it is trusted only while the two Pokemon it spoke of are still the two that are in.
		const by = heldBy(m), fresh = key === 'you' && request && !request.wait && reqPair && reqPair[0] === m && reqPair[1] === activeOf('net').active && !reqPair[1].fainted, act = fresh && request.active && request.active[0];
		if (by) return { kind: BINDS.includes(by) ? 'bind' : 'look', color: HOLD_COLOR[by] || '#b29cf0', words: by === 'trapped' ? 'Cannot switch' : `Held: ${by}`, why: by === 'trapped' ? 'it is trapped' : `held by ${by}` };
		if (key === 'net') { const h = abilityHold(activeOf('you').active, m); return h ? { kind: h.maybe ? 'maybe' : 'look', maybe: !!h.maybe, color: h.maybe ? '#aab5c9' : '#ee7f6e', words: h.maybe ? 'May be held' : `Held: ${h.by}`, why: h.maybe ? 'it may be held' : `held by ${h.by}` } : null; }
		if (act && act.trapped) { const foe = activeOf('net').active, a = foe && (abilityOf(foe) || soleAbility(foe)), known = ['Shadow Tag', 'Arena Trap', 'Magnet Pull'].includes(a) ? a : ''; return { kind: 'look', color: '#ee7f6e', words: known ? `Held: ${known}` : 'Cannot switch', why: known ? `held by ${known}` : 'it is trapped' }; }
		if (act && act.maybeTrapped) return { kind: 'maybe', maybe: true, color: '#aab5c9', words: 'May be trapped', why: 'it may be trapped' };
		return null; }
	// A choice refused for something he could not know, once the request that follows the refusal says why: the screen's
	// own sentence for the note (the words a press on the dimmed bench gives), and a line for the history.
	function refusedWhy(choice) { const act = request && !request.wait && request.active && request.active[0], me = activeOf('you').active, [kind, n] = String(choice || '').split(' '); if (!act || !me) return null;
		if (kind === 'switch' && act.trapped) { const h = holdOf('you'), why = h && !h.maybe ? h.why : 'it is trapped'; return { note: `It cannot switch out: ${why}.`, line: `${me.name} is ${why === 'it is trapped' ? 'trapped' : why} and cannot switch.` }; }
		const mv = kind === 'move' && act.moves && act.moves[Number(n) - 1]; if (mv && mv.disabled) return { note: `${mv.move} cannot be used: it is disabled.`, line: `${me.name} cannot use ${mv.move}: it is disabled.` };
		return null; }
	function hold(key) { const ring = holds[key], h = holdOf(key), was = ring.dataset.kind || '';
		if (h && !ring.firstChild) ring.innerHTML = '<svg viewBox="0 0 200 40" preserveAspectRatio="none"><ellipse cx="100" cy="20" rx="97" ry="17" fill="none" vector-effect="non-scaling-stroke"/></svg>';
		ring.dataset.kind = h ? h.kind : ''; if (h) ring.style.setProperty('--c', h.color);
		// it closes in when the hold begins and opens out when it ends (at once when a turn is skipped or a battle is brought back)
		if (h && !was) { ring.hidden = false; anim(ring, [{ transform: 'translate(-50%, -50%) scale(1.7)', opacity: 0 }, { transform: 'translate(-50%, -50%) scale(1)', opacity: 1 }], 360, { easing: 'ease-out' }); }
		else if (!h && was) anim(ring, [{ transform: 'translate(-50%, -50%) scale(1)', opacity: 1 }, { transform: 'translate(-50%, -50%) scale(1.6)', opacity: 0 }], 300, { easing: 'ease-in' }).then(() => { if (!ring.dataset.kind) ring.hidden = true; });
		else ring.hidden = !h; }
	// ---------- the screens: a pane in front of the protected side ----------
	// As Showdown's client draws them: a pale pane for Reflect, a yellow one for Light Screen, twice as wide as high,
	// standing in front of that side's Pokemon. (No Gen 3 random-battle set has either move: see the README.)
	function screens(key) { const box = panes[key], side = activeOf(key), added = [];
		for (const name of SCREENS) { const cls = name === 'Reflect' ? 'reflect' : 'light', el0 = box.querySelector('.' + cls), up = !!side.conds[name];
			if (up && !el0) { const d = document.createElement('div'); d.className = 'pane ' + cls; box.append(d); added.push(d); } else if (!up && el0) el0.remove(); }
		return added; }
	function setSprite(key, m) {
		const img = imgs[key]; if (!m || m.fainted) { img.hidden = true; shades[key].hidden = true; pads[key].classList.add('empty'); return; }
		const src = sprite(m, key === 'you'), was = stood[key]; stood[key] = speciesInfo(m.look || m.species).sprite; if (was !== stood[key]) stand(key);
		if (img.dataset.src !== src) { // a picture the host does not give is asked for once more; then the front stands in for the back; then none
			const tries = [src, src + '?again', ...(key === 'you' ? [sprite(m, false)] : [])]; let i = 0;
			img.dataset.src = src; img.onerror = () => { if (img.dataset.src !== src) return; i++; if (i < tries.length) img.src = tries[i]; else img.style.visibility = 'hidden'; };
			img.style.visibility = ''; img.src = src;
		}
		img.hidden = false; shades[key].hidden = false; pads[key].classList.remove('empty');
	}
	// a substitute: the doll stands where the Pokemon stood, and the Pokemon waits behind it
	const hasSub = (m) => !!m && !m.fainted && m.vols.includes('Substitute');
	function doll(key, m) {
		const d = dolls[key], up = hasSub(m);
		if (up && !d.dataset.src) { d.dataset.src = spriteUrl('substitute', key === 'you'); d.onerror = () => { d.style.visibility = 'hidden'; }; d.src = d.dataset.src; }
		d.hidden = !up; slots[key].classList.toggle('subbed', up);
	}
	function sync() {
		if (!S || !S.me) return;
		for (const key of ['net', 'you']) { const m = activeOf(key).active; if (m && !m.fainted) huds[key].classList.remove('gone'); plate(key); doll(key, m); hits[key].hidden = !m || m.fainted; if (m) hits[key].setAttribute('aria-label', `${m.name}: what is known of it`); }
		pips(); weather(); history(); for (const key of ['net', 'you']) { spikes(key); seed(key); hold(key); screens(key); }
		el.turn.textContent = S.turn ? 'Turn ' + S.turn : '';
		if (teamOpen) team(true);
	}

	// ---------- a Pokemon's card: the visitor's own in full, the other side's as far as it has shown ----------
	function cardInner(m, own) {
		const types = typesOf(m), active = m.active && !m.fainted, was = !m.tf && typesChanged(m) && speciesInfo(m.look || m.species).types.join('/') === speciesInfo(m.species).types.join('/') ? speciesInfo(m.species).types.join('/') : ''; // a changed type says what it was
		const tag = m.fainted ? '<span class="lab tag">fainted</span>' : m.status ? `<span class="st ${m.status} tag">${m.status}</span>` : active ? `<span class="lab tag" style="color:var(--${own ? 'amber' : 'net'})">in battle</span>` : '';
		let h = `<span class="hd"><img src="${sprite(m)}" alt=""><span><span class="nm">${esc(called(m))} <span class="lab">L${m.level}</span></span><span class="ty">${types.map((t) => `<span class="lab">${dot(t)} ${t}</span>`).join('')}${was ? `<span class="how">was ${was}</span>` : ''}</span></span>${tag}</span>
			<span class="hpl"><span>${own && m.max ? `<b>${m.cur}</b> / ${m.max}` : ''}</span><span>${hpLeft(m)}%</span></span><span class="hp ${hpClass(m.hp)}" style="display:block"><i style="width:${m.hp * 100}%"></i></span>`;
		// Its stats lead, Speed first: for the one that is in, as they stand now (stage changes, paralysis); for his own
		// exact, for the other side worked out and said to be.
		// A copy has its target's figures: exact when the target is his own, worked out when it is the other side's.
		const w = S ? weatherNow(S) : null, st = active ? standing(m, own, w) : (() => { const [b, exact] = before(m, own); return b ? Object.defineProperty(b, 'exact', { value: exact }) : null; })(), of = m.tf ? esc(m.tf.name) : '';
		// who is faster is said here in words, always: a plate short of room leaves it to the card (oneLine(), fit4).
		// On a desk: a phone's plate always carries its own mark for it, and its card is as it was.
		const fw = active && S && !pz.dataset.phone ? (() => { const you = activeOf('you').active, net = activeOf('net').active, f = faster(you && !you.fainted ? standing(you, true, w) : null, net && !net.fainted ? standing(net, false, w) : null); return f === (own ? 'you' : 'net') ? '<span class="first">faster</span>' : f === 'tie' ? '<span class="first tie">same speed</span>' : ''; })() : '';
		if (st) h += `<span class="sg">${statSpans(st, active).replace('</b></span>', `</b>${fw}${st.exact ? '' : '<span class="calc">worked out</span>'}</span>`)}</span>${st.exact ? (of ? `<span class="why">Copied from ${of}.</span>` : '') : `<span class="why">From ${of ? of + '\u2019s' : 'its'} species and level.</span>`}`;
		const kv = [`<span class="lab">Item</span><span class="it">${itemHtml(m, own)}</span>`], tx = active ? nextToxic(m) : null;
		if (tx) kv.unshift(`<span class="lab">Poison</span><span class="next">${toxWords(tx)}</span>`);
		const zz = turnsAsleep(m); if (zz !== null) kv.unshift(`<span class="lab">Turns asleep</span><span class="next slp"><b>${zz}</b>${sleepLasts(m) ? ` <span class="how">of ${sleepLasts(m).join(' to ')}</span>` : ''}</span>`); // on the bench too: in Gen 3 the count is kept through a switch
		if (m.tf) kv.unshift(`<span class="lab">Transformed</span><span class="tf">into ${of}</span>`);
		// every condition on it, in full words: the plate's chips are these, shorter
		if (active && S) { const cs = conditionsOf(S, m), hb = heldBy(m), bt = bindTurn(S, m), side = S.sides[m.side], ho = hb ? null : holdOf(own ? 'you' : 'net'), rl = restLeft(m), wl = wishLeft(S, side), rows = cs.filter((c) => c.says).map((c) => `<span class="cl"><span class="lab cn">${esc(c.name)}${c.left ? ` <b>${leftText(c.left)}</b>` : ''}${c.turn ? `<i> \u00b7 turn ${c.turn}</i>` : ''}</span> <span class="cs">${esc(c.says)}</span></span>`);
			if (hb) rows.push(`<span class="cl"><span class="lab cn">${esc(hb === 'trapped' ? 'Cannot switch' : 'Held: ' + hb)}${bt ? `<i> \u00b7 turn ${bt}</i>` : ''}</span> <span class="cs">${bt ? `Cannot switch and loses HP each turn. Lasts ${LASTS.bind.join(' to ')} turns.` : 'Cannot switch while its holder stays in.'}</span></span>`);
			if (wl) rows.push(`<span class="cl"><span class="lab cn">Wish <b>${wl}</b></span> <span class="cs">${wl <= 1 ? 'Heals whoever stands here at the end of this turn.' : 'Heals whoever stands here at the end of next turn.'}</span></span>`);
			if (ho) rows.push(`<span class="cl"><span class="lab cn">${esc(ho.words)}</span> <span class="cs">${ho.maybe ? 'May be unable to switch.' : 'Cannot switch while its holder stays in.'}</span></span>`);
			if (rl !== null) rows.unshift(`<span class="cl"><span class="lab cn">Rest${rl ? ` <b>${rl}</b>` : ''}</span> <span class="cs">${rl === 2 ? 'Asleep this turn and the next.' : rl === 1 ? 'Asleep this turn; awake the next.' : 'Wakes this turn.'}</span></span>`);
			for (const [c, k] of Object.entries(side.conds)) if (sideSays(c)) rows.push(`<span class="cl"><span class="lab cn">${esc(c)}${k > 1 ? ' \u00d7' + k : ''}${side.left[c] ? ` <b>${side.left[c]}</b>` : ''}</span> <span class="cs">${esc(sideSays(c))}</span></span>`);
			kv.unshift(...rows); }
		if (active && ORDER.some((k) => m.boosts[k])) kv.unshift(`<span class="lab">Changes</span><span class="bl">${ORDER.filter((k) => m.boosts[k]).map((k) => `<span class="${m.boosts[k] > 0 ? 'up' : 'down'}">${signed(m.boosts[k])} ${STAT[k]}</span>`).join(' ')}</span>`); // every stat change, one by one: the plate groups them
		if (abilityOf(m)) kv.push(`<span class="lab">Ability</span><span>${esc(abilityOf(m))}</span>`); else if (!own || m.tf) kv.push(`<span class="lab">Ability</span><span class="it">${soleAbility(m) ? `${esc(soleAbility(m))} <span class="calc">worked out</span>` : '<span class="how">not seen yet</span>'}</span>`);
		h += `<span class="kv">${kv.join('')}</span>`;
		// A copy's moves are its target's four, with 5 PP each: his own from his request, the other side's from what his own Pokemon knows.
		if (m.tf) h += m.tf.moves ? m.tf.moves.map((id) => { const v = moveInfo(id); return `<span class="mv">${dot(v.type)}<span>${mvName(v)}</span><span class="lab">${m.tf.pp[id] ?? 5}/5</span></span>`; }).join('') : `<span class="none" style="display:block">Its moves are ${of}\u2019s.</span>`;
		else if (own && m.moves) h += m.moves.map((id) => { const v = moveInfo(id); return `<span class="mv">${dot(v.type)}<span>${mvName(v)}</span><span class="lab">${m.pp[id] ?? v.pp}/${v.pp}</span></span>`; }).join('');
		else { const seen = Object.keys(m.seen); h += seen.length ? seen.map((id) => { const v = moveInfo(id === 'hiddenpower' && m.hpType ? id + m.hpType : id); return `<span class="mv">${dot(v.type)}<span>${mvName(v)}</span><span class="lab">${v.pp ? `${Math.max(0, v.pp - m.seen[id])}/${v.pp}` : 'seen'}</span></span>`; }).join('') : '<span class="none" style="display:block">No moves seen yet.</span>'; }
		return h;
	}
	// a move's first line: its category; its power if it does damage; its accuracy if it is aimed at the other side
	const tipHead = (v) => `<b>${{ P: 'Physical', S: 'Special', Z: 'Status' }[v.cat] || 'Status'}</b>${v.cat === 'Z' ? '' : ` \u00b7 power <b>${v.power || 'varies'}</b>`}${v.target === 's' || v.target === 'f' ? '' : ` \u00b7 accuracy <b>${v.acc ? v.acc + '%' : 'sure'}</b>`}`;
	const mvName = (v) => (v.id.startsWith('hiddenpower') && v.name.startsWith('Hidden Power ') ? `Hidden Power <span class="hpt">${esc(v.name.slice(13))}</span>` : esc(v.name)); // [phone] a card's move line: Hidden Power's type in an element of its own (the same words, inline), so that a narrow card can stand it under the name instead of breaking the name
	const card = (m, own, cls = '', more = '') => `<span class="card ${m.fainted ? 'out' : ''} ${cls}">${cardInner(m, own)}${more}</span>`;

	// ---------- the tray ----------
	const mine = () => S.sides[S.me];
	const monOfSlot = (p) => mine().mons.find((m) => m.name === p.ident.slice(p.ident.indexOf(': ') + 2));
	function present(req) {
		if (!el.seat.hidden) el.seat.classList.add('was'); /* the line that stands now speaks of the turn before */
		request = req; if (!el.toast.classList.contains('calm') || el.toast.dataset.help /* [phone] the mark's note is never left open across a turn */) clearToast(); setTapHurry(false);
		reqPair = S && S.me ? [activeOf('you').active, activeOf('net').active] : null;
		if (!req || req.wait) { pz.dataset.phase = 'sent'; caption('Waiting for PokeZero\u2026'); return; }
		const act = req.active && req.active[0], force = !!(req.forceSwitch && req.forceSwitch[0]), trapped = !force && act && act.trapped;
		let h = '';
		if (force || !act) h += `<div class="say">Who comes in?</div>`;
		else h += `<div class="moves">${act.moves.map((mv, i) => { const v = moveInfo(mv.move || mv.id), off = mv.disabled || mv.pp === 0;
			return `<button type="button" class="move" data-move="${i + 1}" style="--t:${TYPE[v.type] || '#888'}" ${off ? 'disabled' : ''} aria-label="${esc(v.name)}"><span class="n">${esc(v.id.startsWith('hiddenpower') ? 'Hidden Power' : v.name)}</span><span class="d"><span class="lab">${dot(v.type)} ${v.type}</span><span class="lab">${mv.maxpp ? mv.pp + '/' + (mine().active && mine().active.tf ? 5 : mv.maxpp) : ''}</span></span><span class="k">${i + 1}</span>
				<span class="tip">${tipHead(v)}${mv.disabled ? ' \u00b7 <b>disabled</b>' : ''}<br>${esc(v.desc)}</span></button>`; }).join('')}</div>`;
		if (!force && act) { const bench = req.side.pokemon.filter((p) => !p.active).map((p) => monOfSlot(p)), stuck = !!trapped || !bench.some((m) => m && !m.fainted); // [phone] sideways in a narrow window the bench leaves the row (phone.css, data-tight) and this stands at the row's end: it opens his team, whose cards carry Switch in. Hidden everywhere else. Its ticks are the bench's HP bars in small.
			h += `<button type="button" class="tosw ${stuck ? 'cannot' : ''}" data-toswitch="${trapped ? 'held' : stuck ? 'last' : 'open'}" aria-disabled="${stuck}" aria-haspopup="dialog" hidden><span class="n">Switch</span><span class="ticks" aria-hidden="true">${bench.map((m) => `<i class="${!m || m.fainted ? 'out' : hpClass(m.hp)}"></i>`).join('')}</span></button>`; }
		const why = !force && act ? holdOf('you') : null; // why the bench is dimmed, or may be: the same words as the mark on his Pokemon
		h += `<div class="sep"></div><div class="bench ${why ? (why.maybe ? 'maybe' : 'heldin') : ''}">${why ? `<span class="why lab">${esc(why.maybe ? 'May be trapped' : 'Cannot switch: ' + why.why)}</span>` : ''}${req.side.pokemon.map((p, i) => ({ p, i })).filter((x) => !x.p.active).map(({ p, i }) => { const m = monOfSlot(p), out = !m || m.fainted;
			return `<button type="button" class="sw ${out ? 'out' : ''} ${out || trapped ? 'cannot' : ''}" data-switch="${i + 1}" aria-disabled="${out || trapped ? 'true' : 'false'}" aria-label="${esc(called(m))}${out ? ', fainted' : trapped ? ', cannot switch: trapped' : ''}"><span class="spr"><img src="${sprite(m)}" alt="" data-n="${esc(m.name)}"></span><span class="t"><span class="n ${called(m).length > 11 ? 'long' : ''}">${esc(called(m))}</span><span class="hp ${hpClass(m.hp)}" style="display:block"><i style="width:${m.hp * 100}%"></i></span></span>${card(m, true, '', out ? '' : `<span class="go ${trapped ? 'no' : ''}">${trapped ? 'Trapped: it cannot switch' : 'Switch in'}</span>`)}</button>`; }).join('')}</div>`;
		el.tray.innerHTML = h; pz.dataset.phase = 'choose'; pz.dataset.force = force ? 'yes' : 'no';
		versusMarks(force ? null : act); fitMoves();
		if (force) caption('');
		if (pz.dataset.phone && !force && S && !S.over && S.tieSay && S.tieTurn === S.turn) { if (el.cap.textContent === S.tieSay) caption(''); if (phoneWarned !== S.turn) { phoneWarned = S.turn; toast(S.tieSay, true); el.toast.dataset.limit = '1'; } } /* [phone] the simulator's warning of the turn limit is said by the screen's calm note at the choice of the turn it speaks of: whole, once, for a note's six seconds or until he chooses (the model holds it, so it is said after Skip and in a battle brought back too); History keeps it. Nothing else is said so: the sentence a forfeit leaves is the end frame's to say. A phone has no place for a sentence at a choice (upright it is the strip's chips', sideways it lies on his plate's words) */
		sync();
	}
	// How each of his moves does against the Pokemon in front of it NOW (model.versus: its types as they stand, its
	// ability only if the screen already shows it), said on the move's card as Showdown's client says it: the times,
	// its words, and against whom. Nothing where the chart says 1. Put into the tray once it is drawn. On a phone,
	// where no pointer can be held over a move, the times also stand on the move's button (one answer, said twice).
	function versusWords(e, foe) {
		const x = e.x, words = x === 0 ? 'No effect' : x < 0.5 ? 'Mostly ineffective' : x < 1 ? 'Not very effective' : x > 2 ? 'Extremely effective' : x > 1 ? 'Super effective' : '', cls = x === 0 ? 'none' : x < 1 ? 'low' : x > 1 ? 'high' : 'even', times = pz.dataset.eighth === 'plain' ? timesText(x).replace('\u215b', '1/8') : timesText(x); // [phone] on a phone (phone.js sets data-eighth) the eighth is written 1/8, on the button and in the card: the page has no font of its own and a phone's may lack ⅛
		const who = esc(called(foe)), if1 = e.unless.length ? `no effect if it has ${esc(e.unless.join(' or '))}` : '';
		const html = words ? `<b>${times}</b>${words} vs. ${who}${e.by ? ` <i>${esc(e.by)}</i>` : ''}${e.has ? ' <i>it has a status</i>' : ''}${if1 ? ` <i>${if1}</i>` : ''}` : `<i>vs. ${who}: ${if1}</i>`;
		return { cls, times, html, said: (words ? `${words} against ${called(foe)}` : '') + (if1 ? `${words ? ', ' : ''}${if1}` : '') };
	}
	// A MOVE'S BUTTON KEEPS ITS HEIGHT, its type and PP on one line and its name whole, in any font. Where the type and
	// the PP would meet, the PP's maximum gives on all four (the card says it); where a name would be cut, the tray's
	// names step down in size together, twice at most; in a window too narrow even for that (under 1280 wide) the longest
	// take a second line, whole, and the tray is that much taller (fitn3). A phone arranges its own tray.
	function fitMoves() {
		const box = el.tray.querySelector('.moves'); if (!box || pz.dataset.phone) return; box.classList.remove('fitpp', 'fitn1', 'fitn2', 'fitn3'); const ms = [...box.querySelectorAll('.move')]; if (!ms.length) return;
		for (const m of ms) { const pp = m.querySelector('.d > .lab:last-child'), t = pp && !pp.querySelector('.max') && /^(\d+)\/(\d+)$/.exec(pp.textContent.trim()); if (!t) continue; pp.innerHTML = `${t[1]}<span class="max">/${t[2]}</span>`; const br = m.querySelector('.tip > br'); if (br && !m.querySelector('.tip .ppf')) br.insertAdjacentHTML('beforebegin', `<span class="ppf"> \u00b7 PP <b>${t[1]}</b> of ${t[2]}</span>`); } // its card says the PP in full, always
		if (ms.some((m) => { const d = m.querySelector('.d'), a = d && d.firstElementChild, b = d && d.lastElementChild; return !!a && a !== b && b.getBoundingClientRect().left - a.getBoundingClientRect().right < L.r * 0.5; })) box.classList.add('fitpp');
		const cut = () => ms.some((m) => { const n = m.querySelector('.n'); return n.scrollWidth > n.clientWidth; });
		if (cut()) { box.classList.add('fitn1'); if (cut()) { box.classList.replace('fitn1', 'fitn2'); if (cut()) box.classList.replace('fitn2', 'fitn3'); } }
	}
	function versusMarks(act) {
		const foe = S && activeOf('net').active; if (!act || !foe || foe.fainted) return;
		el.tray.querySelectorAll('.move').forEach((b, i) => { const mv = act.moves[i]; if (!mv) return; const e = versus(moveInfo(mv.move || mv.id), foe, weatherNow(S)); if (!e) return;
			const w = versusWords(e, foe), tip = b.querySelector('.tip'); b.dataset.x = String(e.x);
			if (tip) tip.insertAdjacentHTML('beforeend', `<span class="eff ${w.cls}">${w.html}</span>`);
			b.setAttribute('aria-label', `${b.getAttribute('aria-label')}: ${w.said}`);
			if (w.times) b.insertAdjacentHTML('beforeend', `<span class="xm ${w.cls}" aria-hidden="true">${w.times}</span>`); }); // the same times as a small tab on the move's own button: there in the markup always, SHOWN only where the screen is a phone's (stage.css), which has no pointer to hold over a move
	}
	function canSwitch(slot) { const b = el.tray.querySelector(`[data-switch="${slot}"]`); return !!b && b.getAttribute('aria-disabled') !== 'true' && pz.dataset.phase === 'choose'; }
	function chosen(kind, n) { const b = el.tray.querySelector(`[data-${kind}="${n}"]`); if (b) b.classList.add('chosen'); pz.dataset.phase = 'sent'; team(false); }
	// By touch there is no hover. A bench chip's first tap opens its card, and the card holds the switch; a move's
	// card comes up when the move is held, and the press that showed it chooses nothing.
	const openBench = (b) => { for (const o of el.tray.querySelectorAll('.sw.open')) if (o !== b) o.classList.remove('open'); if (b) b.classList.toggle('open'); };
	let holdTimer = 0, swallow = false; // swallow: the press that showed a move's card must not also choose the move
	const unpeek = () => { clearTimeout(holdTimer); swallow = false; for (const b of el.tray.querySelectorAll('.move.peek')) b.classList.remove('peek'); };
	// A disabled button hears no pointer (the stylesheet lets the press through to the tray), so the tray finds it by place.
	const moveAt = (ev) => ev.target.closest('.move') || (ev.target.closest('.sw, .card') ? null : [...el.tray.querySelectorAll('.move:disabled')].find((b) => { const r = b.getBoundingClientRect(); return ev.clientX >= r.left && ev.clientX <= r.right && ev.clientY >= r.top && ev.clientY <= r.bottom; })); // [phone] not under a bench Pokemon's card: on a phone that card lies over the moves, and a press on its Switch in over a disabled move was taken for that move (its card came up and the press was swallowed)
	el.tray.addEventListener('pointerdown', (ev) => { if (ev.pointerType === 'mouse') return; const b = moveAt(ev); if (!b) return; if (b.disabled) b.classList.add('peek'); else holdTimer = setTimeout(() => { b.classList.add('peek'); }, 500); }); // [phone] 500 ms, not 380: a slow, careful press of a finger (300 to 400 ms) is still a press; Android's own long press begins at 400 to 500 // a disabled move chooses nothing, so a tap is enough
	el.tray.addEventListener('pointermove', (ev) => { if (ev.pointerType !== 'mouse') return; const b = moveAt(ev); for (const o of el.tray.querySelectorAll('.move:disabled')) o.classList.toggle('peek', o === b); });
	el.tray.addEventListener('pointerleave', (ev) => { if (ev.pointerType === 'mouse') unpeek(); else clearTimeout(holdTimer); });
	for (const type of ['pointerup', 'pointercancel']) el.tray.addEventListener(type, (ev) => { clearTimeout(holdTimer); if (ev.pointerType !== 'mouse' && el.tray.querySelector('.move.peek')) swallow = true; });
	el.tray.addEventListener('contextmenu', (ev) => { if (touching()) ev.preventDefault(); });
	el.tray.addEventListener('click', (ev) => {
		if (swallow) { swallow = false; return; }
		if (pz.dataset.phase !== 'choose') return; const b = ev.target.closest('button'); if (!b) return;
		if (b.dataset.toswitch) { if (b.dataset.toswitch === 'open') team(true); else { const h = holdOf('you'); toast(b.dataset.toswitch === 'last' ? 'No one else can battle.' : `It cannot switch out: ${h && !h.maybe ? h.why : 'it is trapped'}.`); } return; } // [phone] the row's Switch button: his team's sheet, or why not
		if (b.dataset.move && !b.disabled) on.move(Number(b.dataset.move));
		else if (b.dataset.switch) {
			if (touching() && !ev.target.closest('.go')) { if (!ev.target.closest('.card')) openBench(b); return; } // [phone] a tap on the open card that misses Switch in leaves the card up (it used to shut it); the chip itself, or a tap elsewhere, shuts it
			if (canSwitch(b.dataset.switch)) on.switch(Number(b.dataset.switch)); else if (!b.classList.contains('out')) { const h = holdOf('you'); toast(`It cannot switch out: ${h && !h.maybe ? h.why : 'it is trapped'}.`); }
		}
	});
	let toastTimer = 0; let phoneWarned = -1; /* [phone] the turn whose warning of the turn limit a phone's note has said */
	function toast(text, calm) { delete el.toast.dataset.help; delete el.toast.dataset.limit; /* [phone] */ el.toast.textContent = text; el.toast.classList.toggle('calm', !!calm); el.toast.classList.add('on'); clearTimeout(toastTimer); toastTimer = setTimeout(clearToast, calm ? 6000 : 4000); placeToast(); }
	function clearToast() { el.toast.classList.remove('on'); delete el.toast.dataset.help; delete el.toast.dataset.limit; /* [phone] */ }
	// A note or a refusal stands where it covers NO WORDS and no control, whatever is on the screen: the battle, the
	// first screen or the end frame, the panel open or shut. It tries a few places in order (a quiet note under the
	// bar first, a refusal above the tray first) and takes the first that is clear; it is placed again when what is on
	// the screen changes. A phone places its own (its stylesheet).
	function placeToast() {
		const t = el.toast, s = t.style; if (pz.dataset.phone && !L.note) { s.left = s.top = s.bottom = s.transform = ''; return; } /* [phone] a phone places the note itself (L.note), by this function's own test */ if (!t.classList.contains('on')) return;
		const box = pz.getBoundingClientRect(), r = L.r, w = t.offsetWidth, h = t.offsetHeight, free = L.free, pad = r * 0.35, shown = (e) => (e.checkVisibility ? e.checkVisibility({ opacityProperty: true, visibilityProperty: true }) : getComputedStyle(e).visibility !== 'hidden');
		// what shows now OR is on its way in: the end frame fades in after a short wait, and its words count from its first frame (else the note would stand over them as they came up); a thing fading out counts until it is gone
		const fin = new Map(), opc = new Map(); if (pz.getAnimations) for (const an of pz.getAnimations({ subtree: true })) { const tg = an.effect && an.effect.target, kf = tg && an.effect.getKeyframes ? an.effect.getKeyframes() : [], last = kf[kf.length - 1]; if (tg && last && last.opacity !== undefined && an.playState !== 'finished') fin.set(tg, parseFloat(last.opacity)); }
		const opOf = (a) => { let o = opc.get(a); if (o === undefined) { o = parseFloat(getComputedStyle(a).opacity); opc.set(a, o); } return o; };
		const comingIn = (e) => { if (!fin.size || (e.checkVisibility && !e.checkVisibility({ visibilityProperty: true }))) return false; let moving = false; for (let a = e; a && a !== pz.parentElement; a = a.parentElement) { if (fin.has(a)) { if (fin.get(a) === 0) return false; moving = true; } else if (opOf(a) === 0) return false; } return moving; };
		const taken = []; for (const e of pz.querySelectorAll('*')) { if (e === t) continue; if (e.tagName !== 'BUTTON' && e.tagName !== 'INPUT' && ![...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) continue; const q = e.getBoundingClientRect(); if (q.width < 1 || q.height < 1 || q.right < box.left || q.left > box.right || !(shown(e) || comingIn(e))) continue; taken.push(q); }
		const clear = (x, y, ww = w, hh = h /* [phone] a phone may ask of a narrower note */) => x >= pad && y >= pad && x + ww <= box.width - pad && y + hh <= box.height - pad && !taken.some((q) => !(q.right <= box.left + x - pad || q.left >= box.left + x + ww + pad || q.bottom <= box.top + y - pad || q.top >= box.top + y + hh + pad));
		const bar = pz.querySelector('.top').getBoundingClientRect(), inBar = taken.filter((q) => q.top < bar.bottom && q.bottom > bar.top).sort((a, b) => a.left - b.left); let gap = null; for (let i = 0; i + 1 < inBar.length; i++) { const g = inBar[i + 1].left - inBar[i].right; if (g >= w + r * 1.5 && (!gap || g > gap[1])) gap = [inBar[i].right - box.left + (g - w) / 2, g]; }
		const mid = (free - w) / 2, under = bar.bottom - box.top + r * 0.5, above = box.height - r * 8.2 - h, calm = t.classList.contains('calm');
		const spots = [[mid, under], ...(gap ? [[gap[0], bar.top - box.top + (bar.height - h) / 2]] : []), [r * 1.75, under], [free - w - r * 1.75, under], [mid, above], [r * 1.75, above], [mid, box.height - h - r * 0.6], [r * 1.75, box.height - h - r * 0.6]];
		if (!calm) spots.unshift([mid, above]); // a refusal stands above the tray, by the choice it answers, when that is clear
		const [x, y] = L.note ? L.note(w, h, calm, clear, box, t) : spots.find(([a, b]) => clear(a, b)) || spots[0]; // [phone] L.note
		s.transform = 'none'; s.bottom = 'auto'; s.left = `${Math.round(x)}px`; s.top = `${Math.round(y)}px`;
	}
	function replaceToast() { if (!el.toast.classList.contains('on')) return; cancelAnimationFrame(replaceToast.raf); replaceToast.raf = requestAnimationFrame(placeToast); clearTimeout(replaceToast.t); replaceToast.t = setTimeout(placeToast, 340); } // now, and once more when a panel has finished sliding
	new MutationObserver(replaceToast).observe(pz, { attributes: true, attributeFilter: ['data-phase', 'data-sheet', 'data-sheetkind', 'data-modal'] });
	// THE TURN LIMIT AT A CHOICE. The simulator's warning is the last line of the turn before the one it speaks of: it is
	// said as the battle's sentence when it arrives, and the new turn takes that sentence away. So at the choice of the
	// turn it speaks of it stands as a quiet note, placed as every note is (over no words and no control, so never on
	// his plate), until his next press: it is not timed, and it is said again where another note has come and gone.
	// It is said from what the model holds, so a battle brought back at such a choice says it too. A phone says its own.
	let warned = false; const warnDue = () => !pz.dataset.phone && pz.dataset.phase === 'choose' && pz.dataset.force !== 'yes' && !!S && !!S.tieSay && S.tieTurn === S.turn;
	const warnSay = () => { toast(S.tieSay, true); clearTimeout(toastTimer); warned = true; };
	new MutationObserver(() => { if (warnDue()) warnSay(); else if (warned && pz.dataset.phase !== 'choose') { warned = false; clearToast(); } }).observe(pz, { attributes: true, attributeFilter: ['data-phase'] });
	new MutationObserver(() => { if (warned && !el.toast.classList.contains('on') && warnDue()) warnSay(); }).observe(el.toast, { attributes: true, attributeFilter: ['class'] });
	// A NOTE THAT STAYS (`noteStay`: a thing he must not miss, said once of a battle at its start). It is the quiet note,
	// not timed: it stands from when it is said until his next choice has been taken, and is said again where another
	// note has come and gone meanwhile. The end of the battle and the first screen put it away.
	let kept = '', keptSeen = false; const keptSay = () => { toast(kept, true); clearTimeout(toastTimer); };
	new MutationObserver(() => { if (!kept) return; const p = pz.dataset.phase; if (p === 'choose') keptSeen = true; else if (keptSeen || p === 'over' || p === 'first' || p === 'load') { kept = ''; keptSeen = false; clearToast(); return; } if (!el.toast.classList.contains('on')) keptSay(); }).observe(pz, { attributes: true, attributeFilter: ['data-phase'] });
	new MutationObserver(() => { if (kept && !el.toast.classList.contains('on') && !warnDue()) keptSay(); }).observe(el.toast, { attributes: true, attributeFilter: ['class'] });
	for (const part of [el.over, el.first]) new MutationObserver(replaceToast).observe(part, { childList: true, subtree: true }); // the end frame comes up, a turn of the breakdown is opened, the six are dealt

	// ---------- the history ----------
	function rowHtml(r) {
		const text = r.bold ? esc(r.text).replace(esc(r.bold), `<b>${esc(r.bold)}</b>`) : esc(r.text || '');
		const tags = r.tags && r.tags.length ? `<span class="tags">${r.tags.join(' \u00b7 ')}</span>` : '';
		// whose HP it is, in that side's colour: amber for the visitor's, teal for the other's
		const num = r.num ? `<span class="num ${r.num.side}"><span class="whose">${esc(r.num.name)}</span><i class="${r.num.up ? 'up' : ''}${r.num.crit ? ' crit' : ''}">${r.num.crit ? CRIT : ''}${r.num.delta}</i><em>${r.num.now}</em></span>` : '';
		return `<div class="row ${r.side} ${r.sub ? 'sub' : ''} ${r.hit ? 'hit' : ''}"><span>${text}${tags}</span>${num}</div>`;
	}
	// While History is not open its list is out of the rendering (.away): a shut list of a long battle's rows would be
	// gone over by the browser at every drawn event, and a battle slowed as it grew. It is put away after the sheet's
	// slide and put back before the sheet opens, so nothing of it is seen; the rows are all there when it is opened.
	const histOpen = () => pz.dataset.sheet === 'open' && (pz.dataset.sheetkind || 'hist') === 'hist';
	let awayTimer = 0; if (!histOpen()) el.hist.classList.add('away');
	// It goes when the sheet's own slide ENDS (a browser that is busy begins the slide late: a time counted from his
	// press could take the list away with the sheet still in sight); the long timer is for where no slide runs.
	const putAway = () => { clearTimeout(awayTimer); if (!histOpen()) el.hist.classList.add('away'); };
	function listAway(away) { clearTimeout(awayTimer); if (!away) el.hist.classList.remove('away'); else awayTimer = setTimeout(putAway, 700); }
	el.histSheet.addEventListener('transitionend', (ev) => { if (ev.target === el.histSheet && ev.propertyName === 'transform') putAway(); });
	// The list's box changes with the phase (at a choice the sheet ends above the tray): where it stood at its foot it stays at its foot.
	new ResizeObserver(() => { if (stick && histOpen()) el.hist.scrollTop = el.hist.scrollHeight; }).observe(el.hist);
	function history() {
		const rows = S.history; if (!rows.length && histTurn < 0) return;
		const turn = S.turn;
		if (turn !== histTurn || !histTurnEl) { // close the last turn's block, open this one's
			if (histTurnEl) histBlock(histTurnEl, histTurn);
			histTurn = turn; histTurnEl = document.createElement('div'); el.hist.append(histTurnEl);
		}
		histBlock(histTurnEl, turn);
		if (stick && histOpen()) el.hist.scrollTop = el.hist.scrollHeight;
	}
	function histBlock(block, turn) {
		const rows = rowsOf(S.history, turn);
		block.innerHTML = `<div class="turn lab ${rows.some((r) => r.hit) ? '' : 'empty'}">${turn ? 'Turn ' + turn : 'Start'}</div>` + rows.map(rowHtml).join('');
	}
	// He has left the foot when HE scrolls up (the list's place falls). A list that is merely far from its foot has not been
	// left: its box shrinks at a choice, and that moves nothing.
	let histTop = 0; el.hist.addEventListener('scroll', () => { const top = el.hist.scrollTop; if (el.hist.scrollHeight - top - el.hist.clientHeight < 24) stick = true; else if (top < histTop - 1) stick = false; histTop = top; });
	// One sheet's place on the right, two things that can be in it: the history ('hist') and the leaderboard ('board').
	// Asked for the one that is open, it shuts; asked for the other, it changes over.
	function sheet(open, kind = 'hist') {
		const was = pz.dataset.sheet === 'open', same = (pz.dataset.sheetkind || 'hist') === kind;
		const now = open === undefined ? !(was && same) : open && true;
		pz.dataset.sheet = now ? 'open' : 'shut'; if (now) pz.dataset.sheetkind = kind;
		const k = pz.dataset.sheetkind || 'hist'; listAway(!(now && k === 'hist'));
		for (const b of [el.histBtn, el.histEnd]) b.setAttribute('aria-expanded', String(now && k === 'hist')); el.boardBtn.setAttribute('aria-expanded', String(now && k === 'board')); el.board.setAttribute('aria-expanded', String(now && k === 'board'));
		layout(); if (now && k === 'hist') { stick = true; el.hist.scrollTop = el.hist.scrollHeight; }
		if ((was !== now || !same) && !pz.dataset.phone) on.panel?.(now ? k : ''); // remembered: it comes back on the tab he left it on // [phone] not on a phone, where a sheet covers the battle
		return now;
	}
	const tabTo = (kind) => { if (kind === 'board') { sheet(true, 'board'); on.board({}); } else sheet(true, 'hist'); };
	el.histSheet.addEventListener('click', (ev) => { const b = ev.target.closest('button'); if (!b) return; if (b.dataset.tab) tabTo(b.dataset.tab); else if (b.dataset.el === 'histClose') sheet(false); });
	function filter(which) { histFilter = which; el.hist.classList.toggle('hits', which === 'hits'); for (const [b, yes] of [[el.all, which === 'all'], [el.hits, which === 'hits']]) { b.classList.toggle('on', yes); b.setAttribute('aria-pressed', String(yes)); } el.hist.scrollTop = el.hist.scrollHeight; }
	el.histBtn.addEventListener('click', () => sheet()); el.histEnd.addEventListener('click', () => sheet());

	// ---------- the leaderboard, at any time ----------
	// A sheet in the history's place. The page's engine answers for it beside the battle; nothing in the battle waits.
	let boardOn = false, giveUp = 'Forfeit';
	function board(answer, more) { const top = more && more.keep ? (el.boardSheet.querySelector('.bd') || {}).scrollTop || 0 : 0; el.boardSheet.innerHTML = answer === 'wait' ? `${tabsHtml('board')}<div class="bd"><p class="none">\u2026</p></div>` : typeof answer === 'string' ? `${tabsHtml('board')}<div class="bd"><p class="none">${esc(answer)}</p></div>` : boardHtml(answer, more); if (top) { const bd = el.boardSheet.querySelector('.bd'); if (bd) bd.scrollTop = top; } }
	el.boardSheet.addEventListener('click', (ev) => { const b = ev.target.closest('button'); if (!b) return; if ('boardClose' in b.dataset) sheet(false, 'board'); else if (b.dataset.tab) tabTo(b.dataset.tab); else if (b.dataset.rows) on.board({ rows: b.dataset.rows }); else if (b.dataset.line) on.board({ line: b.dataset.line }); else if ('name' in b.dataset) on.board({ name: b.dataset.name }); }); // a name in the list: that player's games; the arrow: back to all
	el.boardSheet.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' && ev.target.matches('[data-find]')) { on.board({ name: ev.target.value.trim() }); ev.preventDefault(); } }); // a name typed to look one up
	el.boardBtn.addEventListener('click', () => on.board());

	// ---------- the first screen ----------
	// Before a battle: the place it will stand in, with his six in a row on the ground. Each opens its card (its
	// moves, item and stats) to a pointer, to focus, or to a press. One button starts the battle.
	let firstMons = null, firstMore = {}, firstPose = null; // [phone] firstPose: pictures stood in the six places by name, for the phone's proof (poseFirst)
	function first(mons, more = {}) {
		firstMons = mons; firstMore = more; pz.dataset.phase = 'first'; paint(false);
		el.me.hidden = true; el.name.hidden = false; if (document.activeElement !== el.name) el.name.value = more.name || ''; el.namewhy.textContent = more.why || ''; el.forfeit.hidden = true; el.fast.hidden = true; el.pick.hidden = true; el.again.hidden = true; el.grow.hidden = false; el.histEnd.hidden = true; el.board.hidden = !boardOn;
		el.first.innerHTML = `${mons.length ? '<span class="lab fh">Your team</span>' : ''}${mons.map((m, i) => `<button type="button" class="fm ${i < 2 ? 'l' : i > 3 ? 'r' : ''}" data-i="${i}" aria-label="${esc(called(m))}, level ${m.level}"><i class="sh"></i><img src="${sprite(m)}" alt="" draggable="false">${i ? '' : '<span class="lab lead">Leads</span>'}<span class="nm">${esc(called(m))}</span><span class="lab">L${m.level}${m.item ? ` · ${esc(m.item)}` : ''}</span><span class="card">${cardInner(m, true)}</span></button>`).join('')}
			<div class="go"><button type="button" class="btn primary" data-play ${more.wait ? 'disabled' : ''}>${esc(more.play || 'Play')}</button><span class="lab vs">${vsHtml(more.versus, more.title, more.where)}</span></div>`;
		placeFirst();
		if (!mons.length && more.why) { el.name.focus(); el.name.select(); } // no six under this name: the next thing to do is to change it
	}
	function placeFirst() {
		if (pz.dataset.phase !== 'first' || !firstMons) return;
		queueMicrotask(fitAbout); // once the six and Play's column stand where this puts them, the corner's links are fitted beside them
		// one row of six; on a scene too narrow for that (a phone held upright), two rows of three
		const n = firstMons.length, rows = L.free < 700 ? 2 : 1, per = Math.ceil(n / rows), span = rows === 1 ? Math.min(L.free * 0.94, L.H * 1.9) : L.free * 0.96, slot = span / per, u = Math.max(2, Math.round(slot / 72)), x0 = (L.free - span) / 2; /* L.free: the scene less a sheet that is open beside it */
		const line = (row) => Math.round(L.H * (rows === 1 ? 0.69 : 0.4 + 0.27 * row));
		el.first.style.setProperty('--slot', slot.toFixed(1) + 'px'); const fh = el.first.querySelector('.fh'); if (fh) fh.style.top = `${(line(0) - 70 * u - L.r * 2.6).toFixed(1)}px`;
		[...el.first.querySelectorAll('.fm')].forEach((b, i) => { const m = firstMons[i], gy = line(Math.floor(i / per)), f = footing(speciesInfo(m.look || m.species).sprite, false), air = Math.min(f.air, 10), top = gy - (f.b + 1 + air) * u, cx = x0 + slot * (i % per + 0.5), img = b.querySelector(':scope > img').style, sh = b.querySelector(':scope > .sh').style;
			b.style.left = `${(cx - slot / 2).toFixed(1)}px`; b.style.top = `${(gy - 70 * u).toFixed(1)}px`; b.style.height = `${(70 * u + L.r * 3.4).toFixed(1)}px`;
			img.width = `${96 * u}px`; img.left = `${(slot / 2 - (f.c + 0.5) * u).toFixed(1)}px`; img.top = `${(top - (gy - 70 * u)).toFixed(1)}px`;
			const sw = Math.max(18, (f.r - f.l + 1) * 0.74) * (air ? 0.8 : 1) * u; sh.width = `${sw.toFixed(1)}px`; sh.height = `${(sw * 0.17).toFixed(1)}px`; sh.left = `${(slot / 2 + ((f.l + f.r + 1) / 2 - f.c - 0.5) * u).toFixed(1)}px`; sh.top = `${(70 * u).toFixed(1)}px`;
			b.style.setProperty('--up', `${(L.r * 3.4 + (f.b + 1 - f.t + air + 3) * u).toFixed(1)}px`); }); // a card opens above the drawing's head
		if (L.placeFirst) { const hz = L.placeFirst(el.first, firstMons.map((m, i) => footing((firstPose && firstPose[i]) || speciesInfo(m.look || m.species).sprite, false))); if (typeof hz === 'number' && hz !== L.hz) { L.hz = hz; paint(false); } } // [phone] on a phone the six are stood by phone.js
	}
	// "About PokeZero" stands on one line with Credits. Where that line would meet Play's column, the line under it or
	// a name under one of the six (a narrow scene beside an open panel), it stands above Credits instead: by measure.
	function fitAbout() { delete pz.dataset.about; if (pz.dataset.phone || pz.dataset.phase !== 'first' || el.about.hidden || el.credits.hidden) return; const a = el.about.getBoundingClientRect(); if (!a.width) return; const gap = L.r * 0.6;
		if ([...el.first.querySelectorAll('.go > *, .dlbox, .fm > .nm, .fm > .lab')].some((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.left < a.right + gap && r.right > a.left - gap && r.top < a.bottom + 2 && r.bottom > a.top - 2; })) pz.dataset.about = 'stack'; }
	el.first.addEventListener('click', (ev) => { if (ev.target.closest('[data-play]')) { on.play(); return; } const b = ev.target.closest('.fm'); for (const o of el.first.querySelectorAll('.fm.open')) if (o !== b) o.classList.remove('open'); if (b) b.classList.toggle('open'); });
	pz.addEventListener('click', (ev) => { if (L.mode && pz.dataset.phase === 'first' && !ev.target.closest('.fm')) for (const o of el.first.querySelectorAll('.fm.open')) o.classList.remove('open'); }); // [phone] a card opened by a tap is a sheet at the foot: a tap anywhere else puts it away
	// the model's panels: an offer or the list over the scene (el.modal), a download's progress docked above Play
	function modal(html) { el.modal.innerHTML = html || ''; pz.dataset.modal = html ? 'open' : ''; if (html) el.modal.querySelector('.btn.primary, .chip')?.focus(); }
	el.modal.addEventListener('click', (ev) => { const b = ev.target.closest('[data-model]'); if (b) on.model(b.dataset.model, b.dataset.id); });
	// The name, asked once before any six is dealt (first.js has the words). While its panel is up nothing else of the
	// screen takes a press or the focus, and neither a six nor Play stands behind it: there is nothing to play yet.
	let askHeld = [], askTyped = false; // [phone] askTyped: he has been in the field (so a panel drawn again, with a refusal, gives it back to him)
	function ask(name, s = {}) {
		modal(askHtml(name, s)); el.first.innerHTML = ''; el.name.hidden = true; el.namewhy.textContent = ''; nameLine('', null);
		if (!askHeld.length) for (let n = el.modal; n && n !== pz; n = n.parentElement) for (const c of n.parentElement.children) if (c !== n && !c.inert) { c.inert = true; askHeld.push(c); }
		const f = el.modal.querySelector('[data-el=askName]'); f.addEventListener('focus', () => { askTyped = true; f.select(); }); // typed over whole, by a tap as by the keyboard
		if (!s.busy && (!pz.dataset.phone || askTyped)) f.focus(); // at once // [phone] on a phone the field waits for his tap (a keyboard raised unasked covers half of the first thing a visitor sees); the tap selects the whole name, by the line above; once he has been in it, a panel drawn again gives it back
	}
	function askGone() { if (askHeld.length && !el.modal.querySelector('.askname')) { for (const c of askHeld) c.inert = false; askHeld = []; askTyped = false; } }
	new MutationObserver(askGone).observe(el.modal, { childList: true });
	el.modal.addEventListener('submit', (ev) => { ev.preventDefault(); const f = el.modal.querySelector('[data-el=askName]'); if (f && !f.readOnly) on.asked(f.value); });
	// by the name box, where the deal says the name already has games on the board (names are not owned)
	function nameLine(name, games) { const g = nameGames(name, games); el.namegames.hidden = !g; el.namegames.innerHTML = g ? `<b class="nm">${esc(g.name)}</b>${esc(g.rest)}` : ''; if (pz.dataset.phone) placeFirst(); } // [phone] on a phone the six are placed again: the line stands at the scene's top and they keep clear of it
	el.modelBtn.addEventListener('click', () => on.model('list'));
	el.all.addEventListener('click', () => filter('all')); el.hits.addEventListener('click', () => filter('hits'));

	// ---------- the whole team ----------
	function team(open) {
		teamOpen = (open === undefined ? !teamOpen : open) && !!S && !!S.me && !!request; el.teamBtn.setAttribute('aria-expanded', String(teamOpen));
		if (!teamOpen) { el.teamp.innerHTML = ''; return false; }
		const choosing = pz.dataset.phase === 'choose';
		el.teamp.innerHTML = `<div class="shade"></div><div class="teamp" role="dialog" aria-label="Your team"><div class="hh"><span class="t">Your team</span><span class="lab">${choosing ? 'Press one to switch' : ''}</span><button type="button" class="chip" data-close aria-label="Close the team">Close<span class="keycap">Esc</span></button></div><div class="grid">${request.side.pokemon.map((p, i) => { const m = monOfSlot(p), can = choosing && !p.active && canSwitch(i + 1);
			return `<button type="button" class="card ${m.fainted ? 'out' : ''} ${m.active && !m.fainted ? 'in' : ''}" data-switch="${i + 1}" ${can ? '' : 'disabled'}>${cardInner(m, true)}${can ? '<span class="go">Switch in</span>' : ''}</button>`; }).join('')}</div></div>`; // [phone] .go: by touch on a phone the switch is this button, not the whole card
		return true;
	}
	el.teamp.addEventListener('click', (ev) => { const b = ev.target.closest('button[data-switch]'); if (b && !b.disabled) { if (L.mode && touching() && !ev.target.closest('.go')) return; // [phone]
		 on.switch(Number(b.dataset.switch)); return; } if (ev.target.closest('[data-close]') || ev.target.classList.contains('shade')) team(false); });
	el.teamBtn.addEventListener('click', () => team());
	// The side panel is docked: it stays open through presses on the scene, the tray and the bar, until he closes it.
	// While a turn plays, a press on the scene hurries the rest of it (what Space does while it is held).
	pz.addEventListener('pointerdown', (ev) => {
		if (pz.dataset.phone && pz.dataset.sheet === 'open' && ev.target.closest('.scene')) { sheet(false); return; } // [phone] a sheet on a phone is put away by a press beside it, as it was; the desktop's panel stays
		if (pz.dataset.phase === 'play' && !ev.target.closest('button, input, .top, .sheet, .tray, .teamp, .hud, .hit')) setTapHurry(true);
	});
	el.skip.addEventListener('click', () => setSkipping(true));
	// The plates and the pips answer a pointer with a card. By touch, a tap shows it and a tap elsewhere puts it away.
	const showCard = (key, m, of) => { const c = cards[key]; c.innerHTML = cardInner(m, key === 'you'); c.style.display = 'block'; c.dataset.of = of; c.style.left = c.style.top = c.style.bottom = ''; huds[key].classList.add('up'); huds[key].classList.toggle('covered', of === 'sprite');
		if (L.mode) { phoneCard(pz, c, key, L); return; } // [phone] a panel in the scene
		// Opened from a picture, the card stands beside that picture and in its plate's place: his own to the right of
		// his picture, down to the tray; the other side's to the left of its picture, from its plate's top. Neither is
		// over either picture.
		if (of === 'sprite') { const h = hits[key].getBoundingClientRect(), hud = huds[key].getBoundingClientRect(), box = pz.getBoundingClientRect(), r = c.getBoundingClientRect(); let left, top;
			if (key === 'you') { const b = pz.dataset.phase === 'choose' ? el.tray.querySelector('button') : null, br = b ? b.getBoundingClientRect() : null, foot = br && br.height ? br.top : box.bottom - L.r * 4.8;
				left = Math.min(h.right, box.right - r.width - L.r); top = Math.max(box.top + L.r * 4.4, foot - L.r * 0.8 - r.height); }
			else { left = Math.max(box.left + L.r, h.left - L.r * 0.4 - r.width); top = Math.max(box.top + L.r * 4.4, hud.top); }
			c.style.left = `${Math.round(left - hud.left)}px`; c.style.top = `${Math.round(top - hud.top)}px`; c.style.bottom = 'auto'; }
		keepIn(key); };
	const hideCard = (key) => { cards[key].style.display = ''; cards[key].dataset.of = ''; huds[key].classList.remove('up', 'covered'); };
	// [phone] On a phone's plate a mark stands where a desk's plate says "faster" (phone.css). A press on it, or within a
	// finger's reach of it on its plate, says what it means in the screen's own note: the chip is shown only when the two
	// Speeds as they stand cannot overlap (model.js, faster()), so "confirmed" is true wherever it shows; a tie is two
	// exact, equal Speeds. The note is put away by the next press anywhere, by the turn's start and by a new choice.
	let helpShut = 0, helpWas = '';
	const fasterPress = (key, ev, onSix) => { if (!pz.dataset.phone) return false; const fm = plates[key].querySelector('.s .first'); if (!fm || !fm.getClientRects().length) return false; const fr = fm.getBoundingClientRect();
		const onIt = ev.clientX >= fr.left - 2 && ev.clientX <= fr.right + 2 && ev.clientY >= fr.top - 2 && ev.clientY <= fr.bottom + 2, near = Math.abs(ev.clientX - (fr.left + fr.right) / 2) <= Math.max(22, fr.width / 2) && Math.abs(ev.clientY - (fr.top + fr.bottom) / 2) <= 22;
		if (!(onSix ? onIt : near)) return false; // on the mark itself it is the mark's press, even where one of the six's boxes lies over it (their corners are empty, and they stand over the foot of the other side's plate); beside it, one of the six keeps its own
		if (performance.now() - helpShut < 700 && helpWas === key) { helpWas = ''; return true; } // this press put the note away
		return sayFaster(key); }; // the sentence lives once, with the desk's (fasterWords)
	pz.addEventListener('pointerdown', () => { if (!pz.dataset.phone) return; /* a desk puts its own note away (its second click on the mark) */ if (el.toast.dataset.help && el.toast.classList.contains('on')) { helpShut = performance.now(); helpWas = el.toast.dataset.help; clearToast(); } }, true);
	for (const key of ['net', 'you']) {
		plates[key].addEventListener('pointerenter', (ev) => { if (ev.pointerType === 'mouse' && shown[key]) showCard(key, shown[key], 'plate'); });
		plates[key].addEventListener('pointerleave', (ev) => { if (ev.pointerType === 'mouse') hideCard(key); });
		plates[key].addEventListener('click', () => { if (!touching() || !shown[key]) return; if (cards[key].dataset.of === 'plate') hideCard(key); else showCard(key, shown[key], 'plate'); });
		huds[key].addEventListener('click', (ev) => { if (!touching() || !shown[key] || ev.target.closest('.card')) return; const pr = plates[key].getBoundingClientRect(); if (ev.clientX < pr.left || ev.clientX > pr.right || ev.clientY < pr.top || ev.clientY > pr.bottom) return; if (fasterPress(key, ev, !!ev.target.closest('.pip'))) ev.stopPropagation(); }, true); // [phone] a press on the mark for "faster" (or beside it, on its plate) says what it means, and goes no further: anywhere else on the plate opens its card, as before. Heard on the way down from the plate's parent, since the six's own box lies over the foot of the other side's plate
	}
	// The Pokemon itself is where a player points: its picture (the box it is drawn in, a little inside the edge) and,
	// when one is up, its substitute's doll. A mouse over it, a tap on it, or the keyboard's focus opens its card.
	const inBattle = () => pz.dataset.phase !== 'over' && pz.dataset.phase !== 'load';
	for (const key of ['net', 'you']) { const spot = [hits[key], dollHits[key]];
		for (const t of spot) { t.addEventListener('pointerenter', (ev) => { if (ev.pointerType === 'mouse' && shown[key] && inBattle()) showCard(key, shown[key], 'sprite'); });
			t.addEventListener('pointerleave', (ev) => { if (ev.pointerType === 'mouse' && cards[key].dataset.of === 'sprite') hideCard(key); });
			t.addEventListener('click', () => { if (!touching() || !shown[key] || !inBattle()) return; if (cards[key].dataset.of === 'sprite') hideCard(key); else showCard(key, shown[key], 'sprite'); }); }
		hits[key].addEventListener('focus', () => { if (shown[key] && inBattle() && hits[key].matches(':focus-visible')) showCard(key, shown[key], 'sprite'); });
		hits[key].addEventListener('blur', () => { if (cards[key].dataset.of === 'sprite') hideCard(key); });
	}
	// Their six answer a pointer, a press and the keyboard's focus with that Pokemon's card. In a place of their own
	// (pz.dataset.foe) the card stands by the mark; under the plate (a phone) it stands where the plate's card does.
	const bench = () => !!pz.dataset.foe;
	el.pips.addEventListener('pointerover', (ev) => { if (ev.pointerType !== 'mouse') return; const p = ev.target.closest('.pip[data-mon]'); if (!p) return; const m = activeOf('net').mons[Number(p.dataset.mon)]; if (!m) return; if (bench()) { if (!pipPinned) pipCard(Number(p.dataset.mon)); } else showCard('net', m, 'pip' + p.dataset.mon); });
	el.pips.addEventListener('pointerout', (ev) => { if (ev.pointerType !== 'mouse') return; if (bench()) { if (!pipPinned && !el.pips.contains(document.activeElement)) pipCard(null); } else hideCard('net'); });
	el.pips.addEventListener('click', (ev) => { const p = ev.target.closest('.pip[data-mon]');
		if (bench()) { if (!p) return; const i = Number(p.dataset.mon); if (pipPinned && pipOpen === i) { pipCard(null); p.blur(); } else { pipCard(i); pipPinned = true; } return; } // a press keeps it up; a press on the same mark puts it away
		if (!touching() || !p) return; const m = activeOf('net').mons[Number(p.dataset.mon)], of = 'pip' + p.dataset.mon; if (!m || cards.net.dataset.of === of) hideCard('net'); else showCard('net', m, of); });
	el.pips.addEventListener('focusin', (ev) => { const p = ev.target.closest('.pip[data-mon]'); if (bench() && p && p.matches(':focus-visible')) pipCard(Number(p.dataset.mon)); });
	el.pips.addEventListener('focusout', (ev) => { if (bench() && !pipPinned && !el.pips.contains(ev.relatedTarget)) pipCard(null); });
	el.pips.addEventListener('keydown', (ev) => { const p = ev.target.closest('.pip[data-mon]'); if (!bench() || !p) return; if (ev.key === 'Enter') { p.click(); ev.preventDefault(); ev.stopPropagation(); } else if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') { const all = [...el.pips.querySelectorAll('.pip[data-mon]')], n = all[all.indexOf(p) + (ev.key === 'ArrowDown' ? 1 : -1)]; if (n) n.focus(); ev.preventDefault(); ev.stopPropagation(); } });
	pz.addEventListener('pointerdown', (ev) => { if (pipPinned && !ev.target.closest('.pips, .pipcard')) pipCard(null); }); // a press anywhere else puts a pinned card away
	// What kind of pointer is in use: a finger has no hover and no keys, so the key hints go and a tap does what hover did.
	const touching = () => pz.dataset.input === 'touch';
	pz.dataset.input = typeof matchMedia === 'function' && matchMedia('(hover: none)').matches ? 'touch' : 'mouse';
	pz.addEventListener('pointerdown', (ev) => {
		pz.dataset.input = ev.pointerType === 'mouse' ? 'mouse' : 'touch'; unpeek();
		if (pz.dataset.more === 'open' && !ev.target.closest('.top .chip, .top .btn, .pz > .credits, .pz > .about, .pz > .homerow')) more(false); // [phone]
		if (!touching()) return;
		if (!ev.target.closest('.sw')) openBench(null);
		for (const key of ['net', 'you']) if (cards[key].dataset.of && !ev.target.closest(`.hud.${key} .plate, .hud.${key} .pip, .slot.${key} .hit`)) hideCard(key);
	}, true);
	pz.addEventListener('pointermove', (ev) => { if (ev.pointerType === 'mouse' && touching()) pz.dataset.input = 'mouse'; }, true);

	// ---------- "Your chance" ----------
	function drawChance() {
		fitChance();
		const live = shows === 'live' && !end;
		el.chance.style.visibility = shows === 'never' || end ? 'hidden' : 'visible';
		if (!live) { el.line.innerHTML = ''; el.n.textContent = ''; el.band.textContent = shows === 'after' && !end ? 'after the battle' : ''; return; }
		const w = el.line.clientWidth, h = el.line.clientHeight; if (!w) { const l0 = marks[marks.length - 1]; el.n.textContent = l0 ? Math.round(l0.chance * 100) + '%' : '\u2013'; return; } // [phone] where the bar has no room for the line (a phone turned, 644 wide: phone.css) the figure is still said
		el.line.innerHTML = chart({ w, h, marks, axis: false, pad: { l: 2, r: 8, t: 4, b: 4 }, span: 24, stroke: 1.5, dots: false, tip: 4 });
		const last = marks[marks.length - 1];
		el.n.textContent = last ? Math.round(last.chance * 100) + '%' : '\u2013';
		el.band.textContent = last && last.band ? `${Math.round(last.band[0] * 100)}\u2013${Math.round(last.band[1] * 100)}` : '';
	}

	// ---------- captions ----------
	function caption(main, sub = '') { el.cap.textContent = (main || '').replace(/^\[(.*)\]$/, '$1'); el.sub.textContent = sub; }
	function captionSub(text) { el.sub.textContent = el.sub.textContent ? el.sub.textContent + ' \u00b7 ' + text.replace(/[!\u2026]$/, '') : text.replace(/[!\u2026]$/, ''); }

	// ---------- motion: a small vocabulary that covers every move ----------
	// the keen star, large (on the struck one) and small (beside a figure): our own shape
	const CRIT_STAR = '<svg viewBox="0 0 200 200" width="100%" height="100%"><path d="M100 28 L111 89 L172 100 L111 111 L100 172 L89 111 L28 100 L89 89Z" fill="#ffd866" transform="rotate(45 100 100)"/><path d="M100 2 L108 92 L198 100 L108 108 L100 198 L92 108 L2 100 L92 92Z" fill="#fff"/></svg>';
	const CRIT = '<svg class="crit" viewBox="0 0 200 200" aria-hidden="true"><path d="M100 2 L116 84 L198 100 L116 116 L100 198 L84 116 L2 100 L84 84Z" fill="currentColor"/></svg>';
	const centre = (key) => L.pos[key];
	const at = (x, y, more = '') => `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) ${more}`;
	function spawn(cls, color, html) { const d = document.createElement('div'); d.className = cls; if (color) d.style.setProperty('--c', color); if (html) d.innerHTML = html; fx.append(d); return d; }
	async function camera(key, scale, ms) { const [x, y] = key ? centre(key) : [L.W / 2, L.H / 2]; if (key) world.style.transformOrigin = `${x}px ${y}px`; world.style.transition = `transform ${Math.round(D(ms))}ms cubic-bezier(.2,.7,.2,1)`; world.style.transform = scale === 1 ? '' : `scale(${scale})`; }
	function letterbox(onNow) { pz.dataset.cine = onNow ? 'on' : 'off'; for (const b of pz.querySelectorAll('.bar')) b.style.transition = `height ${Math.round(D(260))}ms ease`; pz.style.setProperty('--letter', onNow ? '11%' : '0%'); }
	async function release() { if (!framed) return; framed = false; letterbox(false); camera(null, 1, 380); await sleep(120); }
	async function burst(key, color, big) {
		const [x, y] = centre(key); let rays = '';
		for (let k = 0; k < 12; k++) { const a = k / 12 * Math.PI * 2 + 0.35, r1 = 30 + (k % 3) * 7, r2 = 58 + (k * 37 % 38); rays += `<line x1="${100 + Math.cos(a) * r1}" y1="${100 + Math.sin(a) * r1}" x2="${100 + Math.cos(a) * r2}" y2="${100 + Math.sin(a) * r2}" stroke="${k % 2 ? color : '#fff'}" stroke-width="${k % 2 ? 2.2 : 1.2}" stroke-linecap="round"/>`; }
		const d = spawn('burst', color, `<svg viewBox="0 0 200 200" width="100%" height="100%">${rays}<path d="M100 78 L106 94 L122 100 L106 106 L100 122 L94 106 L78 100 L94 94Z" fill="#fff"/></svg>`);
		const s = (big ? 1.5 : 1) * L.kn / 6;
		anim(d, [{ transform: at(x, y, `scale(${0.35 * s})`), opacity: 1 }, { transform: at(x, y, `scale(${1.05 * s})`), opacity: 1, offset: 0.45 }, { transform: at(x, y, `scale(${1.25 * s})`), opacity: 0 }], big ? 420 : 320, { easing: 'ease-out' }).then(() => d.remove());
		if (big) anim(flash, [{ opacity: 0 }, { opacity: 0.22, offset: 0.15 }, { opacity: 0 }], 300);
	}
	// How large the star may be on this Pokemon. Its full size goes by its place's own size: a little over half its
	// picture's side (less on a phone, where a Pokemon stands at the window's edge with its plate against it, and the
	// phone's arrangement places it). Its middle is the middle of what is seen of its Pokemon, so on a short one it
	// stands low, and beside an open panel a ray could reach his plate. So on a desk it is as much smaller (never
	// under half) as keeps what is DRAWN of it 6 px off both plates, their bench, the panel, the weather's label and
	// the bar, and inside the window, at its largest: its first frame (STAR_FIRST) under the camera's furthest push.
	const STAR_FIRST = [1.15, -8], PUSH = 1.16, STAR_OUT = [...CRIT_STAR.matchAll(/ d="([^"]+)"( fill="[^"]+" transform="rotate\(45)?/g)].map((m) => { const n = m[1].match(/-?\d+(\.\d+)?/g).map(Number), pts = []; for (let i = 0; i < n.length; i += 2) { const x = (n[i] - 100) / 100, y = (n[i + 1] - 100) / 100; pts.push(m[2] ? [(x - y) * Math.SQRT1_2, (x + y) * Math.SQRT1_2] : [x, y]); } return pts; }); // each path's points about the star's middle, in halves of its side; the gold one is drawn turned 45 degrees
	const starFull = (key) => Math.round((key === 'you' ? L.ky : L.kn) * 64 * (pz.dataset.phone ? 0.42 : 0.54));
	function starSide(key) {
		const full = starFull(key); if (pz.dataset.phone) return full;
		const o = pz.getBoundingClientRect(), [cx, cy] = centre(key), a = STAR_FIRST[1] * Math.PI / 180, cos = Math.cos(a), sin = Math.sin(a);
		const rects = [plates.you, plates.net, pz.querySelector(':scope > .pips'), L.sheet ? pz.querySelector('.sheet') : null, el.weather, pz.querySelector('.top')].filter((e) => e && !e.hidden && e.getBoundingClientRect().width).map((e) => { const r = e.getBoundingClientRect(); return [r.left - o.left - 6, r.top - o.top - 6, r.right - o.left + 6, r.bottom - o.top + 6]; });
		const turn = (p, q, r) => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0])), meet = (p, q, r, s) => turn(p, q, r) !== turn(p, q, s) && turn(r, s, p) !== turn(r, s, q);
		const within = (p, poly) => { let inn = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const u = poly[i], v = poly[j]; if ((u[1] > p[1]) !== (v[1] > p[1]) && p[0] < (v[0] - u[0]) * (p[1] - u[1]) / (v[1] - u[1]) + u[0]) inn = !inn; } return inn; };
		const touches = (poly, r) => { const box = [[r[0], r[1]], [r[2], r[1]], [r[2], r[3]], [r[0], r[3]]]; return poly.some((p) => p[0] >= r[0] && p[0] <= r[2] && p[1] >= r[1] && p[1] <= r[3]) || box.some((c) => within(c, poly)) || poly.some((p, i) => box.some((c, j) => meet(p, poly[(i + 1) % poly.length], c, box[(j + 1) % 4]))); };
		for (let f = 1; f > 0.5; f -= 0.06) { const h = full * f / 2 * STAR_FIRST[0] * PUSH, polys = STAR_OUT.map((pts) => pts.map(([x, y]) => [cx + h * (x * cos - y * sin), cy + h * (x * sin + y * cos)]));
			if (polys.every((poly) => poly.every((p) => p[0] >= 0 && p[1] >= 0 && p[0] <= L.W && p[1] <= L.H) && !rects.some((r) => touches(poly, r)))) return Math.round(full * f); }
		return Math.round(full / 2);
	}
	// A critical hit's own mark: a keen four-pointed star, white with a gold cross, on the struck one. It is there
	// at once, at its full size, holds while the struck one stands white, and closes like a shutter. Where motion is
	// reduced it only appears and goes.
	async function star(key) {
		const [x, y] = centre(key), d = spawn('star', '', CRIT_STAR), side = starSide(key), at0 = at(x, y, 'scale(1)');
		d.style.width = d.style.height = `${side}px`; d.style.margin = `${-side / 2}px 0 0 ${-side / 2}px`;
		await anim(d, calm ? [{ transform: at0, opacity: 1 }, { transform: at0, opacity: 1, offset: 0.8 }, { transform: at0, opacity: 0 }] : [{ transform: at(x, y, `scale(${STAR_FIRST[0]}) rotate(${STAR_FIRST[1]}deg)`), opacity: 1 }, { transform: at0, opacity: 1, offset: 0.1 }, { transform: at0, opacity: 1, offset: 0.62 }, { transform: at(x, y, 'scale(1.15, 0.04)'), opacity: 0 }], 560, { easing: 'linear' }); d.remove();
	}
	async function ring(key, color, inward) {
		const [x, y] = centre(key), d = spawn('ring', color), s = L.kn / 6;
		const a = { transform: at(x, y, `scale(${0.25 * s})`), opacity: 0.95 }, b = { transform: at(x, y, `scale(${1.5 * s})`), opacity: 0 };
		await anim(d, inward ? [{ ...b, opacity: 0.1 }, { ...a, opacity: 0.9 }] : [a, b], 440, { easing: 'ease-out' }); d.remove();
	}
	function glints(key, color, down) {
		const [x, y] = centre(key), size = (key === 'you' ? L.ky : L.kn) * 64;
		for (let i = 0; i < 5; i++) { const d = spawn('glint', color), gx = x + (i - 2) * size * 0.13, y0 = y + (down ? -size * 0.25 : size * 0.25), y1 = y + (down ? size * 0.2 : -size * 0.3);
			anim(d, [{ transform: at(gx, y0), opacity: 0 }, { transform: at(gx, (y0 + y1) / 2), opacity: 1, offset: 0.4 }, { transform: at(gx, y1), opacity: 0 }], 520, { delay: i * 45, easing: 'ease-out' }).then(() => d.remove()); }
	}
	async function washOver(color, strength, ms) { wash.style.setProperty('--c', color); await anim(wash, [{ opacity: 0 }, { opacity: strength, offset: 0.35 }, { opacity: 0 }], ms); }
	// The number that rises from a hit stands beside the Pokemon where it is ON THE SCREEN, in a layer the camera does
	// not move: a push-in would carry it under their bench or the open panel. It keeps to the free scene, and the far
	// one's keeps left of their bench.
	function number(key, text, cls) {
		const [x, y] = centre(key), size = (key === 'you' ? L.ky : L.kn) * 64, d = document.createElement('div'); d.className = 'dmg ' + (cls || ''); d.textContent = text; if (/\bcrit\b/.test(cls || '')) d.insertAdjacentHTML('beforeend', `<small>${CRIT}critical hit</small>`); el.nums.append(d);
		const s = new DOMMatrix(getComputedStyle(world).transform).a || 1, [ox, oy] = (world.style.transformOrigin || '').split(' ').map(parseFloat), seen = (p, o) => (s === 1 || !Number.isFinite(o) ? p : o + (p - o) * s); // where the camera shows a point of the scene now
		const half = d.getBoundingClientRect().width / 2, col = pz.dataset.foe && key === 'net' ? el.pips.getBoundingClientRect() : null, edge = (col && col.width ? col.left - pz.getBoundingClientRect().left : L.free) - half - L.r * 0.6;
		const put = L.dmg ? L.dmg(key, seen(x, ox), seen(y, oy), size * s, half, d.getBoundingClientRect().height / 2 - (parseFloat(getComputedStyle(d).marginTop) || 0)) : null; // [phone] L.dmg: where the number starts on a phone, in the screen's pixels: by its Pokemon as the camera shows it, clear of the plates (the last: how far its box's top is above its place, as it is drawn in this device's face)
		const X = put ? put[0] : Math.max(half + L.r * 0.4, Math.min(seen(x + (key === 'net' ? size * 0.55 : size * 0.5), ox), edge)), Y = put ? put[1] : seen(y - size * 0.1, oy);
		anim(d, [{ transform: at(X, Y, 'translate(-50%,-50%)'), opacity: 0 }, { transform: at(X, Y - 14, 'translate(-50%,-50%)'), opacity: 1, offset: 0.15 }, { transform: at(X, Y - 34, 'translate(-50%,-50%)'), opacity: 1, offset: 0.75 }, { transform: at(X, Y - 48, 'translate(-50%,-50%)'), opacity: 0 }], 1100, { easing: 'ease-out' }).then(() => d.remove());
	}
	// The number keeps off its own Pokemon's plate: where the two would meet on its way up (a wide figure, a Pokemon that
	// stands near its plate) it is moved aside, whole, before it is seen. A step of its own after number(), which
	// places it by its Pokemon.
	function offPlate(key) {
		if (L.dmg) return; // [phone] a phone places a figure clear of the plates itself (phone.js L.dmg), by the Pokemon it struck: moved to its plate's far side it stood 300 px from that Pokemon, over the other one
		const d = el.nums.lastElementChild, p = plates[key].getBoundingClientRect(); if (!d || !p.width) return;
		const r = d.getBoundingClientRect(), gap = L.r * 0.5; if (r.bottom <= p.top - gap || r.top - 48 >= p.bottom + gap || r.right <= p.left - gap || r.left >= p.right + gap) return; // it rises 48 px from where it starts
		const left = p.left - gap - r.right, right = p.right + gap - r.left, room = pz.getBoundingClientRect(); d.style.marginLeft = `${Math.round(r.left + left >= room.left + L.r * 0.4 || -left <= right ? left : right)}px`;
	}
	async function attack(e, peek) {
		const user = sideOf(e.mon), foe = user === 'you' ? 'net' : 'you', v = e.move, color = TYPE[v.type] || '#fff', img = imgs[user];
		const [ux, uy] = centre(user), [tx, ty] = centre(foe);
		if (v.target === 'f') { anim(img, [{ filter: 'brightness(1)' }, { filter: 'brightness(1.7)' }, { filter: 'brightness(1)' }], 300); await washOver(color, 0.5, 620); return; }
		if (v.target === 's' || (v.cat === 'Z' && !e.target)) { glints(user, color, false); await ring(user, color, true); return; }
		if (v.cat === 'Z' || v.target === 'o') { // a status move at the other side: a cast, and a ring where it lands
			await anim(img, [{ filter: 'brightness(1)' }, { filter: 'brightness(1.8)' }, { filter: 'brightness(1)' }], 220);
			if (!e.miss && !peek.miss && !peek.fail && !peek.immune) await ring(foe, color, false); else await sleep(120);
			return;
		}
		if (v.cat === 'P') { // a lunge: the attacker goes at the target and comes back; a pale copy marks where it left from
			const dx = (tx - ux) * 0.16, dy = (ty - uy) * 0.16, ghost = img.cloneNode(); ghost.className = 'ghost'; slots[user].prepend(ghost);
			anim(ghost, [{ opacity: 0.35 }, { opacity: 0 }], 340).then(() => ghost.remove());
			await anim(img, [{ transform: 'translate(0,0)' }, { transform: `translate(${-dx * 0.18}px, ${-dy * 0.18}px)`, offset: 0.35 }, { transform: `translate(${dx}px, ${dy}px)` }], 210, { easing: 'ease-in', fill: 'forwards' });
			anim(img, [{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'translate(0,0)' }], 300, { easing: 'ease-out', delay: 90 }).then(() => { for (const a of img.getAnimations()) a.cancel(); });
			return;
		}
		// special: a cast, and something in the type's colour crosses the field
		anim(img, [{ filter: 'brightness(1)', transform: 'scale(1)' }, { filter: 'brightness(1.9)', transform: 'scale(1.04)' }, { filter: 'brightness(1)', transform: 'scale(1)' }], 260);
		await sleep(90);
		const flight = [];
		for (let i = 0; i < 3; i++) { const d = spawn('orb', color), s = 1 - i * 0.28, missBy = e.miss || peek.miss ? 0.35 : 0; const ex = tx + (tx - ux) * missBy, ey = ty + (ty - uy) * missBy - (missBy ? L.kn * 20 : 0);
			flight.push(anim(d, [{ transform: at(ux, uy, `scale(${0.4 * s})`), opacity: 0 }, { transform: at(ux + (ex - ux) * 0.15, uy + (ey - uy) * 0.15, `scale(${s})`), opacity: 1, offset: 0.15 }, { transform: at(ex, ey, `scale(${1.25 * s})`), opacity: 1 }], 300, { delay: i * 45, easing: 'ease-in' }).then(() => d.remove())); }
		await flight[0];
	}
	async function struck(key, heavy, away, crit) {
		const img = imgs[key], k = (key === 'you' ? L.ky : L.kn) * (heavy ? 5 : 3) * (away ? 1 : -1);
		if (crit && !calm) { const white = 'brightness(0) invert(1)', hit = { filter: 'brightness(2.6) saturate(0.3)', transform: `translate(${k}px, ${-Math.abs(k) * 0.4}px)` }; // a critical hit: the struck one stands white and still for the hold, then is knocked back
			anim(img, [{ filter: white, transform: 'translate(0,0)' }, { filter: white, transform: 'translate(0,0)', offset: 0.42 }, { ...hit, offset: 0.5 }, { ...hit, offset: 0.72 }, { filter: 'brightness(1)', transform: 'translate(0,0)' }], 640); return; }
		anim(img, [{ filter: 'brightness(1)', transform: 'translate(0,0)' }, { filter: 'brightness(2.6) saturate(0.3)', transform: `translate(${k}px, ${-Math.abs(k) * 0.4}px)`, offset: 0.18 }, { filter: 'brightness(2.6) saturate(0.3)', transform: `translate(${k}px, ${-Math.abs(k) * 0.4}px)`, offset: 0.45 }, { filter: 'brightness(1)', transform: 'translate(0,0)' }], heavy ? 420 : 300);
	}

	// One effect, played. peek says what the lines after a move hold, so the shot can be framed before it lands.
	let shot = null; // the move being played: { user, foe, move, heavy, ko }
	let critAt = 0; const CRIT_READ = 1300; // when "A critical hit" went up, and how long it stays at the least (at a turn's own pace; a fast turn's is shorter by its speed)
	async function play(e, peek) {
		if (!S || !S.me) return;
		if (framed && ['move', 'switch', 'turn', 'cant', 'win', 'weather'].includes(e.kind)) await release();
		if (framed && (e.kind === 'damage' || e.kind === 'heal') && !e.direct) await release();
		switch (e.kind) {
		case 'turn': shot = null; caption(''); sync(); await sleep(140); return;
		case 'switch': {
			const key = sideOf(e.mon), img = imgs[key]; shot = null;
			if (e.withdrew && !img.hidden) { sfx('switchOut'); caption(e.mon.side === S.me ? `${e.prev.name}, come back!` : `${S.names[e.mon.side] || 'The opponent'} withdrew ${e.prev.name}!`); if (!hasSub(e.mon)) doll(key, null); await anim(img, [{ transform: 'scale(1)', opacity: 1, filter: 'brightness(1)' }, { transform: 'translateY(28%) scale(0.2)', opacity: 0, filter: 'brightness(3)' }], 240, { easing: 'ease-in' }); img.hidden = true; huds[key].classList.add('gone'); await sleep(200); }
			caption(e.text); shown[key] = null; setSprite(key, e.mon);
			try { await Promise.race([img.decode(), sleep(400)]); } catch { /* no picture: the plate still tells */ }
			sync(); sfx('switchIn'); cryOf(e.mon);
			await anim(img, [{ transform: 'translateY(28%) scale(0.2)', opacity: 0, filter: 'brightness(3)' }, { transform: 'scale(1.04)', opacity: 1, filter: 'brightness(1.8)', offset: 0.7 }, { transform: 'scale(1)', opacity: 1, filter: 'brightness(1)' }], 340, { easing: 'ease-out' });
			await sleep(360); return;
		}
		case 'forme': { const key = sideOf(e.mon); sfx('forme'); if (e.text) caption(e.text); await anim(imgs[key], [{ filter: 'brightness(1)' }, { filter: 'brightness(4)' }], 200); setSprite(key, e.mon); sync(); await anim(imgs[key], [{ filter: 'brightness(4)' }, { filter: 'brightness(1)' }], 260); await sleep(e.text ? 300 : 0); return; }
		case 'move': {
			const user = sideOf(e.mon), foe = user === 'you' ? 'net' : 'you';
			shot = { user, foe, move: e.move, heavy: !!(peek && (peek.crit || peek.se)), ko: !!(peek && peek.ko), crit: !!(peek && peek.crit), se: !!(peek && peek.se), nve: !!(peek && peek.nve) }; peek = peek || {};
			caption(e.text); sync();
			if (e.move.id === 'substitute') { await sleep(160); return; } // the doll's arrival is the act
			if (e.still) { await sleep(320); return; } // a move that only gets ready this turn: its words, no attack
			const hits = e.move.cat !== 'Z' && e.target && !e.miss && !peek.miss && !peek.immune && !peek.fail;
			if (hits && shot.ko) { letterbox(true); framed = true; }
			if (hits && (shot.heavy || shot.ko)) { camera(foe, shot.ko ? PUSH : 1.1, 420); framed = true; await sleep(shot.ko ? 260 : 160); } else await sleep(200);
			sfx(e.move.cat === 'P' ? 'lunge' : e.move.cat === 'S' ? 'cast' : 'call');
			await attack(e, peek);
			if (!hits && !(peek.minor > 0)) await sleep(260);
			return;
		}
		case 'damage': {
			const key = sideOf(e.mon), drop = -e.delta, mineHp = e.mon.exact;
			if (e.direct && shot && shot.move.cat === 'Z' && key === shot.user) { // what its own move cost it (a substitute, Belly Drum): the bar drains, nothing strikes
				if (drop > 0) { number(key, e.num ? e.num.rise : '', 'small'); offPlate(key); }
				await hpTo(key, e.mon.hp, 300 + 300 * Math.min(1, drop)); sync(); await sleep(180); return;
			}
			if (e.direct) {
				const crit = !!e.crit, big = !!(shot && (shot.se || shot.ko)) || drop > 0.45, heavy = big || crit, color = shot ? TYPE[shot.move.type] || '#fff' : '#fff';
				// A super-effective hit is the round burst grown large with a flash of the whole scene; a critical hit is a
				// shape of its own, the keen star, over a struck one that stands white for a held beat; both, both.
				burst(key, color, big); if (crit) star(key); struck(key, heavy, key === 'net', crit);
				if (shot && shot.crit) sfx('crit'); sfx(shot && shot.se ? 'hitSuper' : shot && shot.nve ? 'hitWeak' : drop < 0.12 ? 'hitLight' : 'hit'); /* the hit sounds as it lands, by its weight */
				if (drop > 0) { number(key, e.num ? e.num.rise : '', (drop < 0.12 && !crit ? 'small' : '') + (crit ? ' crit' : '')); offPlate(key); }
				if (heavy) anim(world, [{ translate: '0 0' }, { translate: '6px -4px' }, { translate: '-5px 3px' }, { translate: '3px 2px' }, { translate: '0 0' }], 260, { delay: crit && !calm ? 270 : 0 });
				await sleep(crit ? 300 : heavy ? 170 : 90); // the hit holds: longest for a critical hit
				await hpTo(key, e.mon.hp, 260 + 640 * Math.min(1, drop)); sync(); await sleep(shot && shot.ko ? 120 : 220);
				if (crit && critAt) { const left = D(CRIT_READ) - (performance.now() - critAt); critAt = 0; if (left > 0) await sleep(left / (D(1000) / 1000)); } // "A critical hit" stays up long enough to be read, whatever follows
			} else {
				if (e.text) caption(e.text); sfx('tick');
				const sky = /^sandstorm$/i.test(e.from) ? WEATHER.Sandstorm[1] : /^hail$/i.test(e.from) ? WEATHER.Hail[1] : null; // the weather's own hurt: its grains or stones strike the Pokemon
				if (/^leech seed$/i.test(e.from)) { const other = key === 'you' ? 'net' : 'you', [x0, y0] = centre(key), [x1, y1] = centre(other), k = key === 'you' ? L.ky : L.kn; // sapped: the sprouts light, and what they take crosses to the other
					for (const img of seeds[key].children) anim(img, [{ filter: 'brightness(1)', transform: 'scale(1)' }, { filter: 'brightness(1.9)', transform: 'scale(1.25)', offset: 0.35 }, { filter: 'brightness(1)', transform: 'scale(1)' }], 360);
					for (let i = 0; i < 5; i++) { const d = spawn('glint', '#8fd95f'); anim(d, [{ transform: at(x0 + (i - 2) * k * 4, y0 + k * 10), opacity: 0 }, { transform: at((x0 + x1) / 2 + (i - 2) * k * 3, (y0 + y1) / 2 - k * 6), opacity: 1, offset: 0.5 }, { transform: at(x1, y1), opacity: 0.2 }], 560, { delay: 60 + i * 55, easing: 'ease-in-out' }).then(() => d.remove()); }
					anim(imgs[key], [{ opacity: 1 }, { opacity: 0.45 }, { opacity: 1 }], 260); }
				else if (BINDS.some((b) => b.toLowerCase() === String(e.from).toLowerCase())) { anim(holds[key], [{ transform: 'translate(-50%, -50%) scale(1)', filter: 'brightness(1)' }, { transform: 'translate(-50%, -50%) scale(0.8)', filter: 'brightness(2.2)', offset: 0.35 }, { transform: 'translate(-50%, -50%) scale(1)', filter: 'brightness(1)' }], 340); anim(imgs[key], [{ opacity: 1 }, { opacity: 0.35 }, { opacity: 1 }, { opacity: 0.35 }, { opacity: 1 }], 260); } // the ring tightens as the hold hurts
				else if (/^spikes$/i.test(e.from)) { const k = key === 'you' ? L.ky : L.kn; for (const img of spikeBeds[key].children) anim(img, [{ transform: 'translate(0, 0)', filter: 'brightness(1)' }, { transform: `translate(0, ${-k * 3}px)`, filter: 'brightness(2.4)', offset: 0.3 }, { transform: 'translate(0, 0)', filter: 'brightness(1)' }], 320); anim(imgs[key], [{ opacity: 1 }, { opacity: 0.35 }, { opacity: 1 }, { opacity: 0.35 }, { opacity: 1 }], 260); } // the pieces jab as it lands on them
				else if (sky) { burst(key, sky, false); anim(imgs[key], [{ filter: 'brightness(1)' }, { filter: 'brightness(1.7) sepia(0.5)' }, { filter: 'brightness(1)' }], 300); }
				else anim(imgs[key], [{ opacity: 1 }, { opacity: 0.35 }, { opacity: 1 }, { opacity: 0.35 }, { opacity: 1 }], 260);
				if (drop > 0) { number(key, e.num ? e.num.rise : '', 'small'); offPlate(key); }
				await hpTo(key, e.mon.hp, 320); sync(); await sleep(260);
			}
			void mineHp; return;
		}
		case 'heal': {
			const key = sideOf(e.mon); if (e.text) caption(e.text); sfx('heal');
			anim(imgs[key], [{ filter: 'brightness(1)' }, { filter: 'brightness(1.5) saturate(1.3)' }, { filter: 'brightness(1)' }], 380);
			if (e.delta > 0.1) glints(key, '#8fd0a0', false);
			await hpTo(key, e.mon.hp, 340); sync(); await sleep(e.text ? 240 : 80); return;
		}
		case 'faint': {
			const key = sideOf(e.mon), img = imgs[key]; caption(e.text, ''); doll(key, null); sfx('faint'); cryOf(e.mon, true);
			await hpTo(key, 0, 120);
			const fall = key === 'net' ? foot[key].air * L.kn / 1.5 : 0, size = (key === 'you' ? L.ky : L.kn) * 64; // one in the air comes down to the ground first, then goes as the others do
			anim(shades[key], [{ opacity: shades[key].style.opacity || 1 }, { opacity: 0 }], 560, { easing: 'ease-in' });
			if (fall) await anim(img, [{ transform: 'translateY(0)' }, { transform: `translateY(${fall}px)` }], 200, { easing: 'ease-in' });
			await anim(img, [{ transform: `translateY(${fall}px)`, opacity: 1, filter: 'brightness(1)' }, { transform: `translateY(${fall + size * 0.08}px)`, opacity: 1, filter: 'brightness(0.6)', offset: 0.35 }, { transform: `translateY(${fall + size * 0.38}px)`, opacity: 0, filter: 'brightness(0.2)' }], 560, { easing: 'ease-in' });
			img.hidden = true; shades[key].hidden = true; doll(key, null); pads[key].classList.add('empty'); huds[key].classList.add('gone'); pips(); history();
			await sleep(framed ? 420 : 300); await release(); return;
		}
		case 'status': { const key = sideOf(e.mon); caption(e.text); sync(); sfx('status', { status: e.status }); ring(key, STATUS_COLOR[e.status] || '#fff', true); const chip = plates[key].querySelector('.st'); if (chip) anim(chip, [{ transform: 'scale(2.2)', opacity: 0 }, { transform: 'scale(1)', opacity: 1 }], 320, { easing: 'ease-out' }); await sleep(520); return; }
		case 'cure': if (e.text) caption(e.text); sync(); await sleep(e.text ? 420 : 0); return;
		case 'boost': { const key = sideOf(e.mon); caption(e.text); sync(); if (e.n) sfx(e.n > 0 ? 'statUp' : 'statDown'); if (e.n) glints(key, e.n > 0 ? '#8fd0a0' : '#ee7f6e', e.n < 0); await sleep(480); return; }
		case 'weather': {
			const w = WEATHER[e.weather || e.old]; weather();
			if (e.upkeep) { if (w) washOver(w[1], 0.14, 420); await sleep(120); return; } // the weather ticks: a breath of its colour, no words
			sfx(e.weather ? 'weather' : 'weatherEnd', { kind: e.weather }); caption(e.text); if (w) await washOver(w[1], e.weather ? 0.55 : 0.2, 700); else await sleep(400); sync(); return;
		}
		case 'side': {
			caption(e.text);
			if (SCREENS.includes(e.cond)) { const key = e.side === S.me ? 'you' : 'net', cls = e.cond === 'Reflect' ? 'reflect' : 'light';
				if (e.on) { sfx('screenUp'); const [d] = screens(key); sync(); if (d) await anim(d, [{ transform: 'scaleY(0)', opacity: 0.1 }, { transform: 'scaleY(1)', opacity: 0.75, offset: 0.57 }, { transform: 'scaleY(1)', opacity: 0.32 }], 560, { easing: 'ease-out' }); await sleep(140); return; }
				const d = panes[key].querySelector('.' + cls);
				if (d && e.broken) { sfx('screenBreak'); burst(key, cls === 'reflect' ? '#eeeeee' : '#cccc00', false); await anim(d, [{ transform: 'scale(1)', opacity: 0.4, filter: 'brightness(1)' }, { transform: 'scale(1.06)', opacity: 0.9, filter: 'brightness(2)', offset: 0.3 }, { transform: 'scale(1.25, 0.6)', opacity: 0 }], 300, { easing: 'ease-out' }); } // broken: it flares and is gone
				else if (d) await anim(d, [{ opacity: 0.32 }, { opacity: 0 }], 320);
				sync(); await sleep(180); return; }
			if (e.cond === 'Spikes') { const key = e.side === S.me ? 'you' : 'net', bed = spikeBeds[key], k = key === 'you' ? L.ky : L.kn;
				if (e.on) { // thrown from the other side: the new layer's one piece arcs in and lands
					const added = spikes(key), [fx0, fy0] = centre(key === 'you' ? 'net' : 'you'); sync(); sfx('spikes');
					await Promise.all(added.map((img, i) => { const r = img.getBoundingClientRect(), box = pz.getBoundingClientRect(), dx = fx0 - (r.left - box.left + r.width / 2), dy = fy0 - (r.top - box.top + r.height / 2);
						return anim(img, [{ transform: `translate(${dx}px, ${dy}px) rotate(-200deg) scale(0.6)`, opacity: 0 }, { transform: `translate(${dx * 0.45}px, ${dy * 0.45 - k * 22}px) rotate(-90deg) scale(0.9)`, opacity: 1, offset: 0.5 }, { transform: `translate(0, ${-k * 2}px) rotate(-8deg)`, opacity: 1, offset: 0.86 }, { transform: 'translate(0, 0) rotate(0deg)', opacity: 1 }], 460, { delay: i * 70, easing: 'ease-in', fill: 'backwards' }); }));
					await sleep(260); return; }
				// swept away: they scatter outward and are gone
				sfx('sweep');
				await Promise.all([...bed.children].map((img, i) => anim(img, [{ transform: 'translate(0, 0) rotate(0deg)', opacity: 1 }, { transform: `translate(${(i % 2 ? 1 : -1) * k * (10 + i * 2)}px, ${-k * (6 + (i % 3) * 3)}px) rotate(${i % 2 ? 240 : -240}deg)`, opacity: 0 }], 360, { easing: 'ease-out', delay: i * 20 })));
				sync(); await sleep(240); return; }
			sync(); await sleep(560); return;
		}
		case 'vol': {
			if (e.text) caption(e.text);
			if (e.what === 'typechange' && e.mon) { const key = sideOf(e.mon); sync(); sfx('forme'); ring(key, TYPE[e.types[0]] || '#fff', true); // its new type: a ring of its colour closes on it and the type comes onto its plate
				for (const chip of plates[key].querySelectorAll('.mod.type')) anim(chip, [{ transform: 'scale(2.2)', opacity: 0 }, { transform: 'scale(1)', opacity: 1 }], 320, { easing: 'ease-out' });
				await sleep(520); return; }
			if (e.what === 'Leech Seed' && e.mon) { const key = sideOf(e.mon), bed = seeds[key], k = key === 'you' ? L.ky : L.kn;
				if (e.on) { sfx('seed'); // seeds fly over from the other side, and the sprouts come up one after another
					const [fx0, fy0] = centre(key === 'you' ? 'net' : 'you'), [tx, ty] = centre(key);
					for (let i = 0; i < 3; i++) { const d = spawn('glint', '#8a6a45'); anim(d, [{ transform: at(fx0, fy0), opacity: 0 }, { transform: at((fx0 + tx) / 2, Math.min(fy0, ty) - k * 14), opacity: 1, offset: 0.5 }, { transform: at(tx + (i - 1) * k * 8, ty + k * 14), opacity: 1 }], 380, { delay: i * 60, easing: 'ease-in' }).then(() => d.remove()); }
					await sleep(380); seed(key); await Promise.all([...bed.children].map((img, i) => anim(img, [{ transform: 'scale(0.1)', opacity: 0 }, { transform: 'scale(1.25)', opacity: 1, offset: 0.7 }, { transform: 'scale(1)', opacity: 1 }], 300, { delay: i * 70, easing: 'ease-out', fill: 'backwards' })));
					sync(); await sleep(200); return; }
				if (!bed.hidden) await Promise.all([...bed.children].map((img, i) => anim(img, [{ transform: 'scale(1)', opacity: 1, filter: 'none' }, { transform: 'scale(0.3) translateY(60%)', opacity: 0, filter: 'grayscale(1) brightness(0.6)' }], 320, { delay: i * 40, easing: 'ease-in' }))); // freed: they wither
				sync(); await sleep(200); return;
			}
			if (e.what === 'Substitute' && e.mon) {
				const key = sideOf(e.mon), d = dolls[key];
				if (e.on) { // the Pokemon steps back and dims; the doll drops in front of it and lands with a puff
					sync(); sfx('subUp'); ring(key, '#d6dbe3', false);
					await anim(d, [{ transform: 'translateY(-70%)', opacity: 0, filter: 'brightness(2.4)' }, { transform: 'translateY(0)', opacity: 1, filter: 'brightness(1.6)', offset: 0.62 }, { transform: 'translateY(-7%)', opacity: 1, filter: 'brightness(1)', offset: 0.82 }, { transform: 'translateY(0)', opacity: 1, filter: 'brightness(1)' }], 420, { easing: 'ease-in' });
					await sleep(140);
				} else if (!d.hidden) { // it breaks: a white flash, a burst, and it is gone; the Pokemon comes forward
					sfx('subBreak'); burst(key, '#d6dbe3', false);
					await anim(d, [{ transform: 'scale(1)', opacity: 1, filter: 'brightness(1)' }, { transform: 'scale(1.12)', opacity: 1, filter: 'brightness(3) saturate(0)', offset: 0.35 }, { transform: 'scale(1.35)', opacity: 0, filter: 'brightness(3) saturate(0)' }], 340, { easing: 'ease-out' });
					sync(); await sleep(260);
				} else sync();
				return;
			}
			sync(); if (e.text) await sleep(480); return;
		}
		case 'cant': { const key = sideOf(e.mon); caption(e.text); shot = null; sfx('cant'); anim(imgs[key], [{ transform: 'translateX(0)' }, { transform: 'translateX(-2%)' }, { transform: 'translateX(2%)' }, { transform: 'translateX(-1%)' }, { transform: 'translateX(0)' }], 300); await sleep(560); return; }
		case 'note': {
			if (e.tag === 'crit' || e.tag === 'se' || e.tag === 'nve') { captionSub(e.text); if (e.tag === 'crit') critAt = performance.now(); await sleep(40); return; } // the hit lands with the words up
			if (e.tag === 'miss' && e.mon) { const key = sideOf(e.mon); sfx('miss'); captionSub(e.text); await anim(imgs[key], [{ transform: 'translateX(0)' }, { transform: `translateX(${key === 'net' ? 9 : -9}%)`, offset: 0.4 }, { transform: 'translateX(0)' }], 360); await sleep(260); return; }
			if (e.tag === 'sub' && e.mon) { // the doll takes the hit
				const key = sideOf(e.mon), d = dolls[key], k = (key === 'you' ? L.ky : L.kn) * 3 * (key === 'net' ? 1 : -1); captionSub(e.text); sfx('hitWeak'); burst(key, shot ? TYPE[shot.move.type] || '#fff' : '#fff', false);
				await anim(d, [{ filter: 'brightness(1)', transform: 'translate(0,0)' }, { filter: 'brightness(2.6) saturate(0.3)', transform: `translate(${k}px, ${-Math.abs(k) * 0.4}px)`, offset: 0.25 }, { filter: 'brightness(1)', transform: 'translate(0,0)' }], 320); await sleep(300); return;
			}
			if (e.replace) { caption(e.text); await sleep(300); return; }
			if (e.tag === 'fail' || e.tag === 'immune') sfx('fail');
			if (shot) captionSub(e.text); else caption(e.text);
			history(); await sleep(e.tag === 'ability' ? 380 : 460); return;
		}
		case 'text': caption(e.text); sync(); await sleep(620); return;
		case 'win': caption(e.text); sync(); snd.loop(''); snd.musicEnd(); /* the music stops the moment the battle is decided, as Showdown's does; our win or loss sounds in the quiet after it */ if (e.winner) sfx(e.winner === S.names[S.me] ? 'win' : 'loss'); await sleep(900); return;
		default: sync();
		}
	}

	// ---------- the end ----------
	// ---------- what PokeZero would have played in his place ----------
	// One quiet line under the bar, once his choice is locked and the engine has sent the network's answer from his
	// seat ({ options: [{ kind, name, p, choice }], top, played, forced }): its pick with its odds, and whether he
	// played the same. It says nothing before his choice is locked, and nothing where he had one thing to do.
	// an option's name: a move's own (a Hidden Power with its type), a switch with an arrow before the Pokémon
	const optName = (o) => `${o.kind === 'switch' ? '\u2192 ' : ''}${esc(o.kind === 'move' ? moveInfo(o.name).name : o.name)}`; // as plain words (a title)
	const optHtml = (o) => (o.kind === 'switch' ? `<span class="nb">\u2192\u00a0${esc(o.name)}</span>` : esc(moveInfo(o.name).name)); // on the page: the arrow and the name are one piece, never apart
	const odds = (p) => (p > 0 && p < 0.005 ? '<1%' : `${Math.round(p * 100)}%`); // odds as words: something it would almost never do is "<1%", not "0%"
	const pctOf = (o) => odds(o.p);
	let pickLive = false; /* whether the engine gives them during play: only then is there a chip, and only while a battle is on */
	function seat(s) {
		const box = el.seat; if (!s || !s.options || s.options.length < 2 || !s.options[s.top]) { box.hidden = true; box.innerHTML = ''; box.classList.remove('was'); return; }
		const top = s.options[s.top], mine = s.played === null || s.played === undefined ? null : s.options[s.played];
		box.dataset.same = mine ? String(s.played === s.top) : '';
		box.dataset.kind = s.forced ? 'send' : top.kind; // [phone] the phone's line is short and marks a switch with the tray's arrow (phone.css)
		// It speaks of a choice already made, in the past tense. Once the next request is up it also says which turn it
		// speaks of, a step dimmer (`was`), so that nothing on it can be taken for the choice now in hand.
		box.innerHTML = `<span class="lab when">Turn ${s.turn}</span><span class="lab">${s.forced ? 'PokeZero would have sent in' : top.kind === 'switch' ? 'PokeZero would have switched to' : 'PokeZero would have played'}</span><span class="pick"><b>${optName(top).replace('\u2192 ', '')}</b><span class="p">${pctOf(top)}</span></span>${!mine ? '' : s.played === s.top ? '<span class="same">as you did</span>' : `<span class="diff">you: ${s.forced ? optName(mine).replace('\u2192 ', '') : optName(mine)} <span class="p">${pctOf(mine)}</span></span>`}`;
		box.classList.toggle('was', pz.dataset.phase === 'choose');
		box.hidden = false; anim(box, [{ opacity: 0, transform: 'translateY(-5px)' }, { opacity: 1, transform: 'translateY(0)' }], 280, { easing: 'ease-out' });
	}

	// THE PLAY BREAKDOWN (breakdown.js; engine/README.md, "The breakdown"). After a battle, where the engine offers one:
	// each choice he locked against the network's pick in his place, by the expected chance of each, and the luck of
	// the turn. On the end screen it takes the place of the turning points and of the count of picks, and where it
	// stands the chart is drawn from his seat's figures, so that the end screen holds one kind of figure. Which
	// choices matched is known when the battle ends; the figures arrive one by one. Where there is none (not offered,
	// or a record without his seat's figures) the end screen is as it was.
	let bd = null;
	const RVM = { same: '<circle cx="6" cy="6" r="4" fill="none" stroke="currentColor" stroke-width="1.6"/>', close: '<circle cx="6" cy="6" r="2.3" fill="currentColor"/>', below: '<path d="M1.2 2.6h9.6L6 10.6z" fill="currentColor"/>', above: '<path d="M1.2 9.4h9.6L6 1.4z" fill="currentColor"/>', luck: '<path d="M6 1l5 5-5 5-5-5z" fill="none" stroke="currentColor" stroke-width="1.6"/>' };
	const rvMark = (k) => `<svg class="rvm" viewBox="0 0 12 12" aria-hidden="true">${RVM[k]}</svg>`, rvOn = () => BD.isOn(bd), rvPc = (v) => `${Math.round(v * 100)}%`, rvUp = (n) => (n >= 0 ? 'up' : 'dn');
	const rvTags = (e) => { const k = BD.kind(e); return `${k && k !== 'close' ? `<span class="rk ${k}">${rvMark(k)}<span class="lab">${BD.WORDS[k]}</span></span>` : ''}${BD.lucky(e) ? `<span class="rk luck">${rvMark('luck')}<span class="lab">${BD.WORDS.luck}</span></span>` : ''}`; };
	const rvWait = (e) => `<span class="wait" role="status">${e.state === 'working' ? 'working this out' : 'could not be worked out'}</span>`;
	// One choice: to win with his choice, to win with the pick, the difference (with its band where that is wide), the
	// luck (with what it was, where the engine names it). A chance to win is a large figure with a bar; how often the
	// network plays an option is the small figure in the lists under it.
	function rvBand(e) {
		if (e && BD.only(e)) return `<div class="rvb solo"><div class="c"><span class="v"><span class="nm">${optHtml(e.his)}</span><span class="solo">${BD.onlyWords(e)}</span></span></div></div>`; // one option: what it was and that it was the only one; no figure, grade or luck
		if (!e) return '<div class="rvb"></div>';
		const done = e.state === 'done', sh = BD.shown(e), L = sh.luck, why = BD.lucky(e) ? BD.luckWords(e.marks) : '', both = done && !e.matched && typeof e.expected.pick === 'number';
		const bar = (v) => `<span class="br"><u style="width:${(Math.max(0, Math.min(1, v)) * 100).toFixed(0)}%"></u></span>`, sg = (v) => `<span class="br sg"><u style="${v >= 0 ? 'left' : 'right'}:50%;width:${Math.min(50, Math.abs(v) * 100 / 30 * 50).toFixed(0)}%"></u></span>`;
		return `<div class="rvb"><div class="c"><span class="lab">To win with your choice</span><span class="v"><span class="nm">${optHtml(e.his)}</span>${done ? `<b>${rvPc(e.expected.his)}</b>${bar(e.expected.his)}` : rvWait(e)}</span></div>${e.matched ? '' : `<div class="c"><span class="lab">To win with its pick</span><span class="v"><span class="nm">${optHtml(e.pick)}</span>${both ? `<b>${rvPc(e.expected.pick)}</b>${bar(e.expected.pick)}` : ''}</span></div>`}${both ? `<div class="c"><span class="lab">Difference</span><span class="v"><b class="${rvUp(sh.worth)}">${BD.signed(sh.worth)}</b>${Math.round((e.within || 0) * 100) >= 3 ? `<span class="pm">\u00b1${Math.round(e.within * 100)}</span>` : ''}${sg(sh.worth / 100)}</span></div>` : ''}${L !== null ? `<div class="c"><span class="lab">Luck</span><span class="v"><b class="${rvUp(L)}">${BD.signed(L)}</b>${sg(L / 100)}${why ? `<span class="why">${why.split(', ').map((w) => `<span class="w1">${w}</span>`).join(', ')}</span>` : ''}</span></div>` : ''}</div>`; // [phone] each cause of the luck is a span of its own (the words are unchanged): a phone keeps each whole and breaks the line only between two
	}
	// a Pokemon he had to send in after the turn's move is a choice too: its figures stand in one line with its options
	const rvThen = (e) => `<span class="rvt">${e.state !== 'done' ? (e.matched ? '' : rvWait(e)) : `<span class="pr"><span class="lab">To win</span> <b>${rvPc(e.expected.his)}</b></span>${!e.matched && typeof e.expected.pick === 'number' ? ` <span class="pr"><span class="lab">its pick</span> <b>${rvPc(e.expected.pick)}</b></span> <b class="${rvUp(BD.shown(e).worth)}">${BD.signed(BD.shown(e).worth)}</b>` : ''}`}${rvTags(e)}</span>`;
	// the open turn, once it is drawn: the grade beside the turn's head, the band over its columns, and each list of
	// odds headed by what its figures are
	function rvInto(box, t) {
		if (!rvOn()) return; const dh = box.querySelector('.dh'), cols = box.querySelector('.cols'); if (!dh || !cols) return;
		const seats = end.seat.filter((p) => p.turn === t).sort((a, b) => a.decision - b.decision), mainSeat = seats.find((p) => !p.forced) || seats[0], of = BD.ofTurn(bd, t), by = (p) => of.find((e) => e.rqid === p.rqid);
		const main = (mainSeat && by(mainSeat)) || of[0];
		if (main) dh.querySelector('.grow').insertAdjacentHTML('beforebegin', rvTags(main));
		cols.insertAdjacentHTML('beforebegin', rvBand(main));
		const h1 = box.querySelector('.think.yours .lab2 > span'), h2 = box.querySelector('.think:not(.yours) > .lab'); if (h1) h1.innerHTML = 'In your place<span class="w"> it plays</span>'; if (h2) h2.innerHTML = 'On its side<span class="w"> it plays</span>'; /* .w: the words a heading gives up where its column is too narrow (fitHeads()) */
		const thens = box.querySelectorAll('.think.yours .then'); seats.filter((p) => p !== mainSeat).forEach((p, k) => { const e = by(p); if (e && e !== main && thens[k]) thens[k].insertAdjacentHTML('beforeend', ' ' + (BD.only(e) ? `<span class="rvt"><span class="solo">${BD.onlyWords(e)}</span></span>` : rvThen(e))); });
	}
	function rvDraw(only) {
		const over = el.over.querySelector('.over'), oh = el.over.querySelector('.over-h'), tp = el.over.querySelector('.over .tp'), box = el.over.querySelector('[data-el=detail]'); if (!over || !oh || !tp || !end) return;
		if (end.tpHtml === undefined) { end.tpHtml = tp.innerHTML; end.marksBot = end.marks; end.headBot = oh.firstElementChild.textContent; }
		let sum = oh.querySelector('[data-el=rvsum]'); if (!sum) { sum = document.createElement('span'); sum.className = 'rvs'; sum.dataset.el = 'rvsum'; oh.append(sum); }
		const on = rvOn(), agree = oh.querySelector('.agree'), sub = el.over.querySelector('.over .head p.sub');
		end.marks = on ? BD.seatMarks(bd, end.seat) : end.marksBot; const last = end.marks[end.marks.length - 1];
		oh.firstElementChild.textContent = on ? 'Your chance, seen from your seat' : end.headBot; if (sub) sub.textContent = on && last ? `From your seat, its last estimate was ${rvPc(last.chance)}.` : end.sub;
		over.classList.toggle('rv', on); tp.classList.toggle('rv', on); if (agree) agree.hidden = on;
		let sumHtml, tpHtml;
		if (!on) { sumHtml = bd && bd.failed && bd.failed !== 'off' ? '<span class="rvw" role="status">Your choices could not be worked out</span>' : ''; tpHtml = end.tpHtml; }
		else { const c = BD.counts(bd), one = (k, v, more = '') => `<span class="rk ${k}">${rvMark(k)}${BD.WORDS[k]} <b>${v}</b>${more}</span>`;
			// Matched is known when the battle ends, of the choices where he had more than one option; the others are
			// counted beside it, where there are any. A grade and luck are counted only once every choice is in, and one that
			// never came up is not listed: an empty grade is nothing wrong, and reads as nothing.
			sumHtml = `<span class="rvsum">${one('same', c.same, ` of <b>${c.n}</b>`)}${c.only ? `<span class="rk solo"><b>${c.only}</b> with no choice</span>` : ''}${bd.over ? `${c.below ? one('below', c.below) : ''}${c.above ? one('above', c.above) : ''}${c.luck ? one('luck', c.luck) : ''}${c.lost ? `<span class="rk lost"><b>${c.lost}</b> not worked out</span>` : ''}` : ''}</span>`;
			const cell = ({ e, k, n }) => { const what = k === 'luck' ? BD.luckWords(e.marks) : `${optName(e.his)}, its pick ${optName(e.pick)}`; return `<button type="button" data-turn="${e.turn}" data-kind="${k}"${what ? ` title="${what}"` : ''}><span class="k">${k === 'close' ? `<span class="lab">Turn ${e.turn}</span>` : `<span class="rk ${k}">${rvMark(k)}<span class="lab">${BD.WORDS[k]}</span></span><span class="lab tn">Turn ${e.turn}</span>`}<b class="${rvUp(n)}">${BD.signed(n)}</b></span><span class="p">${k === 'close' ? '' : `<span class="lab">Turn ${e.turn}</span> `}${what}</span></button>`; };
			const cs = bd.over ? BD.cells(bd) : [];
			tpHtml = !bd.over ? `<div class="rvw wide" role="status">Working out your choices <b>${c.n - c.busy}</b> of <b>${c.n}</b><span class="br"><u style="width:${(100 * (c.n - c.busy) / Math.max(1, c.n)).toFixed(0)}%"></u></span></div>`
				: cs.length ? cs.map(cell).join('') : `<p class="none wide">${!c.n ? '' : c.same === c.n ? 'Every choice was its pick, and luck moved no turn.' : 'No other choice could be worked out.'}</p>`; }
		if (sum.innerHTML !== sumHtml) sum.innerHTML = sumHtml; if (end.tpNow !== tpHtml) { tp.innerHTML = tpHtml; end.tpNow = tpHtml; }
		drawEnd();
		// the open turn is drawn again only where it changed, and a control in it keeps the focus
		if (box && (only === undefined || only === end.sel)) { const f = document.activeElement, step = f && box.contains(f) && f.dataset ? f.dataset.step : ''; detail(); if (step) { const again = box.querySelector(`[data-step="${step}"]`); if (again && !again.disabled) again.focus(); } }
		else for (const b of tp.querySelectorAll('button')) b.classList.toggle('on', Number(b.dataset.turn) === end.sel);
	}

	function finish(data) { // { headline, sub, marks, end, points: [{ mark, turn, d, text }], turns, policy: [{ turn, decision, options, chose, forced }], you, net, netSize }
		if (pz.dataset.phone) { if (el.toast.dataset.limit) clearToast(); phoneWarned = -1; } /* [phone] a phone's note of the turn limit is of a choice: it does not stand over the end frame (any other note that is up stays, placed for the frame); the next battle's turns are its own */
		end = data; bd = null; pz.dataset.phase = 'over'; team(false); setTapHurry(false); snd.loop(''); snd.musicEnd(); /* the weather's sound and the music end with the battle (a forfeit too) */
		el.histEnd.hidden = false; el.me.hidden = true; el.name.hidden = false; el.name.value = data.name; el.forfeit.hidden = true; el.fast.hidden = true; el.pick.hidden = true; el.again.hidden = false; el.board.hidden = !data.board; el.grow.hidden = false;
		const row = (list, size) => { let h = ''; for (let i = 0; i < size; i++) { const m = list[i]; h += m ? `<span class="m ${m.fainted ? 'out' : ''}"><img src="${sprite(m)}" alt="${esc(called(m))}${m.fainted ? ', fainted' : ''}"></span>` : `<span class="m q" role="img" aria-label="Not seen" title="Not seen">${BALL}</span>`; } return h; };
		const biggest = data.points.slice().sort((a, b) => Math.abs(b.d) - Math.abs(a.d))[0];
		// one figure for the whole game: of his decisions with more than one thing to do, how many were the network's own pick
		end.seat = data.seat || []; const judged = end.seat.filter((s) => s.options.length > 1 && s.played !== null && s.played !== undefined), same = judged.filter((s) => s.played === s.top).length;
		const agree = judged.length ? `<span class="agree">You played its pick <b>${same}</b> of <b>${judged.length}</b> times</span>` : '';
		end.sel = data.turns ? (biggest ? biggest.turn : data.turns) : 0;
		el.over.innerHTML = `<div class="over ${end.seat.length && data.policy.length ? 'both' : ''}"><div class="head"><div><div class="lab">${esc(data.kicker)}</div><h1>${esc(data.headline)}</h1><p class="sub">${esc(data.sub)}</p></div>
			<div class="final"><span class="lab">You</span><div class="rowf">${row(data.you, data.you.length)}</div><span class="lab">PokeZero</span><div class="rowf">${row(data.net, data.netSize)}</div></div></div>
			${data.marks.length ? `<div class="lab over-h"><span>Your chance, as the network saw it</span>${agree}</div><div class="big" data-el="big"></div>
			<div class="tp">${data.points.map((p, k) => `<button type="button" data-turn="${p.turn}"><span class="k"><i>${k + 1}</i><span class="lab">Turn ${p.turn}</span><b class="${p.d > 0 ? 'up' : 'dn'}">${p.d >= 0 ? '+' : '\u2212'}${Math.abs(Math.round(p.d * 100))}</b></span><span class="p">${esc(p.text)}</span></button>`).join('')}</div>` : ''}
			${end.sel ? '<div class="detail" data-el="detail"></div>' : ''}</div>`;
		drawChance(); drawEnd(); detail(); el.again.focus();
	}
	function drawEnd() { const big = el.over.querySelector('[data-el=big]'); if (!big || !end) return; const on = rvOn(), ov = big.closest('.over'); if (ov && (on || ov.classList.contains('tight'))) { ov.classList.remove('tight'); if (on && big.clientHeight < 120) ov.classList.add('tight'); } /* the play breakdown: where the chart would be thin, the cells under it give way first (one line each) */
		big.innerHTML = chart({ w: big.clientWidth, h: big.clientHeight, marks: end.marks, end: end.end, points: on ? [] : end.points, review: on ? bd.list.map((e, i) => ({ i, kind: BD.kind(e), luck: BD.lucky(e) })) : [], tips: on ? Object.fromEntries([...new Set(bd.list.map((e) => e.turn))].map((t) => [t, BD.tip(BD.ofTurn(bd, t)[0])])) : null, sel: end.sel, pick: true, turns: end.turns, stroke: 2.2, dot: 2.6, pad: { l: on ? 10 : 4, r: 44, t: 12, b: 22 } }); }
	// One turn of the finished battle: what happened in it and, where the engine has sent it, what the network thought
	// of each of its options there.
	function detail() {
		const box = el.over.querySelector('[data-el=detail]'); if (!box || !end || !end.sel) return;
		const t = end.sel, rows = S.history.filter((r) => r.turn === t), i = end.marks.findIndex((m) => m.turn === t), after = end.marks.find((m) => m.turn > t);
		const swing = i < 0 ? '' : `${Math.round(end.marks[i].chance * 100)}% \u2192 ${Math.round((after ? after.chance : end.end) * 100)}%`;
		const thought = end.policy.filter((p) => p.turn === t).sort((a, b) => a.decision - b.decision);
		// One decision: its moves in one column, its switches in the next, so nine options stand in five rows. A forced
		// switch after the turn's move is one line under it; alone in a turn, it is the decision.
		const opt = (p, o, k) => `<div class="opt ${k === p.chose ? 'c' : ''} ${k === p.you ? 'y' : ''} ${k === p.refused ? 'x' : ''}" title="${optName(o)}"><span>${k === p.you ? '<i class="yu">\u25B8</i>' : ''}${optHtml(o)}${k === p.refused ? ' <span class="lab">refused</span>' : ''}</span><span class="b"><u style="width:${Math.max(1, o.p * 100).toFixed(1)}%"></u></span><b>${odds(o.p)}</b></div>`;
		const columns = (p) => { const all = p.options.map((o, k) => ({ o, k })), moves = all.filter((x) => x.o.kind === 'move'), sw = all.filter((x) => x.o.kind !== 'move'), half = Math.ceil(sw.length / 2);
			const cols = moves.length ? [moves, sw] : [sw.slice(0, half), sw.slice(half)];
			return `<div class="opts">${cols.map((c) => `<div>${c.map((x) => opt(p, x.o, x.k)).join('')}</div>`).join('')}</div>`; };
		const then = (p) => `<p class="then"><span class="lab">Then<span class="x">, who to send in</span></span> ${p.options.map((o, k) => ({ o, k })).sort((x, y) => y.o.p - x.o.p).map((x) => `<span class="nb ${x.k === p.chose ? 'c' : ''} ${x.k === p.you ? 'y' : ''}">${esc(x.o.name)} ${odds(x.o.p)}${x.k === p.you ? ' <span class="lab you">you</span>' : ''}</span>`).join(' \u00b7 ')}</p>`;
		const main = thought.find((p) => !p.forced) || thought[0];
		const right = !end.policy.length ? '' : `<div class="think"><div class="lab">Its own options</div>${main ? columns(main) + thought.filter((p) => p !== main).map(then).join('') : '<p class="none">It had no choice to make this turn.</p>'}</div>`;
		// His own decisions of the same turn, as the network would have played them from his seat: its pick marked as the
		// bot's own is, and the one he played marked "you". They stand beside the bot's.
		const seats = end.seat.filter((p) => p.turn === t).sort((a, b) => a.decision - b.decision).map((p) => ({ ...p, chose: p.top, you: p.played, mine: true })), mainSeat = seats.find((p) => !p.forced) || seats[0];
		const yours = !end.seat.length ? '' : `<div class="think yours"><div class="lab lab2"><span><span class="w">Its pick </span>in your place</span>${mainSeat ? '<span class="you">\u25B8 played</span>' : ''}</div>${mainSeat ? columns(mainSeat) + seats.filter((p) => p !== mainSeat).map(then).join('') : '<p class="none">You had no choice to make this turn.</p>'}</div>`;
		box.classList.toggle('wide', !right && !yours); box.classList.toggle('three', !!right && !!yours);
		box.innerHTML = `<div class="dh"><span class="t">Turn ${t}</span><span class="lab">${swing ? 'Your chance <span class="swing">' + swing + '</span>' : '' /* [phone] the two figures in a span of their own: a phone sets them whole on a second line; the words are unchanged */}</span><span class="grow"></span><button type="button" class="chip" data-step="-1" aria-label="The turn before" ${t <= 1 ? 'disabled' : ''}>\u2190</button><span class="lab">${t} of ${end.turns}</span><button type="button" class="chip" data-step="1" aria-label="The turn after" ${t >= end.turns ? 'disabled' : ''}>\u2192</button></div>
			<div class="cols"><div class="lines">${rows.map(rowHtml).join('') || '<p class="none">Nothing happened.</p>'}</div>${yours}${right}</div>`;
		for (const b of el.over.querySelectorAll('.tp button')) b.classList.toggle('on', Number(b.dataset.turn) === t);
		rvInto(box, t); fitHeads(box);
	}
	// THE HEADINGS OVER THE TWO LISTS. "In your place it plays  ▸ played" is a heading's words and the key to the mark
	// beside his choice. The words are never broken and the heading keeps to one line: where the words and the key do
	// not fit their column together, the headings say it in fewer words ("In your place", "On its side": the spans
	// .w are put away). Only if that is still too wide does the key stand under the words, the other list's heading
	// then given the same height so that the two lists start level; and only in a column too narrow for the words alone
	// may they take a second line (none is cut). By measure, at every drawing of a turn and at every change of width.
	// A block of options taller than its room (a long list of who to send in beside the open panel, its figures on a second line): the rows stand closer; then the list's label says less; and only then does the block scroll, as the turn's lines do. Nothing is cut.
	function fitRoom(box) { const blocks = [...box.querySelectorAll('.think')], tall = () => blocks.some((t) => t.scrollHeight > t.clientHeight + 1); box.classList.remove('dense', 'brief'); for (const t of blocks) t.classList.remove('scroll'); if (pz.dataset.phone) return; /* a phone lays an opened turn out its own way */
		if (tall()) box.classList.add('dense'); if (tall()) box.classList.add('brief'); if (tall()) for (const t of blocks) if (t.scrollHeight > t.clientHeight + 1) t.classList.add('scroll'); }
	// The turn's lines scroll where they are more than their column holds. By measure: a fade at the foot while more lies below, and at the head once more lies above; and the column can then be reached by the keyboard (its arrows, Page Down, Home and End scroll it).
	function fitLines(l) { if (!l) return; const more = !pz.dataset.phone && l.scrollHeight > l.clientHeight + 1, below = more && l.scrollHeight - l.scrollTop - l.clientHeight > 1, above = more && l.scrollTop > 1; /* a phone does not clip the lines: the opened turn itself scrolls */
		l.classList.toggle('below', below); l.classList.toggle('above', above); if (more) { l.tabIndex = 0; l.setAttribute('role', 'group'); l.setAttribute('aria-label', 'What happened this turn'); } else { l.removeAttribute('tabindex'); l.removeAttribute('role'); l.removeAttribute('aria-label'); } }
	el.over.addEventListener('scroll', (ev) => { if (ev.target.classList && ev.target.classList.contains('lines')) fitLines(ev.target); }, true);
	function fitHeads(box) { fitWords(box); fitRoom(box); fitLines(box.querySelector('.lines')); }
	function fitWords(box) { box.classList.remove('headshort', 'headwrap'); const l2 = box.querySelector('.think.yours > .lab2'), h2 = box.querySelector('.think:not(.yours) > .lab'); if (h2) h2.style.minHeight = ''; if (!l2) return;
		const sp = l2.querySelector('span'), key = l2.querySelector('.you'), wide = () => sp.getBoundingClientRect().width > l2.getBoundingClientRect().width + 0.5, under = () => !!key && key.getBoundingClientRect().top > sp.getBoundingClientRect().bottom - 2;
		if (under() || wide()) box.classList.add('headshort'); if (wide()) box.classList.add('headwrap');
		if (h2 && l2.offsetHeight > h2.offsetHeight + 1) h2.style.minHeight = l2.getBoundingClientRect().height.toFixed(2) + 'px'; }
	function selectTurn(t) { if (!end || !end.turns) return; end.sel = Math.max(1, Math.min(end.turns, t)); drawEnd(); detail(); }
	el.over.addEventListener('click', (ev) => {
		const pick = ev.target.closest('[data-turn]'), step = ev.target.closest('[data-step]');
		if (pick) selectTurn(Number(pick.dataset.turn)); else if (step && !step.disabled) selectTurn(end.sel + Number(step.dataset.step));
	});
	function message(text, actions = [], why = '') { el.msg.innerHTML = text ? `<div class="msg"><p>${esc(text)}</p>${why ? `<p class="why">${esc(why.length > 300 ? why.slice(0, 299) + '\u2026' : why)}</p>` : ''}${actions.map((a, i) => `<button type="button" class="btn ${i ? '' : 'primary'}" data-i="${i}">${esc(a.label)}</button>`).join(' ')}</div>` : ''; el.msg.onclick = (ev) => { const b = ev.target.closest('button'); if (b) actions[Number(b.dataset.i)].run(); }; }

	// ---------- the bar ----------
	el.sound.addEventListener('click', () => { if (!soundOn) on.sound(); else soundOpen(el.soundPop.hidden); });
	el.soundPop.addEventListener('input', (ev) => { const key = ev.target.dataset.level; if (!key) return; const v = Number(ev.target.value); el.soundPop.querySelector(`[data-n=${key}]`).textContent = lvl(v); if (key === 'music') on.musicLevel(v); else on.effectsLevel(v); }); // the panel is not drawn again while he drags
	// When the effects' level is let go at a new figure, one ordinary hit sounds at it: nothing else would say what was set
	// while he chooses. Not while he drags, not when the figure is the one it was, and not at nothing.
	el.soundPop.addEventListener('change', (ev) => { if (ev.target.dataset.level !== 'effects') return; const v = Number(ev.target.value), t = performance.now(); if (v === heardAt) return; heardAt = v; if (v > 0 && t - sampled > 180) { sampled = t; snd.play('hit'); } });
	el.soundPop.addEventListener('click', (ev) => { const b = ev.target.closest('[data-music-set]'); if (b) on.musicSet(b.dataset.musicSet); else if (ev.target.closest('[data-sound=off]')) { on.sound(); el.sound.focus({ preventScroll: true }); } });
	pz.addEventListener('pointerdown', (ev) => { if (!el.soundPop.hidden && !ev.target.closest('.soundpop, [data-el=sound]')) soundOpen(false); }, true);
	// [phone] Sound, Fast and Forfeit stand under one chip where the bar has no room for them
	function more(open) { const now = open === undefined ? pz.dataset.more !== 'open' : open; pz.dataset.more = now ? 'open' : 'shut'; el.more.setAttribute('aria-expanded', String(now)); }
	el.more.addEventListener('click', () => more());
	for (const b of [el.board, el.modelBtn]) b.addEventListener('click', () => more(false)); // [phone] under Menu on a phone: what each opens takes the screen, so the menu is put away
	el.sound.addEventListener('click', () => { if (!el.soundPop.hidden) more(false); }); // [phone] and so is it when Sound's panel comes up (it stands where the menu was); a press that only turns sound on leaves the menu up
	new MutationObserver((ms) => { if (pz.dataset.more === 'open' && /^(over|first|load)$/.test(pz.dataset.phase) && ms.some((m) => m.oldValue !== pz.dataset.phase)) more(false); }).observe(pz, { attributes: true, attributeFilter: ['data-phase'], attributeOldValue: true }); // [phone] a battle given up from under the chip ends with the chip shut, not lying open over the end
	for (const a of [el.credits, el.about, el.homeRow]) a.addEventListener('click', () => setTimeout(() => more(false), 0)); // [phone] on a phone the ways out (the page's home, About, the credits) are the Menu's last rows: the Menu is shut behind a press on one
	el.fast.addEventListener('click', () => on.fast());
	el.pick.addEventListener('click', () => on.pick());
	el.forfeit.addEventListener('click', () => {
		if (el.forfeit.classList.contains('armed')) { clearTimeout(forfeitTimer); el.forfeit.classList.remove('armed'); el.forfeit.textContent = giveUp; on.forfeit(); return; }
		el.forfeit.classList.add('armed'); el.forfeit.textContent = `${giveUp}? Press again`; forfeitTimer = setTimeout(() => { el.forfeit.classList.remove('armed'); el.forfeit.textContent = giveUp; }, 4000);
	});
	el.again.addEventListener('click', () => on.again(el.name.value));
	el.name.addEventListener('keydown', (ev) => { if (ev.key !== 'Enter') return; if (pz.dataset.phase === 'first') el.name.blur(); else on.again(el.name.value); });
	el.name.addEventListener('blur', () => layout()); // [phone] the arrangement is held while the keyboard is up; it is looked at again when it goes
	el.board.addEventListener('click', () => on.board());
	el.name.addEventListener('change', () => { if (pz.dataset.phase === 'first') on.rename(el.name.value); });

	return {
		numberTest(key, text, cls) { number(key, text, cls); offPlate(key); }, // [phone] for the proof: a figure made as a turn makes one
		el: pz,
		reset(state, more) {
			S = state; request = null; reqPair = null; marks = []; end = null; shows = more.shows; framed = false; shot = null; shown.net = shown.you = null; histTurn = -1; histTurnEl = null; stick = true;
			seat(null); snd.loop(''); snd.hush(); snd.musicEnd(0.2); firstMons = null; el.first.innerHTML = ''; modal(''); el.hist.innerHTML = ''; el.over.innerHTML = ''; el.tray.innerHTML = ''; el.pips.innerHTML = ''; fx.innerHTML = ''; el.nums.innerHTML = ''; message(''); team(false); clearToast(); caption('');
			for (const key of ['net', 'you']) { seeds[key].hidden = true; holds[key].hidden = true; holds[key].dataset.kind = ''; panes[key].innerHTML = ''; spikeBeds[key].innerHTML = ''; spikeBeds[key].dataset.n = '0'; imgs[key].hidden = true; shades[key].hidden = true; imgs[key].dataset.src = ''; doll(key, null); pads[key].classList.add('empty'); huds[key].classList.add('gone'); }
			el.me.hidden = false; el.me.textContent = more.name; el.name.hidden = true; el.namewhy.textContent = ''; el.again.textContent = 'Play again'; el.forfeit.hidden = false; el.fast.hidden = false; el.pick.hidden = !pickLive; el.again.hidden = true; el.board.hidden = true; el.boardBtn.hidden = !boardOn; el.grow.hidden = true; el.turn.textContent = '';
			wxLayers = []; el.histEnd.hidden = true; setTapHurry(false); pz.dataset.phase = 'load'; pz.dataset.weather = ''; pz.dataset.cine = 'off'; pz.style.setProperty('--letter', '0%'); world.style.transform = '';
			setSkipping(false); layout();
		},
		phase(p) { pz.dataset.phase = p; if (p === 'play' && (!el.toast.classList.contains('calm') || el.toast.dataset.help || el.toast.dataset.limit /* [phone] a phone's note of the turn limit is of the choice: it goes when the turn plays */)) clearToast(); if (p === 'over') wxSet(null); /* at the end the weather's marks stop: nothing moves behind the end frame */ }, getPhase: () => pz.dataset.phase,
		note(text) { toast(text, true); }, // a line the engine wants said once, quietly
		noteStay(text) { kept = String(text || ''); keptSeen = pz.dataset.phase === 'choose'; if (kept) keptSay(); }, // a quiet note that is not timed: it stays until his next choice
		// A strip that is coming down keeps its elements: where the strip that stands is this download's own (the same
		// network, total and words), only its figure and its bar's width are changed, and true is returned; so a press that
		// goes down on its button and comes up after more has come is still a press (progress comes many times a second).
		progressKeep(line, s) { const dl = line && s && s.mode === 'progress' ? el.first.querySelector('.dlbox .dl[data-strip]') : null; if (!dl || dl.dataset.strip !== stripKey(line, s)) return false; const p = progressOf(line, s), n = dl.querySelector('.n b'), bar = dl.querySelector('.pb i'); if (!n || !bar) return false; if (n.textContent !== p.got) n.textContent = p.got; if (bar.style.width !== p.width) bar.style.width = p.width; return true; },
		present, chosen, canSwitch, toast, refusedWhy, retold: history, caption, play, release, sync, sheet, team, filter, finish, message, layout,
		// the first screen, the model's panels and the leaderboard's sheet
		first, modal, board,
		ask(name, s) { ask(name, s); }, nameGames(name, games) { nameLine(name, games); }, focusPlay() { askGone(); el.first.querySelector('[data-play]')?.focus(); },
		offer(line, s) { modal(offerHtml(line, s)); }, models(lines, using, s) { modal(modelsHtml(lines, using, s)); if (pz.dataset.phone) phoneList(el.modal, lines); /* [phone] what a download costs and keeps, said before it */ },
		progress(line, s) { const d = el.first.querySelector('.go'); if (!d) return; let box = el.first.querySelector('.dlbox'); if (!line) { box?.remove(); if (pz.dataset.phone) placeFirst(); return; } if (!box) { box = document.createElement('div'); box.className = 'dlbox'; box.addEventListener('click', (ev) => { const b = ev.target.closest('[data-model]'); if (b) on.model(b.dataset.model, b.dataset.id, 'strip'); }); d.before(box); } box.innerHTML = offerHtml(line, s); if (pz.dataset.phone) placeFirst(); }, // [phone] the six are placed again as the strip's place is filled or emptied: a line that says what is new keeps Play, and in three rows the rows give it its height
		// Before a choice of his has been taken there is nothing to give up (on an engine that says so): the control is "Leave"
		setLeave(yes) { giveUp = yes ? 'Leave' : 'Forfeit'; if (!el.forfeit.classList.contains('armed')) el.forfeit.textContent = giveUp; },
		// The opposing team in a place of its own, off the plate ('strip': along the top of the scene on their side;
		// 'column': down the scene's far edge), and both plates slimmed. '' is as it was: the six under the plate.
		// the page's credits: a link in the first screen's lower corner, only where the page gave their address
		setCredits(at) { el.credits.hidden = !at; if (at) el.credits.href = at; else el.credits.removeAttribute('href'); if (!el.about.hidden && at) pz.dataset.links = 'both'; else delete pz.dataset.links; fitAbout(); },
		// about the game: a second link beside the credits', to the page the page names (options.about), in a new tab
		setAbout(at) { el.about.hidden = !at; if (at) el.about.href = at; else el.about.removeAttribute('href'); if (!el.credits.hidden && at) pz.dataset.links = 'both'; else delete pz.dataset.links; fitAbout(); },
		// the wordmark is the way back to the page's home, where the page names one (options.home): followed in this tab.
		// The same link stands ready as a row (homeRow) for a screen that puts the wordmark away; a desk never shows it.
		setHome(to) { const t = el.title, row = el.homeRow; if (to && to.href) { t.href = to.href; t.title = to.label; t.setAttribute('aria-label', `PokeZero: ${to.label}`); row.href = to.href; row.textContent = to.row; row.hidden = false; } else { for (const a of ['href', 'title', 'aria-label']) t.removeAttribute(a); row.removeAttribute('href'); row.textContent = ''; row.hidden = true; } },
		setFoe(mode) { foeWanted = mode === false || mode === '' || mode === 'plate' ? '' : 'column'; layout(); },
		setBoard(yes) { boardOn = !!yes; el.histTabs.innerHTML = tabsHtml('hist', boardOn); el.boardBtn.hidden = !boardOn || pz.dataset.phase === 'first' || pz.dataset.phase === 'over'; if (pz.dataset.phase === 'first') el.board.hidden = !boardOn; },
		// The bar's chip for the model that plays: its lineage's name and what its checkpoint is called. Where the checkpoint has a TITLE and the lineage's name is the bar's own ("PokeZero", at its left end), the chip says the title alone: the name is not said twice, and the room goes to "Your chance". With no list to open it is a label, not a control.
		setModel(line, list = true, choice = false, mark = '') { el.modelBtn.hidden = !line; el.modelBtn.disabled = !list; if (!line) return; /* choice: the list holds more than one network: the chip carries a mark that it opens one */ const id = playing(line), called = titleOf(line, id), alone = called !== id && line.name === pz.querySelector('.top .title').textContent;
			el.modelBtn.innerHTML = `${alone ? '' : esc(line.name) + ' '}<span class="ck">${esc(called)}</span>${list && choice ? '<span class="car" aria-hidden="true"></span>' : ''}${mark ? `<span class="nwm">${esc(mark)}</span>` : ''}`; el.modelBtn.classList.toggle('alone', alone); el.modelBtn.setAttribute('aria-label', `${line.name} ${called}${list && choice ? ': choose a network' : ''}${mark ? ` \u00b7 ${mark} in the list` : ''}`); }, // mark: the count of what is new in the list, after the caret
		setWhere(w) { el.where.textContent = w.label || w.words; el.where.classList.toggle('dev', !!w.dev); el.where.hidden = !w.words; },
		isModalOpen: () => pz.dataset.modal === 'open', isBoardOpen: () => pz.dataset.sheet === 'open' && pz.dataset.sheetkind === 'board',
		stepTurn(n) { if (end && end.sel) selectTurn(end.sel + n); },
		isPhone: () => !!pz.dataset.phone, /* the phone's arrangement is on (it sets data-phone from the screen's own measure) */
		isTeamOpen: () => teamOpen, isSheetOpen: () => pz.dataset.sheet === 'open',
		chance(list, when) { marks = list; shows = when; drawChance(); },
		askName(current, why) { end = null; el.histEnd.hidden = true; pz.dataset.phase = 'over'; el.over.innerHTML = ''; el.me.hidden = true; el.name.hidden = false; el.name.value = current; el.namewhy.textContent = why; el.forfeit.hidden = true; el.fast.hidden = true; el.pick.hidden = true; el.again.hidden = false; el.again.textContent = 'Battle'; el.grow.hidden = false; caption(''); drawChance(); el.name.focus(); el.name.select(); },
		setName(text) { el.me.textContent = text; },
		// The chip really turns it on and off. On: the audio context is made or woken (a press allows it), his team's
		// cries are fetched, and a weather that is up is heard. Off: nothing sounds and nothing is made.
		setMusic(level, given, sets, setId) { const redraw = sets && (sets.length !== musicSets.length || setId !== musicSet); const had = musicGiven; musicNow = level; musicGiven = !!given; if (sets) { musicSets = sets; musicSet = setId; } snd.musicLevel(musicLaw(level)); if ((redraw || had !== musicGiven) && !el.soundPop.hidden) soundDraw(); },
		// the effects' level, his 0 to 100 by the same law as the music's: 100 is the loudness they have always had
		setEffects(level) { fxNow = level; snd.effectsLevel(musicLaw(level)); if (level > 0 && soundOn && S) for (const side of Object.values(S.sides)) snd.prime(side.mons.map(cryName)); },
		soundOpen, isSoundOpen: () => !el.soundPop.hidden,
		// resolves when the tray has stopped moving and stands inside the window: only then can it be pressed (it waits while the page is hidden)
		traySteady: () => new Promise((resolve) => { let last = '', n = 0; const t0 = performance.now(), tick = () => { const r = el.tray.getBoundingClientRect(), b = el.tray.querySelector('[data-move], [data-switch]'), q = b ? b.getBoundingClientRect() : r, key = `${Math.round(q.top)},${Math.round(q.left)},${Math.round(r.top)}`, inside = q.height > 0 && q.bottom <= window.innerHeight + 1 && q.top >= 0; n = key === last && inside ? n + 1 : 0; last = key; if (n >= 2 || performance.now() - t0 > 2000) resolve(); else requestAnimationFrame(tick); }; requestAnimationFrame(tick); }),
		setTrack(track) { snd.music(track); }, soundMeter: () => snd.meter(), setMusicBy(mode) { snd.setMusicBy(mode); }, musicEnd() { snd.musicEnd(); },
		setSound(onNow) { soundOn = !!onNow; if (!soundOn) soundOpen(false); el.sound.textContent = onNow ? 'Sound on' : 'Sound off'; el.sound.setAttribute('aria-pressed', String(onNow));
			return snd.setOn(onNow).then(() => { if (onNow && S) { for (const side of Object.values(S.sides)) snd.prime(side.mons.map(cryName)); snd.loop(pz.dataset.phase !== 'over' ? S.weather : ''); } }); },
		sound: () => ({ ...snd.state(), asked: asked.slice(), log: snd.log.map((x) => x.name) }), soundTap: () => snd.tap(), soundTest: (name, more = {}) => (name === 'cry' || name === 'cry-faint' ? snd.cry(more.name, { faint: name === 'cry-faint' }) : snd.play(name, more)), /* one sound by its name, for measuring levels */
		setStats(mode) { pz.dataset.stats = mode === 'all' ? 'all' : 'speed'; },
		setLayout(name) { pz.dataset.layout = name; layout(); },
		// the place and the hour this battle stands in ({ place, hour }, from terrain.js); null leaves the plain dark ground
		setScene(s) { scene = isScene(s) ? { place: s.place, hour: s.hour } : null; terrKey = ''; if (!scene) { delete pz.dataset.terrain; for (const c of terr) c.classList.remove('on', 'under'); } else paint(false); },
		getScene: () => (scene && pz.dataset.terrain === 'on' ? { ...scene } : null),
		// for the development page and the proof: stand that picture in that place, as if that Pokemon had come in
		poseFirst(names) { firstPose = names; const ims = [...el.first.querySelectorAll('.fm > img')]; ims.forEach((im, i) => { if (names[i]) im.src = spriteUrl(names[i], false); }); placeFirst(); return Promise.all(ims.map((im) => im.decode().catch(() => {}))); }, // [phone] development: stand any six pictures in the first screen's places
		pose(key, name) { const k = key === 'you' ? 'you' : 'net', img = imgs[k]; stood[k] = name; stand(k); img.dataset.src = ''; img.style.visibility = ''; img.src = spriteUrl(name, k === 'you'); img.hidden = false; shades[k].hidden = false; return img.decode().catch(() => {}); }, // a name for the arrangement, for a stylesheet to hang another one on
		// development, for a proof to measure: a critical hit's star held still at a given first frame, with the camera pushed in on its Pokemon by `scale`; 0 puts both back. Its size is the real star's.
		// the play breakdown: one event of the engine's stream (null: none). Drawn on the end screen as it arrives.
		breakdown(ev) { const was = bd; bd = BD.take(bd, ev); if (bd !== was && end && pz.dataset.phase === 'over') rvDraw(ev && ev.type === 'entry' && ev.entry ? ev.entry.turn : undefined); },
		critPose(key, scale, first) { for (const d of fx.querySelectorAll('.star.posed')) d.remove(); world.style.transition = 'none'; if (!scale) { world.style.transform = ''; return; }
			const k = key === 'you' ? 'you' : 'net', [x, y] = centre(k); star(k); const real = fx.querySelector('.star:not(.posed)'), side = real ? parseFloat(real.style.width) : 0; for (const d of fx.querySelectorAll('.star:not(.posed)')) for (const a of d.getAnimations()) a.finish();
			world.style.transformOrigin = `${x}px ${y}px`; world.style.transform = `scale(${scale})`; const d = spawn('star posed', '', CRIT_STAR); d.style.width = d.style.height = `${side}px`; d.style.margin = `${-side / 2}px 0 0 ${-side / 2}px`; d.style.transform = at(x, y, first); d.style.opacity = '1'; return { side, full: starFull(k) }; },
		seat,
		/* the chip that turns the line on and off; `live` false where the engine does not give it during play: then there is no chip */
		setPick(onNow, live) { if (live !== undefined) { pickLive = !!live; el.pick.hidden = !live || pz.dataset.phase === 'over'; } el.pick.innerHTML = `${onNow ? 'Its pick on' : 'Its pick off'}<span class="keycap">P</span>`; el.pick.setAttribute('aria-pressed', String(onNow)); if (!onNow) seat(null); },
		setFast(onNow) { fast = onNow; el.fast.innerHTML = `${onNow ? 'Fast on' : 'Fast off'}<span class="keycap">F</span>`; el.fast.setAttribute('aria-pressed', String(onNow)); },
		setHurry(onNow) { hurry = onNow; },
		skip(yes) { setSkipping(yes); },
		isSkipping: () => skipping,
		focusBench() { const b = [...el.tray.querySelectorAll('.sw:not(.out)')][0]; if (b) b.focus(); return !!b; },
		focusMoves() { const b = el.tray.querySelector('.move:not(:disabled)'); if (b) b.focus(); },
		weatherCost: () => ({ ...wxCost, layers: wxLayers.length, marks: wxLayers.reduce((n, l) => n + l.p.length, 0), running: !!wxRaf }),
		destroy() { document.removeEventListener('visibilitychange', wxWake); cancelAnimationFrame(wxRaf); wxLayers = []; observer.disconnect(); lineObserver.disconnect(); chanceObserver.disconnect(); trayObserver.disconnect(); setSkipping(true); clearTimeout(toastTimer); clearTimeout(forfeitTimer); root.innerHTML = ''; },
	};
}

export { turningPoints };
