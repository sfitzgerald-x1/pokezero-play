// first.js: the words of the first screen's model panels. Text only (no DOM): it runs in Node.
//
// A model is offered by LINEAGE: one line of training at its latest checkpoint. A newer checkpoint of the same
// lineage is an update to that entry and takes the kept file's place; another lineage is another entry.
//
// A model is told by four facts and no sentence: how many games it has played against itself, the size of its file,
// how it scores against Foul Play on the sets it trained on, and the date of those sets. Each comes from the
// engine's entry. One that is not known is left out, or said to be being measured: never a guess.
// A lineage, as the engine's `models()` gives it:
//   { id, name, checkpoint: { model, games, title, name, url }, titles, bytes, where: 'device' | 'server', state: 'absent' | 'kept' | 'newer',
//     score: { against, wins, games, rate, by } | null (not measured yet), meta: { format, date: 'YYYY-MM-DD', commit }
//     | null (not known: nothing is shown), parameters and sha256 (not shown),
//     from (where the file comes from, in the host's own words, if it says), has (the checkpoint kept, when state
//     is 'newer'), example (true for one that is only there to show how two sit side by side) }

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export const megabytes = (bytes) => (bytes >= 1e9 ? `${(bytes / 1e9).toFixed(1)} GB` : `${(bytes / 1e6).toFixed(bytes < 1e7 ? 1 : 0)} MB`);
export const megabytesFine = (bytes) => `${(bytes / 1e6).toFixed(1)}`;
export const count = (n) => (!n ? '' : n >= 1e9 ? `${(n / 1e9).toFixed(1)}B` : n >= 1e6 ? `${Math.round(n / 1e6)}M` : n >= 1e4 ? `${Math.round(n / 1e3)}K` : String(n).replace(/\B(?=(\d{3})+$)/g, ','));
export const trained = (games) => (games ? `${count(games)} games` : '');
const onDevice = (l) => l.where === 'device';
export const needsFetch = (l) => !!l && onDevice(l) && l.state === 'absent';
// WHAT A CHECKPOINT IS CALLED where a visitor reads it. Its id ("g165") is what records keep; a visitor reads the
// TITLE its lineage's entry gives: `checkpoint.title` for the one it offers ("Gen 3 \u00b7 Apr 2026 \u00b7 10M"), `titles[id]` for an
// older one. Where no title is given it is the id. The full public name (`checkpoint.name`) is said once, on a
// model's panel, as a link to `checkpoint.url` when that is an https address.
export const titleOf = (l, id) => { const c = (l && l.checkpoint) || {}, want = id || c.model || ''; return (want === c.model && c.title) || (l && l.titles && l.titles[want]) || want; };
export const titlesOf = (lines) => { const t = {}; for (const l of lines || []) { Object.assign(t, l.titles || {}); if (l.checkpoint && l.checkpoint.title) t[l.checkpoint.model] = l.checkpoint.title; } return t; };
// the checkpoint that will play: until a newer one has been fetched, the one that is kept
export const playing = (l) => (!l ? '' : l.state === 'newer' && l.has ? l.has : l.checkpoint.model);

// The date of the sets a model trained on, as words: the month and the year ("April 2026").
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'], FORMATS = { gen3randombattle: 'Gen 3 random battle' };
export const setsDate = (date) => { const m = /^(\d{4})-(\d{2})(-\d{2})?$/.exec(String(date || '')); return m && MONTHS[Number(m[2]) - 1] ? `${MONTHS[Number(m[2]) - 1]} ${m[1]}` : ''; };
// The four facts, in order, as { n (the figure), k (what it is), more (small, beside it), dim (not known yet) }.
// Size is the download, and is left out of a model that plays on a server.
export function facts(l) {
	const out = [];
	if (l.checkpoint && l.checkpoint.games) out.push({ n: count(l.checkpoint.games), k: 'games of self-play' });
	if (onDevice(l) && l.bytes) out.push({ n: megabytes(l.bytes), k: 'download' });
	const s = l.score;
	if (s && typeof s.rate === 'number') out.push({ n: `${(100 * s.rate).toFixed(1)}%`, k: `vs ${s.against || 'Foul Play'}`, more: s.games ? `${count(s.games)} games` : '' });
	else out.push({ n: 'being measured', k: `vs ${(s && s.against) || 'Foul Play'}`, dim: true });
	const sets = l.meta && setsDate(l.meta.date);
	if (sets) out.push({ n: sets, k: `${l.meta.format ? (FORMATS[l.meta.format] || l.meta.format) + ' ' : ''}sets` });
	return out;
}
export const factsHtml = (l) => `<span class="facts4">${facts(l).map((f) => `<span class="f ${f.dim ? 'dim' : ''}"><b>${esc(f.n)}</b><span class="lab">${esc(f.k)}${f.more ? ` · ${esc(f.more)}` : ''}</span></span>`).join('')}</span>`;
// the same in one line, for a row that has to be short (the board's choice between lineages)
export const factsLine = (l) => facts(l).filter((f) => !f.dim).map((f) => (/^vs /.test(f.k) ? `${f.n} ${f.k}` : /sets$/.test(f.k) ? `${f.n} sets` : /games/.test(f.k) ? `${f.n} games` : f.n)).join(' · ');

const WHY = { unreachable: 'It could not be reached.', size: 'What came was not the whole file.', checksum: 'What came was not the file.', aborted: '', storage: '' };
const pub = (l) => { const c = l.checkpoint || {}; if (!c.name) return ''; return /^https:\/\/[^\s"<>]+$/.test(c.url || '') ? `<a class="pub" href="${esc(c.url)}" target="_blank" rel="noopener">${esc(c.name)}</a>` : `<span class="pub">${esc(c.name)}</span>`; };
// THE PAGE'S CREDITS. A page that copies pictures and sounds credits their sources in a file of its own and gives
// the screen that file's address (the option `credits`, an address as `music` is). An http or https address is
// taken, a relative one read against the page's own; anything else is no address, and then there is no link.
export const creditsAddress = (given, base) => { if (typeof given !== 'string' || !given.trim()) return ''; try { const u = new URL(given.trim(), base); return u.protocol === 'http:' || u.protocol === 'https:' ? u.href : ''; } catch { return ''; } };
// WHERE THE WORDMARK GOES. A page that stands under a home of its own gives the screen that home (the option `home`):
// an address, read as the credits' is, or { href, label, row }. The label says where it goes (the link's tooltip and
// name); the row is the words of the same link where a screen shows it as a row of its menu (a phone, where the
// wordmark is put away). Each is "Home" where the page gives none. Nothing given, or no address in it: the wordmark
// is plain words and there is no row.
const words = (t) => (typeof t === 'string' ? t.replace(/\s+/g, ' ').trim().slice(0, 40) : '');
export const homeLink = (given, base) => { const o = given && typeof given === 'object' && !Array.isArray(given) ? given : { href: given }, href = creditsAddress(o.href, base); return href ? { href, label: words(o.label) || 'Home', row: words(o.row) || 'Home' } : null; };
const eg = (l) => (l.example ? '<span class="lab eg">Example, not a real model</span>' : '');

// The panel over the first screen. mode: 'offer' (not on this device), 'update' (an older checkpoint is kept and a
// newer one is out), 'progress' (coming down), 'failed'.
export function offerHtml(l, s = {}) {
	const mode = s.mode || 'offer';
	if (mode === 'progress') { const got = s.received || 0, total = s.total || l.bytes, k = total ? Math.min(1, got / total) : 0;
		return `<div class="dl" role="status"><span class="nm">${esc(l.name)} <span class="lab">${esc(titleOf(l))}</span></span><span class="pb"><i style="width:${(100 * k).toFixed(1)}%"></i></span><span class="n"><b>${megabytesFine(got)}</b> of ${megabytesFine(total)} MB</span><button type="button" class="chip" data-model="cancel">Cancel</button></div>`; }
	if (mode === 'failed') return `<div class="dl failed" role="alert"><span class="nm">${esc(l.name)} did not arrive. ${WHY[s.code] || ''}</span><button type="button" class="btn primary" data-model="fetch">Try again</button><button type="button" class="chip" data-model="later">Not now</button></div>`;
	const update = mode === 'update';
	return `<div class="shade soft" data-model="later"></div><div class="offer" role="dialog" aria-label="${update ? 'An update to the model' : 'Download the model'}">
		<span class="lab">${update ? 'An update is out' : 'Plays on this device'}</span>
		<span class="hd"><span class="t">${esc(l.name)}</span><span class="lab ckl">${esc(titleOf(l))}</span>${eg(l)}${pub(l)}</span>
		${factsHtml(l)}
		<p class="kept">${l.from ? `From ${esc(l.from)}. ` : ''}${update ? `Takes the place of ${esc(l.has ? titleOf(l, l.has) : 'the one')} on this device.` : 'Kept on this device until you remove it.'}</p>
		<div class="acts"><button type="button" class="btn primary" data-model="fetch">${update ? 'Update' : 'Download'} · ${megabytes(l.bytes)}</button><button type="button" class="btn" data-model="later">${update ? `Play ${esc(l.has ? titleOf(l, l.has) : 'the kept one')}` : 'Not now'}</button>${s.several ? '<button type="button" class="btn plain" data-model="list">Other models</button>' : ''}</div>
	</div>`;
}

// WHERE THE BOT RUNS, in words, from what the engine says of itself (describe().kind). A visitor's page runs it on
// his device. A server or a recording is a development page and is marked as one, so that the two are never taken
// for each other.
export const runsOn = (kind) => (kind === 'browser' ? { words: 'on this device', dev: false } : kind === 'server' ? { words: 'on a server \u00b7 development', dev: true } : kind === 'replay' ? { words: 'a recording \u00b7 development', dev: true } : { words: '', dev: false });
// The list of models: one entry for each lineage that plays ON THE DEVICE (one that plays on a server is not a
// visitor's choice and is not listed). `using` is the lineage that will play.
export function modelsHtml(lines, using, s = {}) {
	const row = (l) => { const here = onDevice(l), on = l.id === using, busy = s.busy === l.id;
		const state = l.state === 'kept' ? 'On this device' : l.state === 'newer' ? `Update out · has ${esc(l.has ? titleOf(l, l.has) : 'an older one')}` : 'Not on this device';
		const acts = [];
		if (busy) acts.push(`<span class="pb"><i style="width:${(100 * (s.received || 0) / (s.total || l.bytes)).toFixed(1)}%"></i></span><button type="button" class="chip" data-model="cancel">Cancel</button>`);
		else {
			if (here && l.state === 'absent') acts.push(`<button type="button" class="chip" data-model="fetch" data-id="${esc(l.id)}">Download · ${megabytes(l.bytes)}</button>`);
			if (here && l.state === 'newer') acts.push(`<button type="button" class="chip" data-model="fetch" data-id="${esc(l.id)}">Update · ${megabytes(l.bytes)}</button>`);
			if (here && l.state !== 'absent') acts.push(`<button type="button" class="chip" data-model="remove" data-id="${esc(l.id)}">Remove</button>`);
			acts.push(on ? '<span class="lab using">Playing</span>' : `<button type="button" class="chip" data-model="use" data-id="${esc(l.id)}">Play this</button>`);
		}
		return `<div class="ml ${on ? 'on' : ''} ${l.example ? 'eg' : ''}"><span class="hd"><span class="t">${esc(l.name)}</span><span class="lab ckl">${esc(titleOf(l))}</span>${eg(l)}<span class="lab mst ${here && l.state === 'kept' ? 'kept' : ''} ${l.state === 'newer' ? 'newer' : ''}">${state}</span></span>
			${pub(l)}${factsHtml(l)}<span class="acts">${acts.join('')}</span></div>`; };
	return `<div class="shade" data-model="close"></div><div class="models" role="dialog" aria-label="Models"><div class="hh"><span class="t">Models</span><button type="button" class="chip" data-model="close" aria-label="Close the models">Close<span class="keycap">Esc</span></button></div>${lines.filter(onDevice).map(row).join('')}</div>`;
}
