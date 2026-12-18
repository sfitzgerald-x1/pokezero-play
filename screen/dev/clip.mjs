// clip.mjs BASE OUT NAME FIXTURE FIRST LAST [WIDTHxHEIGHT] [QUERY] : some turns of a recorded battle played at the
// pace the visitor sees, as a clip (clip-NAME.mp4, H.264) and a strip of frames (strip-NAME.png).
//   FIRST, LAST  the recorded choices to play (1 is the first of the battle); those before FIRST are skipped through
// SOUND=1 in the environment: the Sound chip is pressed first, what sounds is recorded in the page (the screen's own
// tap of its output) and put into the clip. CRIES=mp3: the folder of pictures also holds cries/NAME.mp3.
// LEVELS=1 (with SOUND=1): the two levels are moved in the Sound panel while it plays: Effects down during the first
// turn and Music up after it; Effects up again during the second and Music down after it.
// Needs the playwright package and ffmpeg on the path. Neither is a dependency of the screen.
import { chromium } from 'playwright';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
const [base, out, name, id, first, last, size = '1440x900', query = ''] = process.argv.slice(2);
const [width, height] = size.split('x').map(Number); fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch(), t0 = Date.now();
const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1, recordVideo: { dir: out, size: { width, height } } }), page = await ctx.newPage(); const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
const SOUND = !!process.env.SOUND, LEVELS = SOUND && !!process.env.LEVELS;
const slide = async (key, presses, arrow) => { if (await page.locator('.soundpop').isHidden()) await page.click('[data-el=sound]'); await page.focus(`.soundpop [data-level=${key}]`); for (let i = 0; i < presses; i++) { await page.keyboard.press(arrow); await page.waitForTimeout(130); } };
await page.goto(`${base}/screen/dev/?fixture=${id}&sprites=${encodeURIComponent(process.env.SPRITES === undefined ? '/sprites/' : process.env.SPRITES)}${process.env.CRIES ? '&cries=' + process.env.CRIES : ''}${query}`); // our own folder of pictures, on the same server
const peek = () => page.evaluate(() => { const p = window.stage.peek(); return { phase: p.phase, open: !!p.request, rqid: p.rqid, recorded: window.recorded() }; });
const settle = () => page.waitForFunction(() => { const p = window.stage && window.stage.peek(); return p && (p.phase === 'over' || (p.phase === 'choose' && p.request)); }, null, { timeout: 90000 });
const press = async () => { const p = await peek(), [kind, n] = p.recorded.split(' '); for (let i = 0; i < 3; i++) { await page.click(`.tray [data-${kind}="${n}"]`); await page.waitForTimeout(120); const q = await peek(); if (!(q.phase === 'choose' && q.open && q.rqid === p.rqid && await page.locator('.toast.on').count())) break; } };
if (SOUND) { await settle(); await page.click('[data-el=sound]'); await page.waitForTimeout(300); if (!LEVELS && await page.locator('.soundpop').isVisible()) await page.keyboard.press('Escape'); /* the first press that turns sound on opens its panel: put away unless the clip is of the panel */ }
for (let i = 1; i < Number(first); i++) { await settle(); await press(); await page.keyboard.press('s'); }
await settle(); await page.waitForTimeout(1200); // a moment of standing still first: what is up is seen while he chooses
let recAt = 0; if (SOUND) { await page.evaluate(() => { const rec = new MediaRecorder(window.stage.soundTap(), { mimeType: 'audio/webm;codecs=opus' }), chunks = []; rec.ondataavailable = (e) => chunks.push(e.data); rec.start(200); window.__rec = { rec, chunks }; }); recAt = (Date.now() - t0) / 1000; }
const from = (Date.now() - t0) / 1000 - (SOUND ? 0 : 1.0), frames = [], f0 = Date.now();
for (let i = Number(first); i <= Number(last); i++) { await settle(); if ((await peek()).phase === 'over') break; await page.waitForTimeout(i === Number(first) ? 0 : 700); await press();
	if (LEVELS) { const k = i - Number(first); if (k === 0) { await page.waitForTimeout(500); await slide('effects', 13, 'ArrowLeft'); await settle(); await page.waitForTimeout(400); await slide('music', 12, 'ArrowRight'); await page.waitForTimeout(1800); } else if (k === 1) { await page.waitForTimeout(500); await slide('effects', 13, 'ArrowRight'); await settle(); await page.waitForTimeout(400); await slide('music', 12, 'ArrowLeft'); await page.waitForTimeout(1500); } else await settle(); frames.push({ t: Date.now() - f0, buf: await page.screenshot({ type: 'jpeg', quality: 88 }) }); continue; }
	for (;;) { frames.push({ t: Date.now() - f0, buf: await page.screenshot({ type: 'jpeg', quality: 88 }) }); const p = await peek(); if ((p.phase === 'choose' && p.open) || p.phase === 'over' || Date.now() - f0 > 120000) break; } }
await page.waitForTimeout(1200); const to = (Date.now() - t0) / 1000;
let audio = '', heard = null; if (SOUND) { heard = await page.evaluate(() => { const s = window.stage.sound(); return { nodes: s.started, asked: s.asked.length, context: s.context }; });
	const b64 = await page.evaluate(() => new Promise((res) => { const { rec, chunks } = window.__rec; rec.onstop = async () => { const u = new Uint8Array(await new Blob(chunks, { type: 'audio/webm' }).arrayBuffer()); let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); res(btoa(s)); }; rec.stop(); }));
	audio = `${out}/clip-${name}-sound.webm`; fs.writeFileSync(audio, Buffer.from(b64, 'base64')); }
const video = page.video(); await ctx.close();
const webm = await video.path(), mp4 = `${out}/clip-${name}.mp4`;
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-ss', from.toFixed(2), '-to', to.toFixed(2), '-i', webm, ...(audio ? ['-ss', Math.max(0, from - recAt).toFixed(2), '-i', audio, '-map', '0:v', '-map', '1:a', '-c:a', 'aac', '-b:a', '128k', '-shortest'] : ['-an']), '-c:v', 'libx264', '-preset', 'slow', '-crf', '20', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', mp4 + '.part.mp4']); fs.renameSync(mp4 + '.part.mp4', mp4); fs.rmSync(webm); if (audio) fs.rmSync(audio); /* the sound's recording began at recAt of the page's life: it is cut from (from - recAt) of its own time */
const n = Math.min(16, frames.length), pick = Array.from({ length: n }, (_, i) => frames[Math.round(i * (frames.length - 1) / (n - 1))]);
const sheet = await (await browser.newContext({ viewport: { width: 2960, height: 800 } })).newPage();
await sheet.setContent(`<style>body{margin:0;background:#1b1f28;font:13px ui-monospace,Menlo,monospace;color:#aeb6c6;letter-spacing:.08em;text-transform:uppercase}.s{display:inline-grid;grid-template-columns:repeat(4,720px);gap:22px 16px;padding:20px}img{display:block;width:720px}p{margin:8px 0 0}</style><div class="s">${pick.map((fr) => `<div><img src="data:image/jpeg;base64,${fr.buf.toString('base64')}"><p>${(fr.t / 1000).toFixed(2)} s</p></div>`).join('')}</div>`);
await sheet.evaluate(() => Promise.all([...document.images].map((i) => i.decode())));
await (await sheet.$('.s')).screenshot({ path: `${out}/strip-${name}.png.part`, type: 'png' }); fs.renameSync(`${out}/strip-${name}.png.part`, `${out}/strip-${name}.png`);
await browser.close();
console.log(JSON.stringify({ name, fixture: id, choices: [Number(first), Number(last)], seconds: +(to - from).toFixed(1), frames: frames.length, mp4: fs.statSync(mp4).size, sound: heard, errors }));
process.exit(errors.length ? 1 : 0);
