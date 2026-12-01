// 平面上那些不是建筑本身的东西：房间名、尺寸、门的开启弧、地面分格、
// 图框和标题栏。它们都平铺在楼板与场地上，所以镜头落下来以后还留在原地，
// 只是慢慢淡掉——画完了，就该看见房子了。

import * as THREE from 'three';
import { INK, PAPER, ROOMS, COURT, TERRACE, FORE, DOOR_W, BACK_N, PROJECT, GROUND_Y, SIDE_ROOMS } from './plan.js';

const MONO = '"IBM Plex Mono", ui-monospace, Menlo, monospace';
const ZH = '"Noto Serif SC", "Songti SC", "SimSun", serif';
const LATIN = '"Cormorant Garamond", "Instrument Serif", Georgia, serif';
const CAP = 0.7;
const PXM = 120;

const fmt = (v) => v.toFixed(2);
const f1 = (v) => v.toFixed(1);

// 每间屋子：名字写在哪儿、净尺寸多大
const ROOM_LABEL = {
  court: { x: 0, n: 2.1, clear: [8.4, 10.85] },
  maps: { x: -1.6, n: 12.65, clear: [8.4, 7.0] },
  man: { x: 1.35, n: 20.0, clear: [8.4, 7.0] },
  print: { x: 1.55, n: 27.95, clear: [8.4, 7.0] },
  img: { x: 1.6, n: 35.5, clear: [8.4, 7.0] },
};

const SIDE_LABEL = {
  porchW: { x: -6.7, n: 4.6 },
  shopE: { x: 6.7, n: 8.4 },
  stackW: { x: -5.1, n: 19.0, rot: Math.PI / 2, cap: 0.22 },
  officeE: { x: 7.0, n: 23.6 },
  workW: { x: -6.9, n: 38.6 },
  stackE: { x: 5.1, n: 34.0, rot: Math.PI / 2, cap: 0.22 },
};

export function buildSheet({ frame, portrait, labelScale = 1, anisotropy = 8, planesFor }) {
  const group = new THREE.Group();
  const lines = {};
  const disposables = [];
  const seg = (key, x0, n0, x1, n1, y) => (lines[key] ??= []).push(x0, y, -n0, x1, y, -n1);
  const FLOOR = 0.005, OUT = GROUND_Y + 0.005;

  // ---- 文字块 ----
  function textBlock(rows, { room = 'out', x, n, y = FLOOR, rot = 0, align = 'center', fade = false }) {
    const c = document.createElement('canvas');
    const g = c.getContext('2d');
    const specs = rows.map((r) => {
      const cap = r.cap * labelScale;
      const px = (cap / CAP) * PXM;
      return { ...r, px, font: `${r.weight ?? 400} ${px}px ${r.font ?? ZH}`, track: (r.track ?? 0.06) * px, lead: cap * PXM * (r.lead ?? 1.62) };
    });
    let w = 0, h = 0;
    for (const s of specs) {
      g.font = s.font;
      if ('letterSpacing' in g) g.letterSpacing = s.track + 'px';
      s.w = g.measureText(s.t).width;
      w = Math.max(w, s.w);
      h += s.lead;
    }
    const pad = 10;
    c.width = Math.ceil(w + pad * 2);
    c.height = Math.ceil(h + pad * 2);
    let yy = pad;
    g.fillStyle = INK;
    g.textBaseline = 'alphabetic';
    for (const s of specs) {
      g.font = s.font;
      if ('letterSpacing' in g) g.letterSpacing = s.track + 'px';
      g.globalAlpha = s.alpha ?? 1;
      const tx = align === 'center' ? (c.width - s.w) / 2 : pad;
      g.fillText(s.t, tx, yy + s.lead * 0.5 + s.px * CAP * 0.42);
      yy += s.lead;
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = anisotropy;
    const mat = new THREE.MeshBasicMaterial({
      map: tex, transparent: true, depthWrite: false, toneMapped: false, fog: true,
      clippingPlanes: planesFor(room),
    });
    const geo = new THREE.PlaneGeometry(c.width / PXM, c.height / PXM);
    const m = new THREE.Mesh(geo, mat);
    m.rotation.set(-Math.PI / 2, 0, rot);
    m.position.set(x, y, -n);
    m.renderOrder = 3;
    m.userData.sheet = fade ? 'anno' : 'floor';
    group.add(m);
    disposables.push(tex, mat, geo);
    return m;
  }

  // ---- 房间名 ----
  for (const sp of [COURT, ...ROOMS]) {
    const key = sp === COURT ? 'court' : sp.key;
    const lab = ROOM_LABEL[key];
    const name = sp === COURT ? '中庭' : sp.name;
    const latin = sp === COURT ? 'El Pati' : sp.latin;
    textBlock(
      [
        { t: name, cap: 0.38, weight: 600, track: 0.14, font: ZH, alpha: 0.78 },
        { t: latin.toUpperCase(), cap: 0.22, weight: 400, track: 0.16, font: LATIN, alpha: 0.5 },
        { t: `${fmt(lab.clear[0])} × ${fmt(lab.clear[1])} m   ·   ${f1(lab.clear[0] * lab.clear[1])} m²`, cap: 0.21, font: MONO, alpha: 0.42 },
      ],
      { room: key, x: lab.x, n: lab.n, fade: true }
    );
  }

  // ---- 两侧附楼的小房间 ----
  for (const r of SIDE_ROOMS) {
    const p = SIDE_LABEL[r.key];
    if (!p) continue;
    textBlock(
      [
        { t: r.name, cap: p.cap ?? 0.26, weight: 600, track: 0.1 },
        { t: r.latin.toUpperCase(), cap: (p.cap ?? 0.26) * 0.72, font: LATIN, track: 0.14, alpha: 0.62 },
      ],
      { room: 'out', x: p.x, n: p.n, rot: p.rot ?? 0, fade: true }
    );
  }

  // ---- 尺寸链 ----
  function dimString(along, at, ticks, { from, minLabel = 1.2, side = -1 } = {}) {
    const T = 0.24;
    const a0 = ticks[0], a1 = ticks[ticks.length - 1];
    if (along === 'n') {
      seg('anno|out', at, a0 - 0.5, at, a1 + 0.5, OUT);
      for (const t of ticks) {
        seg('anno|out', at - T, t - T, at + T, t + T, OUT);
        if (from !== undefined) seg('thin|out', from, t, at + side * 0.3, t, OUT);
      }
      for (let i = 0; i < ticks.length - 1; i++) {
        const d = ticks[i + 1] - ticks[i];
        if (d < minLabel) continue;
        textBlock([{ t: fmt(d), cap: 0.28, lead: 1.4, font: MONO }], { x: at + side * 0.5, n: (ticks[i] + ticks[i + 1]) / 2, y: OUT, rot: Math.PI / 2, fade: true });
      }
    } else {
      seg('anno|out', a0 - 0.5, at, a1 + 0.5, at, OUT);
      for (const t of ticks) {
        seg('anno|out', t - T, at - T, t + T, at + T, OUT);
        if (from !== undefined) seg('thin|out', t, from, t, at - side * 0.3, OUT);
      }
      for (let i = 0; i < ticks.length - 1; i++) {
        const d = ticks[i + 1] - ticks[i];
        if (d < minLabel) continue;
        textBlock([{ t: fmt(d), cap: 0.28, lead: 1.4, font: MONO }], { x: (ticks[i] + ticks[i + 1]) / 2, n: at - side * 0.5, y: OUT, fade: true });
      }
    }
  }

  const roomTicks = [0, COURT.n0, COURT.n1, ...ROOMS.flatMap((r) => [r.n0, r.n1]), BACK_N];
  const uniqTicks = [];
  for (const t of roomTicks.sort((a, b) => a - b)) {
    if (!uniqTicks.length || t - uniqTicks[uniqTicks.length - 1] > 0.05) uniqTicks.push(t);
  }
  dimString('n', -6.6, uniqTicks, { from: -5.35, side: -1 });
  dimString('n', -8.2, [0, BACK_N], { from: -7.3, side: -1 });
  dimString('x', -2.2, [-9.4, -4.65, 4.65, 9.4], { from: -1.4, side: -1 });
  dimString('x', BACK_N + 1.6, [-9.4, 9.4], { from: BACK_N + 0.8, side: 1 });
  dimString('x', 43.6, [TERRACE.x0, TERRACE.x1], { from: 42.8, side: 1 });
  dimString('x', -5.4, [FORE.x0, FORE.x1], { from: -7.6, side: 1 });

  // ---- 门的开启弧 ----
  const arc = (key, cx, cn, r, a0, a1, y) => {
    const N = 16;
    for (let i = 0; i < N; i++) {
      const t0 = ((a0 + ((a1 - a0) * i) / N) * Math.PI) / 180;
      const t1 = ((a0 + ((a1 - a0) * (i + 1)) / N) * Math.PI) / 180;
      seg(key, cx + Math.cos(t0) * r, cn + Math.sin(t0) * r, cx + Math.cos(t1) * r, cn + Math.sin(t1) * r, y);
    }
  };
  arc('dash|out', 0, 0.28, 1.34, 0, 180, OUT);
  ROOMS.forEach((r, i) => {
    if (i === 0) return;
    arc('thin|' + r.key, -DOOR_W, r.n0, DOOR_W * 2, 0, 90, FLOOR);
    seg('thin|' + r.key, -DOOR_W, r.n0, -DOOR_W, r.n0 + DOOR_W * 2, FLOOR);
  });

  // ---- 地面分格：1.2 m ----
  const grid = (key, x0, n0, x1, n1, ox, on, y) => {
    for (let x = ox; x < x1 - 0.01; x += 1.2) if (x > x0 + 0.01) seg(key, x, n0, x, n1, y);
    for (let n = on; n < n1 - 0.01; n += 1.2) if (n > n0 + 0.01) seg(key, x0, n, x1, n, y);
  };
  grid('hatch|court', COURT.x0, COURT.n0, COURT.x1, COURT.n1, COURT.x0, COURT.n0, FLOOR);
  for (const r of ROOMS) grid('hatch|' + r.key, r.x0, r.n0, r.x1, r.n1, r.x0, r.n0, FLOOR);
  grid('hatch|out', TERRACE.x0, TERRACE.n0, TERRACE.x1, TERRACE.n1, TERRACE.x0, TERRACE.n0, FLOOR);

  // 前庭的踏步
  for (let n = -2.2; n > -9.4; n -= 1.7) {
    seg('hatch|out', -1.5, n, 1.5, n, OUT);
    seg('hatch|out', -1.5, n - 1.15, 1.5, n - 1.15, OUT);
    seg('hatch|out', -1.5, n, -1.5, n - 1.15, OUT);
    seg('hatch|out', 1.5, n, 1.5, n - 1.15, OUT);
  }

  // 喷泉：两个同心圆
  for (const rr of [1.24, 1.02]) {
    const N = 40;
    for (let i = 0; i < N; i++) {
      const a0 = (i / N) * Math.PI * 2, a1 = ((i + 1) / N) * Math.PI * 2;
      seg('thin|court', Math.cos(a0) * rr, 5.55 + Math.sin(a0) * rr, Math.cos(a1) * rr, 5.55 + Math.sin(a1) * rr, FLOOR);
    }
  }
  for (let i = 1; i <= 3; i++) {
    const r0 = i * 0.22;
    seg('hatch|court', -r0, 5.55 - 0.04 * i, r0, 5.55 - 0.04 * i, FLOOR);
  }

  // 树冠：平面上一律虚线
  const TREES = [
    ['court', -2.85, 4.6, 1.2], ['court', 3.35, 9.6, 1.0], ['court', -3.05, 8.75, 0.85],
    ['out', -10.8, -4.2, 1.75], ['out', 10.4, -6.1, 1.5], ['out', 2.0, 44.5, 1.4],
  ];
  for (const [rm, x, n, rr] of TREES) arc('dash|' + rm, x, n, rr, 0, 360, rm === 'out' ? OUT : FLOOR);

  // ---- 图框 ----
  const inset = 1.4;
  const side = portrait ? -6 : inset;
  const bx0 = frame.cx - frame.w / 2 + side, bx1 = frame.cx + frame.w / 2 - side;
  const bn0 = frame.cn - frame.h / 2 + inset, bn1 = frame.cn + frame.h / 2 - inset;
  for (const k of [0, 0.24]) {
    seg('anno|out', bx0 + k, bn0 + k, bx1 - k, bn0 + k, OUT);
    seg('anno|out', bx1 - k, bn0 + k, bx1 - k, bn1 - k, OUT);
    seg('anno|out', bx1 - k, bn1 - k, bx0 + k, bn1 - k, OUT);
    seg('anno|out', bx0 + k, bn1 - k, bx0 + k, bn0 + k, OUT);
  }

  // ---- 标题栏交给页面右下角的 DOM（#titleblock），字才是清晰的。 ----

  // ---- 图注 ----
  if (!portrait) {
    textBlock(
      [
        { t: '图　注', cap: 0.34, weight: 600, track: 0.16 },
        { t: '一 · 本图为 1620 年旧商馆首层复测平面，剖切高度 +1.20 m。', cap: 0.26, alpha: 0.8 },
        { t: '二 · 1620 年建档全长 38.40 m，1974 年复测全长 40.00 m，差值未明。', cap: 0.26, alpha: 0.8 },
        { t: '三 · 四座展厅由南向北依次收暗，尽头北窗外为深海垂直石崖。', cap: 0.26, alpha: 0.8 },
        { t: '四 · 潮位低于 -0.42 m 时，请勿靠近北墙灰缝，勿留滞馆内。', cap: 0.26, alpha: 0.8 },
      ],
      { room: 'out', x: bx0 + 8.2, n: bn0 + 6.4, align: 'left', fade: true }
    );
  }

  return { group, lines, dispose: () => disposables.forEach((d) => d.dispose()) };
}
