// phone.js: the Stage on a phone. The desktop screen is view.js and stage.css; what a small window changes is kept
// here and in phone.css, and view.js calls in at a few marked places ("[phone]").
//
// Two arrangements, chosen from the screen's own box (not the device), set as data-phone on .pz:
//   tall   upright: the scene is a box at the top, the caption and the chips a strip under it, then the tray
//   wide   sideways, or any short window: the desktop's arrangement with one thin tray row
// With neither, the screen is the desktop's and nothing here applies. Nothing here applies either unless
// phone.css is linked (it sets --pz-phone), so a page that has not taken the phone layout sees no change.
import { megabytes, shortOf } from './first.js';
const clamp = (lo, v, hi) => Math.max(lo, Math.min(hi, v));

// WHAT A DOWNLOAD COSTS AND KEEPS, SAID BEFORE IT (on a phone, where megabytes are his plan's and his memory's). In a list of more than one network, an entry that is not on this device says in one
// sentence-faced line right over its buttons: its megabytes TO DOWNLOAD, and that it stays here until he removes it
// ("187 MB, kept on this device" read, under "Not on this device", as if the file were here already); before that,
// only where the BROWSER ITSELF says the connection is cellular (navigator.connection.type: Android's Chrome says
// it, an iPhone says nothing, and then nothing is said), that he is on mobile data; and after it, where the list
// holds a smaller network, what happens if this device cannot load this one: the smaller one plays (and, where
// that one is on the device already, his team is kept). No figure of memory is given: none is known before the download.
export function phoneList(box, lines) {
	const all = lines || [], kept = (x) => x.state === 'kept' || x.state === 'newer'; if (all.length < 2) return;
	for (const row of box.querySelectorAll('.models .ml')) { const f = row.querySelector('.acts [data-model=fetch][data-id]'), acts = row.querySelector('.acts'); if (!f || !acts || row.querySelector('.cost')) continue;
		const l = all.find((x) => x.id === f.dataset.id); if (!l || l.state !== 'absent' || !(l.bytes > 0)) continue;
		const smaller = all.filter((x) => x.id !== l.id && x.bytes > 0 && x.bytes < l.bytes), other = smaller.find(kept) || smaller[0], to = other ? shortOf(other) : '', cell = typeof navigator !== 'undefined' && !!navigator.connection && navigator.connection.type === 'cellular';
		const p = document.createElement('p'); p.className = 'cost'; p.textContent = `${cell ? 'You are on mobile data. ' : ''}${megabytes(l.bytes)} to download. It stays on this device until you remove it here.${to ? ` If this device cannot load it, ${to} plays${kept(other) ? ' and your team is kept' : ''}.` : ''}`; acts.before(p); }
}

// '' (the desktop's layout), 'tall' or 'wide'
export function phoneMode(pz, W, H) {
	if (!getComputedStyle(pz).getPropertyValue('--pz-phone').trim()) return '';
	if (W >= 900 && H >= 520) return '';
	return W <= H ? 'tall' : 'wide';
}

const OWN = ['--horizon', '--sc-k', '--pz-w', '--pz-h', '--foe-foot', '--foe-left', '--band', '--plate-net', '--plate-you', '--spk-x', '--you-w'];
// back to the desktop's layout: what only a phone layout sets is taken off
export function phoneClear(pz) { delete pz.dataset.tight; delete pz.dataset.eighth; for (const b of pz.querySelectorAll('.fm')) b.style.removeProperty('--slot'); { const f = pz.querySelector(':scope > .first'), fh = f && f.querySelector('.fh'); if (f) { delete f.dataset.rows; delete f.dataset.fit; for (const v of ['--nm-b', '--go-b', '--go-g', '--go-h', '--go-l']) f.style.removeProperty(v); } if (fh) fh.style.display = ''; } delete pz.dataset.phone; delete pz.dataset.more; delete pz.dataset.squeeze; delete pz.dataset.squeezeYou; for (const p of OWN) pz.style.removeProperty(p); }

// Sets the sizes a phone layout hangs on and returns what view.js keeps as L. The scene's box is the stylesheet's
// (it knows the safe areas); it is measured here. As on the desktop, one pixel of a picture is a whole number of the
// screen's (un for the other side's, uy for his own; a place is 64 k wide with k = 1.5 u), each Pokemon stands by its
// feet on its line (view.js's stand(), from L.base), and his own, cut off at the foot as a back is drawn, has its line
// where the scene ends: upright the scene's lower edge, sideways the edge of the band the one-row tray lies on.
export function phoneLayout(pz, mode, W, H, relayout) {
	pz._phoneRelayout = relayout; // the first screen's scene is another box than a battle's: phoneWatch asks for the layout again when one gives way to the other
	const st = pz.style, scene = pz.querySelector('.scene');
	pz.dataset.phone = mode; if (mode === 'wide' && W < 832) pz.dataset.tight = '1'; else delete pz.dataset.tight; pz.dataset.eighth = 'plain'; /* on every phone an eighth is written "1/8×", always, on a move's button and in its card (view.js versusWords()): the page has no font of its own, and a phone whose fonts lack ⅛ would show an empty box (the certain way; a desk keeps ⅛) */ // sideways and too narrow for four moves with name, type and PP beside five bench pictures (a small phone turned is 644 wide): phone.css
	const r = mode === 'tall' ? 16 * clamp(1, Math.min(W / 480, H / 860), 1.5) : clamp(15, H / 26, 18);
	const sheet = mode === 'wide' && pz.dataset.sheet === 'open' ? Math.round(Math.min(28 * r, W * 0.5)) : 0, free = W - sheet;
	st.setProperty('--r', r.toFixed(3) + 'px'); st.setProperty('--rs', (r / 16).toFixed(4));
	st.setProperty('--sheet', sheet + 'px'); st.setProperty('--free', (free / W).toFixed(4));
	st.setProperty('--pz-w', W.toFixed(1) + 'px'); st.setProperty('--pz-h', H.toFixed(1) + 'px');
	const sc = scene.getBoundingClientRect(), SW = sc.width || W, SH = sc.height || H, most = (px) => Math.max(1, Math.floor(px / 64 + 0.001)); // the largest whole pixel at which a full 64-pixel drawing takes no more than px
	let un, uy, netX, netY, youX, youY, hz, top, quiet, band; // top: how far down the bar lies over the scene; quiet: the boxes the plates stand in (no star is drawn behind either)
	if (mode === 'tall') {
		// The other side's Pokemon at the top right, his own at the bottom left; the plates take the other two corners, as
		// in the games: each plate beside its own Pokemon's column, so neither lies over a picture. A plate is compact
		// (phone.css: about 56 px tall, no wider than half the scene, 150 px at least), and the pictures take the rest:
		// the other side's as large as leaves its plate 150 px beside the widest drawing (70 of its pixels) and keeps its
		// feet above his plate; his own as large as keeps its head under the other plate and its six marks. On the first
		// real phone (360 x 644 in a browser's tab, a scene of 360 x 296) that is 2 and 3 of the screen's pixels to one
		// of a picture's, where the earlier rule (a share of the scene's height) gave 1 and 2.
		const pad = 0.75 * r, least = 150;
		un = Math.max(1, Math.min(most(SW * 0.5), Math.floor((SW - 2 * pad - 4 - least) / 70), Math.floor((SH - 8.3 * r) / 64))); // its feet above his plate, also when that stands over his Spikes
		uy = Math.max(un, Math.min(most(SW * 0.63), Math.floor((SH - 5.4 * r) / 64), Math.floor((SW - pad - 4 - (least - 10)) / 64 + 0.001))); // and the widest back (64 of its pixels) whole between the screen's edge and his plate at its least // the tallest back is 64 of its pixels; the other plate and its marks end 84 px down
		netX = SW - pad - 32 * un; netY = 1.9 * r + 64 * un; // under the weather's mark, a full drawing's height down
		youX = Math.max(SW * 0.25, 2 + 32 * uy); youY = SH;
		const plateNet = Math.round(Math.min(SW * 0.5 - pad, netX - 38 * un - pad - 4)), plateYou = Math.floor(Math.max(least - 10, Math.min(SW * 0.5 - pad, SW - pad - 4 - 64 * uy))); // of the format's 393 drawings none reaches more than 38 of its pixels left of its middle from the front, nor more than 37 right of it from the back (feet.js)
		st.setProperty('--plate-net', plateNet + 'px'); st.setProperty('--plate-you', plateYou + 'px'); st.setProperty('--spk-x', (SW - pad - plateYou + 24 - youX).toFixed(1) + 'px'); // his Spikes lie in a row under his plate
		band = { net: [0, SW], you: [2, SW - pad - plateYou - 2] }; // what each drawing must keep inside, left and right: the screen's edges, and his own his plate's (nudge, below)
		hz = Math.round(netY - 0.09 * SH); top = 0; quiet = [[0, 0, pad + plateNet + 0.5 * r, 6.2 * r], [SW - pad - plateYou - 0.5 * r, SH - 6.2 * r, SW, SH]];
		st.setProperty('--horizon', (hz / SH * 100).toFixed(2) + '%'); st.setProperty('--foe-foot', netY.toFixed(1) + 'px'); st.setProperty('--foe-left', (netX - 38 * un).toFixed(1) + 'px'); st.removeProperty('--band'); // the other's plate ends where its drawing may begin (34 of its pixels left of its middle and the target's four more: all but twelve of the format's 220 keep inside that, the widest by four pixels)
	} else {
		un = most(Math.min(H * 0.36 < 128 && H * 0.4 >= 128 ? 128 : H * 0.36, free * 0.3)); /* [short] the other side's picture keeps 2 down to 320 px of height (it fell to 1 at 342, a small phone turned with 18 px taken by the page) */ uy = Math.max(un, most(Math.min(H * 0.5, free * 0.42)));
		const tray = 44 + (parseFloat(getComputedStyle(pz.querySelector('.tray')).paddingBottom) || 0) + r; // the tray's one row and a little over it
		netX = 0.70 * free; netY = 0.57 * H; youX = 0.24 * free; youY = H - tray; hz = Math.round(H * 0.47); top = 3 * r; quiet = [[0.12 * free, 3 * r, 0.58 * free, 11 * r]];
		st.removeProperty('--horizon'); st.removeProperty('--foe-foot'); st.removeProperty('--foe-left'); st.removeProperty('--plate-net'); st.removeProperty('--plate-you'); st.removeProperty('--spk-x'); st.setProperty('--band', tray.toFixed(1) + 'px');
		band = { net: [0, free], you: [2, free] };
	}
	const kn = un * 1.5, ky = uy * 1.5;
	st.setProperty('--sc-k', (SH / H).toFixed(4)); // the letterbox is a share of the scene, not of the window
	st.setProperty('--kn', kn); st.setProperty('--ky', ky); st.setProperty('--un', un); st.setProperty('--uy', uy); st.setProperty('--kdn', Math.round(kn)); st.setProperty('--kdy', Math.max(1, Math.round(ky) - 1));
	st.setProperty('--net-x', (netX / SW * 100).toFixed(3) + '%'); st.setProperty('--net-y', (netY / SH * 100).toFixed(3) + '%'); st.setProperty('--you-x', (youX / SW * 100).toFixed(3) + '%'); st.setProperty('--you-y', (youY / SH * 100).toFixed(3) + '%');
	phoneWatch(pz); phoneRoom(pz);
	// W and H are the scene's here: the motion, the weather and the place are drawn in the scene's own box
	return { W: SW, H: SH, r, kn, ky, sheet, free, mode, hz, top, quiet, base: { net: [netX, netY], you: [youX, youY] },
		// The first screen: his six, stood here. Upright two rows of three from the foot of the scene up (Play under
		// them); sideways one row of six. Each drawing is centred in its place by its own box (feet: view.js's footing
		// of each) and kept inside the scene's sides; one pixel of a picture is a whole number of the screen's.
		placeFirst: (box, feet) => { const fms = [...box.querySelectorAll('.fm')], n = fms.length; if (!n) return hz; for (const b of fms) b.toggleAttribute('data-long', longName(b.querySelector(':scope > .nm')));
			const tall = mode === 'tall', wide = tall ? SW : free, sab = parseFloat(getComputedStyle(pz).getPropertyValue('--sab')) || 0, labels = 3.1 * r, G = 2, M = 2; // G: the least between two drawings; M: the least to a side
			const sized = (u) => feet.map((f) => { const h = f.b - f.t + 1, air = Math.max(0, Math.min(f.air, 10, 64 - h)); return { w: (f.r - f.l + 1) * u, h: (h + air) * u, air }; }); // (one that flies is lifted only as far as keeps it in its own 64-pixel box: under the row above's labels and the words over the six)
			const rowsOf = (sizes) => { const o = []; let a = 0; for (const k of sizes) { if (a < n) o.push([a, Math.min(n, a + k)]); a += k; } return o; };
			const apart = (s, rows) => rows.every(([a, z]) => s.slice(a, z).reduce((t, d) => t + d.w, 0) + G * (z - a - 1) + 2 * M <= wide), tallest = (s, [a, z]) => Math.max(...s.slice(a, z).map((d) => d.h));
			// [labels] A place's label ("L73 · Choice Band") is kept in three parts and measured as THIS device draws it (the
			// screen has no font of its own). Where one line does not fit its place it first stands snug (no letter-spacing,
			// less padding); where that does not do, its ROW's labels take two lines, the level over the item's name, each
			// whole, and the row's names stand LX higher. Before that it stands without its dot ("L73 Choice Band"). Never an ellipsis.
			// Upright a row with two-line labels gives back most of that from the gap under it (the last row: from the gap over
			// the download's strip), so the six keep their size.
			box.removeAttribute('data-bare'); const LX = 12, lw = fms.map((b) => { const lb = b.querySelector(':scope > .lab:not(.lead)'); b.removeAttribute('data-two'); b.removeAttribute('data-snug'); if (!lb) return null;
				if (!lb.querySelector('.l-lv')) { const m = /^(\S+)(\s+\u00b7\s+)(.+)$/.exec(lb.textContent); if (m) { lb.textContent = ''; for (const [c, t] of [['l-lv', m[1]], ['l-dot', m[2]], ['l-it', m[3]]]) { const sp = document.createElement('span'); sp.className = c; sp.textContent = t; lb.append(sp); } } }
				const sp = (c) => { const e = lb.querySelector('.' + c); if (!e) return { w: 0, g: 0 }; const ww = e.getBoundingClientRect().width; return { w: ww, g: ww - (parseFloat(getComputedStyle(e).letterSpacing) || 0) * e.textContent.length }; }, lv = sp('l-lv'), dot = sp('l-dot'), it = sp('l-it'), fs = parseFloat(getComputedStyle(lb).fontSize) || 12; // w: as it stands; g: its letters alone, without the spacing between them
				return lb.querySelector('.l-lv') ? { one: lv.w + dot.w + it.w + 8, snug: lv.g + dot.g + it.g + 6, nodot: lv.g + it.g + fs * 0.6 + 6, two: Math.max(lv.w, it.w) + 8, parts: true } : { one: lb.scrollWidth, snug: lb.scrollWidth - 2, nodot: lb.scrollWidth - 2, two: Infinity, parts: false }; });
			let ALL = false; const needs = (a, z) => { const sl = wide / (z - a); for (let i = a; i < z; i++) if (lw[i] && lw[i].parts && lw[i].nodot > sl - 2) return true; return false; }, exRow = (rs) => rs.map(([a, z]) => (needs(a, z) ? LX : 0)), extra = (rs) => { const e = exRow(rs); return ALL && e.some(Boolean) ? e.map(() => LX) : e; } /* ALL: one count of lines for the whole six (set below, where it costs the six nothing) */, tot = (xs) => xs.reduce((q, x) => q + x, 0), GR = 0.65 * r, GB = 0.3 * r, back = (xs) => (mode === 'tall' && xs.length === 2 ? (xs[0] ? GR : 0) + (xs[1] ? GB : 0) : 0); // GR, GB: what a two-line row takes back from the gap under it, upright in two rows
			// The usual arrangement: upright two rows of three, sideways one row. Where a row's drawings cannot stand apart
			// at that size (three wide ones on a narrow phone), the six are laid out in three rows instead, in their own
			// order, at the same size: two to a row, or, where that is too tall, the split that is least tall. Three rows
			// take the room the words over the six and the download's strip had; the line under Play stays, as one line. Only where no split
			// fits do all six step down a size, in the usual arrangement.
			// [games] The quiet line of a name's games stands over Play upright (phone.css). Two rows keep a band there (the
			// download's strip's). Three rows have none: gh is what the line takes between the last row's labels and Play, and the
			// rows have that much less (where they then do not fit, the six stand a size smaller in two rows, as without it).
			const gl = pz.querySelector('.top .namegames'), gh = tall && gl && !gl.hidden && gl.getClientRects().length ? gl.getBoundingClientRect().height + 0.3 * r : 0;
			// [news] The line that says what is new stands in the strip's place and Play stays. Two rows keep that band. Three
			// rows have none: nh is what the line takes over Play, and the rows have that much less, as for the games line
			// (which waits while this one stands, so the rows give the taller of the two once, not both).
			const nl = box.querySelector('.dlbox .dl.news'); let nh = 0, nlh = 0; if (nl && nl.getClientRects().length) { const rws = () => { const ms = []; for (const e of nl.children) { if (!e.getClientRects().length) continue; const q = e.getBoundingClientRect(), m = (q.top + q.bottom) / 2; if (!ms.some((x) => Math.abs(x - m) < 4)) ms.push(m); } return ms.length; }; delete nl.dataset.snug; if (rws() > (tall ? 2 : 1)) nl.dataset.snug = '1'; /* (snug: a title too long for its row stands with its letters closer before the line takes a row more) */ nlh = tall ? nl.getBoundingClientRect().height : 0; nh = tall ? nlh + 0.3 * r : 0; }
			const ov = nh || gh;
			const stdRows = tall ? 2 : 1, per = Math.ceil(n / stdRows), go = (tall ? 6.2 : 5.2) * r + sab, dl = tall ? Math.max(5.6 * r, nlh ? nlh + 0.225 * r : 0) : 0 /* [news] the band over Play is the strip's; a line taller than it (a title so long that it takes a row of its own) has the band it needs, and the six the less */, stdRs = rowsOf(Array(stdRows).fill(per)), roomOf = (xs) => SH - go - dl - stdRows * labels - tot(xs) + back(xs) - (tall ? 2.6 : 3.6) * r; // what is left for the drawings: under the label (upright) or the bar (sideways)
			const d = Math.max(1, window.devicePixelRatio || 1), fine = (x) => (tall ? Math.max(1, Math.floor(x * d + 1e-6) / d) : Math.floor(x)); /* d: the device's pixels to one of the page's, AS IT IS (3, or 3.5 on a phone set so): a size is whole when it is a whole number of THOSE to each of the drawing's pixels */ // upright, where the HEIGHT sets the size, it is counted in the device's own pixels (a small phone 18 px shorter keeps 5 of its 6 pixels to each of the drawing's, not half the size)
			// One count of lines for the whole six: where any label needs two lines, every label takes two, wherever that leaves
			// the six their size (upright in two rows it does: each row gives its height back from the gap under it). Only where
			// it would cost the six a size do the rows differ, and in three rows, which have no height to spare.
			{ const e = exRow(stdRs); if (e.some(Boolean) && !e.every(Boolean)) { const al = e.map(() => LX), ws = tall ? fine(wide / per / 58) : Math.floor(wide / per / 58); ALL = Math.min(ws, fine(roomOf(al) / (64 * stdRows))) >= Math.min(ws, fine(roomOf(e) / (64 * stdRows))); } }
			const x0 = extra(stdRs), room = roomOf(x0);
			let u = Math.max(1, Math.min(tall ? fine(wide / per / 58) : Math.floor(wide / per / 58), fine(room / (64 * stdRows)))) /* upright the size the WIDTH sets is counted in the device's pixels too: where a device gives 2.625 or 2.75 of its pixels to one of the page's, two of the page's pixels are not a whole number of its own */, rows = rowsOf(Array(stdRows).fill(per)), three = false, s = sized(u), t = 0, xs = x0; // t: how far three rows are drawn together (0 to 1), no further than they need
			// The foot in three rows: a gap under the last row's labels, Play, a gap, THE LINE UNDER PLAY (never dropped: it says
			// what he plays against; one line there, where it runs is in the bar) and the margin under it. Drawn together (t from
			// 0 to 1) Play is a finger tall and the gaps close. Where three rows then do not fit, the six step down a size.
			let LINE = 0; const foot = (t) => (0.4 - 0.15 * t) * r + (LINE ? LINE + (0.3 - 0.1 * t) * r : 0) + Math.max(44, (3 - 0.25 * t) * r) + (0.5 - 0.15 * t) * r, give = () => 0.875 * r + foot(0) - foot(1);
			const underPlay = () => { const vs = box.querySelector('.vs'); if (!vs || !vs.getClientRects().length) return 0; const vw = vs.querySelector('.vw'), rg = document.createRange(); rg.selectNodeContents(vs); if (vw) rg.setEndBefore(vw); const tops = [...rg.getClientRects()].filter((x) => x.width > 0.5).map((x) => x.top + x.height / 2).sort((a, b) => a - b); let lines = 0, last = -99; for (const y of tops) { if (y - last > 6) lines++; last = y; } return lines ? lines * (parseFloat(getComputedStyle(vs).lineHeight) || 16.2) + 2 : 0; }; // its height as three rows show it: its own lines without where it runs, and 1 px over and under
			if (!apart(s, rows)) {
				if (tall && u > 1 && n === 6) { LINE = underPlay(); const loose = SH - 10.1 * r - foot(0) - sab - ov, budget = loose + give(); let best = null; // loose: top 0.3 r, three rows' names and labels (3.1 r each), two gaps of 0.25 r, and the foot; drawn together those give up give() more
					for (const p of [[2, 2, 2], [3, 2, 1], [3, 1, 2], [2, 3, 1], [2, 1, 3], [1, 3, 2], [1, 2, 3]]) { const rs = rowsOf(p); if (!apart(s, rs)) continue; const ex = exRow(rs), sum = rs.reduce((t, row) => t + tallest(s, row), 0) + tot(ex); /* a row whose labels take two lines is that much taller */ if (sum <= budget && (!best || sum < best.sum - 0.5)) best = { rs, sum, ex }; if (best && p[0] === 2 && p[1] === 2) break; }
					if (best) { rows = best.rs; three = true; xs = best.ex; t = clamp(0, (best.sum - loose) / give(), 1); } }
				if (!three) { let k = Math.ceil(u * d - 1e-6); while (k > d && !apart(s, rows)) { k--; u = Math.max(1, k / d); s = sized(u); } } } // a size down is one of the DEVICE's pixels down (on a phone of three to one: 6 of its pixels for each of the drawing's become 5), so the drawings stay sharp and step down a little, not by half; never under one to one
			const ys = [], hs = rows.map((row) => (three ? tallest(s, row) + 2 : 70 * u)); // ys: where each row's feet stand; hs: how far a place's own box reaches above them
			const L3 = three ? labels - 0.15 * r * t : labels; // a place's name and label: in three rows drawn together, the two stand a little closer
			if (three) { let y = SH - foot(t) - sab - ov - L3 - xs[rows.length - 1]; for (let k = rows.length - 1; k >= 0; k--) { ys[k] = Math.round(y); y -= L3 + (k ? xs[k - 1] : 0) + (0.25 - 0.125 * t) * r + tallest(s, rows[k]); } }
			else { const K = rows.length - 1, give = tall && rows.length === 2, last = SH - go - dl - labels - xs[K] - 0.4 * r + (give && xs[K] ? GB : 0); rows.forEach((row, k) => { let y = last; for (let j = k; j < K; j++) y -= labels + xs[j] + 64 * u + 0.9 * r - (give && xs[j] ? GR : 0); ys[k] = Math.round(y); }); }
			box.dataset.fit = `${u} ${Math.round(wide)}x${Math.round(SH)} ${feet.map((f) => f.r - f.l + 1).join(',')}`; // what the rows were chosen from (size, the room, each drawing's width in its own pixels; 64 is one not in the table): read when two loads disagree
			if (three) { box.dataset.rows = '3'; box.style.setProperty('--nm-b', ((1.4 - 0.15 * t) * r).toFixed(1) + 'px'); box.style.setProperty('--go-b', ((0.4 - 0.15 * t) * r + sab).toFixed(1) + 'px'); box.style.setProperty('--go-g', ((0.3 - 0.1 * t) * r).toFixed(1) + 'px'); box.style.setProperty('--go-h', Math.max(44, (3 - 0.25 * t) * r).toFixed(1) + 'px'); box.style.setProperty('--go-l', LINE.toFixed(1) + 'px'); } else { delete box.dataset.rows; for (const v of ['--nm-b', '--go-b', '--go-g', '--go-h', '--go-l']) box.style.removeProperty(v); } box.style.setProperty('--slot', (wide / per).toFixed(1) + 'px');
			if (gh) { const go = box.querySelector('.go'), play = go && (go.querySelector('[data-play]') || go), pb = play && play.getClientRects().length ? play.getBoundingClientRect() : go && go.getClientRects().length ? go.getBoundingClientRect() : null; if (pb) pz.querySelector('.top').style.setProperty('--play-top', Math.round(pb.top - pz.getBoundingClientRect().top) + 'px'); } // [games] Play's top as these rows leave it, written at once: the line stands over it (the watcher below writes it too, a frame later, when Play alone changes)
			const fh = box.querySelector('.fh'); if (fh) { fh.style.display = three ? 'none' : ''; fh.style.top = `${Math.max(0.3 * r, ys[0] - 64 * u - 2.3 * r).toFixed(1)}px`; }
			rows.forEach(([a, z], k) => { const slot = wide / (z - a), dx = [];
				// Each drawing stands in the middle of its place; where two would meet (a wide one beside another) they are moved apart, all inside the scene's sides. Its name stays in its own place.
				for (let i = a; i < z; i++) dx[i] = slot * (i - a) + slot / 2 - s[i].w / 2;
				for (let it = 0; it < 8; it++) { for (let i = a; i < z - 1; i++) { const over = dx[i] + s[i].w + G - dx[i + 1]; if (over > 0) { dx[i] -= over / 2; dx[i + 1] += over / 2; } } for (let i = a; i < z; i++) dx[i] = clamp(M, dx[i], Math.max(M, wide - M - s[i].w)); }
				let met = false; for (let i = a; i < z - 1; i++) if (dx[i] + s[i].w + 0.5 > dx[i + 1]) met = true;
				if (met) { const gap = Math.max(0, wide - s.slice(a, z).reduce((t, d) => t + d.w, 0)) / (z - a + 1); let x = gap; for (let i = a; i < z; i++) { dx[i] = x; x += s[i].w + gap; } } // (if moving apart did not settle: spread evenly across the row)
				for (let i = a; i < z; i++) { const b = fms[i], f = feet[i], left = slot * (i - a), mid = (f.l + f.r + 1) / 2, H0 = hs[k], img = b.querySelector(':scope > img').style, sh = b.querySelector(':scope > .sh').style, at = dx[i] - f.l * u; // at: the picture's left edge in the scene
					b.style.setProperty('--slot', slot.toFixed(1) + 'px'); b.style.left = `${left.toFixed(1)}px`; b.style.top = `${(ys[k] - H0).toFixed(1)}px`; b.style.height = `${(H0 + L3 + xs[k]).toFixed(1)}px`; if (xs[k]) b.dataset.two = lw[i] && lw[i].two <= slot - 4 ? '' : 'snug'; else if (lw[i] && lw[i].one > slot - 4) b.dataset.snug = lw[i].snug <= slot - 2 ? '' : '2'; { const nm = b.querySelector(':scope > .nm'); if (nm) { nm.style.fontSize = ''; if (nm.scrollWidth > nm.clientWidth + 0.5) { b.setAttribute('data-long', ''); for (let px = 14; px >= 12 && nm.scrollWidth > nm.clientWidth + 0.5; px -= 0.5) nm.style.fontSize = px + 'px'; if (nm.scrollWidth > nm.clientWidth + 0.5) box.setAttribute('data-bare', ''); } } } /* [names] a name is whole in its place as THIS device draws it: one that does not fit is marked long (14 px) and, where that is not enough, set smaller by half pixels, never under 12; where even that does not fit (sideways with a sheet open beside the six, a place is about 50 px wide) the names are put away while it is so */
					img.width = `${(96 * u).toFixed(2)}px`; img.left = `${(at - left).toFixed(1)}px`; img.top = `${(H0 - (f.b + 1 + s[i].air) * u).toFixed(1)}px`;
					const sw = Math.max(18, (f.r - f.l + 1) * 0.74) * (s[i].air ? 0.8 : 1) * u; sh.width = `${sw.toFixed(1)}px`; sh.height = `${(sw * 0.17).toFixed(1)}px`; sh.left = `${(at - left + mid * u).toFixed(1)}px`; sh.top = `${H0.toFixed(1)}px`; } });
			// in three rows the top one may stand higher than the place's horizon: the ground comes up to its feet (view.js paints the place again from what this returns)
			const want = three ? Math.max(Math.round(1.5 * r), Math.round(Math.min(hz, ys[0] - 0.5 * r))) : hz; st.setProperty('--horizon', (want / SH * 100).toFixed(2) + '%'); return want; },
		// A drawing stands with its middle over its place, and some reach far to one side (a back as much as 38 of its
		// pixels left of its middle): the screen's edge would cut it. nudge says by how many of its own pixels view.js's
		// stand() moves this one in, so that its box (f, from feet.js) keeps inside its band: 0 for most.
		nudge: (key, f, u) => { const [lo, hi] = band[key], bx = key === 'you' ? youX : netX, least = Math.ceil((lo - bx) / u - 1e-6) + (f.c - f.l), most = Math.floor((hi - bx) / u + 1e-6) - (f.r + 1 - f.c);
			return (key === 'you' ? Math.max(Math.min(0, most), least) : Math.min(Math.max(0, least), most)) || 0; }, // the screen's own edge wins where both cannot hold
		pos: { net: [netX, netY - 21 * kn], you: [youX, youY - 15 * ky] },
		// A note (a refused choice, a quiet word) covers no words and no control: view.js's placeToast() asks here where it
		// goes, with its own test of a place (`clear`). The stylesheet's place comes first (upright the scene's foot, sideways
		// over the tray); if words stand there (upright his plate does), the nearest clear height, in the middle, then at
		// the left and the right; and if the whole screen is words (a sheet, the end), the stylesheet's place after all.
		// [note] A note stands where it covers no words and no control (the screen's own test, `clear`), as near as it can to
		// its usual place. Sideways the tray slides in when a choice comes up, so its place is read as it is LAID OUT, not as it
		// is seen that moment, and a note is never placed lower than the tray's top. Where a note's one line has no free
		// place (sideways in a short window, both plates at their tallest), it is made narrower, so it takes two or three lines
		// beside a plate, over a Pokemon's picture, which a note may cover.
		note: (w0, h0, calm, clear, box, t) => { const sb = scene.getBoundingClientRect(), bar = pz.querySelector('.top').getBoundingClientRect(), tray = pz.querySelector('.tray'), tb = tray && tray.getBoundingClientRect(), W = box.width, H = box.height;
			if (t && t.style.maxWidth) t.style.maxWidth = ''; let w = t ? t.offsetWidth : w0, h = t ? t.offsetHeight : h0;
			const laid = (e) => { let y = 0; for (let a = e; a && a !== pz; a = a.offsetParent) y += a.offsetTop; return y; }, wide = mode !== 'tall' && tb && tb.height > 0, keys = wide ? laid(tray) : H; // (the tray's top when it has come in)
			const six = [...pz.querySelectorAll('.hud .pips .pip')].filter((e) => e.getClientRects().length).map((e) => e.getBoundingClientRect()), gap = 0.35 * r, offSix = (x, y, w, h) => !six.some((q) => !(q.right <= box.left + x - gap || q.left >= box.left + x + w + gap || q.bottom <= box.top + y - gap || q.top >= box.top + y + h + gap)); // (the other side's six are pressed on a phone and hold no words: the screen's test does not know them)
			const plates = [...pz.querySelectorAll('.hud .plate')].filter((e) => e.getClientRects().length).map((e) => e.getBoundingClientRect()), offPlates = (x, y, w, h) => !plates.some((q) => !(q.right <= box.left + x || q.left >= box.left + x + w || q.bottom <= box.top + y || q.top >= box.top + y + h)); // (a note may lie on a plate's empty corner, off its words; it does so only where it has no place off the plates)
			const from = Math.round(bar.bottom - box.top + 4), place = (w, h, strict) => { const want = Math.round(wide ? laid(tray) - 2.6 * r - h : sb.bottom - box.top - 0.6 * r - h), to = Math.min(H - h - 6, Math.floor(keys - 0.35 * r - h)), mid = Math.round((W - w) / 2);
				for (const x of [mid, Math.round(0.75 * r), Math.round(W - w - 0.75 * r)]) { let best = null; for (let y = from; y <= to; y += 4) if (clear(x, y, w, h) && offSix(x, y, w, h) && (!strict || offPlates(x, y, w, h)) && (best === null || Math.abs(y - want) < Math.abs(best - want))) best = y; if (best !== null) return [x, best]; }
				return [mid, Math.max(from, Math.min(to, want)), true]; };
			let first = null; for (const strict of [true, false]) { const whole = place(w, h, strict); if (!whole[2] || !t) return whole; first = whole;
				for (const part of [0.5, 0.42, 0.36, 0.3]) { const cap = Math.max(Math.round(W * part), Math.round(11 * r)); if (cap >= w - 1) continue; t.style.maxWidth = `${cap}px`; const got = place(t.offsetWidth, t.offsetHeight, strict); if (!got[2]) return got; }
				t.style.maxWidth = ''; }
			return first; },
		// Where a damage number starts, given its Pokemon's middle (x, y) as the camera shows it and its place's size.
		// The number stands in a layer outside the camera (the screen's `.fx.nums`), so these are the screen's pixels.
		// Upright each rises over its own Pokemon and keeps clear of the plates: the far one's right of its plate and
		// its six, his own left of his plate, which stands at the scene's foot.
		dmg: mode !== 'tall' && mode !== 'wide' ? null : (key, x, y, size, half = 0, up = 0) => { /* sideways too: the other side's right of its plate and its six (at 644 x 342 it rose over them), his own left of his plate (at 644 wide it began over the plate's corner) */ // all in the scene's pixels as the camera shows them now; half: half the number's width
			const sb = scene.getBoundingClientRect(), box = (sel) => { const e = pz.querySelector(sel), q = e && e.getBoundingClientRect(); return q && q.width ? q : null; }, gap = 0.6 * r, tall = 1.9 * r; // tall: half the number's height and a little; gap: more than the 0.5r within which view.js's offPlate() takes a figure to its plate's far side
			// the far one's: over its Pokemon, right of its plate and its six; it rises 48 px and stays under the scene's top
			if (key === 'net') { const p = box('.hud.net .plate'), six = box('.hud.net .pips'), left = Math.max(p ? p.right - sb.left : 0, six ? six.right - sb.left : 0) + half + gap; const wx = box('.weather'); return [Math.max(half + gap, Math.min(SW - half - gap, Math.max(left, x - 0.26 * size))), Math.max((mode === 'wide' ? top : 0) + 48 + tall, wx ? wx.bottom - sb.top + 48 + (up || 1.7 * r) + 2 : 0, y - 0.3 * size)]; } // and under the weather's label through its WHOLE rise, the fade included, by its own measured height (it was held clear only while it is read, by a height guessed for a narrower face: in a taller one its top reached the label)
			// his own: over his Pokemon, left of his plate (which stands at the scene's foot and may have a dark back)
			const p = box('.hud.you .plate'), right = (p ? p.left - sb.left : SW) - half - gap; let X = Math.max(half + gap, Math.min(right, x + 0.5 * size)), Y = Math.min(SH - tall, y - 0.1 * size);
			// [six] The other side's plate and six may stand over his own Pokemon's column, and sideways that plate can GROW while
			// the figure rises (a line of chips when a move lowers its user's own stat: the six then stand 20 px lower, and a figure
			// that had started just low enough ended its rise over them). So sideways a figure that would stand under their column
			// is first moved LEFT, clear of it, while its middle stays on his own picture: nothing they do can then reach it. Only
			// a figure too wide for that keeps its place, and starts low enough to end its 48 px under them where they stand
			// LOWEST (what the plate may still grow by), as far as the scene's foot allows.
			const col = ['.hud.net .plate', '.hud.net .pips'].map(box).filter(Boolean), cl = col.length ? Math.min(...col.map((t) => t.left)) - sb.left : SW, cr = col.length ? Math.max(...col.map((t) => t.right)) - sb.left : 0, under = (at, g) => col.length > 0 && cl < at + half + g && cr > at - half - g;
			if (mode === 'wide' && under(X, gap)) { const xl = cl - half - 4; if (xl >= half + 4 && xl >= x - 0.3 * size) X = xl; }
			if (under(X, mode === 'wide' ? 3 : gap)) { const pl = pz.querySelector('.hud.net .plate'), shows = (sel) => { const e = pl && pl.querySelector(sel); return !!e && !e.hidden && e.getClientRects().length > 0 && e.getBoundingClientRect().height > 1; }, grow = mode !== 'wide' ? 0 : (shows('.mods') ? 0 : 20) + (shows('.who .next') ? 0 : 20) + (pl && pl.hasAttribute('data-kit2') ? 0 : 16);
				for (const t of col) { const need = t.bottom - sb.top + 48 + tall + (mode === 'wide' ? 5 : 0); Y = Math.max(Y, Math.min(need + grow, Math.max(need, SH - tall))); } }
			return [X, Y]; } };
}

// Upright each plate stands in the other Pokemon's column: the other side's over his own picture, his own under the
// other side's feet. With only what a plate always has, neither can reach a picture (phoneLayout sizes the pictures
// so, from the tallest and widest drawings there are). With more on it (a line of chips, a long status on a line of
// its own) on a short scene, one could: then that plate gives way, its chips first (data-squeeze=1), then what bad
// poison takes next (2); his own gives up its chips (data-squeeze-you). All of it is in the cards. The measure is
// of where things stand, not of where they are in the middle of a move, and it is taken again whenever a plate
// changes size, a Pokemon is stood, or Spikes land (phoneWatch).
function phoneRoom(pz) { if (pz._phoneNames) pz._phoneNames();
	delete pz.dataset.squeeze; delete pz.dataset.squeezeYou; const chips = () => { if (pz._phoneChips) pz._phoneChips(); }; chips(); /* [chips] the rows are fitted anew for the room measured below, and again when a plate gives way */ const mode = pz.dataset.phone; if (mode !== 'tall' && mode !== 'wide') return;
	const q = (s) => pz.querySelector(s), sc = q('.scene').getBoundingClientRect(), num = (k) => Number(pz.style.getPropertyValue(k)) || 1;
	// a picture's standing box, from its target's own place in its slot (the slot is hung by its middle and its foot)
	const stood = (key) => { const slot = q('.slot.' + key), hit = slot && slot.querySelector('.hit:not(.d)'); if (!hit || hit.hidden || !hit.offsetHeight) return null; const u = num(key === 'net' ? '--un' : '--uy'), left = sc.left + slot.offsetLeft - slot.offsetWidth / 2 + hit.offsetLeft, top = sc.top + slot.offsetTop - slot.offsetHeight + hit.offsetTop;
		return { left: left + 4 * u, top: top + 4 * u, right: left + hit.offsetWidth - 5 * u, bottom: top + hit.offsetHeight - (key === 'net' ? 4 * u : 0) }; };
	const up = (k) => !q('.hud.' + k).classList.contains('gone'), mine = stood('you'), theirs = stood('net');
	// sideways, in a short window (a small phone turned: 644 x 360), his own plate with two lines of chips grew up into the other
	// side's picture: there too it gives up its chips (they are in its card). It is measured where it stands, chips and all.
	if (mode === 'wide') { pz.style.removeProperty('--you-w'); if (theirs && up('you')) { const over = () => { const plate = q('.hud.you .plate').getBoundingClientRect(); return plate.top < theirs.bottom + 1 && plate.bottom > theirs.top && plate.left < theirs.right && plate.right > theirs.left ? plate : null; };
			if (over()) { pz.dataset.squeezeYou = '1'; chips(); } const still = over(); // (the flag takes its chips off at once: phone.css) with a status line it may still reach the picture's foot: then it is made narrower, to end before the picture (128 px at least)
			if (still) { pz.style.setProperty('--you-w', Math.max(128, Math.floor(theirs.left - 3 - still.left)) + 'px'); chips(); } }
		// [chips] sideways the two plates share one band of the scene: their plate grows down with its chips (its marks hang
		// under it) and his grows up. Where their block would reach his plate, THEIR plate gives way first (his own keeps
		// its lines), then his.
		// (their marks hang under their plate and over his picture's place: a line more of chips on their plate lowers them into his picture, so there too their plate gives way)
		if (mine && up('net')) { const six = q('.hud.net .pips'), s = six && six.getClientRects().length ? six.getBoundingClientRect() : null; if (s && s.bottom - 11 > mine.top - 1 && s.right >= mine.left && s.left <= mine.right && q('.hud.net .plate .mods .mod')) { pz.dataset.squeeze = '1'; chips(); } }
		if (up('net') && up('you')) { const meet = () => { const a = q('.hud.net .plate').getBoundingClientRect(), six = q('.hud.net .pips'), s = six && six.getClientRects().length ? six.getBoundingClientRect() : null, b = q('.hud.you .plate').getBoundingClientRect(); if (!a.height || !b.height) return false; return (a.bottom > b.top - 1 && a.left < b.right && a.right > b.left) || (!!s && s.bottom - 11 > b.top - 1 && s.left < b.right && s.right > b.left); };
			if (meet()) { if (!pz.dataset.squeeze) { pz.dataset.squeeze = '1'; chips(); } if (meet() && !pz.dataset.squeezeYou) { pz.dataset.squeezeYou = '1'; chips(); } } }
		return; }
	// the other side's block ends with its marks' discs, 11 px above their row's foot
	if (mine && up('net')) for (const level of ['1', '2']) { const six = q('.hud.net .pips'); if (!six) break; const pips = six.getBoundingClientRect(); if (pips.bottom - 11 <= mine.top - 1 || pips.right < mine.left || pips.left > mine.right) break; pz.dataset.squeeze = level; chips(); }
	// his own plate, where it will stand (its foot on the scene's, or over his Spikes), not where a move has it now
	if (theirs && up('you')) { const plate = q('.hud.you .plate').getBoundingClientRect(), foot = sc.bottom - 6 - (q('.spikes.you:is([data-n="1"], [data-n="2"], [data-n="3"])') ? 36 : 0);
		if (foot - plate.height < theirs.bottom + 1 && plate.left < theirs.right && plate.right > theirs.left) { pz.dataset.squeezeYou = '1'; chips(); } }
}
// [formes] A name of twelve letters or more ("Deoxys-Defense": a forme is called by its forme) is marked, and set a
// size smaller in phone.css, so that the whole of it stands on its plate and in its place on the first screen: the
// forme is the end of the name, and a name cut short would lose exactly that.
const longName = (e) => !!e && e.textContent.trim().length > 11;
function phoneWatch(pz) {
	if (pz._phoneWatch || typeof ResizeObserver !== 'function') return; let due = 0;
	{ const names = () => { for (const p of pz.querySelectorAll('.hud .plate')) { const nm = p.querySelector('.nm'), lv = p.querySelector('.who .lv'); p.toggleAttribute('data-long', longName(nm)); if (!nm) continue; nm.style.fontSize = ''; const under = () => !!lv && lv.getClientRects().length > 0 && lv.getBoundingClientRect().top > nm.getBoundingClientRect().bottom - 3; if (under()) { p.setAttribute('data-long', ''); for (let px = 13.5; px >= 12 && under(); px -= 0.5) nm.style.fontSize = px + 'px'; } { const cond = p.querySelector('.who .cond'), st = cond && cond.querySelector('.st'), nx = cond && cond.querySelector('.next'), low = () => !!st && !st.hidden && !(nx && !nx.hidden) && cond.getClientRects().length > 0 && cond.getBoundingClientRect().top > nm.getBoundingClientRect().bottom - 3; if (low()) for (let px = parseFloat(getComputedStyle(nm).fontSize) - 0.5; px >= 12 && low(); px -= 0.5) nm.style.fontSize = px + 'px'; } /* [status] a short status ("PAR") stays beside the name and level too: in a phone's own faces "Skarmory L80 PAR" took a second line on the far plate, which was then a line taller */ const kit = p.querySelector('.kit'); p.removeAttribute('data-kit2'); if (kit && kit.getClientRects().length && kit.scrollWidth > kit.clientWidth + 1) p.setAttribute('data-kit2', ''); /* [item] what it holds is never cut: where its name cannot share the line with the Speed, as this device draws them, it takes a line of its own (phone.css) */ } }; names(); pz._phoneNames = names; // [names] the level stands beside the name as THIS device draws it: a name that pushes it to a line of its own is set smaller by half pixels, never under 12 (the plate keeps its height)
		for (const p of pz.querySelectorAll('.hud .plate')) new MutationObserver(names).observe(p, { childList: true, characterData: true, subtree: true }); } // (the plate, not its name: a plate is empty until its first Pokemon is written on it)
	const again = () => { if (!due) due = requestAnimationFrame(() => { due = 0; phoneRoom(pz); }); };
	const sizes = new ResizeObserver(again), marks = new MutationObserver(again); pz._phoneWatch = true;
	{ const tray = pz.querySelector('.tray'), pop = pz.querySelector('.soundpop'); let was = -1; if (tray && pop) new ResizeObserver(() => { const h = Math.round(tray.getBoundingClientRect().height * 2) / 2; if (h !== was) { was = h; pop.style.setProperty('--tray-h', h + 'px'); } }).observe(tray, { box: 'border-box' }); } /* the tray's own height, for what must end above it (sideways the Sound panel: phone.css). Written on the panel itself, and only when it changes: a write on the screen's box would ask for the layout again */
	// [bar, measured] Sideways the bar keeps room for what stands over it (the turn's mark after the title; Board, History
	// and Team before Menu) and for the chance's figure. Those rooms are measured as this device draws them and written
	// on the elements that read them (phone.css), only when they change, never on the screen's own box.
	{ const top = pz.querySelector('.top'), cl = pz.querySelector('.corner.l'), cr = pz.querySelector('.corner.r'), more = top && top.querySelector('[data-el=more]'), title = top && top.querySelector('.title'), ch = top && top.querySelector('.chance'), n = ch && ch.querySelector('.n'), was = {}; let cx = null;
		const put = (el, k, v) => { v = Math.ceil(v * 2) / 2; if (v > 0 && was[k] !== v) { was[k] = v; el.style.setProperty(k, v + 'px'); } }, w = (e) => e.getBoundingClientRect().width;
		const says = (el, text) => { const cs = getComputedStyle(el); cx = cx || document.createElement('canvas').getContext('2d'); cx.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`; const t = cs.textTransform === 'uppercase' ? text.toUpperCase() : text; return cx.measureText(t).width + (parseFloat(cs.letterSpacing) || 0) * t.length + (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0); }; // what an element would be wide with these words in it
		const bar = () => { put(top, '--cr-w', w(cr)); put(top, '--cl-w', Math.max(w(cl), says(cl, 'Turn 88'))); put(cr, '--menu-w', w(more)); if (title) put(cl, '--title-w', w(title)); if (n) put(ch, '--n-w', says(n, '100%')); }; // (the turn's mark keeps room for two figures, so the bar does not shift at turn 10)
		if (top && cl && cr && more) { const ro = new ResizeObserver(bar); for (const e of [cl, cr, more, title].filter(Boolean)) ro.observe(e, { box: 'border-box' }); bar(); if (document.fonts && document.fonts.ready) document.fonts.ready.then(bar); }
		// [name] The name's field is as wide as its name, measured as this device draws it. A field clips its words at its
		// edge and says nothing of it, so a field narrower than its name shows a cut name ("Guest 12"). Two pixels are its
		// border's and one is air. Read again when he types, when the screen writes a name (a phase begins), and when the
		// faces are ready.
		// Where the bar cannot give the name its width, the field's side padding gives (12 px to 6) and is kept so only where
		// that makes the name whole; a name still too long is shown from its start with the field as it always is.
		const me = top && top.querySelector('input.me'), wide = () => says(me, me.value || me.placeholder || '') + 3, short = () => { const cs = getComputedStyle(me), side = ['paddingLeft', 'paddingRight', 'borderLeftWidth', 'borderRightWidth'].reduce((a, k) => a + (parseFloat(cs[k]) || 0), 0); return w(me) - side + 0.5 < wide() - 3 - (parseFloat(cs.paddingLeft) || 0) - (parseFloat(cs.paddingRight) || 0); };
		const named = () => { if (!me || me.hidden || !me.getClientRects().length) return; if (me.dataset.snug) delete me.dataset.snug; put(top, '--me-w', wide()); if (!short()) return; me.dataset.snug = '1'; put(top, '--me-w', wide()); if (short()) { delete me.dataset.snug; put(top, '--me-w', wide()); } };
		if (me) { me.addEventListener('input', named); new MutationObserver(named).observe(pz, { attributes: true, attributeFilter: ['data-phase'] }); new MutationObserver(named).observe(me, { attributes: true, attributeFilter: ['hidden'] }); new ResizeObserver(named).observe(top, { box: 'border-box' }); named(); if (document.fonts && document.fonts.ready) document.fonts.ready.then(named); } }
	// [news] Menu is shut at rest, so what is new in the list is marked on Menu itself (phone.css: a small mark) while the
	// row that opens the list carries the count; Menu's name for a screen reader says it too.
	{ const more = pz.querySelector('.top [data-el=more]'), chip = pz.querySelector('[data-el=modelBtn]');
		if (more && chip) { const base = more.getAttribute('aria-label') || 'Menu', mark = () => { const n = chip.hidden ? null : chip.querySelector('.nwm'), t = n ? n.textContent.trim() : ''; if ((more.dataset.news || '') === t) return; if (t) { more.dataset.news = t; more.setAttribute('aria-label', `${base} \u00b7 ${t} in the list of models`); } else { delete more.dataset.news; more.setAttribute('aria-label', base); } };
			new MutationObserver(mark).observe(chip, { childList: true, attributes: true, attributeFilter: ['hidden'] }); mark(); } }
	// [games] The quiet line of a name's games (phone.css): upright it stands over Play, so Play's top is read as it is drawn
	// and written on the bar, where the line is. While the download's strip stands where the line would (upright over Play
	// in two rows; sideways under the bar), the line waits: it is back when the strip is gone.
	{ const top = pz.querySelector('.top'), first = pz.querySelector('.first'); let was = -1, asked = 0;
		const place = () => { asked = 0; const g = top && top.querySelector('.namegames'); if (!g || g.hidden || !g.getClientRects().length) return; const go = first && first.querySelector('.go'), play = go && (go.querySelector('[data-play]') || go), pb = play && play.getClientRects().length ? play.getBoundingClientRect() : go && go.getClientRects().length ? go.getBoundingClientRect() : null;
			if (pb) { const y = Math.round(pb.top - pz.getBoundingClientRect().top); if (y !== was) { was = y; top.style.setProperty('--play-top', y + 'px'); } }
			const strip = first && first.querySelector('.dlbox .dl, .dlbox'), a = g.getBoundingClientRect(), b = strip && strip.getClientRects().length ? strip.getBoundingClientRect() : null, meets = !!b && Math.min(a.right, b.right) - Math.max(a.left, b.left) > 0.5 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 0.5; if (meets !== (g.dataset.away === '1')) { if (meets) g.dataset.away = '1'; else delete g.dataset.away; } };
		const later = () => { if (!asked) asked = requestAnimationFrame(place); };
		if (top && first) { new MutationObserver(later).observe(top, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden'] }); new MutationObserver(later).observe(first, { childList: true, subtree: true, attributes: true, attributeFilter: ['style', 'data-rows', 'hidden', 'class'] }); new ResizeObserver(later).observe(pz); place(); if (document.fonts && document.fonts.ready) document.fonts.ready.then(place); } }
	// [times] A move's name stands clear of the tab on its button ("¼×", "1/8×") as this device draws both: a name
	// that would run under the tab is set smaller by half pixels, never under 12.
	{ const tray = pz.querySelector('.tray'); const fit = () => { for (const b of tray.querySelectorAll('.move')) { const n = b.querySelector('.n'), x = b.querySelector('.xm'); if (!n) continue; if (n.style.fontSize) n.style.fontSize = ''; if (!x || !x.getClientRects().length) continue; const xr = x.getBoundingClientRect(), rg = document.createRange(); rg.selectNodeContents(n); const under = () => { const t = rg.getBoundingClientRect(); return t.width > 0 && t.right > xr.left - 2 && t.left < xr.right && t.top < xr.bottom - 0.25 && t.bottom > xr.top + 0.25; }; // (a quarter pixel: a face's line is taller than its letters, and a tab that only meets that line by half a pixel is still on it)
			if (under()) for (let px = parseFloat(getComputedStyle(n).fontSize) - 0.5; px >= 12 && under(); px -= 0.5) n.style.fontSize = px + 'px'; } };
		if (tray) { new MutationObserver(fit).observe(tray, { childList: true, subtree: true, characterData: true }); new ResizeObserver(fit).observe(tray); pz._phoneMoves = fit; } }
	// [caption] Upright, the line under the sentence is one line; where two things are said at once and it is longer than the
	// strip is wide, it takes two (data-fit). It is never ended in an ellipsis, and its face does not change (phone.css).
	// The sentence over it gives half pixels of its size, never under 12, where it would otherwise lose a third line to
	// its two-line box, stand on the line under it, or leave the strip (a short strip, a long sentence, a face whose
	// letters are wider or taller than another's): each is read as the device draws it.
	// [seat] "Its pick" under them is one line the window's width ("Turn 13  PokeZero: \u2192 Noctowl 61%  you: Hyper Beam 0%").
	// Longer than that as this device draws it, it gives in this order (data-fit on it): 1 its gaps; 2 a second line, his own choice under PokeZero's, the strip over it 15 px shorter; 3 where the strip's
	// words do not fit in that with the sentence at 14 px or more (a two-line sentence with a line under it), one line again and his own move's NAME gives: he
	// has just pressed it, and its share stays ("you 12%"); 4 only then the turn's number (once the next choice is up nothing
	// else says which turn the line speaks of: the bar's corner names the new one). Nothing is ended in an ellipsis.
	{ const cap = pz.querySelector('.caption'), main = cap && cap.querySelector('.main'), sub = cap && cap.querySelector('.subl'), seat = pz.querySelector('.seat'); let busy = false;
		const ink = (e) => { const rg = document.createRange(); rg.selectNodeContents(e); return rg.getBoundingClientRect(); };
		const words = (least) => { if (sub.hasAttribute('data-fit')) sub.removeAttribute('data-fit'); if (main.style.fontSize) main.style.fontSize = ''; if (sub.style.marginTop) sub.style.marginTop = ''; if (pz.dataset.phone === 'wide' && main.textContent && main.getClientRects().length) { const box = cap.getBoundingClientRect(), wide = () => { const m = ink(main); return m.left < box.left - 0.6 || m.right > box.right + 0.6; }; for (let px = Math.floor(parseFloat(getComputedStyle(main).fontSize) * 2) / 2; wide() && px > 12;) { px -= 0.5; main.style.fontSize = px + 'px'; } } /* [said at a choice] sideways the sentence is one line: one longer than its strip (the simulator's warning of the turn limit) gives half pixels too */ if (pz.dataset.phone !== 'tall') return true; // true: the strip's words are whole in it, the sentence at `least` px or more
			if (sub.textContent && sub.scrollWidth > sub.clientWidth + 1) sub.setAttribute('data-fit', '');
			if (!main.textContent || !main.getClientRects().length) return true; const box = cap.getBoundingClientRect(), under = () => sub.textContent && sub.getClientRects().length > 0, cut = () => { const rg = document.createRange(); rg.selectNodeContents(main); const tops = [...rg.getClientRects()].filter((x) => x.width > 0.5).map((x) => x.top).sort((a, b) => a - b), gap = parseFloat(getComputedStyle(main).fontSize) * 0.5; let n = tops.length ? 1 : 0; for (let i = 1; i < tops.length; i++) if (tops[i] - tops[i - 1] > gap) n++; return n > 2; }; // a third line laid out (the clamp hides it, a range still counts it); NOT scrollHeight: a face whose letters are taller than its line (a phone's serif) reads 2 px over with nothing cut
			const lower = () => { if (sub.style.marginTop) sub.style.marginTop = ''; if (!under()) return; const over = ink(main).bottom - ink(sub).top + 1; if (over > 0) sub.style.marginTop = (parseFloat(getComputedStyle(sub).marginTop) + Math.ceil(over)) + 'px'; }; // the letters of a face are taller than its lines: where the sentence's feet would reach the line under it, that line stands that much lower (1 px clear)
			const out = () => { const m = ink(main), u = under() ? ink(sub) : null; return m.top < box.top - 1.5 || (u ? u.bottom : m.bottom) > box.bottom + 1.5 || (!!u && m.bottom > u.top + 0.5); };
			let px = Math.floor(parseFloat(getComputedStyle(main).fontSize) * 2) / 2; const less = () => { px -= 0.5; main.style.fontSize = px + 'px'; };
			while (cut() && px > least) less(); lower(); while ((cut() || out()) && px > least) { less(); lower(); } // first what its two lines hold (a third line would be counted in its letters' reach), then the line under it, then the strip
			return !(cut() || out()); };
		const long = () => seat.scrollWidth > seat.clientWidth + 1 || [...seat.children].some((x) => x.getClientRects().length > 0 && x.scrollWidth > x.clientWidth + 1);
		const room2 = () => { if (!cap) return true; const c = pz.querySelector('.corner.r'), ch = (c && c.getBoundingClientRect().height) || 44; return cap.getBoundingClientRect().height >= ch + 2; }; // a second line takes 15 px of the strip: only where the strip's chips (Board, History, Team; Skip) still stand in what is left (a short strip, 48 px on a short window, has no room: there his own move's name gives)
		const pick = () => { if (!seat) return; if (seat.hasAttribute('data-fit')) seat.removeAttribute('data-fit'); if (pz.dataset.phone !== 'tall' || seat.hidden || !seat.children.length || !seat.getClientRects().length) return; if (!long()) return; for (const f of ['1', '2']) { seat.setAttribute('data-fit', f); if (f === '2' && !room2()) break; if (!long()) return; } seat.setAttribute('data-fit', '3'); if (long()) seat.setAttribute('data-fit', '4'); };
		const two = () => !!seat && seat.getAttribute('data-fit') === '2', fit = (both) => { if (busy) return; busy = true; try { if (both) pick(); if (!words(two() ? 14 : 12) && two()) { seat.setAttribute('data-fit', '3'); if (long()) seat.setAttribute('data-fit', '4'); words(12); } } finally { busy = false; } }; // the second line is kept where the sentence over it stays at 14 px or more; else form 3, and the sentence has the whole strip
		if (cap && main && sub) { new MutationObserver(() => fit(false)).observe(cap, { childList: true, characterData: true, subtree: true }); new ResizeObserver(() => fit(false)).observe(cap); pz._phoneSub = () => fit(false);
			if (seat) { new MutationObserver(() => fit(true)).observe(seat, { childList: true, characterData: true, subtree: true, attributes: true, attributeFilter: ['hidden', 'class'] }); /* 'class': once the next choice is up the line gains its turn's number (.was), and is longer */ pz._phoneSeat = () => fit(true); } } }
	// [luck] The end's open turn says whose luck it was, one or two causes. Each cause stays whole (phone.css); where one
	// alone is wider than its cell as the device draws it, the cell takes the band's whole row. Read again whenever the
	// end's words or its width change. (The end's frame is made anew at each end: what is watched is the box that holds it.)
	{ const over = pz.querySelector('[data-el=over]');
		const fit = () => { if (!pz.dataset.phone) return; for (const c of over.querySelectorAll('.rvb .c')) { const ws = c.querySelectorAll('.why .w1'); if (!ws.length) continue; if (c.dataset.row) delete c.dataset.row; const room = c.clientWidth; let wide = false; for (const w of ws) if (w.getBoundingClientRect().width > room + 0.5) wide = true; if (wide) c.dataset.row = '1'; } };
		if (over) { new MutationObserver(fit).observe(over, { childList: true, subtree: true }); new ResizeObserver(fit).observe(over); window.addEventListener('resize', fit); pz._phoneLuck = fit; } }
	// [chips] A plate's chips, by the markup's rank (data-rank: 1 decides this turn; a chip without one counts as 2).
	// Their plate keeps one line of them and his own two. Where they do not fit as this device draws them, each step
	// is taken only where the one before did not do: the lesser chips give way to "+N", rank 3 before 2 and the last
	// before the first (the card, which a press on the plate opens, lists every one); the chips of rank 1 take their
	// short form (data-short; a hidden length's "turn 2" is "t2"); their plate takes a second line; rank 1 steps from
	// 14 px to 12, then a third line; past that the row says so (data-full) and a check fails. A chip of rank 1 is
	// never put away or cut: it wraps. Where
	// a plate gives way to a picture (phoneRoom: data-squeeze, data-squeeze-you) the lesser chips all go and rank 1
	// keeps ONE line (data-keep shows the row, which phone.css otherwise puts away whole); there "+N" goes before
	// rank 1 is made smaller. Read again whenever a
	// plate's chips or its size change, and by phoneRoom at once when it sets or lifts a squeeze. Off a phone it
	// undoes what it did.
	{ const rank = (c) => +c.dataset.rank || 2, rows = (ms) => { const mids = []; for (const c of ms.children) { if (!c.getClientRects().length) continue; const b = c.getBoundingClientRect(), m = (b.top + b.bottom) / 2; if (!mids.some((t) => Math.abs(t - m) < 7)) mids.push(m); } return mids.length; };
		const fits = (ms, lines) => ms.scrollWidth <= ms.clientWidth + 1 && rows(ms) <= lines, clear = (ms, own) => { for (const c of ms.querySelectorAll('.mod.more[data-by=phone]')) c.remove(); for (const c of own) { c.classList.remove('away'); delete c.dataset.tiny; } for (const k of ['short', 'small', 'tiny', 'snug', 'full', 'keep', 'nomore']) delete ms.dataset[k]; ms._chips = ''; };
		let busy = false, obs = null;
		const fit = () => { if (busy) return; busy = true;
			try { for (const key of ['net', 'you']) { const ms = pz.querySelector(`.hud.${key} .plate .mods`); if (!ms) continue; const own = [...ms.children].filter((c) => !c.classList.contains('more'));
				if (!pz.dataset.phone) { if (ms.dataset.fit) { clear(ms, own); delete ms.dataset.fit; } continue; }
				const tight = !!(key === 'net' ? pz.dataset.squeeze : pz.dataset.squeezeYou), sig = (tight ? 't' : 'n') + ms.clientWidth + '|' + own.map((c) => rank(c) + c.textContent).join('|'); if (ms._chips === sig && ms.dataset.fit && own.every((c) => c._fit)) continue; /* (the screen draws a plate's chips anew without a change: the new ones are not yet fitted, though the row's words are the same) */
				clear(ms, own); ms.dataset.fit = '1'; if (tight && own.some((c) => rank(c) === 1)) ms.dataset.keep = '1'; if (!own.length || !ms.getClientRects().length) continue; /* (put away whole, or empty: fitted when it shows) */
				ms._chips = sig; for (const c of own) c._fit = 1; const lesser = own.map((c, i) => [c, i]).filter(([c]) => rank(c) > 1 && (tight || !c.classList.contains('type')) /* (a changed Pokemon's types stay on its plate: they are put away only where the plate gives way, as before) */ && c.getClientRects().length > 0 /* (not one phone.css has put away already because the scene itself shows it: Spikes, a Substitute, Leech Seed upright) */).sort((a, b) => rank(b[0]) - rank(a[0]) || b[1] - a[1]), lines = tight || key === 'net' ? 1 : 2; let more = null, n = 0;
				const away = (c) => { if (!more) { more = document.createElement('span'); more.className = 'mod more'; more.dataset.by = 'phone'; ms.append(more); } c.classList.add('away'); more.textContent = '+' + ++n; };
				// (before a chip is put away, and before each further one, the chips are tried standing closer, 2 px beside their words for 4: two screens' counts, or two types and the count, then share the line. Kept only where it makes them fit)
				const ok = () => { if (fits(ms, lines)) return true; ms.dataset.snug = '1'; if (fits(ms, lines)) return true; delete ms.dataset.snug; return false; };
				if (tight) for (const [c] of lesser) away(c); if (tight ? fits(ms, lines) : ok()) continue;
				if (!tight) for (const [c] of lesser) { away(c); if (ok()) break; } if (fits(ms, lines)) continue;
				ms.dataset.short = '1'; if (fits(ms, lines)) continue;
				const tiny = () => { for (const c of own) if (rank(c) === 1 && (c.dataset.short || '').includes(':')) c.dataset.tiny = c.dataset.short.split(':')[0]; ms.dataset.tiny = '1'; }; /* (the last form of a chip that names a move, "Enc: Curse": without the move, which the card has) */
				if (tight) { if (more) { more.remove(); more = null; ms.dataset.nomore = '1'; if (fits(ms, 1)) continue; } ms.dataset.small = '1'; if (fits(ms, 1)) continue; tiny(); if (fits(ms, 1)) continue; ms.dataset.snug = '1'; /* (three deciding chips on a plate that has given way, 2 px too wide for its line: they stand closer, with less beside their words, before a second line is taken; the second line made his plate reach the other side's picture where it stands over his Spikes) */ if (!fits(ms, 1) && !fits(ms, 2)) ms.dataset.full = '1'; continue; } /* (three deciding chips on a plate that has given way: a second line at the smallest size, kept low: phone.css) */ /* (where the plate gives way and its one line is full, "+N" itself goes before a deciding chip is made smaller) */
				if (fits(ms, 2)) continue; ms.dataset.small = '1'; if (fits(ms, 2) || fits(ms, 3)) continue; tiny(); if (!fits(ms, 2) && !fits(ms, 3)) ms.dataset.full = '1'; }
				// what is put away is counted in words, "2 more", wherever that fits the lines the row has taken; "+2" (which beside "+2 Atk" reads as a stat's chip) only where the line is otherwise full
				for (const key of ['net', 'you']) { const ms = pz.querySelector(`.hud.${key} .plate .mods`), m = ms && ms.querySelector('.mod.more[data-by=phone]'); if (!m || !m.getClientRects().length || !/^\+\d+$/.test(m.textContent)) continue; const was = m.textContent, r0 = rows(ms); m.textContent = was.slice(1) + ' more'; if (ms.scrollWidth > ms.clientWidth + 1 || rows(ms) > r0) m.textContent = was; } } /* (a third line before a move's name is given up: where there is no room for it the plate gives way, and that is fitted above) */ /* (a third line only at the smaller size; past it the chips still wrap, all on show, and the row is marked full) */
			finally { if (obs) obs.takeRecords(); busy = false; } };
		obs = new MutationObserver(fit); for (const p of pz.querySelectorAll('.hud .plate')) { obs.observe(p, { childList: true, characterData: true, subtree: true }); new ResizeObserver(fit).observe(p); } window.addEventListener('resize', fit); pz._phoneChips = fit; }
	// The first screen's scene is another box than a battle's, so the layout is asked for again when one gives way to
	// the other. Within one turn of the page's script the phase can leave the first screen and come back (a name
	// changed there: the screen is reset, then the six are shown), and a layout made in between is the battle's: so it
	// is asked for again after ANY write of the phase that ends on the first screen, or that passed through it.
	let first = pz.dataset.phase === 'first'; new MutationObserver((ms) => { const now = pz.dataset.phase === 'first'; if (now || now !== first || ms.some((m) => (m.oldValue === 'first') !== now)) { first = now; if (pz._phoneRelayout && pz.dataset.phone) pz._phoneRelayout(); } }).observe(pz, { attributes: true, attributeFilter: ['data-phase'], attributeOldValue: true });
	for (const s of ['.hud.net .plate', '.hud.you .plate', '.pips']) { const e = pz.querySelector(s); if (e) sizes.observe(e); }
	for (const s of ['.slot.net .hit', '.slot.you .hit', '.spikes.you', '.hud.net', '.hud.you']) { const e = pz.querySelector(s); if (e) marks.observe(e, { attributes: true, attributeFilter: ['style', 'hidden', 'data-n', 'class'] }); }
}

// A Pokemon's card opened from its picture, its plate or a mark: on a phone it is a panel in the scene, clear of
// the Pokemon it is about where there is room. c is the card, a child of its plate's box.
export function phoneCard(pz, c, key, L) {
	const hud = c.parentElement, hb = hud.getBoundingClientRect(), box = pz.getBoundingClientRect(), sc = pz.querySelector('.scene').getBoundingClientRect(), bar = pz.querySelector('.top').getBoundingClientRect();
	const ts = getComputedStyle(pz.querySelector('.top')), padL = parseFloat(ts.paddingLeft) || L.r * 0.75, padR = parseFloat(ts.paddingRight) || L.r * 0.75; // the bar's own margins: they hold the safe areas
	const pad = L.r * 0.75, r = c.getBoundingClientRect(); let left, top;
	if (L.mode === 'tall') { left = box.left + (box.width - r.width) / 2; top = key === 'net' ? Math.max(sc.top + pad / 2, sc.bottom - r.height - pad / 2) : sc.top + pad / 2; }
	else { left = key === 'net' ? box.left + padL : box.left + L.free - r.width - (L.sheet ? pad : padR); top = bar.bottom + pad / 3; }
	c.style.left = `${Math.round(left - hb.left - hud.clientLeft)}px`; c.style.top = `${Math.round(top - hb.top - hud.clientTop)}px`; c.style.bottom = 'auto';
}
