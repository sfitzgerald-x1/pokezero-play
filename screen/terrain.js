// terrain.js: the place a battle stands in. Drawn here, in code, in the manner of the sprites: one still picture of
// whole pixels (each as large as one pixel of the far Pokémon), with no picture file behind it. Nothing in it moves.
//
// A scene is a PLACE (meadow, shore, stone) at an HOUR (dawn, day, afternoon, dusk, night), rolled once for a battle
// from the battle's own id by rollScene(), so the same battle always stands in the same place at the same hour. The
// weather is drawn INTO the picture (its cast on the sky and the ground), not laid over it.
//
// drawTerrain(canvas, o) paints it and says how light the picture is behind each thing that carries words.
//   o: { W, H, p, horizon, net: [x, y], you: [x, y], un, uy, place, hour, weather }
//      W, H the scene's box in CSS pixels; p the size of one terrain pixel; horizon its y; net and you the middle of
//      each side's battle base (the line the far Pokémon's feet stand on; the near one lies behind the tray);
//      un, uy the size of one sprite pixel on each side; weather '' or Showdown's name for it; top the height of
//      the bar and quiet a list of boxes [x0, y0, x1, y1] that carry words: no star is drawn behind those.

const PLACES = {
	// by day: sky is drawn by the hour; these are the land's own colours
	meadow: { far: [142, 176, 122], near: [84, 138, 78], dark: [58, 104, 62], light: [176, 202, 132], fleck: [236, 232, 196], hill: [[136, 164, 172], [104, 146, 128]], line: [52, 92, 70], lineLight: [84, 128, 84], base: [188, 170, 120], baseDark: [124, 106, 72], baseLight: [214, 200, 152] },
	shore: { far: [214, 204, 160], near: [190, 172, 120], dark: [150, 132, 92], light: [234, 226, 188], fleck: [246, 240, 222], hill: [[132, 160, 184], [110, 138, 150]], line: [60, 112, 150], lineLight: [120, 172, 196], base: [150, 146, 136], baseDark: [96, 94, 90], baseLight: [186, 184, 174], sea: [[54, 104, 150], [92, 150, 182]] },
	stone: { far: [150, 152, 156], near: [108, 110, 118], dark: [76, 78, 88], light: [182, 184, 186], fleck: [206, 208, 206], hill: [[142, 152, 172], [108, 116, 138]], line: [70, 74, 88], lineLight: [112, 116, 128], base: [168, 160, 146], baseDark: [100, 94, 86], baseLight: [200, 194, 180] },
};
// An hour is a sky (top, middle, horizon), what it does to the land (a multiplier, then a part of a tint), and what
// stands in the sky. `stars` is how many of the sky's pixels in a thousand are stars.
const HOURS = {
	dawn: { sky: [[62, 78, 126], [168, 148, 168], [246, 196, 160]], mul: [0.80, 0.78, 0.86], tint: [255, 186, 160], t: 0.14, sun: { x: 0.2, up: 0.03, r: 7, c: [255, 232, 190] }, cloud: [250, 206, 186], stars: 0 },
	day: { sky: [[78, 122, 176], [130, 172, 204], [196, 216, 220]], mul: [1, 1, 1], tint: [255, 255, 255], t: 0, sun: null, cloud: [240, 244, 246], stars: 0 },
	afternoon: { sky: [[84, 120, 168], [170, 180, 178], [240, 214, 150]], mul: [1.0, 0.92, 0.76], tint: [255, 196, 110], t: 0.12, sun: { x: 0.84, up: 0.22, r: 5, c: [255, 244, 206] }, cloud: [250, 226, 180], stars: 0 },
	dusk: { sky: [[40, 38, 84], [150, 84, 110], [240, 132, 84]], mul: [0.74, 0.58, 0.64], tint: [150, 84, 120], t: 0.14, sun: { x: 0.78, up: -0.012, r: 9, c: [255, 170, 96] }, cloud: [226, 120, 110], stars: 5 },
	night: { sky: [[6, 9, 20], [12, 18, 36], [26, 40, 66]], mul: [0.20, 0.26, 0.40], tint: [20, 30, 60], t: 0.10, sun: { x: 0.17, up: 0.3, r: 6, c: [226, 232, 240], moon: true }, cloud: [28, 38, 60], stars: 7, pools: true },
};
export const PLACE_NAMES = Object.keys(PLACES), HOUR_NAMES = Object.keys(HOURS);

// The same battle, the same place and hour: a hash of the battle's id picks one of each. The engines promise that a
// battle's id is its own for its whole life (the same when it is brought back, another for the next battle).
export function rollScene(id) {
	let h = 0x811c9dc5; for (const ch of String(id || '')) { h ^= ch.codePointAt(0); h = Math.imul(h, 0x01000193); }
	// ids that differ only in their last digit ("…-157", "…-158") must not roll alike: mix the bits well, then draw twice
	const stir = (v) => { v ^= v >>> 16; v = Math.imul(v, 0x85ebca6b); v ^= v >>> 13; v = Math.imul(v, 0xc2b2ae35); v ^= v >>> 16; return v >>> 0; };
	const a = stir(h), b = stir(a ^ 0x9e3779b9);
	return { place: PLACE_NAMES[a % PLACE_NAMES.length], hour: HOUR_NAMES[b % HOUR_NAMES.length] };
}
export const isScene = (s) => !!s && PLACE_NAMES.includes(s.place) && HOUR_NAMES.includes(s.hour);

const rng = (seed) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const lum = (c) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };

export function drawTerrain(canvas, o) {
	const P = PLACES[o.place] || PLACES.meadow, wx = o.weather || '', sun = wx === 'SunnyDay';
	// Harsh sunlight at night: the sun takes the sky. The night breaks most of the way to dawn (its sky, the light on
	// the land), the moon and nearly all the stars go, and the pools under the Pokémon fade; when the sunlight ends
	// the picture is the night's again. (Laying the day's cast over the night's ground made a grey nowhere.)
	const base = HOURS[o.hour] || HOURS.day, broke = sun && !!base.pools, to = (a, b, t) => a + (b - a) * t;
	const Hh = !broke ? base : { sky: base.sky.map((c, i) => mix(c, HOURS.dawn.sky[i], 0.78)), mul: base.mul.map((v, i) => to(v, HOURS.dawn.mul[i], 0.78)), tint: mix(base.tint, HOURS.dawn.tint, 0.78), t: to(base.t, HOURS.dawn.t, 0.78), sun: null, cloud: mix(base.cloud, HOURS.dawn.cloud, 0.78), stars: base.stars * 0.12, pools: true };
	const p = Math.max(1, Math.round(o.p)), w = Math.ceil(o.W / p), h = Math.ceil(o.H / p), hz = Math.max(8, Math.min(h - 8, Math.round(o.horizon / p)));
	if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
	canvas.style.width = w * p + 'px'; canvas.style.height = h * p + 'px';
	const g = canvas.getContext('2d'), img = g.createImageData(w, h), px = img.data, r = rng(o.place === 'shore' ? 19 : o.place === 'stone' ? 31 : 7);
	const night = !!Hh.pools && !broke, rain = wx === 'RainDance', sand = wx === 'Sandstorm', hail = wx === 'Hail';

	// ---- colour: the land by this hour, then every pixel by this weather ----
	const land = (c) => mix([c[0] * Hh.mul[0], c[1] * Hh.mul[1], c[2] * Hh.mul[2]], Hh.tint, Hh.t);
	function cast(c, y) { // the weather's cast, drawn in
		if (rain) { const k = night ? 0.8 : 0.6; return mix([c[0] * k, c[1] * k, c[2] * k], night ? [30, 42, 70] : [78, 96, 130], 0.2); }
		if (sun) return mix([c[0] * 1.08, c[1] * 1.08, c[2] * 1.08 * 0.94], [255, 214, 140], 0.1);
		if (sand) { const veil = y < hz ? 0.5 : 0.3 + 0.12 * (1 - (y - hz) / (h - hz)); return mix(c, night ? [74, 62, 44] : [194, 164, 108], veil); }
		if (hail) { const grey = c[0] * 0.3 + c[1] * 0.5 + c[2] * 0.2; return mix(mix(c, [grey, grey, grey], 0.5), night ? [70, 88, 110] : [196, 216, 232], 0.24); }
		return c;
	}
	const put = (x, y, c, a = 1) => { x = Math.round(x); y = Math.round(y); if (x < 0 || y < 0 || x >= w || y >= h) return; const i = (y * w + x) * 4, k = cast(c, y); px[i] = px[i] + (k[0] - px[i]) * a; px[i + 1] = px[i + 1] + (k[1] - px[i + 1]) * a; px[i + 2] = px[i + 2] + (k[2] - px[i + 2]) * a; px[i + 3] = 255; };
	const run = (x0, x1, y, c, a) => { for (let x = Math.max(0, Math.round(x0)); x <= Math.min(w - 1, Math.round(x1)); x++) put(x, y, c, a); };
	// one of `steps` flat colours between a and b at t, the edges of the bands dithered
	const band = (a, b, t, steps, x, y) => { const s = Math.max(0, Math.min(1, t)) * steps, lo = Math.floor(s); return mix(a, b, Math.min(1, (lo + (s - lo > 0.62 + (BAYER[(y & 3) * 4 + (x & 3)] + 0.5) / 16 * 0.38 ? 1 : 0)) / steps)); }; // flat for most of each band, dithered only where it meets the next

	// ---- the sky ----
	let sky = Hh.sky; if (rain) sky = night ? [[10, 14, 26], [20, 28, 46], [34, 46, 70]] : [[74, 84, 104], [104, 116, 136], [140, 150, 164]];
	const skyAt = (x, y) => { const t = y / hz; return t < 0.55 ? band(sky[0], sky[1], t / 0.55, 6, x, y) : band(sky[1], sky[2], (t - 0.55) / 0.45, 6, x, y); };
	for (let y = 0; y < hz; y++) for (let x = 0; x < w; x++) put(x, y, skyAt(x, y));
	// stars: none behind the bar or behind a plate's words
	if (Hh.stars && !rain && !sand) for (let i = 0, n = Math.round(w * hz * Hh.stars / 1000); i < n; i++) { const x = Math.floor(r() * w), y = Math.floor(Math.pow(r(), 1.5) * hz * 0.9), a = (0.2 + r() * 0.6) * (1 - y / hz); if (y * p < (o.top || 0) || (o.quiet || []).some(([x0, y0, x1, y1]) => x * p >= x0 && x * p <= x1 && y * p >= y0 && y * p <= y1)) continue; put(x, y, [214, 224, 240], a); if (r() < 0.05) { put(x + 1, y, [214, 224, 240], a * 0.5); put(x, y + 1, [214, 224, 240], a * 0.5); } }
	if (Hh.sun && !rain && !sand) { const s = Hh.sun, cy = Math.round(hz - hz * s.up), R = s.r; let cx = Math.round(w * s.x); // the sun or the moon, with a dithered glow
		// It keeps out from behind words: if the disc and the inner part of its glow would lie behind a box that carries
		// words, it moves sideways to the nearest clear place. (On the desktop it is clear where it is.)
		{ const hits = (x) => (o.quiet || []).some(([x0, y0, x1, y1]) => (x + R * 2) * p >= x0 && (x - R * 2) * p <= x1 && (cy + R * 2) * p >= y0 && (cy - R * 2) * p <= y1) || x - R * 2 < 0 || x + R * 2 >= w;
			if (hits(cx)) for (let d = 1; d < w; d++) { if (!hits(cx + d)) { cx += d; break; } if (!hits(cx - d)) { cx -= d; break; } } }
		for (let y = -R * 4; y <= R * 4; y++) for (let x = -R * 4; x <= R * 4; x++) { const d = Math.hypot(x, y), yy = cy + y, xx = cx + x; if (yy >= hz || yy < 0) continue;
			if (d <= R) put(xx, yy, s.moon && Math.hypot(x - R * 0.45, y + R * 0.3) < R * 0.8 ? mix(s.c, sky[0], 0.72) : s.c); else if (d < R * 3.6) { const f = Math.pow(1 - (d - R) / (R * 2.6), 2) * (s.moon ? 0.3 : 0.6); if (f > (BAYER[(yy & 3) * 4 + (xx & 3)] + 0.5) / 16) put(xx, yy, s.c, s.moon ? 0.16 : 0.36); } } }
	// clouds: thin and flat, lit from the horizon at the ends of the day; heavier and lower in rain
	for (let i = 0, n = rain ? 11 : 6; i < n; i++) { const cx = Math.floor(r() * w), cy = Math.round(hz * (rain ? 0.08 + r() * 0.7 : 0.14 + r() * 0.5)), len = Math.round((rain ? 34 : 16) + r() * (rain ? 60 : 34)), th = rain ? 3 + Math.floor(r() * 3) : 2 + Math.floor(r() * 2);
		const c = rain ? (night ? [26, 32, 50] : [98, 106, 124]) : Hh.cloud;
		for (let k = 0; k < th; k++) { const inset = Math.round((k === 0 ? 0.22 : k === th - 1 ? 0.1 : 0) * len + r() * 3); run(cx - len / 2 + inset, cx + len / 2 - inset - Math.round(r() * 4), cy + k, k === th - 1 ? mix(c, sky[1], 0.45) : c, rain ? 0.8 : night ? 0.5 : 0.62); } }
	// harsh sunlight: shafts of light fanning down from beyond the upper right corner, and a flat glare where they
	// start. Flat tones in whole pixels, stepped as they thin: no dither, which read as a halftone patch.
	if (sun) { const sx = w * 0.97, sy = -hz * 0.22, reach = w * 0.62, SHAFTS = [[0.30, 0.050, 0.20], [0.52, 0.034, 0.15], [0.74, 0.060, 0.22], [1.00, 0.030, 0.14], [1.20, 0.046, 0.18]]; // [angle below the level, half its width, its strength]
		for (let y = 0; y < hz; y++) for (let x = Math.round(w * 0.3); x < w; x++) { const dx = sx - x, dy = y - sy, d = Math.hypot(dx, dy), a = Math.atan2(dy, dx); let k = 0;
			if (d < hz * 0.5) k = d < hz * 0.26 ? 0.5 : d < hz * 0.38 ? 0.32 : 0.18; // the glare: three flat rings
			for (const [c, hw, v] of SHAFTS) if (Math.abs(a - c) < hw && d < reach) k = Math.max(k, v * Math.ceil((1 - d / reach) * 4) / 4);
			if (k) put(x, y, [255, 232, 176], k); } }

	// ---- the far line ----
	const far = (c, veil) => mix(land(c), sky[2], veil); // things far away take the colour of the sky at the horizon
	function ridge(colour, lift, rough, step, seed, top) { const q = rng(seed); let v = lift; const ys = [];
		for (let x = 0; x < w; x++) { if (x % step === 0) v = Math.max(lift * 0.35, Math.min(lift * 1.7, v + (q() - 0.5) * rough)); ys.push(Math.round(v + Math.sin(x / 31 + seed) * lift * 0.22)); }
		for (let x = 0; x < w; x++) { const t = ys[x]; for (let y = hz - t; y < hz; y++) put(x, y, y === hz - t && top ? top : colour); } return ys; }
	if (o.place === 'meadow') {
		ridge(far(P.hill[0], 0.55), hz * 0.2, 2.2, 9, 3); ridge(far(P.hill[1], 0.3), hz * 0.11, 2, 6, 5);
		const tops = ridge(far(P.line, 0.08), hz * 0.055, 3.2, 2, 8, far(P.lineLight, 0.08)); // the tree line: a bumpy canopy, its top catching light
		for (let x = 0; x < w; x++) if ((x * 7 + 3) % 11 < 2) put(x, hz - tops[x] + 1, far(P.lineLight, 0.08), 0.8);
	} else if (o.place === 'shore') {
		const seaH = Math.max(6, Math.round(hz * 0.2)); // the sea lies under the sky: stripes that lighten to the shore, a headland, a line of surf
		for (let y = hz - seaH; y < hz; y++) { const t = (y - (hz - seaH)) / seaH; for (let x = 0; x < w; x++) put(x, y, band(far(P.sea[0], 0.25), far(P.sea[1], 0.1), t, 5, x, y)); if (y > hz - seaH + 1) for (let i = 0, n = Math.round(w / 14); i < n; i++) { const x = Math.floor(r() * w), len = 2 + Math.floor(r() * 5 * (0.4 + t)); run(x, x + len, y, far(P.lineLight, 0.1), 0.7); } }
		const q = rng(41); let v = hz * 0.16; for (let x = 0; x < Math.round(w * 0.36); x++) { if (x % 5 === 0) v = Math.max(2, v + (q() - 0.62) * 3.2); const t = Math.round(v * (1 - x / (w * 0.36)) + 1); for (let y = hz - seaH - t + 2; y < hz - seaH + 3; y++) put(x, y, y === hz - seaH - t + 2 ? far(P.hill[0], 0.3) : far(P.hill[1], 0.3)); }
		run(0, w - 1, hz - 1, far(P.fleck, 0), 0.9); for (let x = 0; x < w; x++) if ((x * 5 + 1) % 9 < 5) put(x, hz - 2, far(P.fleck, 0), 0.55);
	} else {
		const a = ridge(far(P.hill[0], 0.5), hz * 0.3, 6, 7, 13); for (let x = 0; x < w; x++) if (a[x] > hz * 0.3) for (let y = hz - a[x]; y < hz - a[x] + Math.min(4, a[x] - hz * 0.3); y++) put(x, y, far([230, 234, 240], 0.35)); // snow on the high peaks
		ridge(far(P.hill[1], 0.25), hz * 0.15, 5, 5, 17); const tops = ridge(far(P.line, 0.06), hz * 0.05, 3.4, 4, 23, far(P.lineLight, 0.06));
		for (let x = 0; x < w; x++) if ((x * 13 + 5) % 17 < 2) for (let y = hz - tops[x] + 2; y < hz; y += 2) put(x, y, far(P.dark, 0.06), 0.6); // clefts in the crag
	}

	// ---- the ground: bands that widen as they come towards us, and what lies on it ----
	const gFar = land(P.far), gNear = land(P.near), gDark = land(P.dark), gLight = land(P.light), gFleck = land(P.fleck);
	const depth = (y) => (y - hz) / Math.max(1, h - hz), stripe = (y) => Math.floor(Math.log2(1 + depth(y) * 28) * 2.4);
	for (let y = hz; y < h; y++) { const d = depth(y), odd = stripe(y) % 2; for (let x = 0; x < w; x++) { const c = band(gFar, gNear, Math.pow(d, 0.72), 10, x, y); put(x, y, odd ? mix(c, gDark, 0.14) : c); } }
	run(0, w - 1, hz, mix(gFar, sky[2], 0.45));
	const scatter = (n, fn) => { for (let i = 0; i < n; i++) { const d = Math.pow(r(), 1.6), y = hz + 1 + Math.floor(d * (h - hz - 2)), x = Math.floor(r() * w); fn(x, y, d); } };
	if (o.place === 'meadow') {
		scatter(Math.round(w * 0.5), (x, y, d) => { const rx = 3 + Math.round(d * 12 + r() * 6), ry = Math.max(1, Math.round(rx * 0.22)); for (let j = -ry; j <= ry; j++) for (let k = -rx; k <= rx; k++) if ((k * k) / (rx * rx) + (j * j) / (ry * ry) < 1 && (BAYER[((y + j) & 3) * 4 + ((x + k) & 3)] < 9)) put(x + k, y + j, gDark, 0.22); }); // darker patches where the grass is long
		scatter(Math.round(w * 2.4), (x, y, d) => { const c = r() < 0.3 ? gLight : gDark, tall = d > 0.4 ? 3 : d > 0.15 ? 2 : 1; for (let k = 0; k < tall; k++) put(x + (k === 2 ? 1 : 0), y - k, c, 0.85); if (d > 0.3) { put(x - 1, y, c, 0.7); put(x + 1, y - 1, c, 0.7); } }); // tufts, taller as they near
		scatter(Math.round(w * 0.32), (x, y, d) => { put(x, y, gFleck, 0.95); if (d > 0.45) { put(x + 1, y, gFleck, 0.9); put(x, y - 1, r() < 0.5 ? land([240, 208, 96]) : gFleck, 0.9); } }); // a few flowers
	} else if (o.place === 'shore') {
		for (let y = hz + 1; y < Math.min(h, hz + 2 + Math.round((h - hz) * 0.07)); y++) for (let x = 0; x < w; x++) if (BAYER[(y & 3) * 4 + (x & 3)] < 12 - (y - hz) * 2) put(x, y, mix(gDark, land(P.sea[1]), 0.25), 0.6); // wet sand where the sea has been
		scatter(Math.round(w * 2.6), (x, y, d) => { const len = 2 + Math.round(d * 9 + r() * 3), c = r() < 0.5 ? gLight : gDark; run(x, x + len, y, c, 0.5); if (d > 0.35) run(x + 1, x + len - 1, y + 1, c, 0.3); }); // ripples the wind has left
		scatter(Math.round(w * 0.5), (x, y, d) => { const c = r() < 0.5 ? gFleck : land([150, 140, 132]); put(x, y, c, 0.95); if (d > 0.35) { put(x + 1, y, c, 0.95); put(x, y + 1, gDark, 0.5); put(x + 1, y + 1, gDark, 0.5); } }); // shells and pebbles, each with its shadow
	} else {
		// strata: the edge of each band of rock, broken and never straight for long; no grid
		let last = -1; for (let y = hz + 1; y < h; y++) { const st = stripe(y); if (st === last) continue; last = st; let x = Math.floor(r() * 9); while (x < w) { const len = 6 + Math.floor(r() * (14 + depth(y) * 60)), step = r() < 0.3 ? 1 : 0; run(x, x + len, y + step, gDark, 0.5); if (depth(y) > 0.25) run(x + 1, x + len - 2, y + step + 1, gLight, 0.22); x += len + 3 + Math.floor(r() * (8 + depth(y) * 30)); } }
		scatter(Math.round(w * 0.16), (x, y, d) => { const rx = 2 + Math.round(d * 6 + r() * 2), ry = Math.max(1, Math.round(rx * 0.55)); for (let j = -ry; j <= ry; j++) for (let k = -rx; k <= rx; k++) if ((k * k) / (rx * rx) + (j * j) / (ry * ry) <= 1) put(x + k, y + j, j < -ry * 0.2 ? gLight : j > ry * 0.4 ? gDark : mix(gFar, gNear, d)); run(x - rx + 1, x + rx + 1, y + ry + 1, gDark, 0.55); }); // boulders, lit from above, each with its shadow
		scatter(Math.round(w * 1.1), (x, y, d) => { const c = r() < 0.4 ? gLight : gDark; put(x, y, c, 0.8); if (d > 0.3) put(x + 1, y, c, 0.8); }); // chips and scree
		scatter(Math.round(w * 0.1), (x, y, d) => { for (let k = 0, n = 3 + Math.round(d * 7); k < n; k++) put(x + k, y + Math.round(Math.sin(k * 0.9) * 1.2), gDark, 0.7); }); // cracks
	}

	// ---- the two battle bases: a low disc under each Pokémon, with a lit far edge and the thickness of its near one ----
	const bDisc = land(P.base), bDark = land(P.baseDark), bLight = land(P.baseLight);
	const bases = o.bare ? [] : [[o.net[0] / p, o.net[1] / p, 41 * o.un / p, 8.5 * o.un / p], [o.you[0] / p, o.you[1] / p, 46 * o.uy / p, 10 * o.uy / p]]; /* bare: the place with no battle on it (the first screen) */
	for (const [cx, cy, rx, ry] of bases) { const X = Math.round(cx), Y = Math.round(cy), thick = Math.max(1, Math.round(ry * 0.22));
		for (let y = -Math.ceil(ry); y <= Math.ceil(ry) + thick; y++) for (let x = -Math.ceil(rx); x <= Math.ceil(rx); x++) { const e = (x * x) / (rx * rx) + (y * y) / (ry * ry), e2 = (x * x) / (rx * rx) + ((y - thick) * (y - thick)) / (ry * ry);
			if (e <= 1) put(X + x, Y + y, e > 0.8 && y < 0 ? bLight : e < 0.5 && BAYER[((Y + y) & 3) * 4 + ((X + x) & 3)] === 0 ? bDark : e < 0.72 && (x * 3 + y * 5) % 13 === 0 ? bLight : bDisc); else if (e2 <= 1) put(X + x, Y + y, bDark); }
		if (o.place === 'meadow') for (let i = 0, n = Math.round(rx * 0.7); i < n; i++) { const a = Math.PI * (0.08 + 0.84 * r()), x = X + Math.round(Math.cos(a) * rx * 0.98), y = Y + Math.round(Math.sin(a) * ry) + thick; put(x, y, gDark, 0.95); put(x, y - 1, r() < 0.4 ? gLight : gDark, 0.95); if (r() < 0.5) put(x + 1, y - 2, gDark, 0.9); } // grass grows over its near edge
	}

	// ---- at night: a pool of light under each ----
	if (Hh.pools) for (const [i, [cx, cy, rx, ry]] of bases.entries()) { const dim = broke ? 0.3 : 1 /* nearly gone under the sun */, L = i ? [255, 176, 96] : [111, 183, 201], RX = rx * 1.45, RY = ry * 2.1;
		for (let y = Math.max(hz + 1, Math.round(cy - RY)); y <= Math.min(h - 1, Math.round(cy + RY)); y++) for (let x = Math.round(cx - RX); x <= Math.round(cx + RX); x++) { const d = ((x - cx) * (x - cx)) / (RX * RX) + ((y - cy) * (y - cy)) / (RY * RY); if (d >= 1 || x < 0 || x >= w) continue;
			const f = Math.pow(1 - d, 1.3), k = (y * w + x) * 4, here = [px[k], px[k + 1], px[k + 2]], steps = Math.ceil(f * 4) / 4, up = mix([here[0] * (1 + steps * 1.5 * dim), here[1] * (1 + steps * 1.5 * dim), here[2] * (1 + steps * 1.5 * dim)], L, steps * 0.1 * dim);
			if (f * 4 % 1 > (BAYER[(y & 3) * 4 + (x & 3)] + 0.5) / 16 * 0.5 || f > 0.25) { px[k] = up[0]; px[k + 1] = up[1]; px[k + 2] = up[2]; } } }
	if (hail) scatter(Math.round(w * 1.4), (x, y) => { const k = (y * w + x) * 4; px[k] = px[k] + (236 - px[k]) * 0.6; px[k + 1] = px[k + 1] + (242 - px[k + 1]) * 0.6; px[k + 2] = px[k + 2] + (248 - px[k + 2]) * 0.6; }); // the stones that have fallen lie on the ground

	g.putImageData(img, 0, 0);
	// how light the picture is behind a box given in CSS pixels: the mean, and the lightest tenth (what words must beat)
	const light = (x0, y0, x1, y1) => { const vals = []; for (let y = Math.max(0, Math.floor(y0 / p)); y < Math.min(h, Math.ceil(y1 / p)); y++) for (let x = Math.max(0, Math.floor(x0 / p)); x < Math.min(w, Math.ceil(x1 / p)); x++) { const k = (y * w + x) * 4; vals.push(lum([px[k], px[k + 1], px[k + 2]])); }
		if (!vals.length) return { mean: 0, high: 0 }; vals.sort((a, b) => a - b); return { mean: vals.reduce((a, b) => a + b, 0) / vals.length, high: vals[Math.floor(vals.length * 0.9)] }; };
	return { w, h, p, light };
}
