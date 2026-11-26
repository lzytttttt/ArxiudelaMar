// 把页面在若干个滚动位置上截一遍，用来我对图。
// node _tools/shot.mjs [url] [stops...]
// PLAYWRIGHT_PATH / CHROME_PATH 指到本机的 playwright-core 与 chromium。
import { pathToFileURL } from 'node:url';
import { mkdir } from 'node:fs/promises';

const pw = process.env.PLAYWRIGHT_PATH;
const { chromium } = await import(pw ? pathToFileURL(pw).href : 'playwright-core');

const url = process.argv[2] || 'http://127.0.0.1:8123/?capture';
const stops = process.argv.slice(3).map(Number);
const list = stops.length ? stops : [0, 0.06, 0.14, 0.22, 0.3, 0.36, 0.42, 0.48, 0.55, 0.62, 0.69, 0.73, 0.79, 0.84, 0.9, 0.96, 1];
const exe = process.env.CHROME_PATH || undefined;

await mkdir('_shots', { recursive: true });
const browser = await chromium.launch({
  executablePath: exe,
  args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--enable-webgl', '--disable-lcd-text'],
});
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
const logs = [];
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') logs.push(m.type() + ': ' + m.text()); });
page.on('pageerror', (e) => logs.push('pageerror: ' + e.message));
page.on('requestfailed', (r) => logs.push('reqfail: ' + r.url() + ' ' + (r.failure() || {}).errorText));

await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 120000 });
try {
  await page.waitForFunction('window.__ready === true', { timeout: 180000 });
} catch (e) {
  console.log('NOT READY');
  console.log(logs.join('\n'));
  const st = await page.evaluate(() => (window.__errors || []).join('\n')).catch(() => '');
  console.log('errors:', st);
  await page.screenshot({ path: '_shots/notready.png' });
  await browser.close();
  process.exit(1);
}

const info = await page.evaluate(() => ({
  state: window.__state ? window.__state() : null,
  ua: navigator.userAgent,
}));
console.log('render', JSON.stringify({ calls: info.state && info.state.calls, tris: info.state && info.state.tris, errors: info.state && info.state.errors }));
console.log('gl', await page.evaluate(() => {
  const c = document.createElement('canvas').getContext('webgl2');
  const d = c && c.getExtension('WEBGL_debug_renderer_info');
  return c ? c.getParameter(d ? d.UNMASKED_RENDERER_WEBGL : c.RENDERER) : 'no webgl2';
}));

for (const s of list) {
  await page.evaluate((v) => window.__frame(v), s);
  await page.waitForTimeout(120);
  const st = await page.evaluate(() => {
    const st = window.__state();
    return { s: +st.s.toFixed(3), x: +st.x.toFixed(2), y: +st.y.toFixed(2), n: +st.n.toFixed(2), cut: +st.cut.toFixed(2), fov: +st.fov.toFixed(1), reveal: st.reveal, out: +st.out.toFixed(2) };
  });
  console.log(JSON.stringify(st));
  await page.screenshot({ path: `_shots/s${String(Math.round(s * 1000)).padStart(4, '0')}.png` });
}
console.log('errors:', JSON.stringify(logs.slice(0, 12), null, 1));
await browser.close();
