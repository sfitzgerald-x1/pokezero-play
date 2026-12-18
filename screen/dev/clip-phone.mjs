// clip-phone.mjs BASE OUT NAME FIXTURE FIRST LAST [WIDTHxHEIGHT] : some turns of a recorded battle on a phone's
// window, played by touch at the pace the visitor sees, as a clip (clip-NAME.mp4, H.264) and a strip of frames
// (strip-NAME.png, at most 1600 px wide).
//   FIRST, LAST  the recorded choices to play (1 is the first of the battle); those before FIRST are skipped through.
//                FIRST may be a word instead, and LAST is then left out or "-": "hit" (the first turn in which both
//                sides move, his move does damage, and nobody faints, switches or lands a critical hit) or
//                "knockout" (the first turn in which his move knocks the other side's Pokemon out).
// The clip is recorded at the window's own size, one device pixel to a CSS pixel (the recorder's frames are not
// steady at any other), and written at twice that with every pixel doubled, so the sprites stay sharp.
// Needs the playwright package and ffmpeg on the path. Neither is a dependency of the screen. The pictures come from
// our own folder on the same server (SPRITES, by default /sprites/), as in the proofs.
import { chromium } from 'playwright';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
const [base, out, name, id, firstArg, lastArg = '-', size = '412x915'] = process.argv.slice(2);
let first = Number(firstArg), last = Number(lastArg);
if (!(first > 0)) { // a kind of turn, found in the recording
	const f = JSON.parse(fs.readFileSync(new URL(id.startsWith('sim-') ? `fixtures/${id}.json` : `../../engine/fixtures/${id}.json`, import.meta.url))), me = f.events.find((e) => e.type === 'request').request.side.id, foe = me === 'p1' ? 'p2' : 'p1';
	const dmg = (lines) => lines.some((l, i) => l.startsWith('|-damage|' + foe) && !l.includes('[from]') && lines.slice(0, i).reverse().find((x) => x.startsWith('|move|')));
	const want = firstArg === 'knockout' ? (lines) => lines.some((l) => l.startsWith(`|faint|${foe}`)) && lines.some((l) => l.startsWith(`|move|${me}`)) : (lines) => lines.filter((l) => l.startsWith('|move|')).length === 2 && dmg(lines) && !lines.some((l) => l.startsWith('|faint|') || l.startsWith('|switch|') || l.startsWith('|-crit'));
	let k = 0; first = 0;
	for (let i = 0; i < f.events.length && !first; i++) { const e = f.events[i]; if (e.type !== 'choice') continue; k++; const lines = []; for (let j = i + 1; j < f.events.length && f.events[j].type !== 'request'; j++) if (f.events[j].type === 'lines') lines.push(...f.events[j].lines); if (want(lines)) first = k; }
	if (!first) { console.log(`no turn of the kind "${firstArg}" in ${id}`); process.exit(1); } last = first;
}
const [width, height] = size.split('x').map(Number); fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch(), t0 = Date.now();
const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1, hasTouch: true, isMobile: true, recordVideo: { dir: out, size: { width, height } } }), page = await ctx.newPage(); const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
const SPRITES = process.env.SPRITES === undefined ? '/sprites/' : process.env.SPRITES;
await page.goto(`${base}/screen/dev/?fixture=${id}${SPRITES ? '&sprites=' + encodeURIComponent(SPRITES) : ''}`);
const peek = () => page.evaluate(() => { const p = window.stage.peek(); return { phase: p.phase, open: !!p.request, rqid: p.rqid, recorded: window.recorded() }; });
const settle = () => page.waitForFunction(() => { const p = window.stage && typeof window.stage.peek === 'function' && window.stage.peek(); return p && (p.phase === 'over' || (p.phase === 'choose' && p.request)); }, null, { timeout: 90000 });
const press = async () => { const p = await peek(), [kind, n] = p.recorded.split(' '); for (let i = 0; i < 3; i++) { await page.tap(`.tray [data-${kind}="${n}"]`); if (kind === 'switch') { await page.waitForTimeout(350); await page.tap(`.tray [data-switch="${n}"] .go`); } await page.waitForTimeout(120); const q = await peek(); if (!(q.phase === 'choose' && q.open && q.rqid === p.rqid && await page.locator('.toast.on').count())) break; } };
const skip = () => page.tap('[data-el=skip]', { timeout: 2500 }).catch(() => {});
for (let i = 1; i < Number(first); i++) { await settle(); await press(); await skip(); }
await settle(); await page.waitForTimeout(1200); // a moment of standing still first: what is up is seen while he chooses
const from = (Date.now() - t0) / 1000 - 1.0, frames = [], f0 = Date.now();
for (let i = Number(first); i <= Number(last); i++) { await settle(); if ((await peek()).phase === 'over') break; await page.waitForTimeout(i === Number(first) ? 0 : 700); await press();
	for (;;) { frames.push({ t: Date.now() - f0, buf: await page.screenshot({ type: 'jpeg', quality: 86 }) }); const p = await peek(); if ((p.phase === 'choose' && p.open) || p.phase === 'over' || Date.now() - f0 > 120000) break; } }
await page.waitForTimeout(1200); const to = (Date.now() - t0) / 1000, video = page.video(); await ctx.close();
const webm = await video.path(), mp4 = `${out}/clip-${name}.mp4`;
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-ss', from.toFixed(2), '-to', to.toFixed(2), '-i', webm, '-vf', 'scale=iw*2:ih*2:flags=neighbor', '-c:v', 'libx264', '-preset', 'slow', '-crf', '20', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-an', mp4 + '.part.mp4']); fs.renameSync(mp4 + '.part.mp4', mp4); fs.rmSync(webm);
// the strip: frames evenly through the turn, small enough to look at whole
const cols = width > height ? 4 : 8, n = Math.min(cols * 2, frames.length), w = Math.floor((1600 - 40 - (cols - 1) * 12) / cols), pick = Array.from({ length: n }, (_, i) => frames[Math.round(i * (frames.length - 1) / Math.max(1, n - 1))]);
const sheet = await (await browser.newContext({ viewport: { width: 1600, height: 1600 } })).newPage();
await sheet.setContent(`<style>body{margin:0;background:#1b1f28;font:12px ui-monospace,Menlo,monospace;color:#aeb6c6;letter-spacing:.08em;text-transform:uppercase}.s{display:inline-grid;grid-template-columns:repeat(${cols},${w}px);gap:16px 12px;padding:20px}img{display:block;width:${w}px}p{margin:6px 0 0}</style><div class="s">${pick.map((fr) => `<div><img src="data:image/jpeg;base64,${fr.buf.toString('base64')}"><p>${(fr.t / 1000).toFixed(2)} s</p></div>`).join('')}</div>`);
await sheet.evaluate(() => Promise.all([...document.images].map((i) => i.decode())));
await (await sheet.$('.s')).screenshot({ path: `${out}/strip-${name}.png.part`, type: 'png' }); fs.renameSync(`${out}/strip-${name}.png.part`, `${out}/strip-${name}.png`);
await browser.close();
const probe = execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=codec_name,width,height,avg_frame_rate,nb_frames', '-of', 'csv=p=0', mp4]).toString().trim();
console.log(JSON.stringify({ name, fixture: id, choices: [first, last], seconds: +(to - from).toFixed(1), frames: frames.length, mp4: fs.statSync(mp4).size, video: probe, errors }));
process.exit(errors.length ? 1 : 0);
