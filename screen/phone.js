// phone.js: the Stage on a phone. The desktop screen is view.js and stage.css; what a small window changes is kept
// here and in phone.css, and view.js calls in at a few marked places ("[phone]").
//
// Two arrangements, chosen from the screen's own box (not the device), set as data-phone on .pz:
//   tall   upright: the scene is a box at the top, the caption and the chips a strip under it, then the tray
//   wide   sideways, or any short window: the desktop's arrangement with one thin tray row
// With neither, the screen is the desktop's and nothing here applies. Nothing here applies either unless
// phone.css is linked (it sets --pz-phone), so a page that has not taken the phone layout sees no change.
const clamp = (lo, v, hi) => Math.max(lo, Math.min(hi, v));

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
			// The usual arrangement: upright two rows of three, sideways one row. Where a row's drawings cannot stand apart
			// at that size (three wide ones on a narrow phone), the six are laid out in three rows instead, in their own
			// order, at the same size: two to a row, or, where that is too tall, the split that is least tall. Three rows
			// take the room the words over the six and the download's strip had; the line under Play stays, as one line. Only where no split
			// fits do all six step down a size, in the usual arrangement.
			const stdRows = tall ? 2 : 1, per = Math.ceil(n / stdRows), go = (tall ? 6.2 : 5.2) * r + sab, dl = tall ? 5.6 * r : 0, room = SH - go - dl - stdRows * labels - (tall ? 2.6 : 3.6) * r; // what is left for the drawings: under the label (upright) or the bar (sideways)
			const d = Math.max(1, window.devicePixelRatio || 1), fine = (x) => (tall ? Math.max(1, Math.floor(x * d + 1e-6) / d) : Math.floor(x)); /* d: the device's pixels to one of the page's, AS IT IS (3, or 3.5 on a phone set so): a size is whole when it is a whole number of THOSE to each of the drawing's pixels */ // upright, where the HEIGHT sets the size, it is counted in the device's own pixels (a small phone 18 px shorter keeps 5 of its 6 pixels to each of the drawing's, not half the size)
			let u = Math.max(1, Math.min(Math.floor(wide / per / 58), fine(room / (64 * stdRows)))), rows = rowsOf(Array(stdRows).fill(per)), three = false, s = sized(u), t = 0; // t: how far three rows are drawn together (0 to 1), no further than they need
			// The foot in three rows: a gap under the last row's labels, Play, a gap, THE LINE UNDER PLAY (never dropped: it says
			// what he plays against; one line there, where it runs is in the bar) and the margin under it. Drawn together (t from
			// 0 to 1) Play is a finger tall and the gaps close. Where three rows then do not fit, the six step down a size.
			let LINE = 0; const foot = (t) => (0.4 - 0.15 * t) * r + (LINE ? LINE + (0.3 - 0.1 * t) * r : 0) + Math.max(44, (3 - 0.25 * t) * r) + (0.5 - 0.15 * t) * r, give = () => 0.875 * r + foot(0) - foot(1);
			const underPlay = () => { const vs = box.querySelector('.vs'); if (!vs || !vs.getClientRects().length) return 0; const vw = vs.querySelector('.vw'), rg = document.createRange(); rg.selectNodeContents(vs); if (vw) rg.setEndBefore(vw); const tops = [...rg.getClientRects()].filter((x) => x.width > 0.5).map((x) => x.top + x.height / 2).sort((a, b) => a - b); let lines = 0, last = -99; for (const y of tops) { if (y - last > 6) lines++; last = y; } return lines ? lines * (parseFloat(getComputedStyle(vs).lineHeight) || 16.2) + 2 : 0; }; // its height as three rows show it: its own lines without where it runs, and 1 px over and under
			if (!apart(s, rows)) {
				if (tall && u > 1 && n === 6) { LINE = underPlay(); const loose = SH - 10.1 * r - foot(0) - sab, budget = loose + give(); let best = null; // loose: top 0.3 r, three rows' names and labels (3.1 r each), two gaps of 0.25 r, and the foot; drawn together those give up give() more
					for (const p of [[2, 2, 2], [3, 2, 1], [3, 1, 2], [2, 3, 1], [2, 1, 3], [1, 3, 2], [1, 2, 3]]) { const rs = rowsOf(p); if (!apart(s, rs)) continue; const sum = rs.reduce((t, row) => t + tallest(s, row), 0); if (sum <= budget && (!best || sum < best.sum - 0.5)) best = { rs, sum }; if (best && p[0] === 2 && p[1] === 2) break; }
					if (best) { rows = best.rs; three = true; t = clamp(0, (best.sum - loose) / give(), 1); } }
				if (!three) { let k = Math.ceil(u * d - 1e-6); while (k > d && !apart(s, rows)) { k--; u = Math.max(1, k / d); s = sized(u); } } } // a size down is one of the DEVICE's pixels down (on a phone of three to one: 6 of its pixels for each of the drawing's become 5), so the drawings stay sharp and step down a little, not by half; never under one to one
			const ys = [], hs = rows.map((row) => (three ? tallest(s, row) + 2 : 70 * u)); // ys: where each row's feet stand; hs: how far a place's own box reaches above them
			const L3 = three ? labels - 0.15 * r * t : labels; // a place's name and label: in three rows drawn together, the two stand a little closer
			if (three) { let y = SH - foot(t) - sab - L3; for (let k = rows.length - 1; k >= 0; k--) { ys[k] = Math.round(y); y -= L3 + (0.25 - 0.125 * t) * r + tallest(s, rows[k]); } }
			else { const last = SH - go - dl - labels - 0.4 * r; rows.forEach((row, k) => { ys[k] = Math.round(last - (rows.length - 1 - k) * (labels + 64 * u + 0.9 * r)); }); }
			box.dataset.fit = `${u} ${Math.round(wide)}x${Math.round(SH)} ${feet.map((f) => f.r - f.l + 1).join(',')}`; // what the rows were chosen from (size, the room, each drawing's width in its own pixels; 64 is one not in the table): read when two loads disagree
			if (three) { box.dataset.rows = '3'; box.style.setProperty('--nm-b', ((1.4 - 0.15 * t) * r).toFixed(1) + 'px'); box.style.setProperty('--go-b', ((0.4 - 0.15 * t) * r + sab).toFixed(1) + 'px'); box.style.setProperty('--go-g', ((0.3 - 0.1 * t) * r).toFixed(1) + 'px'); box.style.setProperty('--go-h', Math.max(44, (3 - 0.25 * t) * r).toFixed(1) + 'px'); box.style.setProperty('--go-l', LINE.toFixed(1) + 'px'); } else { delete box.dataset.rows; for (const v of ['--nm-b', '--go-b', '--go-g', '--go-h', '--go-l']) box.style.removeProperty(v); } box.style.setProperty('--slot', (wide / per).toFixed(1) + 'px');
			const fh = box.querySelector('.fh'); if (fh) { fh.style.display = three ? 'none' : ''; fh.style.top = `${Math.max(0.3 * r, ys[0] - 64 * u - 2.3 * r).toFixed(1)}px`; }
			rows.forEach(([a, z], k) => { const slot = wide / (z - a), dx = [];
				// Each drawing stands in the middle of its place; where two would meet (a wide one beside another) they are moved apart, all inside the scene's sides. Its name stays in its own place.
				for (let i = a; i < z; i++) dx[i] = slot * (i - a) + slot / 2 - s[i].w / 2;
				for (let it = 0; it < 8; it++) { for (let i = a; i < z - 1; i++) { const over = dx[i] + s[i].w + G - dx[i + 1]; if (over > 0) { dx[i] -= over / 2; dx[i + 1] += over / 2; } } for (let i = a; i < z; i++) dx[i] = clamp(M, dx[i], Math.max(M, wide - M - s[i].w)); }
				let met = false; for (let i = a; i < z - 1; i++) if (dx[i] + s[i].w + 0.5 > dx[i + 1]) met = true;
				if (met) { const gap = Math.max(0, wide - s.slice(a, z).reduce((t, d) => t + d.w, 0)) / (z - a + 1); let x = gap; for (let i = a; i < z; i++) { dx[i] = x; x += s[i].w + gap; } } // (if moving apart did not settle: spread evenly across the row)
				for (let i = a; i < z; i++) { const b = fms[i], f = feet[i], left = slot * (i - a), mid = (f.l + f.r + 1) / 2, H0 = hs[k], img = b.querySelector(':scope > img').style, sh = b.querySelector(':scope > .sh').style, at = dx[i] - f.l * u; // at: the picture's left edge in the scene
					b.style.setProperty('--slot', slot.toFixed(1) + 'px'); b.style.left = `${left.toFixed(1)}px`; b.style.top = `${(ys[k] - H0).toFixed(1)}px`; b.style.height = `${(H0 + L3).toFixed(1)}px`;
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
		note: (w, h, calm, clear, box) => { const sb = scene.getBoundingClientRect(), bar = pz.querySelector('.top').getBoundingClientRect(), tray = pz.querySelector('.tray'), tb = tray && tray.getBoundingClientRect(), W = box.width, H = box.height, mid = Math.round((W - w) / 2);
			const want = Math.round(mode === 'tall' || !tb || !tb.height ? sb.bottom - box.top - 0.6 * r - h : tb.top - box.top - 2.6 * r - h), from = Math.round(bar.bottom - box.top + 4), to = H - h - 6;
			for (const x of [mid, Math.round(0.75 * r), Math.round(W - w - 0.75 * r)]) { let best = null; for (let y = from; y <= to; y += 4) if (clear(x, y) && (best === null || Math.abs(y - want) < Math.abs(best - want))) best = y; if (best !== null) return [x, best]; }
			return [mid, Math.max(from, Math.min(to, want))]; },
		// Where a damage number starts, given its Pokemon's middle (x, y) as the camera shows it and its place's size.
		// The number stands in a layer outside the camera (the screen's `.fx.nums`), so these are the screen's pixels.
		// Upright each rises over its own Pokemon and keeps clear of the plates: the far one's right of its plate and
		// its six, his own left of his plate, which stands at the scene's foot.
		dmg: mode !== 'tall' && mode !== 'wide' ? null : (key, x, y, size, half = 0) => { /* sideways too: the other side's right of its plate and its six (at 644 x 342 it rose over them), his own left of his plate (at 644 wide it began over the plate's corner) */ // all in the scene's pixels as the camera shows them now; half: half the number's width
			const sb = scene.getBoundingClientRect(), box = (sel) => { const e = pz.querySelector(sel), q = e && e.getBoundingClientRect(); return q && q.width ? q : null; }, gap = 0.6 * r, tall = 1.9 * r; // tall: half the number's height and a little; gap: more than the 0.5r within which view.js's offPlate() takes a figure to its plate's far side
			// the far one's: over its Pokemon, right of its plate and its six; it rises 48 px and stays under the scene's top
			if (key === 'net') { const p = box('.hud.net .plate'), six = box('.hud.net .pips'), left = Math.max(p ? p.right - sb.left : 0, six ? six.right - sb.left : 0) + half + gap; const wx = box('.weather'); return [Math.max(half + gap, Math.min(SW - half - gap, Math.max(left, x - 0.26 * size))), Math.max((mode === 'wide' ? top : 0) + 48 + tall, wx ? wx.bottom - sb.top + 34 + tall : 0, y - 0.3 * size)]; } // and under the weather's label while it is read
			// his own: over his Pokemon, left of his plate (which stands at the scene's foot and may have a dark back)
			const p = box('.hud.you .plate'), right = (p ? p.left - sb.left : SW) - half - gap, X = Math.max(half + gap, Math.min(right, x + 0.5 * size)); let Y = Math.min(SH - tall, y - 0.1 * size);
			for (const sel of ['.hud.net .plate', '.hud.net .pips']) { const t = box(sel); if (t && t.left - sb.left < X + half + gap && t.right - sb.left > X - half - gap) Y = Math.max(Y, t.bottom - sb.top + 48 + tall); } // on a short scene (644 x 342) it would rise into the other side's plate or six where they stand over it: it starts low enough to end its 48 px under them
			return [X, Y]; } };
}

// Upright each plate stands in the other Pokemon's column: the other side's over his own picture, his own under the
// other side's feet. With only what a plate always has, neither can reach a picture (phoneLayout sizes the pictures
// so, from the tallest and widest drawings there are). With more on it (a line of chips, a long status on a line of
// its own) on a short scene, one could: then that plate gives way, its chips first (data-squeeze=1), then what bad
// poison takes next (2); his own gives up its chips (data-squeeze-you). All of it is in the cards. The measure is
// of where things stand, not of where they are in the middle of a move, and it is taken again whenever a plate
// changes size, a Pokemon is stood, or Spikes land (phoneWatch).
function phoneRoom(pz) {
	delete pz.dataset.squeeze; delete pz.dataset.squeezeYou; const mode = pz.dataset.phone; if (mode !== 'tall' && mode !== 'wide') return;
	const q = (s) => pz.querySelector(s), sc = q('.scene').getBoundingClientRect(), num = (k) => Number(pz.style.getPropertyValue(k)) || 1;
	// a picture's standing box, from its target's own place in its slot (the slot is hung by its middle and its foot)
	const stood = (key) => { const slot = q('.slot.' + key), hit = slot && slot.querySelector('.hit:not(.d)'); if (!hit || hit.hidden || !hit.offsetHeight) return null; const u = num(key === 'net' ? '--un' : '--uy'), left = sc.left + slot.offsetLeft - slot.offsetWidth / 2 + hit.offsetLeft, top = sc.top + slot.offsetTop - slot.offsetHeight + hit.offsetTop;
		return { left: left + 4 * u, top: top + 4 * u, right: left + hit.offsetWidth - 5 * u, bottom: top + hit.offsetHeight - (key === 'net' ? 4 * u : 0) }; };
	const up = (k) => !q('.hud.' + k).classList.contains('gone'), mine = stood('you'), theirs = stood('net');
	// sideways, in a short window (a small phone turned: 644 x 360), his own plate with two lines of chips grew up into the other
	// side's picture: there too it gives up its chips (they are in its card). It is measured where it stands, chips and all.
	if (mode === 'wide') { pz.style.removeProperty('--you-w'); if (theirs && up('you')) { const over = () => { const plate = q('.hud.you .plate').getBoundingClientRect(); return plate.top < theirs.bottom + 1 && plate.bottom > theirs.top && plate.left < theirs.right && plate.right > theirs.left ? plate : null; };
			if (over()) pz.dataset.squeezeYou = '1'; const still = over(); // (the flag takes its chips off at once: phone.css) with a status line it may still reach the picture's foot: then it is made narrower, to end before the picture (128 px at least)
			if (still) pz.style.setProperty('--you-w', Math.max(128, Math.floor(theirs.left - 3 - still.left)) + 'px'); } return; }
	// the other side's block ends with its marks' discs, 11 px above their row's foot
	if (mine && up('net')) for (const level of ['1', '2']) { const six = q('.hud.net .pips'); if (!six) break; const pips = six.getBoundingClientRect(); if (pips.bottom - 11 <= mine.top - 1 || pips.right < mine.left || pips.left > mine.right) break; pz.dataset.squeeze = level; }
	// his own plate, where it will stand (its foot on the scene's, or over his Spikes), not where a move has it now
	if (theirs && up('you')) { const plate = q('.hud.you .plate').getBoundingClientRect(), foot = sc.bottom - 6 - (q('.spikes.you:is([data-n="1"], [data-n="2"], [data-n="3"])') ? 36 : 0);
		if (foot - plate.height < theirs.bottom + 1 && plate.left < theirs.right && plate.right > theirs.left) pz.dataset.squeezeYou = '1'; }
}
// [formes] A name of twelve letters or more ("Deoxys-Defense": a forme is called by its forme) is marked, and set a
// size smaller in phone.css, so that the whole of it stands on its plate and in its place on the first screen: the
// forme is the end of the name, and a name cut short would lose exactly that.
const longName = (e) => !!e && e.textContent.trim().length > 11;
function phoneWatch(pz) {
	if (pz._phoneWatch || typeof ResizeObserver !== 'function') return; let due = 0;
	{ const names = () => { for (const p of pz.querySelectorAll('.hud .plate')) p.toggleAttribute('data-long', longName(p.querySelector('.nm'))); }; names();
		for (const p of pz.querySelectorAll('.hud .plate')) new MutationObserver(names).observe(p, { childList: true, characterData: true, subtree: true }); } // (the plate, not its name: a plate is empty until its first Pokemon is written on it)
	const again = () => { if (!due) due = requestAnimationFrame(() => { due = 0; phoneRoom(pz); }); };
	const sizes = new ResizeObserver(again), marks = new MutationObserver(again); pz._phoneWatch = true;
	{ const tray = pz.querySelector('.tray'), pop = pz.querySelector('.soundpop'); let was = -1; if (tray && pop) new ResizeObserver(() => { const h = Math.round(tray.getBoundingClientRect().height * 2) / 2; if (h !== was) { was = h; pop.style.setProperty('--tray-h', h + 'px'); } }).observe(tray, { box: 'border-box' }); } /* the tray's own height, for what must end above it (sideways the Sound panel: phone.css). Written on the panel itself, and only when it changes: a write on the screen's box would ask for the layout again */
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
