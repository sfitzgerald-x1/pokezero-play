// extras.js : what the page notes of a battle that cannot be worked out again from its seeds and its inputs, and
// sends with the finished game (the host keeps it exactly as its own list allows, and nothing else):
//   how long the visitor took over each of his choices, and whether the page was hidden meanwhile;
//   whether "its pick" was on when he chose (he had been shown the network's pick for his earlier choices);
//   what the page was set to show of the network's thinking; the page's build; the simulator's sha256 it checked;
//   whether the battle was brought back after a reload, and at which of his choices;
//   how many times this device began a battle from this deal, how many times he left it before a first choice,
//   and how far an earlier beginning of it had got.
// NOTHING ABOUT THE DEVICE OR THE PERSON IS NOTED: no screen, no agent, no address.
// ONE THING TELLS A BROWSER APART, and only where the site's options ask for it (`device: true`): a key made once at
// random (deviceKey(): 128 bits from the browser's own generator, 32 hex digits), kept in this browser's storage as
// "pz-device" and sent with a finished game and with nothing else. It is never shown and never put in an address.
// A browser that keeps nothing has none; clearing the site's data makes a new one.
//
// THE CLOCK. A screen that says when a request's controls are on show (it calls `controls({ rqid, shown, at })`,
// `at` being Date.now(): true when the tray for that request can be pressed, false while it is covered, true again
// when it is back) gives each choice its time ON SHOW and its time covered: the game then says `clock: "controls"`.
// With a screen that says nothing, a choice's time runs from the request REACHING THE PAGE (the screen may still
// be playing the turn before it) to the choice being made: `clock: "request"`. Both are noted where both are
// known, and one game is sent by one clock: "controls" only if every one of its times has it. The notes of a battle in hand are kept on the device (localStorage,
// "pz-notes-" and the battle's id) so that a reload does not lose them; they are deleted when the game has been
// handed over, and after thirty days whatever became of it.
//
// noting({ id, resumed, shows, build, sim, pickOn }) -> { request(rqid), refused(), controls(e), choose(choice, rqid), left(), extras(mine), done() }
const KEY = 'pz-notes-', DAYS = 30, MS_MAX = 86400000, RESUMED_MAX = 64, CHOICE = /^(move|switch) [a-z0-9 ]{1,40}$/i;
const SHOWN = ['live', 'locked', 'after', 'never'], SHOWS = ['chance', 'seat', 'policy', 'beliefs', 'time'];

const DEVICE = /^[0-9a-f]{32}$/;
// The browser's key: the one kept, or a new one made and kept now. "" where it cannot be kept (a key that would be
// another at every load says nothing, so none is sent).
export function deviceKey(storage = (() => { try { return globalThis.localStorage || null; } catch { return null; } })(), random = (n) => globalThis.crypto.getRandomValues(new Uint8Array(n))) {
	try {
		let key = storage.getItem('pz-device');
		if (!DEVICE.test(key || '')) { key = Array.from(random(16), (b) => b.toString(16).padStart(2, '0')).join(''); storage.setItem('pz-device', key); }
		return DEVICE.test(key) && storage.getItem('pz-device') === key ? key : '';
	} catch { return ''; }
}

export function noting({ id, resumed = false, shows = {}, build = '', sim = '', device = '', pickOn = () => false,
	storage = (() => { try { return globalThis.localStorage || null; } catch { return null; } })(), now = () => performance.now(), clock = () => Date.now(), doc = globalThis.document || null }) {
	const key = KEY + id;
	const read = () => { try { const n = JSON.parse(storage.getItem(key)); return n && n.v === 1 && Array.isArray(n.think) && Array.isArray(n.resumed) ? n : null; } catch { return null; } };
	const save = () => { try { storage.setItem(key, JSON.stringify(n)); } catch { /* no room, or none allowed: the notes live as long as the page does */ } };
	try { for (let i = storage.length - 1; i >= 0; i -= 1) { const k = storage.key(i); if (k && k.startsWith(KEY) && k !== key) { let t = 0; try { t = JSON.parse(storage.getItem(k)).t || 0; } catch { /* not ours */ } if (clock() - t > DAYS * 86400000) storage.removeItem(k); } } } catch { /* nothing to tidy */ }
	let n = read() || { v: 1, t: clock(), k: 0, think: [], resumed: [], opened: 0, left: 0, before: 0 };
	if (resumed) { if (n.resumed.length < RESUMED_MAX) n.resumed.push(n.k); }
	else { n.before = Math.max(n.before || 0, n.k); n.k = 0; n.think = []; n.resumed = []; n.opened += 1; }   // begun (again) from its first line
	n.t = clock(); save();
	let open = null, since = null, hidden = false, ctl = null; // ctl: the open request's controls as the screen told them: { on, shown, off, covered }
	const ms = (x) => Math.max(0, Math.min(MS_MAX, Math.round(x)));
	const watch = () => { if (since !== null && doc && doc.hidden) hidden = true; };
	if (doc && doc.addEventListener) doc.addEventListener('visibilitychange', watch);
	const start = () => { since = now(); hidden = !!(doc && doc.hidden); ctl = null; };
	return {
		request(rqid) { open = rqid; start(); },
		refused() { start(); },   // (the same request stands, and the time of his next choice runs from here)
		// The screen's word on the open request's controls. Stretches on show and stretches covered are added up.
		controls(e) {
			if (!e || e.rqid !== open || typeof e.at !== 'number') return;
			if (!ctl) ctl = { on: null, shown: 0, off: null, covered: 0 };
			if (e.shown) { if (ctl.off !== null) { ctl.covered += Math.max(0, e.at - ctl.off); ctl.off = null; } if (ctl.on === null) ctl.on = e.at; }
			else { if (ctl.on !== null) { ctl.shown += Math.max(0, e.at - ctl.on); ctl.on = null; } if (ctl.off === null) ctl.off = e.at; }
		},
		// Counted exactly as the engine takes it: a choice for the request that is open, of a kind it sends on.
		choose(choice, rqid) {
			if (rqid !== open || (!CHOICE.test(String(choice)) && choice !== 'default')) return;
			if (since !== null) {
				const t = [n.k, ms(now() - since), hidden ? 1 : 0, pickOn() ? 1 : 0], at = clock();
				// (by the screen's clock too, where it spoke of this request: on show, then covered)
				if (ctl) t.push(ms(ctl.shown + (ctl.on !== null ? at - ctl.on : 0)), ms(ctl.covered + (ctl.off !== null ? at - ctl.off : 0)));
				n.think.push(t);
			}
			n.k += 1; since = null; ctl = null; save();
		},
		left() { n.left += 1; n.k = 0; n.think = []; n.resumed = []; save(); },
		// What goes with the game. `mine`: how many inputs of his the record holds; a note that does not fit them
		// is left out (the notes are the page's own count, the record is the simulator's: the record wins).
		extras(mine) {
			const x = { v: 1 };
			if (/^[0-9a-f]{7,40}$/.test(build)) x.build = build;
			if (/^[0-9a-f]{64}$/.test(sim)) x.sim = sim;
			const s = {}; for (const k of SHOWS) if (SHOWN.includes(shows[k])) s[k] = shows[k];
			if (Object.keys(s).length) x.shows = s;
			if (n.k === mine) {
				const think = n.think.filter((t) => t[0] < mine), byControls = think.length > 0 && think.every((t) => t.length === 6);
				x.clock = byControls ? 'controls' : 'request';
				x.think = byControls ? think.map((t) => [t[0], t[4], t[2], t[3], t[5]]) : think.map((t) => [t[0], t[1], t[2], t[3]]);
				x.resumed = n.resumed.filter((k) => k <= mine);
			}
			x.opened = Math.max(1, Math.min(9999, n.opened)); x.left = Math.min(9999, n.left);
			if (n.before) x.before = Math.min(9999, n.before);
			if (DEVICE.test(device)) x.device = device;
			return x;
		},
		done() { if (doc && doc.removeEventListener) doc.removeEventListener('visibilitychange', watch); try { storage.removeItem(key); } catch { /* gone already */ } },
	};
}
