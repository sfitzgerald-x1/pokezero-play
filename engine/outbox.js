// outbox.js: finished games on their way to the host. A game is kept on the device until the host has answered for
// it, so that one the host could not take at the time (out of reach, or over its limit) is not lost: it is sent
// again after a wait, and when the page is next loaded.
//
//   const box = outbox({ address, key, onChange });
//   box.add({ id, name, seeds, body })   a finished game: `body` is the text to send (JSON). It is sent at once.
//   box.flush()                          try everything that waits; resolves when this pass is over
//   box.settle(ms)                       the same, but waits no longer than ms (before asking the host for a deal)
//   box.sent(ms)                         waits for the sending now under way, if there is one, no longer than ms. It
//                                        starts nothing: what waits from earlier is not tried for it.
//   box.owes(seeds)                      is a game from these seeds still waiting? (its deal must not be played again)
//   box.state()                          { waiting, last: { name, kept, why } | null }   `last`: the newest answer
//   onChange(state)                      called whenever that changes
//
// What the host's answer means:
//   2xx                        kept (or kept before: a game sent twice is answered `seen`). It leaves the device.
//   400, 403, 404, 409, 413, 422   refused for good: sending it again would change nothing. It leaves the device,
//                              and `last` says why (the host's own word in `why`, or the status).
//   429, 5xx, no answer        not now: it stays, and is sent again: at the host's next ten minutes of the clock after
//                              a 429, after a minute (then two, four, … up to half an hour) after a 5xx, after fifteen
//                              seconds (then thirty, … up to ten minutes) when the host could not be reached.
//
// At most 20 games wait; a twenty-first pushes the oldest out, and so does a device with no room for them all. Kept in localStorage under `key`; a browser that
// keeps nothing sends each game once, as before. Two tabs do not send the same game twice (a lock, where the
// browser has one).
const MAX = 20, TEN = 600000;
const seedKey = (s) => { try { return JSON.stringify([s.battle, s.p1, s.p2]); } catch { return ''; } };

export function outbox({ address, key = 'pz-outbox', onChange = () => {} } = {}) {
	let memory = [], last = null, timer = null, passing = null, adding = null; // adding: the pass a game just added is sent in
	const read = () => { try { const v = JSON.parse(localStorage.getItem(key) || '[]'); return Array.isArray(v) ? v.filter((e) => e && typeof e.body === 'string') : []; } catch { return memory; } };
	// (a device short of room: the oldest waiting games give way until the newest are kept; if not even one fits, they
	// are kept in memory for this visit only)
	const write = (list) => { memory = list; for (let from = 0; from <= Math.max(0, list.length - 1); from++) { try { if (list.length - from > 0) localStorage.setItem(key, JSON.stringify(list.slice(from))); else localStorage.removeItem(key); if (from) memory = list.slice(from); return; } catch { /* no room, or no storage: try with fewer */ } } };
	const state = () => ({ waiting: read().length, last });
	const told = () => { try { onChange(state()); } catch { /* the page's own business */ } };
	const drop = (id) => write(read().filter((e) => e.id !== id));
	const locked = (work) => (globalThis.navigator?.locks?.request ? navigator.locks.request('pz-outbox:' + key, work) : work());

	// One game, sent. -> { kept: true } | { final: why } | { later: ms }
	async function send(entry, first) {
		let r;
		try { r = await fetch(address, { method: 'POST', headers: { 'content-type': 'application/json' }, body: entry.body, ...(first ? { keepalive: true } : {}) }); }
		catch { return { later: Math.min(TEN, 15000 * 2 ** Math.min(6, entry.tries || 0)) }; }
		let said = null; try { said = await r.json(); } catch { /* no body, or not ours to read */ }
		if (r.ok) return { kept: true };
		if (r.status === 429) return { later: said && said.why === 'enough_for_today' ? 3600000 : TEN - (Date.now() % TEN) + 3000 + Math.floor(Math.random() * 5000) };
		if (r.status >= 500) return { later: Math.min(3 * TEN, 60000 * 2 ** Math.min(5, entry.tries || 0)) };
		return { final: (said && typeof said.why === 'string' && said.why.slice(0, 60)) || String(r.status) };
	}
	function pass(first) {
		passing ||= locked(async () => {
			let wait = 0;
			for (const entry of read()) {                    // (read again inside the lock: another tab may have sent some)
				if (!read().some((e) => e.id === entry.id)) continue;
				const got = await send(entry, first === entry.id);
				if (got.kept) { drop(entry.id); last = { name: entry.name, kept: true, why: null }; }
				else if (got.final) { drop(entry.id); last = { name: entry.name, kept: false, why: got.final }; }
				else { write(read().map((e) => (e.id === entry.id ? { ...e, tries: (e.tries || 0) + 1 } : e))); last = { name: entry.name, kept: false, why: null }; wait = got.later; break; } // (the rest wait with it: the host is not taking games now)
				told();
			}
			if (timer) { clearTimeout(timer); timer = null; }
			if (wait && read().length) timer = setTimeout(() => { timer = null; pass(); }, wait);
			told();
		}).catch(() => {}).finally(() => { passing = null; });
		return passing;
	}
	return {
		add({ id, name, seeds, body }) {
			const list = read().filter((e) => e.id !== id); list.push({ id, name, seeds: seedKey(seeds), body, tries: 0, at: Date.now() });
			write(list.slice(-MAX)); told();
			const mine = (passing ? passing.then(() => pass(id)) : pass(id)); adding = mine; mine.finally(() => { if (adding === mine) adding = null; });
			return mine;
		},
		flush: () => (read().length ? (passing ? passing.then(() => pass()) : pass()) : Promise.resolve()),
		settle(ms = 3000) { return read().length ? Promise.race([this.flush(), new Promise((r) => setTimeout(r, ms))]) : Promise.resolve(); },
		sent(ms = 3000) { const now = adding || passing; return now ? Promise.race([now.catch(() => {}), new Promise((r) => setTimeout(r, ms))]) : Promise.resolve(); },
		owes: (seeds) => { const k = seedKey(seeds); return !!k && read().some((e) => e.seeds === k); },
		state,
	};
}
