// 馆里所有的「内容」都是在 canvas 上现画的：海图、手稿、印本、玻璃底片、
// 石牌。没有一张图片是下载的，所以这一整栋楼的纸都是同一批纸。

import * as THREE from 'three';

const MONO = '"IBM Plex Mono", ui-monospace, monospace';
const SERIF = '"Noto Serif SC", "Songti SC", "SimSun", Georgia, serif';
const LATIN = '"Cormorant Garamond", "Instrument Serif", Georgia, serif';

function rng(seed) {
  let s = seed || 1;
  return () => ((s = (s * 16807) % 2147483647) / 2147483647);
}

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function finish(c, { repeat = 1, aniso = 8 } = {}) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = aniso;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat, repeat);
  return t;
}

// 纸：做旧、斑点、边缘发黄
function paperFill(g, w, h, base = '#efe6cf', r = rng(11)) {
  g.fillStyle = base;
  g.fillRect(0, 0, w, h);
  for (let i = 0; i < 90; i++) {
    const x = r() * w, y = r() * h, rad = 40 + r() * 260;
    const grd = g.createRadialGradient(x, y, 0, x, y, rad);
    const a = 0.012 + r() * 0.03;
    grd.addColorStop(0, `rgba(${120 + r() * 60 | 0},${95 + r() * 40 | 0},${55 + r() * 30 | 0},${a})`);
    grd.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grd;
    g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  for (let i = 0; i < 2600; i++) {
    g.fillStyle = `rgba(${r() < 0.5 ? 60 : 255},${r() < 0.5 ? 50 : 250},${r() < 0.5 ? 40 : 235},${r() * 0.05})`;
    g.fillRect(r() * w, r() * h, 1 + r() * 2, 1 + r() * 2);
  }
  // 四边压深一个调子
  const vg = g.createLinearGradient(0, 0, 0, h);
  vg.addColorStop(0, 'rgba(80,60,35,0.10)');
  vg.addColorStop(0.18, 'rgba(80,60,35,0)');
  vg.addColorStop(0.82, 'rgba(80,60,35,0)');
  vg.addColorStop(1, 'rgba(80,60,35,0.13)');
  g.fillStyle = vg;
  g.fillRect(0, 0, w, h);
}

// ---------------------------------------------------------------- 海图
// 一张手绘的港图：岸线、等深点、罗盘线、题记。
export function chartTexture(seed = 3, { label = 'PORT DE CALA SERENA', sub = 'levat per ordre de la Universitat, 1742' } = {}) {
  const W = 1600, H = 1000;
  const c = canvas(W, H);
  const g = c.getContext('2d');
  const r = rng(seed);
  paperFill(g, W, H, '#f0e7d1', r);

  // 图框
  g.strokeStyle = 'rgba(40,38,34,0.85)';
  g.lineWidth = 3;
  g.strokeRect(26, 26, W - 52, H - 52);
  g.lineWidth = 1;
  g.strokeRect(40, 40, W - 80, H - 80);
  // 刻度
  g.strokeStyle = 'rgba(40,38,34,0.5)';
  for (let x = 40; x < W - 40; x += 20) {
    const big = (x - 40) % 100 === 0;
    g.beginPath();
    g.moveTo(x, 40);
    g.lineTo(x, 40 + (big ? 16 : 8));
    g.stroke();
  }

  // 海
  g.save();
  g.beginPath();
  g.rect(40, 40, W - 80, H - 80);
  g.clip();
  // 一层极淡的水纹
  g.strokeStyle = 'rgba(52,72,78,0.10)';
  g.lineWidth = 1;
  for (let y = 60; y < H - 40; y += 13) {
    g.beginPath();
    for (let x = 40; x < W - 40; x += 26) {
      const yy = y + Math.sin((x + y * 3) * 0.02) * 3;
      x === 40 ? g.moveTo(x, yy) : g.lineTo(x, yy);
    }
    g.stroke();
  }

  // 陆地：从左上角下来的一条海岸线
  const coast = [];
  let cx0 = 120, cy0 = 40;
  for (let y = 40; y <= H - 40; y += 42) {
    cx0 += (r() - 0.5) * 96 + 12;
    cx0 = Math.max(90, Math.min(430, cx0));
    coast.push([cx0 + Math.sin(y * 0.01) * 40, y]);
  }
  g.beginPath();
  g.moveTo(40, 40);
  g.lineTo(coast[0][0], 40);
  for (const [x, y] of coast) g.lineTo(x, y);
  g.lineTo(40, H - 40);
  g.closePath();
  g.fillStyle = 'rgba(206,190,155,0.75)';
  g.fill();
  g.strokeStyle = 'rgba(30,32,36,0.9)';
  g.lineWidth = 3.5;
  g.beginPath();
  for (let i = 0; i < coast.length; i++) (i ? g.lineTo : g.moveTo).call(g, coast[i][0], coast[i][1]);
  g.stroke();
  // 岸线外的浅滩点
  g.fillStyle = 'rgba(60,60,55,0.35)';
  for (let i = 0; i < coast.length; i++) {
    for (let k = 0; k < 26; k++) {
      const px = coast[i][0] + 8 + r() * 70;
      const py = coast[i][1] + (r() - 0.5) * 40;
      g.fillRect(px, py, 2, 2);
    }
  }
  // 山形记号
  g.strokeStyle = 'rgba(50,44,36,0.55)';
  g.lineWidth = 1.6;
  for (let i = 0; i < 12; i++) {
    const px = 70 + r() * 250, py = 80 + r() * (H - 200);
    const s = 12 + r() * 20;
    g.beginPath();
    g.moveTo(px - s, py);
    g.lineTo(px, py - s * 0.9);
    g.lineTo(px + s, py);
    g.stroke();
  }

  // 罗盘线：两个花心放射出去
  const roses = [[1180, 640], [880, 250]];
  g.strokeStyle = 'rgba(60,66,70,0.20)';
  g.lineWidth = 1;
  for (const [rx, ry] of roses) {
    for (let i = 0; i < 32; i++) {
      const a = (i / 32) * Math.PI * 2;
      g.beginPath();
      g.moveTo(rx, ry);
      g.lineTo(rx + Math.cos(a) * 2400, ry + Math.sin(a) * 2400);
      g.stroke();
    }
  }
  // 罗盘
  for (const [rx, ry] of roses) {
    g.strokeStyle = 'rgba(35,35,38,0.8)';
    g.lineWidth = 2;
    g.beginPath();
    g.arc(rx, ry, 46, 0, Math.PI * 2);
    g.stroke();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const L = i % 2 ? 30 : 44;
      g.beginPath();
      g.moveTo(rx + Math.cos(a) * 10, ry + Math.sin(a) * 10);
      g.lineTo(rx + Math.cos(a) * L, ry + Math.sin(a) * L);
      g.stroke();
    }
    g.beginPath();
    g.moveTo(rx, ry - 52);
    g.lineTo(rx + 9, ry);
    g.lineTo(rx, ry + 12);
    g.lineTo(rx - 9, ry);
    g.closePath();
    g.fillStyle = 'rgba(35,35,38,0.9)';
    g.fill();
  }

  // 等深点
  g.fillStyle = 'rgba(40,44,48,0.85)';
  for (let i = 0; i < 150; i++) {
    const x = 470 + r() * (W - 540);
    const y = 70 + r() * (H - 150);
    const v = [3, 5, 7, 9, 12, 14, 17, 21, 26, 32][(r() * 10) | 0];
    g.font = `${13 + r() * 6}px ${LATIN}`;
    g.save();
    g.translate(x, y);
    g.rotate((r() - 0.5) * 0.16);
    g.fillText(String(v), 0, 0);
    g.restore();
  }
  // 沙洲线
  g.strokeStyle = 'rgba(70,90,96,0.45)';
  g.lineWidth = 2;
  g.setLineDash([9, 7]);
  for (let k = 0; k < 3; k++) {
    g.beginPath();
    g.ellipse(760 + k * 180, 720 - k * 60, 150 + k * 30, 60 + k * 14, -0.4, 0, Math.PI * 2);
    g.stroke();
  }
  g.setLineDash([]);

  // 一条航线
  g.strokeStyle = 'rgba(150,60,40,0.65)';
  g.lineWidth = 2.2;
  g.setLineDash([14, 6, 2, 6]);
  g.beginPath();
  g.moveTo(560, 900);
  g.bezierCurveTo(760, 700, 980, 560, 1260, 300);
  g.stroke();
  g.setLineDash([]);
  g.fillStyle = 'rgba(150,60,40,0.8)';
  g.beginPath();
  g.arc(560, 900, 5, 0, Math.PI * 2);
  g.fill();
  g.beginPath();
  g.arc(1260, 300, 5, 0, Math.PI * 2);
  g.fill();

  // 题记
  g.fillStyle = 'rgba(240,231,209,0.94)';
  g.strokeStyle = 'rgba(40,40,42,0.8)';
  g.lineWidth = 2.5;
  g.fillRect(880, 780, 620, 150);
  g.strokeRect(880, 780, 620, 150);
  g.strokeRect(892, 792, 596, 126);
  g.fillStyle = '#232323';
  g.font = `600 40px ${LATIN}`;
  g.fillText(label, 912, 842);
  g.font = `italic 24px ${LATIN}`;
  g.fillStyle = 'rgba(35,35,35,0.8)';
  g.fillText(sub, 912, 884);
  g.font = `16px ${MONO}`;
  g.fillText('ESCALA DE LEGÜES · 1 : 24 000', 912, 906);

  return finish(c);
}

// ---------------------------------------------------------------- 手稿
// 一封家书／一页账：行距不均、墨有浓淡、纸有折痕。
// puzzle = true 时是 MN-031 那本 1692 年的盐账：上半页工整，下半页失控。
export function letterTexture(seed = 5, { lines = 18, rotate = -0.013, puzzle = false } = {}) {
  const W = 900, H = 1200;
  const c = canvas(W, H);
  const g = c.getContext('2d');
  const r = rng(seed);
  paperFill(g, W, H, '#eee2c4', r);
  // 折痕
  g.strokeStyle = 'rgba(120,105,80,0.20)';
  g.lineWidth = 2;
  g.beginPath(); g.moveTo(0, H * 0.34); g.lineTo(W, H * 0.36); g.stroke();
  g.beginPath(); g.moveTo(0, H * 0.68); g.lineTo(W, H * 0.67); g.stroke();
  // 竖折
  g.strokeStyle = 'rgba(120,105,80,0.13)';
  g.beginPath(); g.moveTo(W * 0.5, 0); g.lineTo(W * 0.5 + 4, H); g.stroke();

  // —— 盐账：整页另画，不动下面那封家书的任何随机序列
  if (puzzle) {
    drawSaltLedger(g, r, W, H);
    return finish(c);
  }

  g.save();
  g.translate(0, 0);
  g.rotate(rotate);
  const margin = 96;
  let y = 150;
  const fs = 25;
  g.fillStyle = 'rgba(40,32,26,0.9)';
  const sample = '亲启者 船已抵 港中 风自西南来 兄勿念 货已售尽 得银二百 付与 船主 其餘 存于 柜上 此据 六月十九日';
  for (let i = 0; i < lines; i++) {
    const n = 8 + ((r() * 12) | 0);
    let s = '';
    for (let k = 0; k < n; k++) s += sample[(r() * sample.length) | 0];
    g.save();
    g.translate(margin + (r() - 0.5) * 6, y);
    g.rotate((r() - 0.5) * 0.014);
    g.font = `italic ${fs + (r() - 0.5) * 2}px ${SERIF}`;
    g.globalAlpha = 0.72 + r() * 0.24;
    g.fillText(s, 0, 0);
    // 行尾的墨点
    if (r() < 0.3) g.fillRect(g.measureText(s).width + 12, -4, 4, 4);
    g.restore();
    y += 42 + r() * 12;
  }
  // 落款与印章
  y += 40;
  g.save();
  g.translate(W - 300, y);
  g.rotate(-0.03);
  g.font = `italic 30px ${SERIF}`;
  g.globalAlpha = 0.8;
  g.fillText('弟 沛 手书', 0, 0);
  g.restore();
  g.globalAlpha = 1;
  // 朱印
  g.save();
  g.translate(W - 210, y + 10);
  g.rotate(0.06);
  g.fillStyle = 'rgba(150,52,42,0.62)';
  g.fillRect(0, 0, 74, 74);
  g.fillStyle = 'rgba(240,231,209,0.9)';
  g.font = `600 26px ${SERIF}`;
  g.fillText('沛', 24, 32);
  g.fillText('印', 24, 62);
  g.restore();
  g.restore();

  // 边缘的虫蛀
  g.fillStyle = 'rgba(110,90,60,0.25)';
  for (let i = 0; i < 40; i++) {
    const x = r() < 0.5 ? r() * 200 : W - r() * 200;
    g.beginPath();
    g.arc(x, r() * H, 2 + r() * 5, 0, Math.PI * 2);
    g.fill();
  }
  return finish(c);
}

// ---------------------------------------------------------------- 印本
// 摊开的两页：分栏、首字下沉、页码、木刻小花。
// 右页第三栏中段被裁纸刀剜空；左页空白处是镜子一样的铅字透印。
export function folioTexture(seed = 9) {
  const W = 1400, H = 950;
  const c = canvas(W, H);
  const g = c.getContext('2d');
  const r = rng(seed);
  paperFill(g, W, H, '#f2ecdb', r);
  // 中缝
  const mid = W / 2;
  const grd = g.createLinearGradient(mid - 40, 0, mid + 40, 0);
  grd.addColorStop(0, 'rgba(90,75,50,0)');
  grd.addColorStop(0.5, 'rgba(90,75,50,0.22)');
  grd.addColorStop(1, 'rgba(90,75,50,0)');
  g.fillStyle = grd;
  g.fillRect(mid - 40, 0, 80, H);

  // 报纸的铅字底稿：窄栏、密排、长短不齐
  const news = '昨夜九時 北風轉急 燈塔忽暗 海面無霧 但見一黑影捂住燈室玻璃 達三刻 望遠鏡不能穿 守望者 馬特 逐退 浪打碼頭 高及膝 漁船皆繫岸 潮退異常 海底露石階 北崖外 測得深處有聲 如呼吸 石縫張合 鹽帳載三十七磅為常 今未見補 燈室之油 尚餘半樽';
  const drawNews = (x0, y0, n, fs, alpha) => {
    let y = y0;
    g.font = `${fs}px ${SERIF}`;
    g.fillStyle = `rgba(38,34,28,${alpha})`;
    for (let i = 0; i < n; i++) {
      const len = 7 + ((r() * 5) | 0);
      let s = '';
      for (let k = 0; k < len; k++) s += news[(r() * news.length) | 0];
      g.fillText(s, x0, y);
      y += fs * 1.42;
    }
    return y;
  };
  const masthead = (x) => {
    g.fillStyle = 'rgba(25,26,29,0.88)';
    g.font = `600 21px ${MONO}`;
    g.fillText('FAR DE CABRERA · NOV. 1884', x, 92);
    g.font = `italic 19px ${LATIN}`;
    g.fillStyle = 'rgba(25,26,29,0.5)';
    g.fillText('diari de la costa · número únic', x + 2, 116);
    g.strokeStyle = 'rgba(25,26,29,0.6)';
    g.lineWidth = 2;
    g.beginPath(); g.moveTo(x, 128); g.lineTo(x + 530, 128); g.stroke();
    g.lineWidth = 1;
    g.strokeStyle = 'rgba(25,26,29,0.35)';
    g.beginPath(); g.moveTo(x, 133); g.lineTo(x + 530, 133); g.stroke();
  };

  // 左页
  masthead(70);
  drawNews(66, 176, 20, 14, 0.8);
  drawNews(250, 176, 20, 14, 0.8);
  drawNews(434, 176, 20, 14, 0.8);
  g.font = `italic 16px ${LATIN}`;
  g.fillStyle = 'rgba(40,36,30,0.45)';
  g.fillText('(continua a la pàgina 26)', 70, 588);
  g.font = `16px ${MONO}`;
  g.fillStyle = 'rgba(40,36,30,0.55)';
  g.fillText('· 24 ·', mid - 110, H - 66);

  // 右页
  masthead(760);
  drawNews(760, 176, 20, 14, 0.8);
  drawNews(944, 176, 20, 14, 0.8);
  // 第三栏：上段 5 行，下面是栏题和缺口
  drawNews(1128, 176, 5, 14, 0.8);

  // —— 第三栏中段被剜掉
  const hx = 1224, hy = 476, hrx = 136, hry = 156;
  const pts = [];
  const npts = 11;
  for (let i = 0; i < npts; i++) {
    const a = (i / npts) * Math.PI * 2;
    const k = 0.84 + r() * 0.3;
    pts.push([hx + Math.cos(a) * hrx * k, hy + Math.sin(a) * hry * k]);
  }
  const holePath = () => {
    g.beginPath();
    for (let i = 0; i < pts.length; i++) (i ? g.lineTo : g.moveTo).call(g, pts[i][0], pts[i][1]);
    g.closePath();
  };
  holePath();
  g.fillStyle = '#cfc8b8';
  g.fill();
  // 切口内缘：深灰的厚度 + 极淡的白边
  g.save();
  holePath();
  g.clip();
  g.lineWidth = 16;
  g.strokeStyle = 'rgba(32,29,24,0.22)';
  g.stroke();
  g.lineWidth = 7;
  g.strokeStyle = 'rgba(30,27,22,0.42)';
  g.stroke();
  g.restore();
  holePath();
  g.lineWidth = 1.6;
  g.strokeStyle = 'rgba(252,248,236,0.55)';
  g.stroke();
  // 缺口上方的残存栏题、下方的断字
  g.fillStyle = 'rgba(25,26,29,0.7)';
  g.font = `500 15px ${MONO}`;
  g.fillText('FAR DE CABRERA · NOV. 1884', 1128, 288);
  g.fillStyle = 'rgba(38,34,28,0.62)';
  g.font = `14px ${SERIF}`;
  g.fillText('…la mar tornà a pujar sense', 1128, 664);
  g.fillText('soroll, i el vidre es va', 1128, 686);
  g.fillText('tornar opac com una', 1128, 708);
  g.fillText('pedra. (línia tallada)', 1128, 730);
  // 木刻：一条船（挪到右页下方空白处）
  g.save();
  g.translate(880, 800);
  g.strokeStyle = 'rgba(40,36,30,0.5)';
  g.lineWidth = 1.4;
  g.beginPath();
  g.moveTo(-64, 0); g.quadraticCurveTo(0, 22, 64, 0);
  g.stroke();
  g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -86); g.stroke();
  g.beginPath(); g.moveTo(2, -80); g.quadraticCurveTo(54, -54, 2, -16); g.stroke();
  g.restore();
  g.font = `16px ${MONO}`;
  g.fillStyle = 'rgba(40,36,30,0.55)';
  g.fillText('· 25 ·', W - 176, H - 66);

  // 页边的手写批注
  g.save();
  g.rotate(-0.02);
  g.font = `italic 22px ${SERIF}`;
  g.fillStyle = 'rgba(120,60,44,0.55)';
  g.fillText('此处当再核', 92, 880);
  g.restore();
  g.save();
  g.rotate(-0.025);
  g.font = `italic 20px ${SERIF}`;
  g.fillStyle = 'rgba(120,60,44,0.42)';
  g.fillText('no hi era ahir', 772, 704);
  g.restore();

  // —— 左页空白处的镜像透印
  g.save();
  g.translate(452, 700);
  g.scale(-1, 1);
  g.globalAlpha = 0.22;
  g.fillStyle = '#243440';
  g.font = `500 26px ${MONO}`;
  g.fillText('23:15 — NO ERA BOIRA', 0, 0);
  g.fillText('VA TAPAR EL VIDRE 45 MIN.', 0, 42);
  g.restore();

  return finish(c);
}

// ---------------------------------------------------------------- 玻璃底片
// 1974 年 11 月 14 日死潮夜的六张银盐负片。seed = 1..6（对应 plate0..plate5）。
const PLATE_MARKS = [
  '21:10 · +0.18 m',
  '22:00 · -0.05 m',
  '22:45 · -0.26 m',
  '23:20 · -0.39 m',
  '23:45 · -0.42 m',
  '23:55 · MF-41',
];

export function plateTexture(seed = 2) {
  const W = 760, H = 980;
  const c = canvas(W, H);
  const g = c.getContext('2d');
  const r = rng(seed * 31 + 7);
  const s = (((((seed | 0) - 1) % 6) + 6) % 6) + 1;

  // 玻璃板四周的黑边（下端留宽边压印）
  g.fillStyle = '#151518';
  g.fillRect(0, 0, W, H);
  const m = 52;
  const iw = W - m * 2;
  const ih = H - m - 150;
  const ix = m, iy = m;

  g.save();
  g.beginPath();
  g.rect(ix, iy, iw, ih);
  g.clip();

  if (s === 6) plateWindowScene(g, r, ix, iy, iw, ih);
  else plateCliffScene(g, r, ix, iy, iw, ih, s);

  // 曝光不匀
  const vg2 = g.createRadialGradient(ix + iw / 2, iy + ih / 2, ih * 0.22, ix + iw / 2, iy + ih / 2, ih * 0.8);
  vg2.addColorStop(0, 'rgba(0,0,0,0)');
  vg2.addColorStop(1, 'rgba(0,0,0,0.46)');
  g.fillStyle = vg2;
  g.fillRect(ix, iy, iw, ih);
  // 银盐颗粒
  for (let i = 0; i < 1600; i++) {
    g.fillStyle = `rgba(${r() < 0.5 ? 250 : 10},${r() < 0.5 ? 246 : 10},${r() < 0.5 ? 235 : 12},${r() * 0.10})`;
    g.fillRect(ix + r() * iw, iy + r() * ih, 1.3, 1.3);
  }
  // 乳剂龟裂
  g.strokeStyle = 'rgba(236,232,222,0.16)';
  for (let i = 0; i < 6; i++) {
    let x = ix + r() * iw, y = iy + r() * ih;
    g.lineWidth = 0.5 + r() * 0.7;
    g.beginPath();
    g.moveTo(x, y);
    for (let k = 0; k < 6; k++) { x += (r() - 0.5) * 90; y += (r() - 0.5) * 90; g.lineTo(x, y); }
    g.stroke();
  }
  g.restore();

  // 像面与黑边之间的细线
  g.strokeStyle = 'rgba(210,206,192,0.18)';
  g.lineWidth = 1;
  g.strokeRect(ix - 1.5, iy - 1.5, iw + 3, ih + 3);

  // 黑边上的压印：时间 · 潮位
  g.fillStyle = 'rgba(228,224,210,0.8)';
  g.font = `500 26px ${MONO}`;
  g.fillText(PLATE_MARKS[s - 1], m, H - 92);
  g.font = `400 17px ${MONO}`;
  g.fillStyle = 'rgba(198,194,180,0.5)';
  g.fillText(`IM-045 · PL.0${s}`, m, H - 58);
  g.fillText('ARXIU DE LA MAR · 1974', m, H - 34);
  if (s === 6) {
    g.fillStyle = 'rgba(232,226,210,0.85)';
    g.font = `500 24px ${MONO}`;
    g.fillText('14-XI-1974', W - m - 214, H - 34);
  }

  // 顶端的铁丝挂钩孔
  g.fillStyle = '#cfc8b8';
  g.beginPath();
  g.arc(W / 2, 26, 7.5, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = 'rgba(0,0,0,0.6)';
  g.lineWidth = 2;
  g.stroke();
  g.strokeStyle = 'rgba(214,210,196,0.26)';
  g.lineWidth = 1;
  g.beginPath();
  g.arc(W / 2, 26, 13, 3.4, 6.1);
  g.stroke();

  return finish(c);
}

// 北崖 / 海面：seed 1~5 共用一套骨架
function plateCliffScene(g, r, ix, iy, iw, ih, s) {
  const X = (f) => ix + f * iw;
  const Y = (f) => iy + f * ih;

  // 天（负片里是亮的）
  const sky = g.createLinearGradient(0, iy, 0, Y(0.5));
  sky.addColorStop(0, '#d3d3cc');
  sky.addColorStop(1, '#bcbcb5');
  g.fillStyle = sky;
  g.fillRect(ix, iy, iw, ih * 0.5);
  // 海（负片里是暗的）
  const sea = g.createLinearGradient(0, Y(0.44), 0, Y(1));
  sea.addColorStop(0, '#3a3a40');
  sea.addColorStop(0.35, '#26262b');
  sea.addColorStop(1, '#171719');
  g.fillStyle = sea;
  g.fillRect(ix, Y(0.44), iw, ih * 0.56);

  // 北崖：一块横贯画面的石壁，底边压在水线上
  const topEdge = [], botEdge = [];
  for (let x = 0; x <= iw; x += 20) {
    topEdge.push([ix + x, Y(0.13 + 0.02 * Math.sin(x * 0.012) + r() * 0.02)]);
    botEdge.push([ix + x, Y(0.56 + 0.035 * Math.sin(x * 0.016 + 1.4) + r() * 0.025)]);
  }
  g.beginPath();
  g.moveTo(topEdge[0][0], topEdge[0][1]);
  for (const [x, y] of topEdge) g.lineTo(x, y);
  for (let i = botEdge.length - 1; i >= 0; i--) g.lineTo(botEdge[i][0], botEdge[i][1]);
  g.closePath();
  const rock = g.createLinearGradient(0, Y(0.12), 0, Y(0.62));
  rock.addColorStop(0, '#cbcbc2');
  rock.addColorStop(1, '#9d9d94');
  g.fillStyle = rock;
  g.fill();
  g.strokeStyle = 'rgba(16,16,18,0.5)';
  g.lineWidth = 1.5;
  g.stroke();
  // 岩层
  g.strokeStyle = 'rgba(24,24,26,0.16)';
  g.lineWidth = 1;
  for (let i = 0; i < 9; i++) {
    const y0 = Y(0.17 + i * 0.045);
    g.beginPath();
    for (let x = 0; x <= iw; x += 30) {
      const yy = y0 + Math.sin(x * 0.011 + i * 2) * 5 + (r() - 0.5) * 3;
      x === 0 ? g.moveTo(ix + x, yy) : g.lineTo(ix + x, yy);
    }
    g.stroke();
  }
  // 几道竖向岩缝
  g.strokeStyle = 'rgba(22,22,24,0.3)';
  for (let i = 0; i < 7; i++) {
    const x = X(0.06 + r() * 0.88);
    g.beginPath();
    g.moveTo(x, Y(0.16 + r() * 0.12));
    g.lineTo(x + (r() - 0.5) * 16, Y(0.4 + r() * 0.14));
    g.stroke();
  }
  // 水线上的湿痕
  g.strokeStyle = 'rgba(226,226,216,0.22)';
  g.lineWidth = 2;
  for (let x = 0; x < iw; x += 26) {
    const yy = Y(0.57) + Math.sin(x * 0.05) * 3;
    g.beginPath();
    g.moveTo(ix + x, yy);
    g.lineTo(ix + x + 16, yy + (r() - 0.5) * 3);
    g.stroke();
  }

  if (s === 2) {
    // 潮水退去，露出水下的第一级人工巨石阶
    for (let i = 0; i < 3; i++) {
      const yTop = Y(0.64 + i * 0.085);
      const hgt = ih * 0.05;
      const inset = iw * (0.06 + i * 0.03);
      const lx = ix + inset, rx = ix + iw - inset;
      g.fillStyle = `rgba(198,198,188,${0.56 - i * 0.1})`;
      g.beginPath();
      g.moveTo(lx, yTop);
      g.lineTo(rx, yTop);
      g.lineTo(rx - 10, yTop + hgt);
      g.lineTo(lx + 10, yTop + hgt);
      g.closePath();
      g.fill();
      g.fillStyle = 'rgba(10,10,12,0.5)';
      g.fillRect(lx + 10, yTop + hgt - 2, rx - lx - 20, 3.5);
    }
    // 湿石面的反光
    g.fillStyle = 'rgba(224,224,214,0.10)';
    g.fillRect(ix + iw * 0.16, Y(0.63), iw * 0.3, ih * 0.16);
  }

  if (s === 3 || s === 4) {
    // 北崖水下的垂直石缝
    const sx = X(0.36);
    const wide = s === 3 ? 9 : 12;
    g.beginPath();
    g.moveTo(sx - wide, Y(0.30));
    for (let y = 0.30; y <= 0.70; y += 0.04) g.lineTo(sx - wide + (r() - 0.5) * 8, Y(y));
    for (let y = 0.70; y >= 0.30; y -= 0.04) g.lineTo(sx + wide + (r() - 0.5) * 8, Y(y));
    g.closePath();
    const sl = g.createLinearGradient(0, Y(0.28), 0, Y(0.72));
    sl.addColorStop(0, 'rgba(214,214,204,0.25)');
    sl.addColorStop(0.55, 'rgba(232,232,222,0.85)');
    sl.addColorStop(1, 'rgba(150,150,145,0.45)');
    g.fillStyle = sl;
    g.fill();
    g.strokeStyle = 'rgba(16,16,18,0.55)';
    g.lineWidth = 1.6;
    g.stroke();
    // 缝底顶起的灰白泡沫（无浪）
    for (let i = 0; i < 60; i++) {
      const px = sx + (r() - 0.5) * 90;
      const py = Y(0.66) + (r() - 0.5) * 40;
      g.fillStyle = `rgba(226,226,216,${0.1 + r() * 0.3})`;
      g.beginPath();
      g.arc(px, py, 1 + r() * 3, 0, Math.PI * 2);
      g.fill();
    }
  }

  if (s === 4) {
    // 缝里浮出几道过长、失焦的苍白指状剪影
    const sx = X(0.36);
    for (let i = 0; i < 5; i++) {
      const fx = sx + (i - 2) * 14 + (r() - 0.5) * 7;
      const topY = Y(0.16 + r() * 0.12);
      const botY = Y(0.58);
      const w = 7 + r() * 6;
      for (let k = 0; k < 3; k++) {
        g.strokeStyle = `rgba(228,228,218,${0.12 + k * 0.11})`;
        g.lineWidth = w + (2 - k) * 8;
        g.lineCap = 'round';
        g.beginPath();
        g.moveTo(fx + (k - 1) * 3, botY);
        g.quadraticCurveTo(fx + 16 + (r() - 0.5) * 12, (topY + botY) / 2, fx + (r() - 0.5) * 12, topY);
        g.stroke();
      }
    }
  }

  if (s === 5) {
    // 大寂潮极值：海面是一块死去的黑镜
    g.fillStyle = '#08080a';
    g.fillRect(ix, Y(0.575), iw, ih * 0.425);
    // 石缝完全张开
    const sx = X(0.42);
    const bandW = iw * 0.085;
    g.beginPath();
    g.moveTo(sx - bandW / 2, Y(0.02));
    for (let y = 0.02; y <= 0.66; y += 0.035) g.lineTo(sx - bandW / 2 + (r() - 0.5) * 7, Y(y));
    for (let y = 0.66; y >= 0.02; y -= 0.035) g.lineTo(sx + bandW / 2 + (r() - 0.5) * 9, Y(y));
    g.closePath();
    const bl = g.createLinearGradient(0, Y(0), 0, Y(0.7));
    bl.addColorStop(0, 'rgba(216,216,206,0.85)');
    bl.addColorStop(0.7, 'rgba(232,232,222,0.95)');
    bl.addColorStop(1, 'rgba(140,140,136,0.5)');
    g.fillStyle = bl;
    g.fill();
    g.strokeStyle = 'rgba(12,12,14,0.6)';
    g.lineWidth = 1.4;
    g.stroke();
    // 唯一的一条亮边
    g.strokeStyle = 'rgba(216,216,206,0.5)';
    g.lineWidth = 1.2;
    g.beginPath();
    g.moveTo(ix, Y(0.575));
    g.lineTo(ix + iw, Y(0.575));
    g.stroke();
  }
}

// 影像厅北窗玻璃的反光：马特、他手里的图、他身后的女人
function plateWindowScene(g, r, ix, iy, iw, ih) {
  const X = (f) => ix + f * iw;
  const Y = (f) => iy + f * ih;

  // 窗外几乎全黑
  g.fillStyle = '#0a0a0c';
  g.fillRect(ix, iy, iw, ih);
  // 玻璃反光：比周围略亮的一块
  const refl = g.createLinearGradient(0, iy, 0, iy + ih);
  refl.addColorStop(0, 'rgba(198,198,190,0.10)');
  refl.addColorStop(0.6, 'rgba(198,198,190,0.19)');
  refl.addColorStop(1, 'rgba(180,180,172,0.25)');
  g.fillStyle = refl;
  g.fillRect(X(0.06), Y(0.06), iw * 0.88, ih * 0.88);

  // 窗框
  g.strokeStyle = 'rgba(206,206,198,0.5)';
  g.lineWidth = 12;
  g.strokeRect(X(0.05), Y(0.05), iw * 0.90, ih * 0.90);
  g.strokeStyle = 'rgba(232,232,224,0.45)';
  g.lineWidth = 2;
  g.strokeRect(X(0.05) + 8, Y(0.05) + 8, iw * 0.90 - 16, ih * 0.90 - 16);
  // 十字窗棂
  g.fillStyle = 'rgba(12,12,14,0.9)';
  g.fillRect(X(0.5) - 5, Y(0.05), 11, ih * 0.90);
  g.fillRect(X(0.05), Y(0.30), iw * 0.90, 10);
  g.fillStyle = 'rgba(214,214,206,0.3)';
  g.fillRect(X(0.5) + 6, Y(0.05), 2, ih * 0.90);
  g.fillRect(X(0.05), Y(0.30) + 10, iw * 0.90, 2);

  // —— 后景：披着长披肩、正面朝镜头的女人
  const wx = X(0.70);
  const wTop = Y(0.455);
  const wFoot = Y(0.865);
  g.fillStyle = 'rgba(10,10,12,0.95)';
  g.beginPath();
  g.moveTo(wx - 17, wTop + 10);
  g.quadraticCurveTo(wx - 52, wTop + 76, wx - 44, wFoot - 34);
  g.lineTo(wx + 44, wFoot - 34);
  g.quadraticCurveTo(wx + 52, wTop + 76, wx + 17, wTop + 10);
  g.quadraticCurveTo(wx, wTop - 16, wx - 17, wTop + 10);
  g.closePath();
  g.fill();
  // 兜帽
  g.beginPath();
  g.ellipse(wx, wTop + 28, 34, 47, 0, 0, Math.PI * 2);
  g.fill();
  // 脸：唯一清晰的一块——只比周围的暗部亮一点点，像玻璃上被记住的轮廓
  const halo = g.createRadialGradient(wx, wTop + 26, 4, wx, wTop + 26, 52);
  halo.addColorStop(0, 'rgba(196,196,188,0.16)');
  halo.addColorStop(1, 'rgba(196,196,188,0)');
  g.fillStyle = halo;
  g.beginPath();
  g.arc(wx, wTop + 26, 52, 0, Math.PI * 2);
  g.fill();
  const face = g.createLinearGradient(wx, wTop - 2, wx, wTop + 56);
  face.addColorStop(0, 'rgba(176,176,168,0.72)');
  face.addColorStop(0.55, 'rgba(146,146,138,0.58)');
  face.addColorStop(1, 'rgba(96,96,92,0.38)');
  g.fillStyle = face;
  g.beginPath();
  g.ellipse(wx, wTop + 26, 22, 32, 0, 0, Math.PI * 2);
  g.fill();
  // 只剩两个略深的眼窝和一条几乎看不见的嘴线
  g.fillStyle = 'rgba(34,34,36,0.42)';
  g.beginPath();
  g.ellipse(wx - 8.5, wTop + 20, 3.4, 2.6, 0, 0, Math.PI * 2);
  g.fill();
  g.beginPath();
  g.ellipse(wx + 8.5, wTop + 20, 3.4, 2.6, 0, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = 'rgba(52,52,54,0.26)';
  g.lineWidth = 1.1;
  g.beginPath();
  g.moveTo(wx - 6.5, wTop + 41);
  g.lineTo(wx + 6.5, wTop + 41);
  g.stroke();

  // —— 前景：背对镜头、面向窗站着的男人
  const mx = X(0.35);
  const mHead = Y(0.40);
  const mFoot = Y(0.94);
  g.fillStyle = 'rgba(8,8,10,0.96)';
  g.beginPath();
  g.ellipse(mx, mHead, 30, 34, 0, 0, Math.PI * 2);
  g.fill();
  g.beginPath();
  g.moveTo(mx - 26, mHead + 20);
  g.quadraticCurveTo(mx - 64, mHead + 48, mx - 58, mHead + 124);
  g.lineTo(mx - 46, mFoot - 118);
  g.lineTo(mx + 46, mFoot - 118);
  g.lineTo(mx + 58, mHead + 124);
  g.quadraticCurveTo(mx + 64, mHead + 48, mx + 26, mHead + 20);
  g.closePath();
  g.fill();
  // 腿
  g.fillRect(mx - 42, mFoot - 132, 34, 142);
  g.fillRect(mx + 8, mFoot - 132, 34, 142);
  // 手里垂着的折起来的图纸
  g.save();
  g.translate(mx + 56, Y(0.66));
  g.rotate(0.05);
  g.fillStyle = 'rgba(188,188,180,0.5)';
  g.fillRect(0, 0, 56, 118);
  g.strokeStyle = 'rgba(120,120,116,0.5)';
  g.lineWidth = 1;
  g.strokeRect(0, 0, 56, 118);
  g.beginPath();
  g.moveTo(0, 34); g.lineTo(56, 34);
  g.moveTo(0, 74); g.lineTo(56, 74);
  g.stroke();
  g.restore();
  // 颈侧三道湿润的横向裂纹
  g.strokeStyle = 'rgba(226,226,216,0.5)';
  g.lineWidth = 1.6;
  for (let i = 0; i < 3; i++) {
    const cy = mHead + 33 + i * 8;
    g.beginPath();
    g.moveTo(mx + 12, cy);
    g.quadraticCurveTo(mx + 25, cy - 2.5, mx + 38, cy + 1);
    g.stroke();
  }

  // 左上角乳剂龟裂剥落
  for (let i = 0; i < 7; i++) {
    const cx0 = ix + 10 + r() * iw * 0.28;
    const cy0 = iy + 10 + r() * ih * 0.24;
    const rad = 8 + r() * 20;
    g.beginPath();
    for (let k = 0; k < 7; k++) {
      const a = (k / 7) * Math.PI * 2;
      const rr = rad * (0.55 + r() * 0.7);
      const px = cx0 + Math.cos(a) * rr;
      const py = cy0 + Math.sin(a) * rr * 0.78;
      k ? g.lineTo(px, py) : g.moveTo(px, py);
    }
    g.closePath();
    g.fillStyle = 'rgba(232,228,216,0.9)';
    g.fill();
    g.strokeStyle = 'rgba(30,30,32,0.4)';
    g.lineWidth = 1;
    g.stroke();
  }
}

// ---------------------------------------------------------------- 石牌
// 中庭东墙上那块索引牌：四个房间，各自的收藏量。
export function indexPlaqueTexture(rooms) {
  const W = 1400, H = 900;
  const c = canvas(W, H);
  const g = c.getContext('2d');
  const r = rng(21);
  paperFill(g, W, H, '#e4dcc8', r);
  // 石头的斑点
  for (let i = 0; i < 2600; i++) {
    g.fillStyle = `rgba(${90 + r() * 60 | 0},${84 + r() * 50 | 0},${74 + r() * 40 | 0},${0.05 + r() * 0.12})`;
    g.beginPath();
    g.arc(r() * W, r() * H, 0.6 + r() * 2.6, 0, Math.PI * 2);
    g.fill();
  }
  g.strokeStyle = 'rgba(48,44,38,0.55)';
  g.lineWidth = 3;
  g.strokeRect(44, 44, W - 88, H - 88);
  g.fillStyle = 'rgba(40,36,32,0.85)';
  g.font = `500 26px ${MONO}`;
  g.fillText('ARXIU DE LA MAR', 96, 128);
  g.font = `700 64px ${SERIF}`;
  g.fillText('館藏索引', 96, 210);
  g.font = `italic 30px ${LATIN}`;
  g.fillStyle = 'rgba(40,36,32,0.6)';
  g.fillText('Índex de fons · 2026', 96, 254);
  g.strokeStyle = 'rgba(48,44,38,0.4)';
  g.lineWidth = 1.6;
  g.beginPath(); g.moveTo(96, 288); g.lineTo(W - 96, 288); g.stroke();

  let y = 380;
  for (const room of rooms) {
    g.fillStyle = 'rgba(40,36,32,0.88)';
    g.font = `600 46px ${SERIF}`;
    g.fillText(room.name, 100, y);
    g.font = `italic 27px ${LATIN}`;
    g.fillStyle = 'rgba(40,36,32,0.62)';
    g.fillText(room.latin, 320, y - 2);
    g.font = `24px ${MONO}`;
    g.fillStyle = 'rgba(40,36,32,0.55)';
    g.fillText(room.count, W - 300, y - 2);
    // 小箭头
    g.strokeStyle = 'rgba(40,36,32,0.5)';
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(W - 150, y - 12); g.lineTo(W - 122, y - 12); g.lineTo(W - 128, y - 18);
    g.moveTo(W - 122, y - 12); g.lineTo(W - 128, y - 6);
    g.stroke();
    y += 118;
    g.strokeStyle = 'rgba(48,44,38,0.18)';
    g.beginPath(); g.moveTo(96, y - 46); g.lineTo(W - 96, y - 46); g.stroke();
  }
  return finish(c);
}

// 展厅门楣上的小石牌
export function roomPlaqueTexture(zh, latin, no) {
  const W = 900, H = 260;
  const c = canvas(W, H);
  const g = c.getContext('2d');
  const r = rng(zh.length * 7 + no);
  paperFill(g, W, H, '#e7dfca', r);
  g.strokeStyle = 'rgba(60,54,46,0.5)';
  g.lineWidth = 2;
  g.strokeRect(16, 16, W - 32, H - 32);
  g.fillStyle = 'rgba(45,40,34,0.88)';
  g.font = `600 66px ${SERIF}`;
  g.fillText(zh, 52, 130);
  g.font = `italic 34px ${LATIN}`;
  g.fillStyle = 'rgba(45,40,34,0.55)';
  g.fillText(latin, 54, 186);
  g.font = `500 44px ${MONO}`;
  g.fillStyle = 'rgba(45,40,34,0.35)';
  g.fillText(no, W - 130, 130);
  return finish(c);
}

// 舆图厅北墙上挂着的那张大图：商馆平面 + 一百年的北墙
export function wallChartTexture() {
  const W = 1100, H = 760;
  const c = canvas(W, H);
  const g = c.getContext('2d');
  const r = rng(33);
  paperFill(g, W, H, '#efe5cd', r);

  // 硫酸纸的折痕
  g.strokeStyle = 'rgba(120,105,80,0.16)';
  g.lineWidth = 1.6;
  g.beginPath(); g.moveTo(0, H * 0.505); g.lineTo(W, H * 0.5); g.stroke();
  g.strokeStyle = 'rgba(120,105,80,0.10)';
  g.lineWidth = 1.4;
  g.beginPath(); g.moveTo(W * 0.63, 0); g.lineTo(W * 0.625, H); g.stroke();

  g.strokeStyle = 'rgba(40,38,32,0.8)';
  g.lineWidth = 2.4;
  g.strokeRect(16, 16, W - 32, H - 32);

  // 海（北，画幅上缘）：一层极淡的墨青水色
  const coastY = (x) => 132 + Math.sin(x * 0.0075) * 24 + Math.sin(x * 0.026) * 9;
  g.beginPath();
  g.moveTo(0, 0);
  g.lineTo(W, 0);
  for (let x = W; x >= 0; x -= 22) g.lineTo(x, coastY(x));
  g.closePath();
  g.fillStyle = 'rgba(36,52,64,0.06)';
  g.fill();
  g.strokeStyle = 'rgba(36,52,64,0.15)';
  g.lineWidth = 1;
  for (let i = 0; i < 6; i++) {
    const y = 24 + i * 16;
    g.beginPath();
    for (let x = 0; x <= W; x += 26) {
      const yy = y + Math.sin(x * 0.03 + i) * 2.4;
      x === 0 ? g.moveTo(x, yy) : g.lineTo(x, yy);
    }
    g.stroke();
  }
  // 陆
  g.beginPath();
  g.moveTo(0, coastY(0));
  for (let x = 0; x <= W; x += 22) g.lineTo(x, coastY(x));
  g.lineTo(W, H);
  g.lineTo(0, H);
  g.closePath();
  g.fillStyle = 'rgba(207,200,184,0.45)';
  g.fill();
  // 岸线
  g.strokeStyle = 'rgba(25,26,29,0.85)';
  g.lineWidth = 2.6;
  g.beginPath();
  for (let x = 0; x <= W; x += 22) (x ? g.lineTo : g.moveTo).call(g, x, coastY(x));
  g.stroke();
  // 海坎：岸线朝陆一侧的短竖线
  g.strokeStyle = 'rgba(25,26,29,0.28)';
  g.lineWidth = 1.2;
  for (let x = 12; x < W; x += 18) {
    g.beginPath();
    g.moveTo(x, coastY(x) + 3);
    g.lineTo(x + 1, coastY(x) + 12 + r() * 6);
    g.stroke();
  }
  // 极淡的网格
  g.strokeStyle = 'rgba(60,66,70,0.10)';
  g.lineWidth = 1;
  for (let x = 60; x < W; x += 60) { g.beginPath(); g.moveTo(x, 20); g.lineTo(x, H - 20); g.stroke(); }
  for (let y = 60; y < H; y += 60) { g.beginPath(); g.moveTo(20, y); g.lineTo(W - 20, y); g.stroke(); }

  // —— 商馆平面：一条从南到北的长条，中庭在南端
  const BX0 = 350, BX1 = 570, BN = 300, BS = 620;
  const dx0 = 436, dx1 = 484;
  g.strokeStyle = 'rgba(25,26,29,0.9)';
  g.lineWidth = 2.4;
  g.beginPath();
  g.moveTo(BX0, BS);
  g.lineTo(dx0, BS);
  g.moveTo(dx1, BS);
  g.lineTo(BX1, BS);
  g.lineTo(BX1, BN);
  g.lineTo(BX0, BN);
  g.lineTo(BX0, BS);
  g.stroke();
  // 南门的两扇门
  g.lineWidth = 1.2;
  g.beginPath();
  g.moveTo(dx0, BS); g.lineTo(dx0, BS - 15);
  g.moveTo(dx1, BS); g.lineTo(dx1, BS - 15);
  g.stroke();

  // 内部：中庭 + 四间展厅
  const dividers = [366, 432, 498, 564];
  const midD = (BX0 + BX1) / 2;
  for (const y of dividers) {
    g.strokeStyle = 'rgba(25,26,29,0.7)';
    g.lineWidth = 1.3;
    g.beginPath();
    g.moveTo(BX0, y);
    g.lineTo(midD - 15, y);
    g.moveTo(midD + 15, y);
    g.lineTo(BX1, y);
    g.stroke();
    // 门扇
    g.strokeStyle = 'rgba(25,26,29,0.4)';
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(midD - 15, y); g.lineTo(midD - 15, y - 13);
    g.moveTo(midD + 15, y); g.lineTo(midD + 15, y - 13);
    g.stroke();
  }
  // 中庭的池
  g.strokeStyle = 'rgba(25,26,29,0.35)';
  g.lineWidth = 1;
  g.beginPath();
  g.arc(midD, 592, 13, 0, Math.PI * 2);
  g.stroke();
  // 房间名
  const names = ['SALA 4', 'SALA 3', 'SALA 2', 'SALA 1', 'PATI'];
  g.fillStyle = 'rgba(25,26,29,0.42)';
  g.font = `400 12px ${MONO}`;
  for (let i = 0; i < 4; i++) g.fillText(names[i], BX0 + 12, 340 + i * 66);
  g.fillText(names[4], BX0 + 12, 604);

  // 北窗：双线窗框
  g.strokeStyle = 'rgba(25,26,29,0.85)';
  g.lineWidth = 1.6;
  g.beginPath();
  g.moveTo(BX0 + 52, BN + 4.5);
  g.lineTo(BX1 - 52, BN + 4.5);
  g.moveTo(BX0 + 52, BN);
  g.lineTo(BX0 + 52, BN + 9);
  g.moveTo(BX1 - 52, BN);
  g.lineTo(BX1 - 52, BN + 9);
  g.stroke();

  // —— 北墙一百年里的三次推进
  g.strokeStyle = 'rgba(25,26,29,0.6)';
  g.lineWidth = 1.6;
  g.setLineDash([7, 5]);
  let prev = BN;
  for (const y of [282, 264]) {
    g.beginPath();
    g.moveTo(BX0, prev);
    g.lineTo(BX0, y);
    g.lineTo(BX1, y);
    g.lineTo(BX1, prev);
    g.stroke();
    prev = y;
  }
  g.setLineDash([]);

  // 第四条：还没闭合的朱砂点线
  g.strokeStyle = 'rgba(158,52,40,0.45)';
  g.lineWidth = 1.6;
  g.setLineDash([2, 6]);
  g.beginPath();
  g.moveTo(BX0 + 6, 246);
  g.lineTo(BX1 - 6, 246);
  g.stroke();
  g.setLineDash([]);
  g.beginPath();
  g.moveTo(BX0 + 6, 246);
  g.lineTo(BX0 + 6, 258);
  g.moveTo(BX1 - 6, 246);
  g.lineTo(BX1 - 6, 258);
  g.stroke();
  // 2026 · ?
  g.save();
  g.translate(BX1 + 16, 240);
  g.rotate(-0.02);
  g.fillStyle = 'rgba(92,88,80,0.85)';
  g.font = `italic 20px ${LATIN}`;
  g.fillText('2026 · ?', 0, 0);
  g.restore();

  // —— 右侧的尺寸链
  const dimCol = 664;
  const rows = [
    { from: BN, y: 368, text: '1974 · 40.00 m' },
    { from: BN - 18, y: 418, text: '1761 · 39.20 m' },
    { from: BN - 36, y: 468, text: '1620 · 38.40 m' },
  ];
  g.lineWidth = 1.2;
  for (const d of rows) {
    g.strokeStyle = 'rgba(25,26,29,0.5)';
    g.beginPath();
    g.moveTo(BX1, d.from);
    g.lineTo(dimCol - 84, d.from);
    g.lineTo(dimCol - 12, d.y - 6);
    g.lineTo(dimCol + 2, d.y - 6);
    g.stroke();
    g.fillStyle = 'rgba(25,26,29,0.7)';
    g.beginPath();
    g.arc(dimCol + 4, d.y - 6, 2.4, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = 'rgba(25,26,29,0.9)';
    g.font = `500 21px ${MONO}`;
    g.fillText(d.text, dimCol + 14, d.y);
  }

  // 标题
  g.fillStyle = 'rgba(25,26,29,0.9)';
  g.font = `500 22px ${MONO}`;
  g.fillText('CALA SERENA · MUR NORD', 56, 58);
  g.font = `400 14px ${MONO}`;
  g.fillStyle = 'rgba(25,26,29,0.55)';
  g.fillText('replanteig 1974', 58, 82);

  // 左下角马特的铅笔注
  g.save();
  g.translate(56, 714);
  g.rotate(-0.02);
  g.fillStyle = 'rgba(92,88,80,0.85)';
  g.font = `italic 26px ${LATIN}`;
  g.fillText('La pedra respira.', 0, 0);
  g.restore();

  return finish(c);
}

// 舆图厅桌上摊开的那张（MP-026）：北崖外的等深线塌成一个涡眼，
// 1761 年的修订者用朱砂把它涂掉了大半。
export function tableChartTexture() {
  const W = 1600, H = 1000;
  const c = canvas(W, H);
  const g = c.getContext('2d');
  const r = rng(7);
  paperFill(g, W, H, '#f0e7d1', r);

  // 图框、刻度
  g.strokeStyle = 'rgba(40,38,34,0.85)';
  g.lineWidth = 3;
  g.strokeRect(26, 26, W - 52, H - 52);
  g.lineWidth = 1;
  g.strokeRect(40, 40, W - 80, H - 80);
  g.strokeStyle = 'rgba(40,38,34,0.5)';
  for (let x = 40; x < W - 40; x += 20) {
    const big = (x - 40) % 100 === 0;
    g.beginPath();
    g.moveTo(x, 40);
    g.lineTo(x, 40 + (big ? 14 : 7));
    g.stroke();
  }

  g.save();
  g.beginPath();
  g.rect(40, 40, W - 80, H - 80);
  g.clip();

  // 海：一层极淡的水纹
  g.strokeStyle = 'rgba(52,72,78,0.10)';
  g.lineWidth = 1;
  for (let y = 70; y < H - 40; y += 13) {
    g.beginPath();
    for (let x = 40; x < W - 40; x += 26) {
      const yy = y + Math.sin((x + y * 3) * 0.02) * 3;
      x === 40 ? g.moveTo(x, yy) : g.lineTo(x, yy);
    }
    g.stroke();
  }

  // 北崖：一条横在图幅上方的岸线
  const coast = [];
  for (let x = 40; x <= W - 40; x += 40) {
    const y = 172 + Math.sin(x * 0.0062) * 32 + Math.sin(x * 0.023) * 12 + (r() - 0.5) * 9;
    coast.push([x, y]);
  }
  // 陆
  g.beginPath();
  g.moveTo(40, 40);
  g.lineTo(W - 40, 40);
  for (let i = coast.length - 1; i >= 0; i--) g.lineTo(coast[i][0], coast[i][1]);
  g.closePath();
  g.fillStyle = 'rgba(206,190,155,0.72)';
  g.fill();
  // 岸线
  g.strokeStyle = 'rgba(30,32,36,0.9)';
  g.lineWidth = 3.4;
  g.beginPath();
  for (let i = 0; i < coast.length; i++) (i ? g.lineTo : g.moveTo).call(g, coast[i][0], coast[i][1]);
  g.stroke();
  // 崖壁：岸线朝海一侧的短竖线
  g.strokeStyle = 'rgba(52,48,40,0.35)';
  g.lineWidth = 1.2;
  for (let i = 1; i < coast.length; i++) {
    const [x, y] = coast[i];
    for (let k = 0; k < 3; k++) {
      const dx = x + (k - 1) * 9;
      g.beginPath();
      g.moveTo(dx, y + 2);
      g.lineTo(dx + (r() - 0.5) * 3, y + 10 + r() * 18);
      g.stroke();
    }
  }
  // 陆上的两道等高线
  g.strokeStyle = 'rgba(70,60,44,0.30)';
  g.lineWidth = 1.2;
  for (const off of [-22, -46]) {
    g.beginPath();
    for (let i = 0; i < coast.length; i++) {
      const y = coast[i][1] + off + Math.sin(i * 0.8) * 4;
      i ? g.lineTo(coast[i][0], y) : g.moveTo(coast[i][0], y);
    }
    g.stroke();
  }

  // 罗盘线
  const roses = [[1180, 640], [300, 620]];
  g.strokeStyle = 'rgba(60,66,70,0.18)';
  g.lineWidth = 1;
  for (const [rx, ry] of roses) {
    for (let i = 0; i < 32; i++) {
      const a = (i / 32) * Math.PI * 2;
      g.beginPath();
      g.moveTo(rx, ry);
      g.lineTo(rx + Math.cos(a) * 2400, ry + Math.sin(a) * 2400);
      g.stroke();
    }
  }
  for (const [rx, ry] of roses) {
    g.strokeStyle = 'rgba(35,35,38,0.8)';
    g.lineWidth = 2;
    g.beginPath();
    g.arc(rx, ry, 46, 0, Math.PI * 2);
    g.stroke();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const L = i % 2 ? 30 : 44;
      g.beginPath();
      g.moveTo(rx + Math.cos(a) * 10, ry + Math.sin(a) * 10);
      g.lineTo(rx + Math.cos(a) * L, ry + Math.sin(a) * L);
      g.stroke();
    }
    g.beginPath();
    g.moveTo(rx, ry - 52);
    g.lineTo(rx + 9, ry);
    g.lineTo(rx, ry + 12);
    g.lineTo(rx - 9, ry);
    g.closePath();
    g.fillStyle = 'rgba(35,35,38,0.9)';
    g.fill();
  }

  // 测深点
  g.fillStyle = 'rgba(40,44,48,0.85)';
  for (let i = 0; i < 150; i++) {
    const x = 470 + r() * (W - 540);
    const y = 70 + r() * (H - 150);
    const v = [3, 5, 7, 9, 12, 14, 17, 21, 26, 32][(r() * 10) | 0];
    g.font = `${13 + r() * 6}px ${LATIN}`;
    g.save();
    g.translate(x, y);
    g.rotate((r() - 0.5) * 0.16);
    g.fillText(String(v), 0, 0);
    g.restore();
  }
  // 沙洲线
  g.strokeStyle = 'rgba(70,90,96,0.45)';
  g.lineWidth = 2;
  g.setLineDash([9, 7]);
  for (let k = 0; k < 3; k++) {
    g.beginPath();
    g.ellipse(760 + k * 180, 720 - k * 60, 150 + k * 30, 60 + k * 14, -0.4, 0, Math.PI * 2);
    g.stroke();
  }
  g.setLineDash([]);
  // 航线
  g.strokeStyle = 'rgba(150,60,40,0.6)';
  g.lineWidth = 2.2;
  g.setLineDash([14, 6, 2, 6]);
  g.beginPath();
  g.moveTo(500, 920);
  g.bezierCurveTo(700, 800, 1050, 640, 1360, 360);
  g.stroke();
  g.setLineDash([]);
  g.fillStyle = 'rgba(150,60,40,0.8)';
  g.beginPath();
  g.arc(500, 920, 5, 0, Math.PI * 2);
  g.fill();
  g.beginPath();
  g.arc(1360, 360, 5, 0, Math.PI * 2);
  g.fill();

  // ---------------------------------------------------------- 涡眼
  const vx = 780, vy = 430;
  const rings = [240, 170, 110, 62, 26];
  g.lineCap = 'round';
  for (let i = 0; i < rings.length; i++) {
    const R = rings[i];
    const ox = vx + Math.sin(i * 1.7) * 10;
    const oy = vy + Math.cos(i * 1.3) * 10;
    g.beginPath();
    for (let k = 0; k <= 70; k++) {
      const a = (k / 70) * Math.PI * 2;
      const rad = R * (1 + 0.085 * Math.sin(a * 3 + i * 0.9) + 0.045 * Math.cos(a * 2 - i * 1.4));
      const px = ox + Math.cos(a) * rad * 1.04;
      const py = oy + Math.sin(a) * rad * 0.94;
      k ? g.lineTo(px, py) : g.moveTo(px, py);
    }
    g.closePath();
    g.strokeStyle = `rgba(25,26,29,${0.82 - i * 0.05})`;
    g.lineWidth = 2.4 + i * 0.25;
    g.stroke();
  }
  // 圈心的无底黑点
  const core = g.createRadialGradient(vx, vy, 0, vx, vy, 150);
  core.addColorStop(0, 'rgba(25,26,29,0.55)');
  core.addColorStop(0.34, 'rgba(25,26,29,0.34)');
  core.addColorStop(0.72, 'rgba(25,26,29,0.12)');
  core.addColorStop(1, 'rgba(25,26,29,0)');
  g.fillStyle = core;
  g.beginPath();
  g.arc(vx, vy, 150, 0, Math.PI * 2);
  g.fill();

  // 圈心的两处注记
  g.fillStyle = 'rgba(25,26,29,0.9)';
  g.font = `600 34px ${MONO}`;
  g.fillText('-0.42 m', vx + 34, vy + 108);
  g.save();
  g.translate(vx + 250, vy + 76);
  g.rotate(-0.12);
  g.fillStyle = 'rgba(36,52,64,0.9)';
  g.font = `italic 46px ${LATIN}`;
  g.fillText('∞ ?', 0, 0);
  g.restore();

  // 六道朱砂斜划：两个方向、各三道，中间留缝，让下面的字透出来
  const slashes = [];
  for (let k = 0; k < 3; k++) {
    const o = (k - 1) * 36;
    slashes.push({ a: 0.74, o, w: 6 + r() * 3, al: 0.58 + r() * 0.2 });
    slashes.push({ a: -0.66, o: o + 18, w: 5 + r() * 4, al: 0.55 + r() * 0.25 });
  }
  for (const s of slashes) {
    const L = 300 + r() * 44;
    const dx = Math.cos(s.a) * L, dy = Math.sin(s.a) * L;
    const px = Math.cos(s.a + Math.PI / 2) * s.o;
    const py = Math.sin(s.a + Math.PI / 2) * s.o;
    g.beginPath();
    g.moveTo(vx + px - dx, vy + py - dy);
    g.quadraticCurveTo(vx + px + (r() - 0.5) * 44, vy + py + (r() - 0.5) * 44, vx + px + dx, vy + py + dy);
    g.strokeStyle = `rgba(158,52,40,${s.al.toFixed(3)})`;
    g.lineWidth = s.w;
    g.stroke();
  }
  g.lineCap = 'butt';

  // 向图幅北缘引出的铅笔虚线
  g.setLineDash([5, 7]);
  g.strokeStyle = 'rgba(92,88,80,0.8)';
  g.lineWidth = 1.3;
  g.beginPath();
  g.moveTo(vx + 46, vy - 226);
  g.lineTo(vx + 8, 84);
  g.stroke();
  g.setLineDash([]);
  g.strokeStyle = 'rgba(92,88,80,0.8)';
  g.lineWidth = 1.4;
  g.beginPath();
  g.moveTo(vx - 4, 84);
  g.lineTo(vx + 20, 84);
  g.stroke();
  g.fillStyle = 'rgba(25,26,29,0.85)';
  g.font = `600 24px ${MONO}`;
  g.fillText('MN-031', vx + 24, 74);

  g.restore();

  // 图题
  g.fillStyle = 'rgba(240,231,209,0.94)';
  g.strokeStyle = 'rgba(40,40,42,0.8)';
  g.lineWidth = 2.5;
  g.fillRect(880, 780, 620, 150);
  g.strokeRect(880, 780, 620, 150);
  g.strokeRect(892, 792, 596, 126);
  g.fillStyle = '#232323';
  g.font = `600 38px ${LATIN}`;
  g.fillText('CALA SERENA · FONS NORD', 912, 840);
  g.font = `italic 24px ${LATIN}`;
  g.fillStyle = 'rgba(35,35,35,0.8)';
  g.fillText('revisat 1761 (prohibit sondar)', 912, 880);
  g.font = `16px ${MONO}`;
  g.fillText('ESCALA DE LEGÜES · 1 : 24 000', 912, 906);

  return finish(c);
}

// 展签
export function labelTexture(no, zh, latin) {
  const W = 640, H = 320;
  const c = canvas(W, H);
  const g = c.getContext('2d');
  const r = rng(no.length * 11 + 3);
  paperFill(g, W, H, '#f4efe1', r);
  g.fillStyle = 'rgba(40,36,32,0.8)';
  g.font = `500 22px ${MONO}`;
  g.fillText('ARXIU DE LA MAR · ' + no, 40, 56);
  g.font = `600 40px ${SERIF}`;
  g.fillStyle = 'rgba(34,32,28,0.9)';
  g.fillText(zh, 40, 138);
  g.font = `italic 26px ${LATIN}`;
  g.fillStyle = 'rgba(34,32,28,0.55)';
  g.fillText(latin, 42, 184);
  g.strokeStyle = 'rgba(40,36,32,0.3)';
  g.beginPath(); g.moveTo(40, 216); g.lineTo(W - 40, 216); g.stroke();
  return finish(c);
}

// ---------------------------------------------------------------- 盐账（MN-031）
// 一页十七世纪的财务竖栏：前十二行一丝不苟，从第十三行起手开始抖，
// 最末三行已经不是字了，是指甲刮过纸面／鳃一样的裂痕。
function drawSaltLedger(g, r, W, H) {
  const dates = ['14 · X', '16 · X', '18 · X', '20 · X', '22 · X', '24 · X',
    '26 · X', '28 · X', '30 · X', '01 · XI', '03 · XI', '05 · XI'];
  const items = ['sal grosser', 'sal fi', 'sal de la mar', 'sal negre',
    'sal grosser', 'sal fi', 'sal de la mar', 'sal negre',
    'sal grosser', 'sal fi', 'sal de la mar', 'sal grosser'];

  // 页眉
  g.fillStyle = 'rgba(25,26,29,0.88)';
  g.font = `500 21px ${MONO}`;
  g.fillText('LLIBRE DE SAL · CALA SERENA', 104, 94);
  g.font = `italic 19px ${LATIN}`;
  g.fillStyle = 'rgba(25,26,29,0.55)';
  g.fillText('començat lo tres de octubre de 1692', 106, 120);
  g.strokeStyle = 'rgba(25,26,29,0.55)';
  g.lineWidth = 1.6;
  g.beginPath(); g.moveTo(104, 136); g.lineTo(796, 136); g.stroke();
  g.strokeStyle = 'rgba(25,26,29,0.28)';
  g.lineWidth = 1;
  g.beginPath(); g.moveTo(104, 142); g.lineTo(796, 142); g.stroke();

  // 账线
  g.strokeStyle = 'rgba(25,26,29,0.09)';
  g.lineWidth = 1;
  for (let y = 196; y < H - 150; y += 34) {
    g.beginPath(); g.moveTo(104, y); g.lineTo(796, y); g.stroke();
  }
  g.strokeStyle = 'rgba(25,26,29,0.14)';
  g.beginPath(); g.moveTo(238, 160); g.lineTo(238, H - 160); g.stroke();
  g.beginPath(); g.moveTo(548, 160); g.lineTo(548, H - 160); g.stroke();

  // 栏名
  g.fillStyle = 'rgba(25,26,29,0.6)';
  g.font = `500 14px ${MONO}`;
  g.fillText('DATA', 104, 180);
  g.fillText('PARTIDA', 252, 180);
  g.fillText('LB.', 560, 180);
  g.font = `400 14px ${MONO}`;
  g.fillText('SAL', 640, 180);

  // 十二行，一丝不苟
  let y = 214;
  for (let i = 0; i < 12; i++) {
    g.fillStyle = 'rgba(25,26,29,0.62)';
    g.font = `400 15px ${MONO}`;
    g.fillText(dates[i], 104, y);
    g.fillStyle = 'rgba(25,26,29,0.6)';
    g.fillText(items[i], 252, y);
    g.fillStyle = 'rgba(25,26,29,0.9)';
    g.font = `500 26px ${MONO}`;
    g.fillText('37', 560, y);
    g.fillStyle = 'rgba(25,26,29,0.55)';
    g.font = `400 15px ${MONO}`;
    g.fillText('lb. sal', 640, y);
    y += 34;
  }

  // 从第十三行起：字变大、行距乱、朱砂反复重描
  let y2 = 638;
  for (let i = 0; i < 7; i++) {
    const fs = 28 + i * 3.4 + r() * 4;
    g.save();
    g.translate(148 + (r() - 0.5) * 12, y2 + (r() - 0.5) * 12);
    g.rotate((r() - 0.5) * 0.1);
    g.fillStyle = `rgba(158,52,40,${(0.5 + r() * 0.3).toFixed(3)})`;
    g.font = `700 ${fs.toFixed(1)}px ${MONO}`;
    g.fillText('37', 0, 0);
    g.fillText('37', 52 + r() * 10, (r() - 0.5) * 9);
    if (i > 0) g.fillText('37', 108 + r() * 12, (r() - 0.5) * 12);
    g.restore();
    y2 += 42 + (r() - 0.5) * 22;
  }
  // 溅落的墨点
  for (let i = 0; i < 22; i++) {
    const x = 120 + r() * 600;
    const yy = 620 + r() * 400;
    const red = r() < 0.35;
    g.fillStyle = red
      ? `rgba(158,52,40,${(0.3 + r() * 0.4).toFixed(3)})`
      : `rgba(25,26,29,${(0.3 + r() * 0.4).toFixed(3)})`;
    g.beginPath();
    g.arc(x, yy, 1 + r() * 2, 0, Math.PI * 2);
    g.fill();
  }

  // 最末三行：十几道密集、微弯、末端上翘的深墨抓痕
  g.lineCap = 'round';
  let sy = H - 168;
  while (sy < H - 36) {
    const x0 = 108 + r() * 84;
    const x1 = x0 + 200 + r() * 178;
    g.strokeStyle = `rgba(25,26,29,${(0.55 + r() * 0.35).toFixed(3)})`;
    g.lineWidth = 2 + r() * 2;
    g.beginPath();
    g.moveTo(x0, sy);
    g.quadraticCurveTo((x0 + x1) / 2, sy - 5 - r() * 10, x1, sy - 9 - r() * 16);
    g.stroke();
    sy += 6 + r() * 5;
  }
  g.lineCap = 'butt';

  // 右下角的日期
  g.fillStyle = 'rgba(92,88,80,0.85)';
  g.font = `400 16px ${MONO}`;
  g.fillText('14 · XI', 668, H - 58);

  // 页边的虫蛀
  g.fillStyle = 'rgba(110,90,60,0.22)';
  for (let i = 0; i < 26; i++) {
    const x = r() < 0.5 ? r() * 90 : W - r() * 90;
    g.beginPath();
    g.arc(x, r() * H, 2 + r() * 5, 0, Math.PI * 2);
    g.fill();
  }
}

// ---------------------------------------------------------------- 终幕：A-101
// 每次调用都从 clearRect 起手，纯函数式重绘，不依赖上一帧的任何状态。
export function renderFinalPlan(canvasEl, progress) {
  if (!canvasEl || typeof canvasEl.getContext !== 'function') return;
  const ctx = canvasEl.getContext('2d');
  if (!ctx) return;
  const p = clamp01(Number(progress) || 0);
  // 内部一律按 620 × 1080 的「图纸坐标」画，最后整体缩放到设备像素：
  // 这样字号、间距、比例在普通屏和 Retina 屏上是同一个尺度。
  const cw = 620;
  const ch = 1080;
  const K = Math.max(0.5, Math.min(5, (canvasEl.width || cw) / cw));
  const PAD = 90;

  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvasEl.width || cw, canvasEl.height || ch);
  ctx.setTransform(K, 0, 0, K, 0, 0);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.lineCap = 'butt';
  ctx.lineJoin = 'miter';

  const INK = '#191a1d';
  const ROUGE = '#9e3428';
  const PENCIL = '#5c5850';

  // 版面：竖幅，南在下、北在上
  const bw = cw * 0.26;
  const bh = Math.min(ch - PAD * 2, ch * 0.74);
  const bx = cw * 0.43 - bw / 2;
  const by = PAD + (ch - PAD * 2 - bh) / 2;
  const sx = bw / 9.3;      // 横向：外墙外皮 9.3 m
  const sy = bh / 40;       // 纵向：总长 40.00 m
  const CX = bx + bw / 2;
  const Y = (n) => by + bh - n * sy;

  // 结构（米，自南端起算）
  const OUTW = 0.45;        // 剖切到的墙厚
  const WALLT = 0.45;
  const DOORW = 1.72;       // 厅门净宽
  const GATEW = 2.70;       // 南门净宽
  const courtS = OUTW;
  const courtN = 6.40;      // 中庭：0.45 → 6.40，约占全长 15%
  const gal0 = courtN + WALLT;
  const galEnd = 40 - OUTW;
  const galL = (galEnd - gal0 - 3 * WALLT) / 4;
  const parts = [courtN, gal0 + galL, gal0 + 2 * galL + WALLT, gal0 + 3 * galL + 2 * WALLT];

  // 图纸边框：很淡的一道，像一张钉在纸上的图
  ctx.strokeStyle = 'rgba(25,26,29,0.16)';
  ctx.lineWidth = 1;
  ctx.strokeRect(46, 54, cw - 92, 972);

  // ---- 1. 骨架：外墙、内墙、中庭、四厅、北窗
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  ctx.strokeRect(bx, by, bw, bh);

  // 两侧被剖切到的实心墙
  ctx.fillStyle = INK;
  ctx.fillRect(bx, by, OUTW * sx, bh);
  ctx.fillRect(bx + bw - OUTW * sx, by, OUTW * sx, bh);

  // 南墙：中间留 2.70 m 的大门
  const gate0 = CX - (GATEW / 2) * sx;
  const gate1 = CX + (GATEW / 2) * sx;
  const wallH = WALLT * sy;
  ctx.fillRect(bx, Y(WALLT), gate0 - bx, wallH);
  ctx.fillRect(gate1, Y(WALLT), bx + bw - gate1, wallH);

  // 北墙：中间是窗洞
  const winHalf = 2.2;
  const w0 = CX - winHalf * sx;
  const w1 = CX + winHalf * sx;
  ctx.fillRect(bx, by, w0 - bx, wallH);
  ctx.fillRect(w1, by, bx + bw - w1, wallH);

  // 四道带门洞的横墙
  const d0 = CX - (DOORW / 2) * sx;
  const d1 = CX + (DOORW / 2) * sx;
  for (const n0 of parts) {
    const yTop = Y(n0 + WALLT);
    ctx.fillRect(bx + OUTW * sx, yTop, d0 - (bx + OUTW * sx), wallH);
    ctx.fillRect(d1, yTop, bx + bw - OUTW * sx - d1, wallH);
  }

  // 门洞的 90° 开启弧（半径 = 门洞宽）
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1;
  for (const n0 of parts) {
    const hy = Y(n0 + WALLT);
    const hinge = d1;
    const rad = DOORW * sx;
    ctx.beginPath();
    ctx.arc(hinge, hy, rad, Math.PI, Math.PI * 1.5, false);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(hinge, hy);
    ctx.lineTo(hinge, hy - rad);
    ctx.stroke();
  }

  // 中庭里的喷泉：同心双圆
  const cyC = Y((courtS + courtN) / 2);
  for (const rad of [1.05, 1.85]) {
    ctx.beginPath();
    ctx.ellipse(CX, cyC, rad * sx, rad * sy, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // 北窗：双线窗框
  ctx.lineWidth = 1.4;
  ctx.strokeStyle = INK;
  ctx.beginPath();
  ctx.moveTo(w0, by + 2);
  ctx.lineTo(w1, by + 2);
  ctx.moveTo(w0, by + wallH - 2);
  ctx.lineTo(w1, by + wallH - 2);
  ctx.moveTo(w0, by + 2);
  ctx.lineTo(w0, by + wallH - 2);
  ctx.moveTo(w1, by + 2);
  ctx.lineTo(w1, by + wallH - 2);
  ctx.stroke();

  // ---- 2. 右侧总长尺寸链
  const dimX = bx + bw + 52;
  const labX = dimX + 22;
  const labY = by + bh * 0.5;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(dimX, by);
  ctx.lineTo(dimX, by + bh);
  ctx.moveTo(bx + bw, by);
  ctx.lineTo(dimX + 12, by);
  ctx.moveTo(bx + bw, by + bh);
  ctx.lineTo(dimX + 12, by + bh);
  ctx.stroke();
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.moveTo(dimX, by);
  ctx.lineTo(dimX - 5, by + 12);
  ctx.lineTo(dimX + 5, by + 12);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(dimX, by + bh);
  ctx.lineTo(dimX - 5, by + bh - 12);
  ctx.lineTo(dimX + 5, by + bh - 12);
  ctx.closePath();
  ctx.fill();
  ctx.font = `500 30px ${MONO}`;
  ctx.fillText('40.00 m', labX, labY);

  // ---- 3. 封门（0.30 → 0.60）
  const tDoor = clamp01((p - 0.3) / 0.3);
  const eDoor = tDoor * tDoor * (3 - 2 * tDoor);
  if (eDoor > 0) {
    const half = (gate1 - gate0) / 2;
    ctx.fillStyle = INK;
    if (eDoor > 0.995) {
      // 咬合：一次铺满，中间不留接缝
      ctx.fillRect(gate0, Y(WALLT), gate1 - gate0, wallH);
    } else {
      ctx.fillRect(gate0, Y(WALLT), half * eDoor, wallH);
      ctx.fillRect(gate1 - half * eDoor, Y(WALLT), half * eDoor, wallH);
    }
  }
  if (p >= 0.6) {
    // 门缝里「咔」的一下，墨在纸上晕开
    const gy = Y(WALLT / 2);
    const gr = ctx.createRadialGradient(CX, gy, 0, CX, gy, 30);
    gr.addColorStop(0, 'rgba(25,26,29,0.2)');
    gr.addColorStop(1, 'rgba(25,26,29,0)');
    ctx.fillStyle = gr;
    ctx.beginPath();
    ctx.arc(CX, gy, 30, 0, Math.PI * 2);
    ctx.fill();
  }

  // ---- 4. 尺寸篡改（0.40 → 0.70）
  const t1 = clamp01((p - 0.4) / 0.15);
  if (t1 > 0) {
    // 一道朱砂斜杠，从左上划到右下，一笔划穿 40.00 m
    ctx.save();
    ctx.strokeStyle = ROUGE;
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.globalAlpha = 0.88;
    ctx.beginPath();
    ctx.moveTo(labX - 16, labY + 8);
    ctx.lineTo(labX - 16 + 158 * t1, labY + 8 - 42 * t1);
    ctx.stroke();
    ctx.restore();
  }
  const t2 = clamp01((p - 0.55) / 0.15);
  if (t2 > 0) {
    ctx.save();
    ctx.globalAlpha = t2;
    ctx.translate(labX - 8, labY + 72 + (1 - t2) * 8);
    ctx.rotate(-0.03);
    ctx.fillStyle = ROUGE;
    ctx.font = `italic 48px "Cormorant Garamond", Georgia, serif`;
    ctx.fillText('40.60 m', 0, 0);
    ctx.restore();
  }

  // ---- 5. 北窗渗墨（0.60 → 1.0）
  const t3 = clamp01((p - 0.6) / 0.4);
  if (t3 > 0) {
    const rr = rng(101);
    const winCX = CX;
    const winY = by + 2;
    const g4Top = Y(galEnd);                       // 第 4 厅北端
    const g4Bot = Y(parts[3] + WALLT);             // 第 4 厅南端
    const ryMax = Math.max(40, g4Top + (g4Bot - g4Top) * 0.55 - winY);
    const rxMax = bw * 0.66;
    ctx.save();
    ctx.fillStyle = INK;
    for (let i = 0; i < 56; i++) {
      const a = rr() * Math.PI * 2;
      const q = Math.sqrt(rr());
      const px = winCX + Math.cos(a) * rxMax * q * t3;
      const py = winY + (Math.sin(a) * 0.5 + 0.5) * ryMax * q * t3;
      const rad = 8 + rr() * 32;
      ctx.globalAlpha = 0.03 + rr() * 0.06;
      ctx.beginPath();
      ctx.arc(px, py, rad, 0, Math.PI * 2);
      ctx.fill();
    }
    // 窗台近处更浓一点
    const core2 = ctx.createRadialGradient(winCX, winY, 0, winCX, winY, 46 * t3);
    core2.addColorStop(0, 'rgba(25,26,29,0.10)');
    core2.addColorStop(1, 'rgba(25,26,29,0)');
    ctx.globalAlpha = 1;
    ctx.fillStyle = core2;
    ctx.beginPath();
    ctx.arc(winCX, winY, 46 * t3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // ---- 6. 图纸注记
  ctx.fillStyle = PENCIL;
  ctx.font = `400 17px ${MONO}`;
  ctx.fillText('SHEET A-101 · 1:100 · +1.20 m', PAD, ch - 56);
  ctx.save();
  ctx.translate(PAD, ch - 92);
  ctx.rotate(-0.02);
  ctx.fillStyle = 'rgba(92,88,80,0.78)';
  ctx.font = `italic 26px ${LATIN}`;
  ctx.fillText('revisió 2026.11', 0, 0);
  ctx.restore();

  // 状态复位，免得漏到下一帧
  ctx.setLineDash([]);
  ctx.globalAlpha = 1;
  ctx.textAlign = 'left';
  ctx.setTransform(1, 0, 0, 1, 0, 0);
}
