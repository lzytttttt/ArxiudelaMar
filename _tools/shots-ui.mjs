// 把界面上的状态逐个截一遍：阅读面板的图版、艾娜、终幕四拍。
// node _tools/shots-ui.mjs [url]
// PLAYWRIGHT_PATH / CHROME_PATH 指到本机的 playwright-core 与 chromium。
import { pathToFileURL } from 'node:url';
import { mkdir } from 'node:fs/promises';

const pw = process.env.PLAYWRIGHT_PATH;
const { chromium } = await import(pw ? pathToFileURL(pw).href : 'playwright-core');

const base = process.argv[2] || 'http://127.0.0.1:8123';
const exe = process.env.CHROME_PATH || undefined;
const OUT = '_shots/ui';

await mkdir(OUT, { recursive: true });
const browser = await chromium.launch({
  executablePath: exe,
  args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--enable-webgl', '--disable-lcd-text'],
});
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
const logs = [];
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') logs.push(m.type() + ': ' + m.text()); });
page.on('pageerror', (e) => logs.push('pageerror: ' + e.message));

await page.goto(base + '/?capture', { waitUntil: 'domcontentloaded', timeout: 120000 });
await page.waitForFunction('window.__ready === true', { timeout: 180000 });

const shot = async (name) => {
  await page.waitForTimeout(650);
  await page.screenshot({ path: `${OUT}/${name}.png` });
  console.log('shot', name);
};

// ---- 阅读面板：五件有图版的藏品 ----
for (const id of ['MP-026', 'MP-063', 'MN-031', 'PR-046', 'IM-045']) {
  await page.evaluate((v) => window.__ui.openItem(v), id);
  await page.waitForTimeout(700);
  await page.evaluate(() => {
    const s = document.querySelector('.reader-sheet');
    if (s) s.scrollTop = 0;
  });
  await shot('reader-' + id);
}
// 镜像 / 增亮两个工具各来一张
await page.evaluate(() => window.__ui.openItem('PR-046'));
await page.waitForTimeout(500);
await page.evaluate(() => document.querySelector('[data-tool="mirror"]')?.click());
await shot('reader-PR-046-mirror');
await page.evaluate(() => window.__ui.openItem('IM-045'));
await page.waitForTimeout(500);
await page.evaluate(() => document.querySelector('[data-tool="light"]')?.click());
await shot('reader-IM-045-light');
await page.evaluate(() => window.__ui.closeAll());

// ---- 总目 ----
await page.evaluate(() => window.__ui.openIndex());
await shot('index');
await page.evaluate(() => window.__ui.closeAll());

// ---- 艾娜：破防触发 ----
await page.evaluate(() => window.__ui.openCurator());
await page.waitForTimeout(500);
await page.evaluate(() => window.__ui.askCurator('底片里站在马特身后的是谁？她没老吗？'));
await page.waitForTimeout(6000);
await shot('curator-clue');

// 直接把进度推到可核对，再截那行朱砂字
await page.evaluate(() => {
  for (const id of ['MP-009', 'MP-018', 'MP-026', 'MP-063', 'MN-006', 'MN-015']) window.__ui.progress.read.add(id);
});
await page.evaluate(() => window.__ui.openCurator());
await page.waitForTimeout(400);
await shot('curator-final-entry');
await page.evaluate(() => window.__ui.closeAll());

// ---- 终幕：两问 ----
await page.evaluate(() => window.__ui.openFinalAsk());
await page.waitForTimeout(700);
await page.screenshot({ path: `${OUT}/final-ask-1.png` });
await page.evaluate(() => document.querySelectorAll('.fa-opt')[1].click());
await page.waitForTimeout(900);
await page.screenshot({ path: `${OUT}/final-ask-2.png` });
console.log('shots final-ask');

// ---- 终幕：四拍 ----
await page.evaluate(() => document.querySelectorAll('.fa-opt')[1].click());
await page.waitForTimeout(200 + 900);
const beats = [[1600, 'beat1'], [4200, 'beat2'], [5600, 'beat2b'], [9600, 'beat3'], [12400, 'beat3b'], [15600, 'beat4'], [5000, 'beat4b']];
let last = 0;
for (const [t, name] of beats) {
  await page.waitForTimeout(Math.max(0, t - last));
  last = t;
  await page.screenshot({ path: `${OUT}/${name}.png` });
  console.log('shot', name);
}
console.log('errors:', JSON.stringify(logs.slice(0, 16), null, 1));
await browser.close();
