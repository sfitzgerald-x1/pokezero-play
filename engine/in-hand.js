// in-hand.js: a battle in hand survives the page being loaded again.
//
// Wrapped round any engine (engine/README.md), it keeps a small note on the device of the battle the visitor is in:
// its name and id; and, once that battle is over, the battle's own events, so that its end can be shown again. A page
// asks `inHand(key)` as it loads. If there is a battle in hand it goes straight to its battle screen, and the first
// `start()` gives that battle back:
//   - an unfinished one from the engine itself, which resumes it (rule 6);
//   - a finished one from the kept events, as a resumed battle arrives: `resumed: true`, its events from the first
//     line to `end`. Nothing is asked of the engine for it, so it is there at once.
// Every later `start()` is the engine's own. `leave()` says the visitor has left the battle screen: nothing is in
// hand any more.
//
// What is kept is what the engine already gave this page: nothing more is learned by keeping it.
// Works in a page. No dependencies.

// The note is kept twice: for this tab (session storage: it outlives a reload of the tab, and is this tab's alone)
// and for the browser (local storage: it outlives the tab). A tab loaded again reads its own first, so two tabs
// with a battle each go back each to its own; a tab opened afresh gets the browser's last.
const stores = () => { const out = []; for (const pick of [() => sessionStorage, () => localStorage]) { try { const s = pick(); if (s) out.push(s); } catch { /* not allowed here */ } } return out; };
const parse = (text) => { try { const k = JSON.parse(text); return k && k.v === 1 && typeof k.name === 'string' ? k : null; } catch { return null; } };
const read = (key) => { for (const s of stores()) { try { const k = parse(s.getItem(key)); if (k) return k; } catch { /* the next */ } } return null; };
const write = (key, value) => { const text = JSON.stringify(value); let kept = false; for (const s of stores()) { try { s.setItem(key, text); kept = true; } catch { try { s.removeItem(key); } catch { /* nothing there */ } } } return kept; };
// (the browser's note is dropped only if it is of the same battle: another tab's stays)
const drop = (key, id) => { stores().forEach((s, i) => { try { if (i === 0 || !id || (parse(s.getItem(key)) || {}).id === id) s.removeItem(key); } catch { /* nothing kept */ } }); };
const whole = (k) => !!k && (!k.over || (Array.isArray(k.events) && k.events.some((e) => e && e.type === 'end')));

// The battle in hand on this device under `key`: { name, id, over } or null.
export function inHand(key = 'pz-in-hand') {
	const k = read(key);
	return whole(k) ? { name: k.name, id: k.id || null, over: !!k.over } : null;
}

function channel(items) {
	let at = 0;
	return { [Symbol.asyncIterator]() { return this; }, next() { return Promise.resolve(at < items.length ? { value: items[at++], done: false } : { value: undefined, done: true }); }, return() { at = items.length; return Promise.resolve({ value: undefined, done: true }); } };
}

// The name is taken because this visitor's own battle is open somewhere else: said as that, not as a name to pick again.
export function elsewhere() { const busy = new Error('This battle is open in another tab, or on another device. Close it there, or play there.'); busy.name = 'EngineError'; busy.code = 'busy'; return busy; }

// options: key (the local-storage key; a page with two engines gives each its own)
export function keeping(inner, options = {}) {
	const KEY = options.key || 'pz-in-hand';
	let started = false, mine = null; // mine: the id of the battle this tab's note is of
	const finished = () => { const k = read(KEY); return !started && k && k.over && whole(k) ? k : null; };

	// A finished battle in hand needs nothing of the engine to be shown again: the engine is started behind it, so
	// that the next battle does not wait.
	function ready(onProgress) {
		if (finished()) { Promise.resolve().then(() => inner.ready()).catch(() => { /* said when the next battle is asked for */ }); return Promise.resolve(); }
		return inner.ready(onProgress);
	}

	async function start(args = {}) {
		const k = started ? null : read(KEY), over = finished();
		if (over) {
			started = true; mine = over.id;
			return { id: over.id, name: over.name, resumed: true, events: channel(over.events), choose() {}, forfeit() {}, close() {} };
		}
		let battle;
		try { battle = await inner.start(args); } catch (error) {
			// The engine will not take the name because it is in use, and the note says the battle in hand is under that
			// very name: the battle is open somewhere else. Said as that, not as a name to be picked again.
			if (error && error.code === 'name' && /in use/i.test(error.message || '') && k && !k.over && String(args.name || '').trim().toLowerCase() === k.name.toLowerCase()) {
				throw elsewhere();
			}
			throw error;
		}
		started = true; mine = battle.id;
		let note = battle.note;
		// the note said a battle was under way, and the engine has started another: say so, once
		if (!note && k && !k.over && k.id && k.id !== battle.id) note = 'The last battle could not be brought back. This is a new one.';
		write(KEY, { v: 1, name: battle.name, id: battle.id, over: false });
		const seen = [];
		const events = (async function* () {
			for await (const event of battle.events) {
				seen.push(event);
				// the whole battle, kept before its end is passed on: a reload on the end frame finds it. If the device
				// will not hold it (no room), nothing is in hand: the end cannot be shown again.
				if (event.type === 'end' && !write(KEY, { v: 1, name: battle.name, id: battle.id, over: true, events: seen })) drop(KEY, battle.id);
				yield event;
			}
		})();
		return { ...battle, get chosen() { return !!battle.chosen; }, note, events }; // (chosen is read when asked: an engine may only know it once the battle's lines have come)
	}

	// For a screen that shows the dealt team first (engine.deal): a finished battle in hand under this name is said
	// to be started, so the screen goes to it and its end is shown again; under another name it is in hand no more.
	const deal = typeof inner.deal === 'function' ? async (args = {}) => {
		const over = finished();
		if (over && String(args.name || '').trim().toLowerCase() === over.name.toLowerCase()) return { id: over.id, team: [], started: true, seeds: 'own' };
		if (over) { started = true; drop(KEY, over.id); }
		// asked again once a battle has been shown in this page: the visitor has left its end, and it is in hand no more
		else if (started && mine) { const k = read(KEY); if (k && k.over && k.id === mine) { drop(KEY, mine); mine = null; } }
		try { return await inner.deal(args); } catch (error) {
			// as in start(): the name is in use and the note says a battle is in hand under that very name
			const k = read(KEY);
			if (error && error.code === 'name' && /in use/i.test(error.message || '') && k && !k.over && String(args.name || '').trim().toLowerCase() === k.name.toLowerCase()) throw elsewhere();
			throw error;
		}
	} : null;

	return { ...inner, ready, start, ...(deal ? { deal } : {}), leave() { started = true; drop(KEY, mine); mine = null; }, inHand: () => inHand(KEY) };
}
