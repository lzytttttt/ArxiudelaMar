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
export function letterTexture(seed = 5, { lines = 18, rotate = -0.013 } = {}) {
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

  const body = '海道之利 不在舟而在识 舟可造 识不可卒得 故图籍者 商之本也 凡测深 必以铅 铅底涂脂 取泥以验其地 沙泥异则锚不可下 此古今不易之法';
  const colW = 300;
  const gut = 26;
  const drawCol = (x0, y0, n, fs, alpha) => {
    let y = y0;
    g.font = `${fs}px ${SERIF}`;
    g.fillStyle = `rgba(38,34,28,${alpha})`;
    for (let i = 0; i < n; i++) {
      const len = 12 + ((r() * 7) | 0);
      let s = '';
      for (let k = 0; k < len; k++) s += body[(r() * body.length) | 0];
      g.fillText(s, x0, y);
      y += fs * 1.95;
    }
    return y;
  };
  // 左页
  g.fillStyle = 'rgba(35,32,28,0.88)';
  g.font = `600 34px ${SERIF}`;
  g.fillText('海道圖籍考', 120, 130);
  g.font = `italic 21px ${LATIN}`;
  g.fillStyle = 'rgba(35,32,28,0.6)';
  g.fillText('De re nautica · liber secundus', 120, 162);
  g.strokeStyle = 'rgba(40,36,30,0.6)';
  g.lineWidth = 1.4;
  g.beginPath(); g.moveTo(120, 178); g.lineTo(mid - 60, 178); g.stroke();
  drawCol(120, 232, 12, 19, 0.8);
  drawCol(120 + colW + gut, 232, 12, 19, 0.8);
  drawCol(120, 640, 5, 19, 0.8);
  drawCol(120 + colW + gut, 640, 5, 19, 0.8);
  g.font = `16px ${MONO}`;
  g.fillStyle = 'rgba(40,36,30,0.55)';
  g.fillText('· 24 ·', mid - 110, H - 66);

  // 右页：首字下沉 + 木刻
  g.fillStyle = 'rgba(35,32,28,0.9)';
  g.font = `600 92px ${LATIN}`;
  g.fillText('L', mid + 108, 268);
  drawCol(mid + 120, 268, 6, 19, 0.8);
  drawCol(mid + 78, 300, 12, 19, 0.8);
  drawCol(mid + 78 + colW + gut, 300, 12, 19, 0.8);
  drawCol(mid + 78, 700, 4, 19, 0.8);
  drawCol(mid + 78 + colW + gut, 700, 4, 19, 0.8);
  // 木刻：一条船
  g.save();
  g.translate(mid + 430, 760);
  g.strokeStyle = 'rgba(40,36,30,0.55)';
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
  g.fillText('此处当再核', 92, 870);
  g.restore();
  return finish(c);
}

// ---------------------------------------------------------------- 玻璃底片
// 一张上世纪初的海边照片：天、海、一条船、几个人影。
export function plateTexture(seed = 2) {
  const W = 760, H = 980;
  const c = canvas(W, H);
  const g = c.getContext('2d');
  const r = rng(seed);
  // 相纸
  paperFill(g, W, H, '#e9e2d2', r);
  const m = 54;
  const iw = W - m * 2, ih = H - m * 2 - 60;
  g.save();
  g.beginPath();
  g.rect(m, m, iw, ih);
  g.clip();
  // 天
  const sky = g.createLinearGradient(0, m, 0, m + ih * 0.62);
  sky.addColorStop(0, '#cfd3cd');
  sky.addColorStop(1, '#e8e2d2');
  g.fillStyle = sky;
  g.fillRect(m, m, iw, ih);
  // 海
  const sea = g.createLinearGradient(0, m + ih * 0.62, 0, m + ih);
  sea.addColorStop(0, '#8f9a97');
  sea.addColorStop(0.5, '#6f7c7b');
  sea.addColorStop(1, '#4f5a5b');
  g.fillStyle = sea;
  g.fillRect(m, m + ih * 0.62, iw, ih * 0.38);
  // 波纹
  g.strokeStyle = 'rgba(240,238,228,0.22)';
  for (let i = 0; i < 90; i++) {
    const y = m + ih * 0.63 + r() * ih * 0.36;
    const x = m + r() * iw;
    const L = 8 + r() * 46;
    g.lineWidth = 1 + r();
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + L, y + (r() - 0.5) * 2);
    g.stroke();
  }
  // 远岸
  g.fillStyle = 'rgba(64,72,70,0.5)';
  g.beginPath();
  g.moveTo(m, m + ih * 0.62);
  for (let x = 0; x <= iw; x += 20) {
    g.lineTo(m + x, m + ih * 0.62 - 6 - Math.sin(x * 0.02 + seed) * 8 - r() * 4);
  }
  g.lineTo(m + iw, m + ih * 0.62);
  g.closePath();
  g.fill();
  // 船
  g.save();
  g.translate(m + iw * 0.42, m + ih * 0.74);
  g.rotate(-0.04);
  g.fillStyle = 'rgba(30,32,30,0.82)';
  g.beginPath();
  g.moveTo(-56, 0);
  g.quadraticCurveTo(0, 20, 62, -2);
  g.lineTo(56, 12);
  g.quadraticCurveTo(0, 34, -50, 12);
  g.closePath();
  g.fill();
  g.fillRect(-2, -96, 3, 96);
  g.beginPath();
  g.moveTo(0, -92);
  g.quadraticCurveTo(60, -62, 2, -18);
  g.closePath();
  g.fill();
  g.beginPath();
  g.moveTo(-4, -78);
  g.quadraticCurveTo(-44, -54, -4, -22);
  g.closePath();
  g.fill();
  g.restore();
  // 人影
  g.fillStyle = 'rgba(26,28,26,0.8)';
  for (let i = 0; i < 3; i++) {
    const x = m + iw * (0.16 + i * 0.1), y = m + ih * 0.9;
    g.beginPath();
    g.ellipse(x, y - 34, 6, 10, 0, 0, Math.PI * 2);
    g.fill();
    g.fillRect(x - 7, y - 26, 14, 34);
  }
  // 曝光不匀 + 划痕
  const vg2 = g.createRadialGradient(W / 2, H / 2, H * 0.2, W / 2, H / 2, H * 0.72);
  vg2.addColorStop(0, 'rgba(0,0,0,0)');
  vg2.addColorStop(1, 'rgba(40,32,22,0.42)');
  g.fillStyle = vg2;
  g.fillRect(m, m, iw, ih);
  g.strokeStyle = 'rgba(240,236,224,0.35)';
  for (let i = 0; i < 4; i++) {
    g.lineWidth = 0.8;
    g.beginPath();
    const x = m + r() * iw;
    g.moveTo(x, m);
    g.lineTo(x + (r() - 0.5) * 20, m + ih);
    g.stroke();
  }
  for (let i = 0; i < 1200; i++) {
    g.fillStyle = `rgba(${r() < 0.5 ? 250 : 20},${r() < 0.5 ? 246 : 20},${r() < 0.5 ? 235 : 18},${r() * 0.10})`;
    g.fillRect(m + r() * iw, m + r() * ih, 1.4, 1.4);
  }
  g.restore();
  // 白边与手写标注
  g.strokeStyle = 'rgba(120,110,90,0.5)';
  g.lineWidth = 1;
  g.strokeRect(m - 8, m - 8, iw + 16, ih + 16);
  g.fillStyle = 'rgba(60,54,44,0.75)';
  g.font = `italic 22px ${SERIF}`;
  g.fillText(['Cala Serena, 1913', 'La barca del pare, 1927', 'Primer bany, 1931'][seed % 3], m, H - 46);
  g.font = `13px ${MONO}`;
  g.fillStyle = 'rgba(60,54,44,0.45)';
  g.fillText('IM-' + (100 + (seed % 40)), m + iw - 78, H - 46);
  return finish(c);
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

// 舆图厅北墙上挂着的那张大图（竖幅）
export function wallChartTexture() {
  const W = 1100, H = 760;
  const c = canvas(W, H);
  const g = c.getContext('2d');
  const r = rng(33);
  paperFill(g, W, H, '#efe5cd', r);
  g.strokeStyle = 'rgba(40,38,32,0.8)';
  g.lineWidth = 2.4;
  g.strokeRect(16, 16, W - 32, H - 32);
  // 海陆
  g.beginPath();
  g.moveTo(0, 0);
  for (let x = 0; x <= W; x += 30) {
    g.lineTo(x, 200 + Math.sin(x * 0.008) * 70 + Math.sin(x * 0.031) * 22 + r() * 6);
  }
  g.lineTo(W, 0);
  g.closePath();
  g.fillStyle = 'rgba(196,180,144,0.7)';
  g.fill();
  g.strokeStyle = 'rgba(34,36,38,0.9)';
  g.lineWidth = 3;
  g.beginPath();
  for (let x = 0; x <= W; x += 30) {
    const y = 200 + Math.sin(x * 0.008) * 70 + Math.sin(x * 0.031) * 22;
    x === 0 ? g.moveTo(x, y) : g.lineTo(x, y);
  }
  g.stroke();
  // 网格
  g.strokeStyle = 'rgba(60,66,70,0.16)';
  g.lineWidth = 1;
  for (let x = 90; x < W; x += 90) { g.beginPath(); g.moveTo(x, 20); g.lineTo(x, H - 20); g.stroke(); }
  for (let y = 90; y < H; y += 90) { g.beginPath(); g.moveTo(20, y); g.lineTo(W - 20, y); g.stroke(); }
  // 岛
  g.fillStyle = 'rgba(200,184,148,0.8)';
  g.strokeStyle = 'rgba(34,36,38,0.85)';
  g.lineWidth = 2.6;
  for (let k = 0; k < 4; k++) {
    const cx = 260 + k * 210, cy = 470 + (k % 2) * 90;
    g.beginPath();
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * Math.PI * 2;
      const rad = 46 + Math.sin(a * 3 + k) * 14 + r() * 8;
      const x = cx + Math.cos(a) * rad * 1.5, y = cy + Math.sin(a) * rad;
      i ? g.lineTo(x, y) : g.moveTo(x, y);
    }
    g.closePath();
    g.fill();
    g.stroke();
  }
  // 大字标题
  g.fillStyle = 'rgba(38,36,32,0.9)';
  g.font = `600 52px ${SERIF}`;
  g.fillText('馬略卡島西南岸圖', 60, 88);
  g.font = `italic 26px ${LATIN}`;
  g.fillStyle = 'rgba(38,36,32,0.6)';
  g.fillText('Costa de Ponent · Mallorca', 62, 124);
  return finish(c);
}

// 舆图厅桌上摊开的那张
export function tableChartTexture() {
  return chartTexture(7, { label: 'RADA DE CALA SERENA', sub: 'aixecat per Miquel Ferrer, pilot, 1761' });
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
