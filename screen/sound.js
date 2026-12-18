// sound.js: the Stage's sound. Three kinds, and nothing else:
//   - effects made here, in the page, from oscillators and filtered noise (Web Audio): they are ours to publish;
//   - each Pokémon's cry, a small recording the page is given a URL for (the one sprite function, kind 'cry').
//     Where it gives none, that Pokémon is silent; no other host is ever asked.
//   - a battle's music: one track the page names, looped between its loop points.
// Off, nothing is made: no audio context, no node. On, every node that is started is counted and named in `log`,
// so a test can hold the sound to what happened on the screen.
//
//   const snd = createSound({ cry: (spriteName) => url or '' });
//   snd.setOn(true)        from a press: makes (or wakes) the audio context; false: silence, the loop stopped
//   snd.unlock()           call on any press or key: a browser lets sound start only then
//   snd.play(name, more)   one effect, now: see SFX below for the names
//   snd.cry(name, { faint })   that Pokémon's cry; lowered and duller when it faints
//   snd.loop(kind)         the quiet sound of a weather while it lasts ('RainDance', 'Sandstorm', 'Hail'), or none
//   snd.setRate(k)         how hurried the turn is (1: its own pace): effects and cries are shortened by it
//   snd.hush()             cut what is sounding (a skip)
//   snd.music(track)       the battle's track { name, url, loopStart, loopEnd } (seconds), or null; snd.musicEnd()
//   snd.musicLevel(gain)   the music's level as a gain (musicLaw of his 0 to 100); 0 is no music: none fetched, none played
//   snd.effectsLevel(gain) the level of every effect and cry as a gain over the one they have always had (1: as ever;
//                          musicLaw of his 0 to 100); 0: none is made, no cry is asked for
//   snd.tap()              a MediaStream of everything that sounds, for a recording

const LEVEL = 0.5; // the one master level
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
// The music's level is the visitor's, from 0 to 100, by Showdown's own law: each halving of the figure is 10 dB less
// (heard as about half as loud). The gain it gives is applied to the recording as it is, after the limiter.
export const musicLaw = (percent) => { const p = clamp(Number(percent) || 0, 0, 100); if (p <= 0) return 0; const decibels = 10 * Math.log(p / 100) / Math.log(2); return 10 ** (decibels / 20); };
// Which of the page's tracks a battle has: from the battle's own id, so that it is the same after a refresh and on
// any device. As Showdown's client picks: the number that ends the id (after its last "-"), by the count of tracks.
// An id that ends in no number (a battle played in the browser) gives a hash of the whole id instead.
export function pickTrack(tracks, id) {
	if (!tracks || !tracks.length) return null; const m = /-(\d+)$/.exec(String(id)); if (m) return tracks[Number(m[1]) % tracks.length];
	let h = 2166136261; for (const ch of String(id)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; } return tracks[h % tracks.length];
}


export function createSound({ cry = () => '' } = {}) {
	let fxAmp = 1; // the effects' level (effectsLevel): 1 is the loudness they have always had
	let on = false, ctx = null, master = null, out = null, post = null, noiseBuf = null, rate = 1, looping = null, loopKind = '', tapNode = null, started = 0;
	const log = [], cries = new Map(), live = new Set();
	const AC = typeof window !== 'undefined' ? window.AudioContext || window.webkitAudioContext : null;

	function make() {
		if (ctx || !AC) return;
		ctx = new AC(); master = ctx.createGain(); master.gain.value = LEVEL * fxAmp;
		out = ctx.createDynamicsCompressor(); out.threshold.value = -10; out.ratio.value = 6; // several effects at once do not clip
		post = ctx.createGain(); master.connect(out); out.connect(post); post.connect(ctx.destination); // the music joins after the limiter, so that an effect does not push it down
		const n = Math.floor(ctx.sampleRate * 1.5); noiseBuf = ctx.createBuffer(1, n, ctx.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
	}
	// `waking`: the context was asked to start from a press and has not answered yet; what is scheduled meanwhile sounds as it starts
	let waking = 0;
	const wake = () => { waking = Date.now(); return ctx.resume().then(() => { waking = 0; musicSleep(false); loop(loopKind); tune(); }).catch(() => { waking = 0; }); };
	const ready = () => on && ctx && (ctx.state === 'running' || (waking && Date.now() - waking < 1500));
	const k = () => clamp(rate, 1, 2.5); // a hurried turn's sounds are shorter, never more than this much
	function count(name, node, t, dur) { started++; log.push({ name, t: Math.round(t * 1000) / 1000 }); if (log.length > 4000) log.splice(0, 1000); live.add(node); node.onended = () => live.delete(node); node.start(t); if (dur) node.stop(t + dur + 0.05); }
	function shape(g, t, a, d, peak) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); }

	// one tone: a wave that may slide from f to `to`, with a short attack and a fall
	function tone(name, { type = 'sine', f = 440, to = 0, dur = 0.12, a = 0.006, peak = 0.3, at = 0 }) {
		const t = ctx.currentTime + at / k(), d = dur / k(), o = ctx.createOscillator(), g = ctx.createGain();
		o.type = type; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + d);
		shape(g, t, Math.min(a, d / 3), d, peak); o.connect(g); g.connect(master); count(name, o, t, d + a);
	}
	// one breath of noise through a filter that may sweep
	function noise(name, { filter = 'bandpass', f = 1200, to = 0, q = 0.8, dur = 0.1, a = 0.004, peak = 0.3, at = 0 }) {
		const t = ctx.currentTime + at / k(), d = dur / k(), s = ctx.createBufferSource(), b = ctx.createBiquadFilter(), g = ctx.createGain();
		s.buffer = noiseBuf; s.loop = true; b.type = filter; b.frequency.setValueAtTime(f, t); if (to) b.frequency.exponentialRampToValueAtTime(to, t + d); b.Q.value = q;
		shape(g, t, Math.min(a, d / 3), d, peak); s.connect(b); b.connect(g); g.connect(master); count(name, s, t, d + a);
	}

	// ---------- the effects: each a few tones and breaths ----------
	const SFX = {
		// a move begins: a physical one rushes, a special one gathers, a status move is a soft call
		lunge: (n) => noise(n, { f: 500, to: 1800, q: 0.7, dur: 0.16, peak: 0.16 }),
		cast: (n) => { tone(n, { type: 'triangle', f: 330, to: 880, dur: 0.22, peak: 0.12 }); tone(n, { f: 660, to: 1320, dur: 0.2, peak: 0.06, at: 0.04 }); },
		call: (n) => tone(n, { type: 'triangle', f: 520, to: 620, dur: 0.16, peak: 0.1 }),
		// a hit, by its weight
		hitLight: (n) => { noise(n, { f: 1800, q: 1, dur: 0.06, peak: 0.22 }); tone(n, { f: 190, to: 110, dur: 0.07, peak: 0.2 }); },
		hit: (n) => { noise(n, { filter: 'lowpass', f: 1400, dur: 0.1, peak: 0.34 }); tone(n, { f: 160, to: 62, dur: 0.13, peak: 0.42 }); },
		hitSuper: (n) => { noise(n, { filter: 'highpass', f: 900, dur: 0.16, peak: 0.36 }); tone(n, { type: 'square', f: 230, to: 70, dur: 0.18, peak: 0.22 }); tone(n, { f: 140, to: 48, dur: 0.24, peak: 0.5 }); tone(n, { type: 'triangle', f: 990, to: 660, dur: 0.14, peak: 0.12, at: 0.02 }); },
		hitWeak: (n) => { noise(n, { filter: 'lowpass', f: 480, dur: 0.09, peak: 0.26 }); tone(n, { f: 115, to: 84, dur: 0.1, peak: 0.24 }); },
		crit: (n) => { tone(n, { type: 'triangle', f: 1320, dur: 0.16, peak: 0.16 }); tone(n, { type: 'triangle', f: 1980, dur: 0.14, peak: 0.1, at: 0.015 }); noise(n, { filter: 'highpass', f: 3000, dur: 0.05, peak: 0.2 }); },
		miss: (n) => noise(n, { f: 600, to: 2600, q: 1.4, dur: 0.2, peak: 0.1 }),
		fail: (n) => tone(n, { type: 'triangle', f: 196, to: 150, dur: 0.16, peak: 0.12 }),
		cant: (n) => { tone(n, { type: 'square', f: 110, dur: 0.07, peak: 0.07 }); tone(n, { type: 'square', f: 110, dur: 0.07, peak: 0.07, at: 0.1 }); },
		// what the end of a turn takes or gives
		tick: (n) => { noise(n, { f: 900, q: 1.2, dur: 0.05, peak: 0.12 }); tone(n, { f: 240, to: 170, dur: 0.07, peak: 0.1 }); },
		heal: (n) => { tone(n, { f: 520, to: 780, dur: 0.14, peak: 0.1 }); tone(n, { f: 780, to: 1040, dur: 0.14, peak: 0.08, at: 0.09 }); },
		// leaving the field
		faint: (n) => { tone(n, { type: 'triangle', f: 420, to: 82, dur: 0.6, peak: 0.2 }); noise(n, { filter: 'lowpass', f: 700, to: 160, dur: 0.5, peak: 0.1, at: 0.05 }); },
		switchOut: (n) => tone(n, { f: 720, to: 240, dur: 0.15, peak: 0.14 }),
		switchIn: (n) => { tone(n, { f: 240, to: 760, dur: 0.15, peak: 0.16 }); noise(n, { f: 2400, q: 0.9, dur: 0.08, peak: 0.08, at: 0.1 }); },
		forme: (n) => { tone(n, { type: 'triangle', f: 440, to: 1320, dur: 0.24, peak: 0.1 }); tone(n, { f: 1760, dur: 0.2, peak: 0.06, at: 0.12 }); },
		// stats: three steps up, or down
		statUp: (n) => [523, 659, 880].forEach((f, i) => tone(n, { type: 'triangle', f, dur: 0.08, peak: 0.15, at: i * 0.075 })),
		statDown: (n) => [659, 523, 392].forEach((f, i) => tone(n, { type: 'triangle', f, dur: 0.08, peak: 0.15, at: i * 0.075 })),
		// a status landing, each its own
		status: (n, o) => ({
			brn: () => { noise(n, { filter: 'highpass', f: 2200, dur: 0.24, peak: 0.16 }); tone(n, { type: 'sawtooth', f: 220, to: 330, dur: 0.2, peak: 0.05 }); },
			par: () => [0, 0.07, 0.14].forEach((at) => tone(n, { type: 'square', f: 92, dur: 0.05, peak: 0.1, at })),
			slp: () => { tone(n, { f: 520, to: 330, dur: 0.26, peak: 0.1 }); tone(n, { f: 440, to: 262, dur: 0.3, peak: 0.08, at: 0.24 }); },
			frz: () => { tone(n, { f: 2400, dur: 0.22, peak: 0.07 }); tone(n, { f: 3136, dur: 0.26, peak: 0.05, at: 0.03 }); noise(n, { filter: 'highpass', f: 5000, dur: 0.08, peak: 0.08 }); },
			psn: () => [440, 370, 311].forEach((f, i) => tone(n, { f, to: f * 0.84, dur: 0.09, peak: 0.12, at: i * 0.08 })),
		}[o.status === 'tox' ? 'psn' : o.status] || (() => tone(n, { type: 'sawtooth', f: 150, to: 120, dur: 0.22, peak: 0.07 })))(),
		// the substitute, Leech Seed, Spikes, the two screens
		subUp: (n) => { tone(n, { f: 300, to: 640, dur: 0.1, peak: 0.18 }); noise(n, { f: 1500, q: 0.8, dur: 0.1, peak: 0.1, at: 0.03 }); },
		subBreak: (n) => { noise(n, { filter: 'highpass', f: 1200, dur: 0.14, peak: 0.3 }); tone(n, { type: 'square', f: 400, to: 110, dur: 0.2, peak: 0.12 }); },
		seed: (n) => [0, 0.06, 0.12].forEach((at, i) => tone(n, { f: 880 - i * 110, to: 520, dur: 0.07, peak: 0.1, at })),
		spikes: (n) => [0, 0.07, 0.14].forEach((at) => { tone(n, { type: 'triangle', f: 2300, to: 1500, dur: 0.045, peak: 0.12, at }); noise(n, { filter: 'highpass', f: 4000, dur: 0.03, peak: 0.1, at }); }),
		sweep: (n) => noise(n, { f: 800, to: 3200, q: 0.9, dur: 0.26, peak: 0.14 }),
		screenUp: (n) => { tone(n, { f: 660, to: 990, dur: 0.3, peak: 0.09 }); tone(n, { f: 990, to: 1485, dur: 0.3, peak: 0.06, at: 0.05 }); },
		screenBreak: (n) => { noise(n, { filter: 'highpass', f: 3500, dur: 0.18, peak: 0.22 }); tone(n, { type: 'triangle', f: 1800, to: 600, dur: 0.16, peak: 0.1 }); },
		// a weather coming in, and going
		weather: (n, o) => ({
			RainDance: () => noise(n, { f: 900, to: 2200, q: 0.5, dur: 0.7, a: 0.2, peak: 0.16 }),
			SunnyDay: () => [880, 1320, 1760].forEach((f, i) => tone(n, { f, to: f * 1.12, dur: 0.5, a: 0.08, peak: 0.07, at: i * 0.07 })),
			Sandstorm: () => noise(n, { filter: 'lowpass', f: 260, to: 900, dur: 0.8, a: 0.25, peak: 0.26 }),
			Hail: () => [0, 0.05, 0.11, 0.16, 0.24, 0.3].forEach((at, i) => noise(n, { filter: 'highpass', f: 3200 + i * 300, dur: 0.035, peak: 0.16, at })),
		}[o.kind] || (() => {}))(),
		weatherEnd: (n) => noise(n, { f: 1600, to: 500, q: 0.6, dur: 0.4, peak: 0.08 }),
		// the end
		win: (n) => [523, 659, 784, 1047].forEach((f, i) => tone(n, { type: 'triangle', f, dur: i === 3 ? 0.5 : 0.16, peak: 0.18, at: i * 0.13 })),
		loss: (n) => [392, 311, 262].forEach((f, i) => tone(n, { f, dur: i === 2 ? 0.6 : 0.26, peak: 0.16, at: i * 0.22 })),
	};
	function play(name, more = {}) { if (!ready() || !fxAmp || !SFX[name]) return false; SFX[name](name, more); return true; }

	// ---------- cries ----------
	// A cry is fetched once and kept. It is asked for when its Pokémon is first known, so it is there when it comes in.
	function load(name) {
		if (cries.has(name)) return cries.get(name);
		const url = cry(name); if (!url || !ctx) return Promise.resolve(null);
		const p = fetch(url).then((r) => (r.ok ? r.arrayBuffer() : null)).then((b) => (b ? ctx.decodeAudioData(b) : null)).catch(() => null);
		cries.set(name, p); return p;
	}
	function prime(names) { if (on && ctx && fxAmp) for (const n of names) load(n); }
	async function sayCry(name, { faint = false } = {}) {
		if (!ready() || !fxAmp) return false; const asked = ctx.currentTime, buf = await load(name);
		if (!buf || !ready() || !fxAmp || ctx.currentTime - asked > 0.6) return false; // one that comes too late is not played over what follows
		const t = ctx.currentTime, s = ctx.createBufferSource(), g = ctx.createGain(), b = ctx.createBiquadFilter(), speed = faint ? 0.74 : 1, len = Math.min(buf.duration / speed, (faint ? 1.4 : 1.8) / k());
		s.buffer = buf; s.playbackRate.value = speed; b.type = 'lowpass'; b.frequency.value = faint ? 2400 : 12000;
		g.gain.setValueAtTime(faint ? 0.42 : 0.6, t); g.gain.setValueAtTime(faint ? 0.42 : 0.6, t + Math.max(0.02, len - 0.08)); g.gain.linearRampToValueAtTime(0.0001, t + len);
		s.connect(b); b.connect(g); g.connect(master); count((faint ? 'cry-faint:' : 'cry:') + name, s, t, len); return true;
	}

	// ---------- a weather's quiet sound while it lasts ----------
	const LOOPS = { RainDance: ['bandpass', 1500, 0.5, 0.05, 0], Sandstorm: ['lowpass', 520, 0.7, 0.075, 0.23], Hail: ['bandpass', 3400, 1.6, 0.04, 2.1] }; // filter, its frequency, Q, level, how fast the level sways
	function loop(kind) {
		const want = kind && LOOPS[kind] ? kind : ''; loopKind = want;
		if (looping && (looping.kind !== want || !ready() || !fxAmp)) { const l = looping; looping = null; try { l.g.gain.cancelScheduledValues(ctx.currentTime); l.g.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.15); l.s.stop(ctx.currentTime + 0.7); if (l.o) l.o.stop(ctx.currentTime + 0.7); } catch { /* already stopped */ } }
		if (!want || looping || !ready() || !fxAmp) return;
		const [type, f, q, level, sway] = LOOPS[want], t = ctx.currentTime, s = ctx.createBufferSource(), b = ctx.createBiquadFilter(), g = ctx.createGain();
		s.buffer = noiseBuf; s.loop = true; b.type = type; b.frequency.value = f; b.Q.value = q; g.gain.setValueAtTime(0.0001, t); g.gain.setTargetAtTime(level, t, 0.4);
		let o = null; if (sway) { o = ctx.createOscillator(); const d = ctx.createGain(); o.frequency.value = sway; d.gain.value = level * 0.45; o.connect(d); d.connect(g.gain); count('loop-sway:' + want, o, t); }
		s.connect(b); b.connect(g); g.connect(master); count('loop:' + want, s, t); looping = { kind: want, s, g, o };
	}
	function hush() { if (!ctx) return; for (const n of [...live]) { if (looping && (n === looping.s || n === looping.o)) continue; try { n.stop(); } catch { /* not started or already stopped */ } } }

	// ---------- the battle's music ----------
	// One track for a battle, given by the page (a recording, as a cry is): fetched only when sound is on and the
	// music's level is above nothing, looped between its two loop points, under the effects and the cries at the level
	// he sets (it is not lowered for a cry or an effect: Showdown's is not). It is not hurried by a fast turn and not
	// cut by a skip. A sleeping context (sound off, a hidden page) pauses it where it is. It stops when the battle is
	// over, as Showdown's does, over a tenth of a second so that it does not click.
	// TWO WAYS TO PLAY IT (setMusicBy):
	//   'buffer'   the whole track decoded into memory and looped by the audio node itself: exact to the sample, and
	//              about 40 MB of decoded sound for a two-minute track (the browser holds about twice that);
	//   'element'  the file kept as it came (a few MB) and played by media elements into the same output, so the
	//              level and the tap are the same; at the loop's end a second element, waiting at the loop's start,
	//              takes over. Measured on MP3s: no hole, and the take-over about 25 ms late (the time an element
	//              takes to start); about 13 to 21 MB added for a two-minute track where the decoded way adds 42 to 46.
	//              (One element set back at the loop's end left a hole of 11 to 39 ms on an MP3; starting the second
	//              early and silent and bringing it level by its speed made the take-over later, not earlier.)
	let musicAmp = 0, want = null, playing = null, held = null, meterNode = null, byElement = false, refused = false; /* refused: this browser would not start a media element; held: a track paused at nothing, and where it was */ const tracks = new Map(), fetched = [];
	function loadTrack(tr) {
		const element = byElement && !refused, key = (element ? 'e:' : 'b:') + tr.url; if (tracks.has(key)) return tracks.get(key);
		fetched.push(tr.url); const got = fetch(tr.url).then((r) => (r.ok ? r : null));
		const p = (element ? got.then((r) => (r ? r.blob() : null)).then((b) => (b ? URL.createObjectURL(b) : null)) : got.then((r) => (r ? r.arrayBuffer() : null)).then((b) => (b ? ctx.decodeAudioData(b) : null))).catch(() => null);
		tracks.set(key, p); return p;
	}
	// how far into the track it is, the loop counted
	const where = (p) => { if (p.el) return p.el.currentTime; const e = ctx.currentTime - p.at; return e < p.b ? Math.max(0, e) : p.a + ((e - p.a) % (p.b - p.a)); };
	function stopMusic(fade) {
		const p = playing; if (!p || !ctx) return; playing = null;
		try { const t = ctx.currentTime; p.g.gain.cancelScheduledValues(t); p.g.gain.setValueAtTime(Math.max(0.0001, p.g.gain.value), t); p.g.gain.exponentialRampToValueAtTime(0.0001, t + fade); if (p.s) p.s.stop(t + fade + 0.05); } catch { /* already stopped */ }
		if (p.el) { cancelAnimationFrame(p.raf); clearTimeout(p.timer); const quiet = () => { for (const x of [p.cur, p.next]) { try { x.el.pause(); x.node.disconnect(); x.el.removeAttribute('src'); x.el.load(); } catch { /* gone */ } } }; if (ctx.state === 'running') setTimeout(quiet, (fade + 0.06) * 1000); else quiet(); }
	}
	async function tune() {
		if (!want || !musicAmp || !ready() || (playing && playing.url === want.url)) return;
		stopMusic(0.2); const mine = want, element = byElement && !refused, got = await loadTrack(mine);
		if (!got || want !== mine || !musicAmp || !ready() || playing) return; // another was asked for meanwhile, or it was turned off
		const g = ctx.createGain(), t = ctx.currentTime; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, musicAmp), t + 0.4); g.connect(post);
		if (!element) {
			const buf = got, s = ctx.createBufferSource(), a = clamp(mine.loopStart || 0, 0, buf.duration), b = mine.loopEnd > a ? Math.min(mine.loopEnd, buf.duration) : buf.duration;
			const from = held && held.url === mine.url && held.pos < b ? held.pos : 0; held = null; // set to nothing and raised again, it goes on from where it was (Showdown pauses it there)
			s.buffer = buf; s.loop = true; s.loopStart = a; s.loopEnd = b; s.connect(g); s.start(t, from);
			playing = { url: mine.url, name: mine.name, s, g, at: t - from, a, b, len: buf.duration };
		} else {
			// Two media elements on the one file: one plays, the other waits, silent, at the loop's start. When the one
			// playing passes the loop's end the other is started and the two are crossed over a thirtieth of a second, so
			// that no seek is heard (a seek in a playing element stalls it for 10 to 40 ms). A track that goes on after its
			// loop's end with the looped part again (Showdown's all do, for 40 s) is at the same sound in both for that
			// moment; one that ends at its loop's end is crossed a moment before the file runs out.
			const a = Math.max(0, mine.loopStart || 0), from = held && held.url === mine.url ? held.pos : 0; held = null;
			const mk = () => { const el = new Audio(); el.preload = 'auto'; el.src = got; const node = ctx.createMediaElementSource(el), eg = ctx.createGain(); node.connect(eg); eg.connect(g); return { el, node, eg }; };
			const p = playing = { url: mine.url, name: mine.name, g, at: t - from, a, b: mine.loopEnd > a ? mine.loopEnd : Infinity, len: 0, raf: 0, timer: 0, jumps: 0, cur: mk(), next: mk(), el: null }; p.el = p.cur.el;
			const arm = (x) => { try { x.el.pause(); x.eg.gain.cancelScheduledValues(ctx.currentTime); x.eg.gain.value = 0; x.el.currentTime = p.a; } catch { /* not ready: it will start from where it is */ } };
			const cross = () => { p.timer = 0; if (playing !== p || ctx.state !== 'running') return; const old = p.cur, nw = p.next, now = ctx.currentTime;
				nw.el.play().catch(() => {}); nw.eg.gain.setValueAtTime(0, now); nw.eg.gain.linearRampToValueAtTime(1, now + 0.03); old.eg.gain.setValueAtTime(1, now + 0.005); old.eg.gain.linearRampToValueAtTime(0, now + 0.035);
				p.cur = nw; p.next = old; p.el = nw.el; p.jumps++; setTimeout(() => { if (playing === p && p.next === old) arm(old); }, 150); };
			const watch = () => { if (playing !== p) return; const el = p.cur.el, dur = Number.isFinite(el.duration) ? el.duration : Infinity, end0 = Math.min(p.b, dur), end = end0 >= dur - 0.05 ? dur - 0.07 : end0; p.len = Number.isFinite(dur) ? dur : 0;
				if (!p.timer && Number.isFinite(end) && el.currentTime >= end - 0.12) p.timer = setTimeout(cross, Math.max(0, (end - el.currentTime) * 1000)); p.raf = requestAnimationFrame(watch); };
			p.wake = () => { arm(p.next); try { p.cur.eg.gain.cancelScheduledValues(ctx.currentTime); p.cur.eg.gain.value = 1; } catch { /* closing */ } p.cur.el.play().catch(() => {}); };
			p.sleep = () => { clearTimeout(p.timer); p.timer = 0; p.cur.el.pause(); p.next.el.pause(); };
			for (const x of [p.cur, p.next]) x.el.addEventListener('ended', () => { if (playing === p && p.cur === x && !p.timer) cross(); });
			arm(p.next); if (from > 0) { try { p.cur.el.currentTime = from; } catch { /* not seekable yet: from its start */ } }
			// a browser that will not start a media element outside a press, or cannot play the file in one: the decoded way, for the rest of the visit
			p.cur.el.play().catch((e) => { if (playing !== p || !e || (e.name !== 'NotAllowedError' && e.name !== 'NotSupportedError')) return; held = { url: p.url, pos: 0 }; stopMusic(0); refused = true; if (want) tune(); });
			p.raf = requestAnimationFrame(watch);
		}
		started++; log.push({ name: 'music:' + mine.name, t: Math.round(t * 1000) / 1000 });
	}
	function music(track) { want = track && track.url ? track : null; if (!want || (held && held.url !== want.url)) held = null; if (!want) stopMusic(0.3); else tune(); }
	function musicEnd(fade = 0.1) { want = null; held = null; stopMusic(fade); }
	function musicLevel(gain) { musicAmp = clamp(Number(gain) || 0, 0, 1); if (!musicAmp) { if (playing) held = { url: playing.url, pos: where(playing) }; stopMusic(0.12); } else if (playing && ctx) { const t = ctx.currentTime; playing.g.gain.cancelScheduledValues(t); playing.g.gain.setTargetAtTime(musicAmp, t, 0.03); } else tune(); }
	// a media element plays on while the audio context sleeps: it is paused with it and started with it
	const musicSleep = (asleep) => { if (playing && playing.el) { if (asleep) playing.sleep(); else playing.wake(); } };
	// what is sounding at this instant, after everything: the last 1024 samples (for a test to hold the music to its loop)
	function meter() { if (!ctx) return null; if (!meterNode) { meterNode = ctx.createAnalyser(); meterNode.fftSize = 1024; post.connect(meterNode); } const d = new Float32Array(1024); meterNode.getFloatTimeDomainData(d); return d; }

	// A browser lets a page make sound only once it counts the visitor as having pressed something. Turned on by a
	// press (the chip), the context is made at once. Remembered on from an earlier visit, it comes back AS SOON AS THE
	// BROWSER ALLOWS, every time: the question is not asked once at mount (when the answer turned yes just after it,
	// that was an accident of timing) but kept asked (`listen`) until the answer is yes. The yes can come with no
	// press on the screen: a press on the page outside it, or a test tool's reading of the page, which a browser
	// counts as one. A reload does not carry a press (measured), so after one it is his next press. Where the browser
	// cannot be asked, the first press or key on the screen does it (unlock).
	const asks = typeof navigator !== 'undefined' && !!navigator.userActivation, pressed = () => !asks || navigator.userActivation.hasBeenActive;
	let listening = 0;
	const deaf = () => { if (listening) { clearInterval(listening); listening = 0; } };
	function listen() {
		if (listening || !asks || !on || (ctx && ctx.state === 'running') || typeof setInterval === 'undefined') return;
		listening = setInterval(() => { if (!on || (ctx && ctx.state === 'running')) deaf(); else if (pressed()) { deaf(); unlock(); } }, 100);
	}
	async function setOn(now) {
		on = !!now;
		if (on) { if (pressed()) make(); else listen(); if (ctx && ctx.state !== 'running') await wake(); if (ready()) { loop(loopKind); tune(); } }
		else { deaf(); if (ctx) { const kind = loopKind; loop(''); loopKind = kind; hush(); musicSleep(true); try { await ctx.suspend(); } catch { /* closed */ } } }
	}
	// a browser starts sound only from a press: called on every press and key, it wakes a context that was made asleep
	function unlock() { if (!on) return; if (!ctx) make(); if (ctx && ctx.state !== 'running') { if (!waking || Date.now() - waking > 1500) wake(); /* an asking the browser left unanswered is asked again */ } else if (ctx) { if (!looping) loop(loopKind); if (want && !playing) tune(); } }
	// The effects' level: every effect, cry and weather's loop goes through the one master gain, which is today's times
	// this. At nothing none is made (what sounds is cut, the weather's loop stopped); raised again, the loop is back.
	function effectsLevel(gain) {
		const g = Number(gain); fxAmp = Number.isFinite(g) ? clamp(g, 0, 1) : 1;
		if (!ctx || !master) return;
		master.gain.cancelScheduledValues(ctx.currentTime); master.gain.setTargetAtTime(LEVEL * fxAmp, ctx.currentTime, 0.03);
		if (!fxAmp) { const kind = loopKind; loop(''); loopKind = kind; hush(); } else if (ready() && !looping) loop(loopKind);
	}
	function tap() { if (!ctx) return null; if (!tapNode) { tapNode = ctx.createMediaStreamDestination(); post.connect(tapNode); } return tapNode.stream; }

	return {
		setOn, unlock, play, cry: sayCry, prime, loop, hush, tap, music, musicEnd, musicLevel, effectsLevel, meter, setMusicBy(mode) { byElement = mode === 'element' && typeof Audio !== 'undefined'; },
		setRate(v) { rate = v > 0 ? v : 1; },
		isOn: () => on,
		awake: () => on && !!ctx, /* on, and a press has let the context be made: only then can anything be asked of it */
		state: () => ({ on, effects: fxAmp, master: master ? master.gain.value : null, context: ctx ? ctx.state : 'none', listening: !!listening, started, loop: looping ? looping.kind : '', time: ctx ? ctx.currentTime : 0,
			music: { gain: musicAmp, want: want ? want.name : '', playing: playing ? playing.name : '', url: playing ? playing.url : '', at: playing ? playing.at : 0, pos: playing ? Math.round(where(playing) * 1000) / 1000 : held ? Math.round(held.pos * 1000) / 1000 : 0, held: !!held, loopStart: playing ? playing.a : 0, loopEnd: playing ? playing.b : 0, length: playing ? playing.len : 0, rate: playing ? (playing.el ? playing.el.playbackRate : playing.s.playbackRate.value) : 0, by: playing ? (playing.el ? 'element' : 'buffer') : byElement && !refused ? 'element' : 'buffer', refused, jumps: playing && playing.el ? playing.jumps : 0, fetched: fetched.slice() } }),
		log,
		names: Object.keys(SFX),
	};
}
