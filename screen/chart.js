// chart.js: "Your chance" as a line over the turns with its band. It returns SVG text and knows nothing else.
//
//   marks  [{ turn, chance, band }]  one for each of the network's decisions, in order; band is [low, high] or null
//   end    undefined while the battle is on; then 1 (the visitor won), 0 (lost) or 0.5 (a tie): the hollow last mark
//   sel    a turn to mark with a hairline;  pick: true gives each turn a column that can be pressed (data-turn)
//   review [{ i, kind: 'same' | 'below' | 'above' | 'close' | '', luck }] the play breakdown: a mark of its own shape
//          on the i-th mark (a ring: he played the pick; a triangle under the line: graded below it; one over the
//          line: above it; a hollow diamond: luck moved the turn);  tips: { turn: words } for a column's title
const AMBER = '#ffb060';

// where each mark sits across the chart: by its turn, and within a turn in the order made
export function places(marks) {
	const count = {}, seen = {};
	for (const m of marks) count[m.turn] = (count[m.turn] || 0) + 1;
	return marks.map((m) => { seen[m.turn] = (seen[m.turn] || 0) + 1; return m.turn + (seen[m.turn] - 1) / count[m.turn]; });
}

export function chart(o) {
	const marks = o.marks, n = marks.length, at = places(marks), over = o.end !== undefined && o.end !== null;
	const P = { l: 4, r: 40, t: 10, b: 20, ...(o.pad || {}) }, iw = Math.max(10, o.w - P.l - P.r), ih = Math.max(10, o.h - P.t - P.b);
	const last = n ? at[n - 1] : 0;
	const span = over ? Math.max(4, last + 1) : Math.max(o.span || 16, Math.ceil((last + 2) / 8) * 8); // room ahead while the battle is on
	const x = (t) => P.l + (Math.max(0, t - 1) / Math.max(1, span - 1)) * iw, y = (c) => P.t + (1 - c) * ih, f = (v) => v.toFixed(1);
	let s = `<svg class="pz-chart" width="${o.w}" height="${o.h}" viewBox="0 0 ${o.w} ${o.h}" role="img" aria-label="${o.label || 'Your chance over the battle'}">`;
	for (const [v, dash] of [[1, 0], [0.5, 1], [0, 0]]) s += `<line x1="${P.l}" x2="${P.l + iw}" y1="${f(y(v))}" y2="${f(y(v))}" stroke="rgba(250,225,195,${dash ? 0.3 : 0.14})" ${dash ? 'stroke-dasharray="3 4"' : ''}/>`;
	if (o.axis !== false) {
		for (const v of [1, 0.5, 0]) s += `<text x="${P.l + iw + 8}" y="${f(y(v) + 3.5)}">${v * 100}%</text>`;
		s += `<text x="${P.l}" y="${o.h - 4}">turn</text>`;
		// The turns' numbers stand apart at any length of game: every 5, 10 or 20 turns as the game is long, and wider
		// still (50, 100, 200 ...) where those would run together; one that would stand under the word is left out.
		// A figure is taken as `cw` wide (8 px covers the chart's lettering at its largest).
		const cw = o.cw || 8, wide = (t) => String(t).length * cw, apart = (st) => (st / Math.max(1, span - 1)) * iw >= wide(Math.floor(span)) + 2 * cw;
		let step = span > 60 ? 20 : span > 24 ? 10 : 5; for (const more of [50, 100, 200, 500, 1000, 2000, 5000]) { if (apart(step)) break; if (more > step) step = more; }
		for (let t = step; t <= span; t += step) { if (x(t) - wide(t) / 2 < P.l + 4 * cw + cw) continue; s += `<text x="${f(x(t))}" y="${o.h - 4}" text-anchor="middle">${t}</text>`; }
	}
	if (n > 1 && marks.every((m) => m.band)) s += `<path d="M${marks.map((m, i) => `${f(x(at[i]))},${f(y(m.band[1]))}`).join('L')}L${marks.map((m, i) => `${f(x(at[i]))},${f(y(m.band[0]))}`).reverse().join('L')}Z" fill="${AMBER}" fill-opacity="0.16"/>`;
	if (o.sel) { const i = marks.findIndex((m) => m.turn === o.sel), sx = x(i < 0 ? o.sel : at[i]); s += `<line x1="${f(sx)}" x2="${f(sx)}" y1="${P.t}" y2="${P.t + ih}" stroke="#f4f6fa" stroke-opacity="0.55"/>`; }
	const pts = marks.map((m, i) => [x(at[i]), y(m.chance)]);
	const endX = over ? x(last + 1) : 0, endY = over ? y(o.end) : 0;
	if (over && n) pts.push([endX, endY]);
	if (pts.length > 1) s += `<path d="M${pts.map((p) => f(p[0]) + ',' + f(p[1])).join('L')}" fill="none" stroke="${AMBER}" stroke-width="${o.stroke || 2}" stroke-linejoin="round" stroke-linecap="round"/>`;
	if (o.dots !== false) for (let i = 0; i < n; i++) s += `<circle cx="${f(x(at[i]))}" cy="${f(y(marks[i].chance))}" r="${marks[i].turn === o.sel ? (o.dot || 2.2) + 2.2 : o.dot || 2.2}" fill="${marks[i].turn === o.sel ? '#f4f6fa' : AMBER}" data-chance="${marks[i].chance}"/>`;
	(o.points || []).forEach((p, k) => {
		const i = marks.findIndex((m) => m === p.mark); if (i < 0) return;
		const px = x(at[i]), py = y(marks[i].chance), up = marks[i].chance < 0.6, cy = py + (up ? -20 : 20);
		s += `<line x1="${f(px)}" x2="${f(px)}" y1="${f(py)}" y2="${f(cy)}" stroke="#f4f6fa" stroke-opacity="0.5"/><circle cx="${f(px)}" cy="${f(cy)}" r="8.5" fill="#03050b" stroke="#f4f6fa" stroke-opacity="0.7"/><text x="${f(px)}" y="${f(cy + 3.5)}" text-anchor="middle" class="n">${k + 1}</text>`;
	});
	if (over && n) s += `<rect x="${f(endX - 5)}" y="${f(endY - 5)}" width="10" height="10" transform="rotate(45 ${f(endX)} ${f(endY)})" fill="#03050b" stroke="#f4f6fa" stroke-width="1.6"/>`;
	else if (n) s += `<circle cx="${f(pts[n - 1][0])}" cy="${f(pts[n - 1][1])}" r="${o.tip || 5}" fill="${AMBER}" stroke="#03050b" stroke-width="2"/>`;
	// the play breakdown's marks: told apart by shape first, colour second
	for (const r of o.review || []) { const i = r.i; if (!(i >= 0 && i < n)) continue; const px = x(at[i]), py = y(marks[i].chance), t = marks[i].turn;
		if (r.kind === 'same' && !r.luck) s += `<circle class="rv same" data-turn="${t}" cx="${f(px)}" cy="${f(py)}" r="4.6" fill="#03050b" stroke="#aeb7c8" stroke-width="1.5"/>`;
		if (r.kind === 'below' || r.kind === 'above') { const up = r.kind === 'above'; let dir = up ? -1 : 1; if (py + dir * 24 < P.t || py + dir * 24 > P.t + ih) dir = -dir; const cy = py + dir * 17, tip = up ? -5 : 5;
			s += `<g class="rv ${r.kind}" data-turn="${t}"><line x1="${f(px)}" x2="${f(px)}" y1="${f(py + dir * 5)}" y2="${f(cy - dir * 6)}" stroke="#f4f6fa" stroke-opacity="0.45"/><path d="M${f(px - 6)},${f(cy - tip)}L${f(px + 6)},${f(cy - tip)}L${f(px)},${f(cy + tip)}Z" fill="${up ? AMBER : '#6fb7c9'}" stroke="#03050b" stroke-width="1"/></g>`; }
		if (r.luck) s += `<path class="rv luck" data-turn="${t}" d="M${f(px)},${f(py - 6.5)}L${f(px + 6.5)},${f(py)}L${f(px)},${f(py + 6.5)}L${f(px - 6.5)},${f(py)}Z" fill="#03050b" stroke="#f4f6fa" stroke-width="1.6"/>`; }
	if (o.pick) { const turns = o.turns || Math.floor(last); for (let t = 1; t <= turns; t++) { const a = t === 1 ? P.l : (x(t - 1) + x(t)) / 2, b = t === turns ? P.l + iw : (x(t) + x(t + 1)) / 2; s += `<rect class="pick" data-turn="${t}" x="${f(a)}" y="${P.t}" width="${f(Math.max(1, b - a))}" height="${ih}" fill="transparent"><title>Turn ${t}${o.tips && o.tips[t] ? ': ' + o.tips[t] : ''}</title></rect>`; } }
	return s + '</svg>';
}

// Where the line turned most: the marks after which the chance moved furthest, in the battle's order.
export function turningPoints(marks, end, count = 4) {
	const swings = marks.map((m, i) => ({ mark: m, turn: m.turn, from: m.chance, to: i + 1 < marks.length ? marks[i + 1].chance : (end ?? m.chance) }));
	for (const s of swings) s.d = s.to - s.from;
	// one for a turn: the larger of two marks made in the same turn
	const byTurn = new Map();
	for (const s of swings) { const b = byTurn.get(s.turn); if (!b || Math.abs(s.d) > Math.abs(b.d)) byTurn.set(s.turn, s); }
	return [...byTurn.values()].filter((s) => Math.abs(s.d) >= 0.03).sort((a, b) => Math.abs(b.d) - Math.abs(a.d)).slice(0, count).sort((a, b) => a.turn - b.turn);
}
