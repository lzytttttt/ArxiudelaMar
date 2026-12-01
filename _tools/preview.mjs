// 出一套 preview/ 截图。先 node serve.mjs 8123，再跑这个。
// PLAYWRIGHT_PATH / CHROME_PATH 指到本机的 playwright-core 与 chromium。
import { pathToFileURL } from 'node:url';
import { mkdir } from 'node:fs/promises';

const pw = process.env.PLAYWRIGHT_PATH;
const { chromium } = await import(pw ? pathToFileURL(pw).href : 'playwright-core');

const exe = process.env.CHROME_PATH || undefined;
await mkdir('preview', { recursive: true });
const browser = await chromium.launch({ executablePath: exe, args: ['--use-angle=d3d11','--enable-gpu','--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 1 });
const errs = [];
page.on('pageerror', e => errs.push(e.message));
await page.goto('http://127.0.0.1:8123/?capture', { waitUntil: 'domcontentloaded' });
await page.waitForFunction('window.__ready === true', null, { timeout: 200000 });
const shots = [['01-sheet', 0], ['02-lift', 0.22], ['03-gate', 0.45], ['04-court', 0.56], ['05-maps', 0.752], ['06-manuscripts', 0.85], ['07-printed', 0.95], ['08-finale', 1]];
for (const [name, s] of shots) {
  await page.evaluate((v) => window.__frame(v), s);
  await page.waitForTimeout(260);
  await page.screenshot({ path: `preview/${name}.png` });
}

// 打开一件藏品：被朱砂涂黑的那张海图
await page.evaluate(() => window.__frame(0.74));
await page.waitForTimeout(400);
await page.evaluate(() => window.__ui.openItem('MP-026'));
await page.waitForTimeout(900);
await page.screenshot({ path: 'preview/09-reading.png' });

// 灯箱上的第六张底片，增亮以后
await page.evaluate(() => window.__ui.openItem('IM-045'));
await page.waitForTimeout(700);
await page.evaluate(() => document.querySelector('[data-tool="light"]')?.click());
await page.waitForTimeout(500);
await page.screenshot({ path: 'preview/10-plate.png' });
await page.evaluate(() => window.__ui.closeAll());
await page.waitForTimeout(300);

// 管理员
await page.click('#ask-fab');
await page.waitForTimeout(300);
await page.evaluate(() => window.__ui.askCurator('影像厅灯箱上最后那张底片，窗玻璃里站着谁？'));
await page.waitForTimeout(6500);
await page.screenshot({ path: 'preview/11-curator.png' });
await page.evaluate(() => window.__ui.closeAll());
await page.waitForTimeout(300);

// 终幕：四拍里各取一张
await page.evaluate(() => window.__ui.startFinalCurtain());
await page.waitForTimeout(7200);
await page.screenshot({ path: 'preview/12-final-plan.png' });
await page.waitForTimeout(7600);
await page.screenshot({ path: 'preview/13-final-card.png' });
await page.waitForTimeout(2600);
await page.screenshot({ path: 'preview/14-final-close.png' });

console.log('errors', JSON.stringify(errs.slice(0,4)));
await browser.close();
