// 死潮档案馆：整个模型。同一栋楼既用来画平面图，也用来走进去。
// 平面坐标 (x, n) 转成 three.js 坐标靠 z = -n。

import * as THREE from 'three';
import { RectSolid, pushBox, pushRotBox, emptyBucket } from './solid.js';
import {
  ROOMS, COURT, TERRACE, BASE_Y, GROUND_Y, WALL, DOOR_W, DOOR_H,
  WINDOWS, BACK_N, FORE, spaceAt, SIDE_ROOMS, W0, W1, WI0, WI1, RANGE_H,
} from './plan.js';
import { inkAware } from './materials.js';
import * as ART from './art.js';

const X0 = -4.2, X1 = 4.2; // 室内净宽
const O0 = -4.65, O1 = 4.65; // 外墙外皮
const LAST = ROOMS[ROOMS.length - 1];
const sideWalls = [];

const capMat = (tex, extra = {}) => inkAware(new THREE.MeshStandardMaterial({ map: tex, roughness: 0.92, ...extra }), {});
const glow = (tex, i = 1.0) => inkAware(new THREE.MeshStandardMaterial({
  map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: i, roughness: 0.7,
}), { tone: 0.15 });

// 收集零散构件（家具、窗、拱石），按房间+材质合并成一次绘制。
class Kit {
  constructor() {
    this.b = {};
    this.e = {};
  }
  bucket(room, mat) {
    return (this.b[room + '|' + mat] ??= emptyBucket());
  }
  edges(room) {
    return (this.e[room] ??= []);
  }
  box(room, mat, x0, n0, x1, n1, y0, y1, edges = true) {
    pushBox(this.bucket(room, mat), edges ? this.edges(room) : null,
      Math.min(x0, x1), Math.min(y0, y1), -Math.max(n0, n1), Math.max(x0, x1), Math.max(y0, y1), -Math.min(n0, n1));
  }
  rot(room, mat, matrix, w, h, d, edges = true) {
    pushRotBox(this.bucket(room, mat), edges ? this.edges(room) : null, matrix, w, h, d);
  }
  // 带顶点色的盒子（书脊）
  tint(room, mat, x0, n0, x1, n1, y0, y1, hex) {
    const B = this.bucket(room, mat);
    const start = B.p.length / 3;
    pushBox(B, null, Math.min(x0, x1), Math.min(y0, y1), -Math.max(n0, n1), Math.max(x0, x1), Math.max(y0, y1), -Math.min(n0, n1));
    B.color ??= [];
    const count = B.p.length / 3 - start;
    for (let i = 0; i < count; i++) B.color.push(hex[0], hex[1], hex[2]);
  }
  // 任意几何体（已经摆在世界里）
  geo(room, mat, g, edgeAngle = 30) {
    const B = this.bucket(room, mat);
    const src = g.index ? g.toNonIndexed() : g;
    const p = src.attributes.position, nrm = src.attributes.normal, uv = src.attributes.uv;
    const base = B.p.length / 3;
    for (let i = 0; i < p.count; i++) {
      B.p.push(p.getX(i), p.getY(i), p.getZ(i));
      B.n.push(nrm.getX(i), nrm.getY(i), nrm.getZ(i));
      B.uv.push(uv ? uv.getX(i) : 0, uv ? uv.getY(i) : 0);
      B.idx.push(base + i);
    }
    if (edgeAngle !== null) {
      const eg = new THREE.EdgesGeometry(g, edgeAngle);
      const E = this.edges(room), ep = eg.attributes.position;
      for (let i = 0; i < ep.count; i++) E.push(ep.getX(i), ep.getY(i), ep.getZ(i));
      eg.dispose();
    }
    if (src !== g) src.dispose();
    g.dispose();
  }
}

const place = (g, x, y, n, ry = 0, sx = 1, sy = 1, sz = 1) => {
  g.applyMatrix4(new THREE.Matrix4().compose(
    new THREE.Vector3(x, y, -n),
    new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ry),
    new THREE.Vector3(sx, sy, sz)
  ));
  return g;
};

// 拱石：绕一条水平轴排一圈梯形盒子，把矩形洞口的上角补成半圆。
// 每个盒子都是闭合实体，所以水平剖切时它自己就带着剖面。
function archFan(K, room, mat, { cx, cz, y0, r, thick, depth, n = 15 }) {
  const rMid = r + thick / 2;
  const step = Math.PI / n;
  const tan = 2 * rMid * Math.sin(step / 2) * 1.08;
  for (let i = 0; i < n; i++) {
    const a = step * (i + 0.5);
    const px = cx + Math.cos(a) * rMid;
    const py = y0 + Math.sin(a) * rMid;
    const m = new THREE.Matrix4().makeBasis(
      new THREE.Vector3(Math.cos(a), Math.sin(a), 0),
      new THREE.Vector3(-Math.sin(a), Math.cos(a), 0),
      new THREE.Vector3(0, 0, 1)
    );
    m.setPosition(px, py, cz);
    K.rot(room, mat, m, thick, tan, depth);
  }
}

// 八边形石环（喷泉池壁）
function ringSegments(K, room, mat, cx, n, rIn, rOut, y0, y1, sides = 8) {
  const rMid = (rIn + rOut) / 2;
  const step = (Math.PI * 2) / sides;
  const len = 2 * rMid * Math.sin(step / 2) * 1.06;
  for (let i = 0; i < sides; i++) {
    const a = step * (i + 0.5);
    const m = new THREE.Matrix4().makeBasis(
      new THREE.Vector3(Math.cos(a), 0, Math.sin(a)),
      new THREE.Vector3(0, 1, 0),
      new THREE.Vector3(-Math.sin(a), 0, Math.cos(a))
    );
    m.setPosition(cx + Math.cos(a) * rMid, (y0 + y1) / 2, -n + Math.sin(a) * rMid);
    K.rot(room, mat, m, rOut - rIn, y1 - y0, len);
  }
}

const mulberry = (seed) => {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) / 2147483647);
};

// 柑橘／橄榄：枝干 + 几团叶
function tree(K, room, leafMat, x, n, base, trunkH, rad, turn, seed = 1) {
  const rnd = mulberry(seed);
  const t = new THREE.CylinderGeometry(0.07 * rad, 0.14 * rad, trunkH, 7);
  t.translate(0, trunkH / 2, 0);
  K.geo(room, 'trunk', place(t, x, base, n), 42);
  for (let i = 0; i < 3; i++) {
    const a = turn + (i / 3) * Math.PI * 2 + rnd() * 0.6;
    const L = 0.6 * rad + rnd() * 0.4;
    const b = new THREE.CylinderGeometry(0.024 * rad, 0.05 * rad, L, 5);
    b.translate(0, L / 2, 0);
    b.rotateZ(0.6 + rnd() * 0.3);
    b.rotateY(a);
    K.geo(room, 'trunk', place(b, x, base + trunkH * 0.68, n), null);
  }
  for (let i = 0; i < 9; i++) {
    const a = turn + (i / 9) * Math.PI * 2 + rnd() * 0.5;
    const d = rad * (0.1 + rnd() * 0.5);
    const rr = rad * (0.34 + rnd() * 0.16);
    const g = new THREE.IcosahedronGeometry(rr, 2);
    const p = g.attributes.position;
    for (let k = 0; k < p.count; k++) {
      const j = 0.92 + rnd() * 0.16;
      p.setXYZ(k, p.getX(k) * j, p.getY(k) * j * 0.88, p.getZ(k) * j);
    }
    g.computeVertexNormals();
    K.geo(room, leafMat, place(g, x + Math.cos(a) * d, base + trunkH + rad * (0.4 + rnd() * 0.26), n + Math.sin(a) * d), 42);
  }
}

// 书架框：背板、顶、底、竖向立板、横隔板
function shelfCase(K, key, xf, depth, n0, n1, y0, y1, rows, cols, matA = 'oakDark', matB = 'oak') {
  const inward = xf > 0 ? -1 : 1;
  const xb = xf + inward * depth;
  const xmin = Math.min(xf, xb), xmax = Math.max(xf, xb);
  // 背板
  K.box(key, matA, xf, n0, xf + inward * 0.035, n1, y0, y1, false);
  // 顶、底
  K.box(key, matB, xmin, n0, xmax, n1, y0, y0 + 0.05, false);
  K.box(key, matB, xmin, n0, xmax, n1, y1 - 0.05, y1, false);
  // 侧板
  for (const nn of [n0, n1 - 0.035]) K.box(key, matA, xmin, nn, xmax, nn + 0.035, y0, y1, false);
  // 立板
  for (let i = 1; i < cols; i++) {
    const nn = n0 + ((n1 - n0) * i) / cols;
    K.box(key, matA, xmin, nn, xmax, nn + 0.035, y0, y1, false);
  }
  // 横隔板
  for (let j = 1; j < rows; j++) {
    const yy = y0 + ((y1 - y0) * j) / rows;
    K.box(key, matB, xmin, n0, xmax, n1, yy, yy + 0.032, false);
  }
  return { xmin, xmax, inward, rows: rows };
}

// 摆一列书的脊背
function bookRow(K, key, xf, depth, n0, n1, y, seed) {
  const rnd = mulberry(seed);
  const palette = [
    [0.50, 0.4, 0.29], [0.37, 0.2, 0.14], [0.2, 0.24, 0.31], [0.33, 0.33, 0.24],
    [0.61, 0.55, 0.43], [0.24, 0.3, 0.29], [0.54, 0.31, 0.17], [0.27, 0.23, 0.2],
    [0.44, 0.40, 0.32], [0.19, 0.2, 0.2],
  ];
  const side = xf > 0 ? -1 : 1;
  let n = n0;
  while (n < n1 - 0.04) {
    if (rnd() < 0.05) { n += 0.06 + rnd() * 0.18; continue; }
    const w = 0.025 + rnd() * 0.045;
    const h = 0.18 + rnd() * 0.1;
    const dp = depth * (0.62 + rnd() * 0.3);
    const c = palette[(rnd() * palette.length) | 0];
    const k = 0.82 + rnd() * 0.34;
    const bx0 = side > 0 ? xf : xf - dp;
    const bx1 = side > 0 ? xf + dp : xf;
    K.tint(key, 'book', bx0, n, bx1, n + w, y, y + h, [c[0] * k, c[1] * k, c[2] * k]);
    n += w + 0.0025;
  }
}

export function buildArchive(M) {
  // ==================================================================
  // 1. 壳体
  // ==================================================================
  const S = new RectSolid();
  const A = (x0, n0, x1, n1, y0, y1) => S.add(x0, y0, -n0, x1, y1, -n1);
  const C = (x0, n0, x1, n1, y0, y1) => S.sub(x0, y0, -n0, x1, y1, -n1);

  // 楼板
  A(O0, 0, O1, BACK_N, BASE_Y, 0);
  A(O0, BACK_N, O1, TERRACE.n1, BASE_Y, 0);
  A(-1.55, -1.1, 1.55, 0.02, BASE_Y, -0.02);

  // 中庭
  A(W0, 0, W1, 0.55, 0, 4.35);
  C(-1.35, -0.05, 1.35, 0.6, 0, 3.55);
  C(-7.75, -0.05, -5.85, 0.6, 1.6, 2.9);
  C(5.85, -0.05, 7.75, 0.6, 1.6, 2.9);
  A(O0, 0.55, X0, COURT.n1, 0, COURT.h);
  A(X1, 0.55, O1, COURT.n1, 0, COURT.h);
  C(O0, 2.3, X0, 3.5, 1.55, 2.75);
  C(X1, 3.6, O1, 4.8, 1.55, 2.75);

  // ---- 两翼 ----
  A(W0, 0.55, WI0, BACK_N, 0, RANGE_H);
  A(WI1, 0.55, W1, BACK_N, 0, RANGE_H);
  for (const n of [11.4, 26.3]) {
    A(WI0, n, O0, n + 0.45, 0, RANGE_H);
    A(O1, n, WI1, n + 0.45, 0, RANGE_H);
  }
  // 侧翼外墙上的窗
  for (const [x0, x1] of [[W0 - 0.02, WI0 + 0.02], [WI1 - 0.02, W1 + 0.02]]) {
    for (const n of [3.4, 8.2, 14.8, 19.6, 24.2, 30.2, 35.0, 39.4]) C(x0, n, x1, n + 1.45, 1.45, 2.55);
  }
  // 中庭到门房 / 书店
  C(O0 - 0.08, 2.9, X0 + 0.08, 3.95, 0, 2.2);
  C(X1 - 0.08, 2.9, O1 + 0.08, 3.95, 0, 2.2);
  // 展厅到侧翼的门（门总是开着的）
  C(O0 - 0.08, 17.5, X0 + 0.08, 18.4, 0, 2.35);
  C(X1 - 0.08, 19.9, O1 + 0.08, 20.8, 0, 2.35);
  C(O0 - 0.08, 32.4, X0 + 0.08, 33.3, 0, 2.35);
  C(X1 - 0.08, 39.4, O1 + 0.08, 40.3, 0, 2.35);
  // 侧翼隔墙上的门
  C(WI0, 15.6, O0, 16.5, 0, 2.2);
  C(O1, 22.6, WI1, 23.5, 0, 2.2);
  C(WI0, 33.0, O0, 33.9, 0, 2.2);
  C(O1, 34.6, WI1, 35.5, 0, 2.2);

  // 中庭北侧拱廊：三跨，四个厚墩
  A(O0, 9.95, O1, 10.4, 0, 4.15);
  for (const cx of [-2.575, 0, 2.575]) C(cx - 0.95, 9.9, cx + 0.95, 10.45, 0, 3.4);

  // 主入口那面墙
  A(O0, COURT.n1, O1, ROOMS[0].n0, 0, ROOMS[0].h);
  C(-1.05, COURT.n1 - 0.05, 1.05, ROOMS[0].n0 + 0.05, 0, 3.05);

  // 后馆外墙（按房间分段）
  for (const r of ROOMS) {
    A(O0, r.n0, X0, r.n1, 0, r.h);
    A(X1, r.n0, O1, r.n1, 0, r.h);
    const w = WINDOWS[r.key];
    if (w) C(O0 - 0.02, w.n0, X0 + 0.02, w.n1, w.y0, w.y1);
  }

  // 房间之间的隔墙（第一道就是主入口墙，已经在上面做过了）
  ROOMS.forEach((r, i) => {
    if (i === 0) return;
    const prev = ROOMS[i - 1];
    A(X0, r.wall0, X1, r.n0, 0, Math.max(prev.h, r.h) + 0.72);
    C(-DOOR_W, r.wall0 - 0.05, DOOR_W, r.n0 + 0.05, 0, DOOR_H);
  });

  // 后墙与后园
  A(O0, LAST.n1, O1, BACK_N, 0, LAST.h + 0.72);
  C(-1.1, LAST.n1 - 0.05, 1.1, BACK_N + 0.05, 0, 2.4);
  A(O0, BACK_N, X0, TERRACE.n1, 0, TERRACE.h);
  A(X1, BACK_N, O1, TERRACE.n1, 0, TERRACE.h);
  A(O0, TERRACE.n1, O1, TERRACE.n1 + 0.35, 0, 1.05);

  const shell = S.build(
    (cx, cy, cz, nx, ny, nz) => {
      const n = -cz;
      if (ny > 0.5 && Math.abs(cy) < 1e-3) {
        return spaceAt(cx, n, 0.4) === 'out' ? 'stoneFloor' : 'floor';
      }
      if (ny < -0.5) return 'ceiling';
      const air = spaceAt(cx + nx * 0.09, n - nz * 0.09, cy + ny * 0.09);
      if (air === 'court' || air === 'out') return 'whitewash';
      if (air === 'img') return 'plasterDeep';
      if (air === 'man') return 'plasterWarm';
      return 'plaster';
    },
    (mx, my, mz, ax, ay, az) => spaceAt(ax, -az, ay)
  );

  // ==================================================================
  // 2. 屋盖
  // ==================================================================
  const Rf = new RectSolid();
  const RA = (x0, n0, x1, n1, y0, y1) => Rf.add(x0, y0, -n0, x1, y1, -n1);
  for (const r of ROOMS) {
    RA(O0, r.n0 - 0.12, O1, r.n1 + 0.12, r.h, r.h + 0.3);
    RA(O0, r.wall0, X0, r.n1, r.h, r.h + 0.5);
    RA(X1, r.wall0, O1, r.n1, r.h, r.h + 0.5);
  }
  RA(W0, 0, W1, 0.55, 4.35, 4.62);
  RA(O0, 9.95, O1, COURT.n1 + 0.02, 4.15, 4.42);
  RA(O0, TERRACE.n1, O1, TERRACE.n1 + 0.35, 1.05, 1.2);
  // 两翼的平屋面与女儿墙
  RA(WI0, 0.55, O0, BACK_N, RANGE_H, RANGE_H + 0.22);
  RA(O1, 0.55, WI1, BACK_N, RANGE_H, RANGE_H + 0.22);
  RA(W0, 0.55, WI0, BACK_N, RANGE_H, RANGE_H + 0.42);
  RA(WI1, 0.55, W1, BACK_N, RANGE_H, RANGE_H + 0.42);
  const roof = Rf.build(
    (cx, cy, cz, nx, ny) => (ny < -0.5 ? 'ceiling' : ny > 0.5 ? 'roofTiles' : 'whitewash'),
    (mx, my, mz, ax, ay, az) => spaceAt(ax, -az, ay)
  );

  // ==================================================================
  // 3. 零散构件
  // ==================================================================
  const K = new Kit();
  const rnd = mulberry(97);

  // ---- 大门 ----
  archFan(K, 'out', 'stone', { cx: 0, cz: -0.275, y0: 2.2, r: 1.35, thick: 0.58, depth: 0.56, n: 17 });
  // 门口的石基座、檐口、两扇窗
  K.box('out', 'stone', W0, -0.04, W1, 0.03, 0, 0.62, false);
  K.box('out', 'stoneCut', W0 - 0.06, -0.06, W1 + 0.06, 0.02, 4.28, 4.44, false);
  for (const wx of [-6.8, 6.8]) {
    K.box('out', 'glass', wx - 0.95, 0.01, wx + 0.95, 0.045, 1.6, 2.9, false);
    for (const [x0, n0, x1, n1, y0, y1] of [
      [wx - 1.02, 0, wx - 0.94, 0.07, 1.5, 3.0],
      [wx + 0.94, 0, wx + 1.02, 0.07, 1.5, 3.0],
      [wx - 1.02, 0, wx + 1.02, 0.07, 2.9, 3.0],
      [wx - 1.06, 0, wx + 1.06, 0.09, 1.42, 1.5],
    ]) K.box('out', 'stoneCut', x0, n0, x1, n1, y0, y1, false);
    K.box('out', 'iron', wx - 0.02, 0.02, wx + 0.02, 0.05, 1.6, 2.9, false);
  }
  K.box('out', 'stone', -1.9, -1.1, 1.9, -0.75, BASE_Y, 0.06);
  K.box('out', 'stone', -1.72, -0.75, 1.72, -0.3, BASE_Y, 0.12);
  // 砖铺的引道
  K.box('out', 'stoneCut', -1.5, -0.3, 1.5, -14.0, GROUND_Y, GROUND_Y + 0.02, false);
  {
    const g = new THREE.PlaneGeometry(1.5, 0.42);
    K.geo('out', 'plaque', place(g, 0, 3.86, 0.02), null);
  }

  // ---- 中庭拱廊 ----
  for (const cx of [-2.575, 0, 2.575]) {
    archFan(K, 'court', 'stoneCut', { cx, cz: -10.175, y0: 2.45, r: 0.95, thick: 0.5, depth: 0.47, n: 13 });
  }
  for (const x of [-2.575, 2.575]) {
    // 拱廊里的壁灯
    K.box('court', 'iron', x - 0.05, 10.34, x + 0.05, 10.4, 2.66, 2.72, false);
    K.box('court', 'iron', x - 0.09, 10.28, x + 0.09, 10.4, 2.5, 2.66);
    K.box('court', 'lamp', x - 0.07, 10.3, x + 0.07, 10.38, 2.54, 2.64, false);
  }

  // ---- 中庭地面 ----
  K.box('court', 'stoneCut', X0 + 0.2, 0.75, X0 + 0.68, 9.9, 0.002, 0.014, false);
  K.box('court', 'stoneCut', X1 - 0.68, 0.75, X1 - 0.2, 9.9, 0.002, 0.014, false);
  K.box('court', 'stoneCut', X0 + 0.2, 0.75, X1 - 0.2, 1.25, 0.002, 0.014, false);
  K.box('court', 'stoneCut', X0 + 0.2, 9.4, X1 - 0.2, 9.9, 0.002, 0.014, false);

  // ---- 喷泉 ----
  const FN = 5.55;
  ringSegments(K, 'court', 'stoneCut', 0, FN, 1.02, 1.24, 0, 0.46, 8);
  ringSegments(K, 'court', 'stoneCut', 0, FN, 0.96, 1.02, 0.32, 0.46, 8);
  K.geo('court', 'stoneCut', place(new THREE.CylinderGeometry(1.02, 1.02, 0.34, 24), 0, 0.17, FN), null);
  K.geo('court', 'water', place(new THREE.CylinderGeometry(0.97, 0.97, 0.02, 26), 0, 0.35, FN), null);
  K.geo('court', 'stoneCut', place(new THREE.CylinderGeometry(0.1, 0.14, 0.72, 12), 0, 0.36, FN), 42);
  K.geo('court', 'stoneCut', place(new THREE.LatheGeometry(
    [[0.02, 0], [0.26, 0.02], [0.37, 0.1], [0.34, 0.16], [0.24, 0.18], [0.06, 0.17], [0.02, 0.16]].map((p) => new THREE.Vector2(p[0], p[1])), 26
  ), 0, 1.08, FN), 40);
  K.geo('court', 'water', place(new THREE.CylinderGeometry(0.3, 0.3, 0.012, 26), 0, 1.26, FN), null);
  K.geo('court', 'bronze', place(new THREE.CylinderGeometry(0.017, 0.017, 0.2, 8), 0, 1.35, FN), null);

  // ---- 树 ----
  tree(K, 'court', 'green', -2.85, 4.6, 0, 1.9, 1.2, 0.4, 3);
  tree(K, 'court', 'greenDeep', 3.35, 9.6, 0, 1.7, 1.0, 1.9, 7);
  tree(K, 'court', 'green', -3.05, 8.75, 0, 1.45, 0.85, 3.1, 11);

  // ---- 西墙石凳 ----
  K.box('court', 'stoneCut', -3.98, 1.9, -3.4, 4.6, 0.42, 0.5);
  K.box('court', 'stoneCut', -3.9, 2.05, -3.55, 4.45, 0, 0.42, false);
  {
    const c1 = new THREE.CylinderGeometry(0.09, 0.09, 0.72, 10); c1.rotateX(Math.PI / 2);
    K.geo('court', 'paperAged', place(c1, -3.7, 0.59, 2.55), 40);
    const c2 = new THREE.CylinderGeometry(0.075, 0.075, 0.62, 10); c2.rotateX(Math.PI / 2);
    K.geo('court', 'paperAged', place(c2, -3.7, 0.57, 3.4), 40);
  }

  // ---- 廊下、入口边上的馆藏索引牌 ----
  {
    const t = ART.indexPlaqueTexture(ROOMS.map((r) => ({ name: r.name, latin: r.latin, count: r.count })));
    const g = new THREE.PlaneGeometry(1.9, 1.2);
    K.geo('court', 'plaque', place(g, 2.55, 1.72, COURT.n1 - 0.012), null);
    K.box('court', 'stoneCut', 1.55, COURT.n1 - 0.06, 3.55, COURT.n1 - 0.005, 1.06, 1.14);
    K.box('court', 'stoneCut', 1.55, COURT.n1 - 0.06, 3.55, COURT.n1 - 0.005, 2.32, 2.4);
    K.box('court', 'stoneCut', 1.55, COURT.n1 - 0.06, 1.63, COURT.n1 - 0.005, 1.06, 2.4);
    K.box('court', 'stoneCut', 3.47, COURT.n1 - 0.06, 3.55, COURT.n1 - 0.005, 1.06, 2.4);
  }
  for (const n0 of [4.05, 7.62]) {
    K.box('court', 'iron', X1 - 0.04, n0, X1 - 0.01, n0 + 0.06, 2.74, 2.92, false);
    K.box('court', 'lamp', X1 - 0.13, n0, X1 - 0.02, n0 + 0.08, 2.6, 2.74, false);
  }

  // ---- 陶盆 ----
  for (const [px, pn] of [[-3.75, 1.05], [3.75, 1.05], [3.75, 7.5]]) {
    K.geo('court', 'terracotta', place(new THREE.CylinderGeometry(0.28, 0.21, 0.42, 14), px, 0.21, pn), 42);
    tree(K, 'court', 'greenDeep', px, pn, 0.4, 0.45, 0.34, pn, 17 + px * 3);
    K.geo('court', 'trunk', place(new THREE.CylinderGeometry(0.09, 0.09, 0.06, 12), px, 0.42, pn), null);
  }

  // ---- 主入口的门 ----
  K.box('court', 'bronze', -1.05, COURT.n1 - 0.03, -0.92, COURT.n1 + 0.06, 0, 3.05);
  K.box('court', 'bronze', 0.92, COURT.n1 - 0.03, 1.05, COURT.n1 + 0.06, 0, 3.05);
  K.box('court', 'bronze', -1.05, COURT.n1 - 0.03, 1.05, COURT.n1 + 0.06, 2.94, 3.05);
  K.box('court', 'glass', -0.9, COURT.n1 + 0.0, -0.05, COURT.n1 + 0.02, 0.02, 2.92, false);
  K.box('court', 'glass', 0.05, COURT.n1 + 0.0, 0.9, COURT.n1 + 0.02, 0.02, 2.92, false);
  K.box('court', 'generic', -1.1, COURT.n1 - 0.12, 1.1, COURT.n1 + 0.04, 0, 0.02, false);

  // 门牌
  ROOMS.forEach((r, i) => {
    const t = ART.roomPlaqueTexture(r.name, r.latin, '0' + (i + 1));
    const g = new THREE.PlaneGeometry(1.2, 0.35);
    K.geo(i === 0 ? 'court' : ROOMS[i - 1].key, 'plaque', place(g, 0, DOOR_H + 0.34, r.wall0 - 0.012), null);
  });

  // ==================================================================
  // 4. 舆图厅
  // ==================================================================
  {
    const key = 'maps';
    const r = ROOMS[0];
    for (let n = r.n0 + 0.65; n < r.n1 - 0.2; n += 1.35) K.box(key, 'oakDark', X0, n, X1, n + 0.2, r.h - 0.24, r.h - 0.02);
    // 窗（高侧窗）
    const w = WINDOWS[key];
    K.box(key, 'glass', O0 + 0.16, w.n0, O0 + 0.2, w.n1, w.y0, w.y1, false);
    for (const mn of [w.n0, ...w.mull, w.n1]) K.box(key, 'stoneCut', O0 + 0.1, mn - 0.045, O0 + 0.34, mn + 0.045, w.y0, w.y1);
    K.box(key, 'stoneCut', O0 + 0.04, w.n0 - 0.08, X0 + 0.07, w.n1 + 0.08, w.y0 - 0.07, w.y0);
    K.box(key, 'stoneCut', O0 + 0.1, w.n0 - 0.05, O0 + 0.36, w.n1 + 0.05, w.y1, w.y1 + 0.12);
    // 西墙下一个长条案，摆着卷图和一只地球仪
    K.box(key, 'oakLong', -4.06, w.n0 - 0.35, -3.56, w.n1 + 0.35, 0.76, 0.82);
    K.box(key, 'oak', -4.02, w.n0 - 0.28, -3.6, w.n1 + 0.28, 0.7, 0.76, false);
    K.box(key, 'oak', -4.02, w.n0 - 0.28, -3.6, w.n0 - 0.22, 0, 0.7, false);
    K.box(key, 'oak', -4.02, w.n1 + 0.22, -3.6, w.n1 + 0.28, 0, 0.7, false);
    {
      const r1 = new THREE.CylinderGeometry(0.06, 0.06, 0.9, 10); r1.rotateX(Math.PI / 2);
      K.geo(key, 'paperAged', place(r1, -3.82, 0.88, w.n0 + 1.05), 40);
      const r2 = new THREE.CylinderGeometry(0.05, 0.05, 0.76, 10); r2.rotateX(Math.PI / 2);
      K.geo(key, 'paperAged', place(r2, -3.82, 0.86, w.n0 + 1.7), 40);
    }
    // 地图桌
    const TN = 15.35;
    K.box(key, 'oakLong', -0.78, TN - 1.62, 0.78, TN + 1.62, 0.8, 0.87);
    K.box(key, 'oak', -0.72, TN - 1.54, 0.72, TN + 1.54, 0.74, 0.8, false);
    for (const [x, n] of [[-0.64, TN - 1.45], [0.64, TN - 1.45], [-0.64, TN + 1.45], [0.64, TN + 1.45]]) {
      K.box(key, 'oak', x - 0.055, n - 0.055, x + 0.055, n + 0.055, 0, 0.74);
    }
    K.box(key, 'oak', -0.72, TN - 0.06, 0.72, TN + 0.06, 0.6, 0.74, false);
    {
      const g = new THREE.PlaneGeometry(1.45, 2.85); g.rotateX(-Math.PI / 2);
      K.geo(key, 'chartTable', place(g, 0, 0.874, TN), null);
      for (const [x, n] of [[-0.47, TN - 1.46], [0.47, TN - 1.46], [-0.47, TN + 1.46], [0.47, TN + 1.46]]) {
        K.geo(key, 'brass', place(new THREE.CylinderGeometry(0.045, 0.045, 0.05, 12), x, 0.9, n), 40);
      }
      const roll = new THREE.CylinderGeometry(0.05, 0.05, 0.8, 9); roll.rotateX(Math.PI / 2);
      K.geo(key, 'paperAged', place(roll, 0.56, 0.92, TN + 1.05), 40);
      const lens = new THREE.TorusGeometry(0.075, 0.012, 6, 16); lens.rotateX(-Math.PI / 2);
      K.geo(key, 'brass', place(lens, -0.46, 0.9, TN - 0.78), 40);
      const grip = new THREE.CylinderGeometry(0.011, 0.011, 0.16, 6); grip.rotateX(Math.PI / 2);
      K.geo(key, 'oak', place(grip, -0.46, 0.9, TN - 0.9), null);
    }
    // 两把椅子
    for (const [cx, cn, bk] of [[-1.2, TN - 0.6, -1], [1.22, TN + 1.1, 1]]) {
      K.box(key, 'oak', cx - 0.23, cn - 0.23, cx + 0.23, cn + 0.23, 0.42, 0.47);
      for (const [dx, dn] of [[-0.18, -0.18], [0.18, -0.18], [-0.18, 0.18], [0.18, 0.18]]) {
        K.box(key, 'oak', cx + dx - 0.02, cn + dn - 0.02, cx + dx + 0.02, cn + dn + 0.02, 0, 0.42);
      }
      K.box(key, 'leather', cx - 0.21, cn - 0.21, cx + 0.21, cn + 0.21, 0.47, 0.5);
      K.box(key, 'oak', cx - 0.23, cn + bk * 0.2, cx + 0.23, cn + bk * 0.23, 0.47, 0.94);
      K.box(key, 'leather', cx - 0.2, cn + bk * 0.185, cx + 0.2, cn + bk * 0.225, 0.55, 0.88);
    }
    // 东墙图柜
    for (let i = 0; i < 3; i++) {
      const n0 = 12.35 + i * 1.62;
      K.box(key, 'oak', 3.2, n0, 4.12, n0 + 1.5, 0.05, 0.93);
      K.box(key, 'oakLong', 3.15, n0 + 0.02, 4.13, n0 + 1.48, 0.9, 0.95, false);
      for (let d = 0; d < 4; d++) {
        K.box(key, 'oakLong', 3.14, n0 + 0.06, 4.14, n0 + 1.44, 0.13 + d * 0.19, 0.3 + d * 0.19, false);
        K.box(key, 'brass', 3.1, n0 + 0.62, 3.15, n0 + 0.9, 0.22 + d * 0.19, 0.25 + d * 0.19, false);
      }
    }
    // 东墙上方格架 + 图卷
    K.box(key, 'oak', 3.5, 12.2, 4.12, 12.24, 1.98, 4.42, false);
    K.box(key, 'oak', 3.5, 17.56, 4.12, 17.6, 1.98, 4.42, false);
    K.box(key, 'oak', 3.5, 12.2, 4.16, 17.6, 1.98, 2.02, false);
    K.box(key, 'oak', 3.5, 12.2, 4.16, 17.6, 4.38, 4.42, false);
    for (let i = 0; i < 7; i++) {
      const n0 = 12.28 + i * 0.755;
      K.box(key, 'oak', 3.5, n0, 4.16, n0 + 0.04, 1.98, 4.42, false);
    }
    for (let lv = 0; lv < 4; lv++) K.box(key, 'oak', 3.5, 12.2, 4.16, 17.6, 2.4 + lv * 0.5, 2.43 + lv * 0.5, false);
    for (let i = 0; i < 7; i++) {
      for (let lv = 0; lv < 4; lv++) {
        if (rnd() < 0.4) continue;
        const nn = 12.33 + i * 0.755 + 0.12 + rnd() * 0.2;
        const h = 0.34 + rnd() * 0.1;
        const c = new THREE.CylinderGeometry(0.05, 0.05, h, 8); c.rotateX(Math.PI / 2);
        K.geo(key, 'paperAged', place(c, 3.82, 2.43 + lv * 0.5 + 0.06, nn), 42);
      }
    }
    // 北墙挂图。门洞在墙的正中，图挂在门洞西侧的实墙垛上：
    // 原来图正对门洞，1.40 m 高的下沿横在 2.68 m 高的门洞前，进出手稿厅得从图下面钻过去。
    {
      const MX = -2.53; // 西侧墙垛中线：门洞边 -0.86，墙垛外沿 -4.2
      const g = new THREE.PlaneGeometry(2.5, 1.72);
      K.geo(key, 'chartWall', place(g, MX, 2.28, r.n1 - 0.02), null);
      K.box(key, 'oak', MX - 1.29, r.n1 - 0.07, MX + 1.29, r.n1 - 0.005, 3.14, 3.2, false);
      K.box(key, 'oak', MX - 1.29, r.n1 - 0.07, MX + 1.29, r.n1 - 0.005, 1.4, 1.46, false);
      K.box(key, 'oak', MX - 1.29, r.n1 - 0.07, MX - 1.23, r.n1 - 0.005, 1.4, 3.2, false);
      K.box(key, 'oak', MX + 1.23, r.n1 - 0.07, MX + 1.29, r.n1 - 0.005, 1.4, 3.2, false);
      K.box(key, 'brass', MX - 0.72, r.n1 - 0.24, MX + 0.72, r.n1 - 0.17, 3.44, 3.48, false);
      K.box(key, 'lamp', MX - 0.64, r.n1 - 0.22, MX + 0.64, r.n1 - 0.19, 3.37, 3.44, false);
    }
    // 地球仪
    K.geo(key, 'oak', place(new THREE.CylinderGeometry(0.24, 0.3, 0.07, 16), -3.0, 0.035, 12.7), 40);
    K.geo(key, 'brass', place(new THREE.CylinderGeometry(0.022, 0.022, 0.6, 8), -3.0, 0.37, 12.7), null);
    K.geo(key, 'paperAged', place(new THREE.IcosahedronGeometry(0.29, 2), -3.0, 0.99, 12.7, 0.4), 32);
    // 木梯
    for (const dz of [-0.24, 0.24]) K.box(key, 'oak', 2.78 + dz, 17.3, 2.84 + dz, 17.4, 0, 3.15, false);
    for (let i = 0; i < 7; i++) K.box(key, 'oak', 2.52, 17.3, 3.1, 17.42, 0.28 + i * 0.4, 0.33 + i * 0.4, false);
    // 吊灯
    K.box(key, 'iron', -0.012, TN - 0.012, 0.012, TN + 0.012, 3.5, 4.05, false);
    K.geo(key, 'brass', place(new THREE.CylinderGeometry(0.28, 0.34, 0.15, 20), 0, 3.46, TN), 42);
    K.box(key, 'lamp', -0.24, TN - 0.24, 0.24, TN + 0.24, 3.4, 3.46, false);
    // 靠墙的图卷
    const lean = new THREE.CylinderGeometry(0.1, 0.1, 1.1, 10);
    K.geo(key, 'paperAged', place(lean, -3.86, 0.55, 17.9, 0.12), 40);
  }

  // ==================================================================
  // 5. 手稿厅
  // ==================================================================
  {
    const key = 'man';
    const r = ROOMS[1];
    for (let n = r.n0 + 0.5; n < r.n1 - 0.2; n += 0.95) K.box(key, 'oakDark', X0, n, X1, n + 0.18, r.h - 0.22, r.h - 0.01);
    K.box(key, 'oakDark', X0, r.n0 + 0.02, X1, r.n0 + 0.08, r.h - 0.24, r.h - 0.01, false);
    const w = WINDOWS[key];
    K.box(key, 'glass', O0 + 0.16, w.n0, O0 + 0.2, w.n1, w.y0, w.y1, false);
    for (const mn of [w.n0, w.n1]) K.box(key, 'stoneCut', O0 + 0.1, mn - 0.045, O0 + 0.34, mn + 0.045, w.y0, w.y1);
    K.box(key, 'stoneCut', O0 + 0.1, w.n0 - 0.05, O0 + 0.36, w.n1 + 0.05, w.y1, w.y1 + 0.1);
    K.box(key, 'stoneCut', O0 + 0.04, w.n0 - 0.09, X0 + 0.07, w.n1 + 0.09, w.y0 - 0.09, w.y0);

    // 东墙：通高书架
    const east = shelfCase(K, key, X1, 0.42, r.n0 + 0.12, r.n1 - 0.12, 0.06, 3.32, 6, 6);
    for (let li = 0; li < 6; li++) {
      const y = 0.06 + ((3.32 - 0.06) / 6) * li + 0.05;
      let n = r.n0 + 0.2;
      while (n < r.n1 - 0.5) {
        const wd = 0.3 + rnd() * 0.14;
        const hh = 0.28 + rnd() * 0.2;
        const mat = rnd() < 0.42 ? 'paperAged' : rnd() < 0.72 ? 'linen' : 'paper';
        K.box(key, mat, east.xmin + 0.04, n, east.xmax - 0.03, n + wd, y, y + hh, false);
        K.box(key, 'paper', east.xmin + 0.05, n + 0.05, east.xmax - 0.04, n + wd - 0.05, y + hh - 0.09, y + hh - 0.03, false);
        n += wd + 0.014;
      }
    }
    // 西墙：窗下一排矮柜
    const west = shelfCase(K, key, X0, 0.42, r.n0 + 0.12, r.n1 - 0.12, 0.06, 1.42, 3, 6);
    for (let li = 0; li < 3; li++) {
      const y = 0.06 + (1.42 - 0.06) / 3 * li + 0.05;
      let n = r.n0 + 0.2;
      while (n < r.n1 - 0.5) {
        const wd = 0.3 + rnd() * 0.12;
        const hh = 0.26 + rnd() * 0.16;
        K.box(key, rnd() < 0.5 ? 'paperAged' : 'linen', west.xmin + 0.04, n, west.xmax - 0.03, n + wd, y, y + hh, false);
        n += wd + 0.016;
      }
    }

    // 两张长桌
    for (const TN of [21.35, 24.05]) {
      K.box(key, 'oakLong', -0.56, TN - 1.3, 0.56, TN + 1.3, 0.72, 0.78);
      K.box(key, 'oak', -0.5, TN - 1.24, 0.5, TN + 1.24, 0.66, 0.72, false);
      for (const [x, n] of [[-0.44, TN - 1.16], [0.44, TN - 1.16], [-0.44, TN + 1.16], [0.44, TN + 1.16]]) {
        K.box(key, 'oak', x - 0.05, n - 0.05, x + 0.05, n + 0.05, 0, 0.66);
      }
      for (let i = 0; i < 3; i++) {
        const nn = TN - 0.78 + i * 0.78;
        const m = new THREE.Matrix4().makeBasis(
          new THREE.Vector3(1, 0, 0),
          new THREE.Vector3(0, Math.cos(0.3), -Math.sin(0.3)),
          new THREE.Vector3(0, Math.sin(0.3), Math.cos(0.3))
        );
        m.setPosition(0, 0.83, -nn);
        K.rot(key, 'oak', m, 0.52, 0.035, 0.42);
        const pg = new THREE.PlaneGeometry(0.34, 0.28);
        pg.rotateX(-Math.PI / 2 + 0.3);
        K.geo(key, i % 2 ? 'letter' : 'letter2', place(pg, 0, 0.855, nn + 0.01), null);
      }
      for (const x of [-0.34, 0.34]) {
        K.geo(key, 'brass', place(new THREE.CylinderGeometry(0.09, 0.1, 0.02, 14), x, 0.79, TN + 1.05), null);
        K.geo(key, 'brass', place(new THREE.CylinderGeometry(0.011, 0.011, 0.34, 6), x, 0.96, TN + 1.05), null);
        K.geo(key, 'brass', place(new THREE.CylinderGeometry(0.075, 0.13, 0.1, 14, 1, true), x, 1.14, TN + 1.05), 40);
        K.geo(key, 'lamp', place(new THREE.CylinderGeometry(0.055, 0.055, 0.014, 12), x, 1.1, TN + 1.05), null);
      }
      for (const [x, n] of [[-0.8, TN - 0.5], [-0.8, TN + 0.5], [0.8, TN - 0.5], [0.8, TN + 0.5]]) {
        K.box(key, 'oak', x - 0.21, n - 0.21, x + 0.21, n + 0.21, 0.42, 0.46);
        for (const [dx, dn] of [[-0.17, -0.17], [0.17, -0.17], [-0.17, 0.17], [0.17, 0.17]]) {
          K.box(key, 'oak', x + dx - 0.02, n + dn - 0.02, x + dx + 0.02, n + dn + 0.02, 0, 0.42);
        }
        K.box(key, 'leather', x - 0.19, n - 0.19, x + 0.19, n + 0.19, 0.46, 0.49);
        K.box(key, 'oak', x + (x < 0 ? 0.17 : -0.21), n - 0.21, x + (x < 0 ? 0.21 : -0.17), n + 0.21, 0.46, 0.94);
      }
    }

    // 东墙展柜（重点藏品）
    {
      const n0 = 24.5, n1 = 26.0;
      K.box(key, 'stoneCut', 3.2, n0, 4.15, n1, 0, 0.94);
      K.box(key, 'oak', 3.24, n0 + 0.04, 4.11, n1 - 0.04, 0.94, 0.99, false);
      K.box(key, 'glass', 3.28, n0 + 0.07, 3.3, n1 - 0.07, 0.99, 1.74, false);
      K.box(key, 'glass', 4.05, n0 + 0.07, 4.07, n1 - 0.07, 0.99, 1.74, false);
      K.box(key, 'glass', 3.28, n0 + 0.05, 4.07, n0 + 0.07, 0.99, 1.74, false);
      K.box(key, 'glass', 3.28, n1 - 0.07, 4.07, n1 - 0.05, 0.99, 1.74, false);
      K.box(key, 'glass', 3.28, n0 + 0.07, 4.07, n1 - 0.07, 1.72, 1.76, false);
      K.box(key, 'brass', 3.26, n0 + 0.05, 4.09, n1 - 0.05, 1.76, 1.81, false);
      const pg = new THREE.PlaneGeometry(0.56, 0.74);
      pg.rotateY(-Math.PI / 2);
      pg.rotateX(0.28);
      K.geo(key, 'letterBig', place(pg, 3.86, 1.3, (n0 + n1) / 2), null);
      K.box(key, 'lamp', 3.6, n0 + 0.16, 3.78, n1 - 0.16, 1.68, 1.72, false);
    }
    // 放大镜架
    {
      const lens = new THREE.TorusGeometry(0.1, 0.014, 6, 20);
      K.geo(key, 'brass', place(lens, 2.62, 1.24, 20.35, 0.8), 40);
      const stem = new THREE.CylinderGeometry(0.01, 0.01, 0.5, 6);
      K.geo(key, 'brass', place(stem, 2.62, 0.5, 20.35), null);
      K.geo(key, 'oak', place(new THREE.CylinderGeometry(0.13, 0.16, 0.04, 14), 2.62, 0.24, 20.35), null);
    }
    // 吊灯
    K.box(key, 'iron', -0.012, r.n0 + 3.48, 0.012, r.n0 + 3.52, 3.15, 3.55, false);
    K.geo(key, 'brass', place(new THREE.CylinderGeometry(0.32, 0.38, 0.13, 22), 0, 3.12, r.n0 + 3.5), 42);
    K.box(key, 'lamp', -0.28, r.n0 + 3.22, 0.28, r.n0 + 3.78, 3.06, 3.12, false);
  }

  // ==================================================================
  // 6. 印本厅
  // ==================================================================
  {
    const key = 'print';
    const r = ROOMS[2];
    for (let n = r.n0 + 0.5; n < r.n1 - 0.2; n += 1.55) K.box(key, 'oakDark', X0, n, X1, n + 0.24, r.h - 0.28, r.h - 0.01);
    const w = WINDOWS[key];
    K.box(key, 'glass', O0 + 0.16, w.n0, O0 + 0.2, w.n1, w.y0, w.y1, false);
    for (const mn of [...w.mull, w.n0, w.n1]) K.box(key, 'stoneCut', O0 + 0.1, mn - 0.05, O0 + 0.34, mn + 0.05, w.y0, w.y1);
    K.box(key, 'stoneCut', O0 + 0.1, w.n0 - 0.05, O0 + 0.36, w.n1 + 0.05, w.y1, w.y1 + 0.1);
    K.box(key, 'stoneCut', O0 + 0.04, w.n0 - 0.1, X0 + 0.07, w.n1 + 0.1, w.y0 - 0.1, w.y0);

    // 西墙：下段通长，上段避开高窗
    shelfCase(K, key, X0, 0.46, r.n0 + 0.12, r.n1 - 0.12, 0.06, 2.9, 7, 5);
    shelfCase(K, key, X0, 0.46, r.n0 + 0.12, w.n0 - 0.18, 3.32, 5.98, 6, 2);
    shelfCase(K, key, X0, 0.46, w.n1 + 0.18, r.n1 - 0.12, 3.32, 5.98, 6, 2);
    // 东墙：下段 + 上段 + 夹层
    shelfCase(K, key, X1, 0.46, r.n0 + 0.12, r.n1 - 0.12, 0.06, 2.9, 7, 5);
    shelfCase(K, key, X1, 0.46, r.n0 + 0.12, r.n1 - 0.12, 3.32, 5.98, 6, 5);
    K.box(key, 'oakDark', 3.0, r.n0 + 0.14, X1, r.n1 - 0.14, 2.96, 3.06);
    K.box(key, 'oakDark', X0, r.n0 + 0.14, X1, r.n1 - 0.14, 5.98, 6.06, false);

    // 书
    for (const [xf, y0, y1, rows] of [[X0, 0.06, 2.9, 7], [X1, 0.06, 2.9, 7], [X1, 3.32, 5.98, 6], [X0, 3.32, 5.98, 6]]) {
      const step = (y1 - y0) / rows;
      const nA = xf < 0 ? r.n0 + 0.18 : r.n0 + 0.18;
      const runs = xf < 0 && y0 > 3 ? [[nA, w.n0 - 0.22], [w.n1 + 0.22, r.n1 - 0.18]] : [[nA, r.n1 - 0.18]];
      for (let li = 0; li < rows; li++) {
        for (const [a, b] of runs) bookRow(K, key, xf, 0.34, a, b, y0 + li * step + 0.05, 1000 + li * 7 + (xf > 0 ? 3 : 0) + y0 * 10);
      }
    }
    // 立板
    for (const xf of [X0, X1]) {
      for (let n = r.n0 + 0.12; n <= r.n1 - 0.12; n += 1.4) {
        const xb = xf + (xf > 0 ? -0.46 : 0.46);
        K.box(key, 'oakDark', Math.min(xf, xb), n, Math.max(xf, xb), n + 0.04, 0, 6.06, false);
      }
    }

    // 东侧夹层
    K.box(key, 'oakDark', 3.02, r.n0 + 0.2, X1, r.n1 - 0.2, 3.06, 3.18);
    K.box(key, 'iron', 2.99, r.n0 + 0.2, 3.03, r.n1 - 0.2, 3.18, 4.02, false);
    for (let n = r.n0 + 0.25; n < r.n1 - 0.2; n += 0.55) K.box(key, 'iron', 2.99, n, 3.03, n + 0.022, 3.18, 4.02, false);
    K.box(key, 'iron', 2.98, r.n0 + 0.2, 3.04, r.n1 - 0.2, 3.99, 4.04, false);
    // 夹层下的矮柜
    K.box(key, 'oakDark', 3.2, r.n0 + 0.4, X1, r.n1 - 0.4, 0.04, 0.92);
    K.box(key, 'oakLong', 3.16, r.n0 + 0.44, 4.14, r.n1 - 0.44, 0.88, 0.93, false);

    // 螺旋梯
    {
      const sx = 3.4, sn = r.n1 - 1.4;
      K.geo(key, 'iron', place(new THREE.CylinderGeometry(0.05, 0.05, 3.5, 10), sx, 1.75, sn), 42);
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * Math.PI * 2.1;
        const m = new THREE.Matrix4().makeBasis(
          new THREE.Vector3(Math.cos(a), 0, Math.sin(a)),
          new THREE.Vector3(0, 1, 0),
          new THREE.Vector3(-Math.sin(a), 0, Math.cos(a))
        );
        m.setPosition(sx + Math.cos(a) * 0.34, 0.22 + i * 0.232, -sn + Math.sin(a) * 0.34);
        K.rot(key, 'oak', m, 0.52, 0.05, 0.28, false);
      }
    }

    // 阅览桌
    const TN = 30.35;
    K.box(key, 'oakLong', -0.8, TN - 1.4, 0.8, TN + 1.4, 0.74, 0.81);
    K.box(key, 'oak', -0.72, TN - 1.32, 0.72, TN + 1.32, 0.64, 0.74, false);
    for (const [x, n] of [[-0.68, TN - 1.28], [0.68, TN - 1.28], [-0.68, TN + 1.28], [0.68, TN + 1.28]]) {
      K.box(key, 'oak', x - 0.06, n - 0.06, x + 0.06, n + 0.06, 0, 0.64);
    }
    {
      const p1 = new THREE.PlaneGeometry(0.74, 1.02); p1.rotateX(-Math.PI / 2);
      K.geo(key, 'folio', place(p1, 0, 0.816, TN - 0.4), null);
      for (const x of [-0.44, 0.44]) {
        K.geo(key, 'brass', place(new THREE.CylinderGeometry(0.1, 0.11, 0.02, 16), x, 0.82, TN + 0.95), null);
        K.geo(key, 'brass', place(new THREE.CylinderGeometry(0.012, 0.012, 0.36, 6), x, 1.0, TN + 0.95), null);
        K.geo(key, 'greenDeep', place(new THREE.CylinderGeometry(0.09, 0.2, 0.13, 18, 1, true), x, 1.2, TN + 0.95), 40);
        K.geo(key, 'lamp', place(new THREE.SphereGeometry(0.035, 10, 8), x, 1.15, TN + 0.95), null);
      }
      for (let i = 0; i < 4; i++) {
        K.box(key, i % 2 ? 'paper' : 'linen', 0.4, TN - 1.12 + i * 0.02, 0.74, TN - 0.88 + i * 0.02, 0.81 + i * 0.045, 0.845 + i * 0.045, false);
      }
    }
    // 椅子
    for (const [x, n, back] of [[-1.05, TN - 0.7, 0], [-1.05, TN + 0.7, 0], [1.05, TN - 0.7, 0], [1.05, TN + 0.7, 0], [-0.35, TN - 1.8, 1], [0.35, TN + 1.8, -1]]) {
      K.box(key, 'oak', x - 0.23, n - 0.23, x + 0.23, n + 0.23, 0.43, 0.47);
      for (const [dx, dn] of [[-0.18, -0.18], [0.18, -0.18], [-0.18, 0.18], [0.18, 0.18]]) {
        K.box(key, 'oak', x + dx - 0.022, n + dn - 0.022, x + dx + 0.022, n + dn + 0.022, 0, 0.43);
      }
      K.box(key, 'leather', x - 0.21, n - 0.21, x + 0.21, n + 0.21, 0.47, 0.5);
      if (back) K.box(key, 'oak', x - 0.23, n + back * 0.2, x + 0.23, n + back * 0.23, 0.47, 0.98);
      else K.box(key, 'oak', x + (x < 0 ? 0.18 : -0.23), n - 0.22, x + (x < 0 ? 0.23 : -0.18), n + 0.22, 0.47, 0.98);
    }
    // 滑梯
    K.box(key, 'oak', -3.62, 28.6, -3.56, 28.68, 0, 3.42, false);
    K.box(key, 'oak', -3.62, 29.42, -3.56, 29.5, 0, 3.42, false);
    for (let i = 0; i < 8; i++) K.box(key, 'oak', -3.64, 28.6, -3.54, 29.5, 0.34 + i * 0.4, 0.38 + i * 0.4, false);
    // 地球仪 + 书堆
    K.geo(key, 'oak', place(new THREE.CylinderGeometry(0.26, 0.32, 0.07, 16), -3.05, 0.035, 33.05), 40);
    K.geo(key, 'brass', place(new THREE.CylinderGeometry(0.024, 0.024, 0.62, 8), -3.05, 0.39, 33.05), null);
    K.geo(key, 'paperAged', place(new THREE.IcosahedronGeometry(0.31, 2), -3.05, 1.03, 33.05, 1.2), 32);
    for (let i = 0; i < 5; i++) {
      K.box(key, i % 2 ? 'paper' : 'linen', -3.6, 28.0 + i * 0.03, -2.96, 28.6 + i * 0.02, 0.02 + i * 0.07, 0.09 + i * 0.07, false);
    }
  }

  // ==================================================================
  // 7. 影像厅
  // ==================================================================
  {
    const key = 'img';
    const r = ROOMS[3];
    for (let n = r.n0 + 0.5; n < r.n1 - 0.2; n += 1.1) K.box(key, 'oakDark', X0, n, X1, n + 0.2, r.h - 0.24, r.h - 0.01);
    // 窗玻璃与石框（高侧窗，一条窄缝）
    const w = WINDOWS[key];
    K.box(key, 'glass', O0 + 0.16, w.n0, O0 + 0.2, w.n1, w.y0, w.y1, false);
    for (const mn of [w.n0, w.n1]) K.box(key, 'stoneCut', O0 + 0.1, mn - 0.05, O0 + 0.34, mn + 0.05, w.y0, w.y1);
    K.box(key, 'stoneCut', O0 + 0.04, w.n0 - 0.09, X0 + 0.07, w.n1 + 0.09, w.y0 - 0.07, w.y0);
    K.box(key, 'stoneCut', O0 + 0.1, w.n0 - 0.05, O0 + 0.36, w.n1 + 0.05, w.y1, w.y1 + 0.1);
    // 玻璃底片
    for (let col = 0; col < 3; col++) {
      for (let row = 0; row < 2; row++) {
        const n0 = 35.35 + col * 0.8;
        const y0 = 1.4 + row * 0.74;
        K.box(key, 'brass', X1 - 0.05, n0, X1 - 0.01, n0 + 0.64, y0 - 0.03, y0 + 0.78, false);
        const g = new THREE.PlaneGeometry(0.58, 0.68);
        g.rotateY(-Math.PI / 2);
        K.geo(key, 'plate' + ((col + row * 3) % 6), place(g, X1 - 0.056, y0 + 0.38, n0 + 0.32), null);
      }
    }
    for (const n0 of [35.2, 37.75]) {
      K.box(key, 'brass', X1 - 0.2, n0, X1 - 0.06, n0 + 0.5, 2.94, 2.98, false);
      K.box(key, 'lamp', X1 - 0.18, n0 + 0.03, X1 - 0.09, n0 + 0.47, 2.9, 2.94, false);
    }
    // 看片台
    const TN = 37.3;
    K.box(key, 'oakLong', -0.72, TN - 0.62, 0.72, TN + 0.62, 0.58, 0.64);
    for (const [x, n] of [[-0.6, TN - 0.5], [0.6, TN - 0.5], [-0.6, TN + 0.5], [0.6, TN + 0.5]]) {
      K.box(key, 'oakDark', x - 0.045, n - 0.045, x + 0.045, n + 0.045, 0, 0.58);
    }
    K.box(key, 'iron', -0.26, TN - 0.18, 0.26, TN + 0.18, 0.64, 0.9);
    K.box(key, 'lampCool', -0.22, TN - 0.018, 0.22, TN + 0.018, 0.66, 0.88, false);
    K.box(key, 'oakDark', -0.012, TN - 0.024, 0.012, TN + 0.024, 0.9, 0.95, false);
    // 皮椅
    for (const [x, n] of [[-1.15, TN], [1.15, TN]]) {
      K.box(key, 'oakDark', x - 0.26, n - 0.26, x + 0.26, n + 0.26, 0.36, 0.42);
      for (const [dx, dn] of [[-0.2, -0.2], [0.2, -0.2], [-0.2, 0.2], [0.2, 0.2]]) {
        K.box(key, 'oakDark', x + dx - 0.022, n + dn - 0.022, x + dx + 0.022, n + dn + 0.022, 0, 0.36);
      }
      K.box(key, 'leather', x - 0.24, n - 0.24, x + 0.24, n + 0.24, 0.42, 0.5);
      K.box(key, 'leather', x + (x < 0 ? -0.3 : 0.26), n - 0.24, x + (x < 0 ? -0.26 : 0.3), n + 0.24, 0.42, 0.94);
    }
    // 北墙抽屉柜（避开中间的门洞）
    for (const [x0, x1] of [[-3.6, -1.35], [1.35, 3.6]]) {
      const n0 = r.n1 - 0.6;
      K.box(key, 'oakDark', x0, n0, x1, r.n1 - 0.05, 0.02, 1.06);
      for (let d = 0; d < 6; d++) {
        K.box(key, 'oak', x0 + 0.04, n0 - 0.02, x1 - 0.04, n0 + 0.01, 0.08 + d * 0.16, 0.2 + d * 0.16, false);
        K.box(key, 'brass', (x0 + x1) / 2 - 0.12, n0 - 0.035, (x0 + x1) / 2 + 0.12, n0 - 0.02, 0.13 + d * 0.16, 0.16 + d * 0.16, false);
      }
    }
    // 窗下长凳
    K.box(key, 'leather', X0 + 0.06, 35.4, X0 + 0.46, 38.6, 0.36, 0.44);
    K.box(key, 'oakDark', X0 + 0.1, 35.5, X0 + 0.42, 38.5, 0, 0.36);
    // 耳机
    K.box(key, 'brass', X0 + 0.02, 39.6, X0 + 0.06, 39.66, 1.5, 1.56, false);
    K.geo(key, 'iron', place(new THREE.TorusGeometry(0.11, 0.018, 6, 16, Math.PI), X0 + 0.07, 1.42, 39.72, 0), 40);
    K.box(key, 'leather', X0 + 0.04, 39.6, X0 + 0.1, 39.7, 1.32, 1.42, false);
  }

  // ==================================================================
  // 8. 后园
  // ==================================================================
  K.box('out', 'stoneFloor', X0, BACK_N + 0.02, X1, TERRACE.n1 - 0.02, 0.002, 0.014, false);
  tree(K, 'out', 'greenDeep', 2.0, 44.5, 0, 2.1, 1.4, 0.8, 21);
  K.box('out', 'stoneCut', -3.6, 46.1, 3.6, 46.75, 0.42, 0.5);
  K.box('out', 'stoneCut', -3.5, 46.2, 3.5, 46.65, 0, 0.42, false);
  for (const [px, pn] of [[-3.35, 42.4], [3.35, 42.4]]) {
    K.geo('out', 'terracotta', place(new THREE.CylinderGeometry(0.3, 0.22, 0.46, 14), px, 0.23, pn), 42);
    K.geo('out', 'green', place(new THREE.IcosahedronGeometry(0.34, 0), px, 0.66, pn, 1.1, 1, 0.8, 1), 1);
  }

  // ==================================================================
  // 9. 两翼里的房间（门开着，走在展厅里能瞥见）
  // ==================================================================
  {
    // 侧翼外墙的窗玻璃
    for (const [gx] of [[W0 + 0.18], [W1 - 0.18]]) {
      for (const n of [3.4, 8.2, 14.8, 19.6, 24.2, 30.2, 35.0, 39.4]) {
        const room = gx < 0 ? (n < 11.4 ? 'porchW' : n < 26.3 ? 'stackW' : 'workW') : (n < 11.4 ? 'shopE' : n < 26.3 ? 'officeE' : 'stackE');
        K.box(room, 'glass', gx - 0.02, n, gx + 0.02, n + 1.45, 1.45, 2.55, false);
        K.box(room, 'stoneCut', gx < 0 ? W0 + 0.05 : W1 - 0.16, n - 0.04, gx < 0 ? W0 + 0.16 : W1 - 0.05, n + 1.49, 1.4, 1.46, false);
      }
    }

    // 门房：柜台、挂衣、一排寄存柜
    K.box('porchW', 'oakLong', -8.62, 6.9, -7.1, 9.4, 0.96, 1.04);
    K.box('porchW', 'oak', -8.6, 7.0, -7.16, 9.3, 0.86, 0.96, false);
    K.box('porchW', 'oakLong', -6.2, 8.5, -5.3, 10.4, 0.96, 1.04);
    K.box('porchW', 'oakDark', -8.6, 1.1, -7.4, 5.6, 0.06, 2.1);
    for (let lv = 0; lv < 5; lv++) K.box('porchW', 'oak', -8.62, 1.12, -7.38, 5.58, 0.28 + lv * 0.38, 0.31 + lv * 0.38, false);
    K.box('porchW', 'lamp', -6.9, 7.0, -6.6, 7.3, 2.5, 2.56, false);
    K.geo('porchW', 'iron', place(new THREE.CylinderGeometry(0.02, 0.02, 1.9, 6), -6.0, 0.95, 3.2), null);
    K.box('porchW', 'iron', -6.4, 3.0, -5.6, 3.1, 1.85, 1.88, false);

    // 书店：靠墙书架、中间一张桌子
    shelfCase(K, 'shopE', WI1 - 0.02, 0.42, 1.0, 10.6, 0.06, 2.6, 6, 5);
    for (let li = 0; li < 6; li++) {
      const y = 0.11 + (2.54 / 6) * li;
      bookRow(K, 'shopE', WI1 - 0.02, 0.3, 1.1, 10.5, y, 40 + li);
    }
    K.box('shopE', 'oakLong', 5.6, 3.9, 7.2, 6.9, 0.74, 0.8);
    K.box('shopE', 'oak', 5.7, 4.0, 7.1, 6.8, 0.7, 0.74, false);
    for (const [x, n] of [[5.8, 4.1], [7.0, 4.1], [5.8, 6.7], [7.0, 6.7]]) K.box('shopE', 'oak', x - 0.04, n - 0.04, x + 0.04, n + 0.04, 0, 0.7);
    for (let i = 0; i < 3; i++) K.box('shopE', 'paper', 5.75, 4.3 + i * 0.3, 7.0, 5.6 + i * 0.3, 0.8 + i * 0.05, 0.84 + i * 0.05, false);

    // 西书库：一列列压缩书架
    for (let n = 12.5; n < 25.6; n += 1.35) {
      K.box('stackW', 'oakDark', -8.62, n, -5.5, n + 0.44, 0.04, 2.2);
      K.box('stackW', 'iron', -5.46, n + 0.1, -5.4, n + 0.31, 0.5, 0.52, false);
      bookRow(K, 'stackW', -5.5, 0.3, n + 0.02, n + 0.42, 2.2, 200 + n * 10);
      K.box('stackW', 'paperAged', -8.5, n + 0.06, -5.6, n + 0.38, 2.2, 2.32, false);
    }
    K.box('stackW', 'oakLong', -8.5, 25.0, -6.6, 25.9, 0.74, 0.8);

    // 办公室：两张桌子、一排文件柜
    for (const [x0, n0] of [[6.4, 13.5], [6.4, 17.0]]) {
      K.box('officeE', 'oakLong', x0, n0, x0 + 1.5, n0 + 0.8, 0.72, 0.77);
      K.box('officeE', 'oak', x0 + 0.05, n0 + 0.05, x0 + 1.45, n0 + 0.75, 0.66, 0.72, false);
      K.box('officeE', 'paper', x0 + 0.2, n0 + 0.2, x0 + 0.7, n0 + 0.6, 0.77, 0.79, false);
      K.geo('officeE', 'iron', place(new THREE.CylinderGeometry(0.012, 0.012, 0.42, 6), x0 + 1.2, 0.98, n0 + 0.5), null);
      K.geo('officeE', 'lamp', place(new THREE.CylinderGeometry(0.09, 0.11, 0.09, 12), x0 + 1.2, 1.2, n0 + 0.5), 40);
      K.box('officeE', 'leather', x0 + 0.5, n0 - 0.6, x0 + 1.0, n0 - 0.1, 0.44, 0.48);
      K.box('officeE', 'leather', x0 + 0.5, n0 - 0.62, x0 + 1.0, n0 - 0.54, 0.48, 0.95);
    }
    K.box('officeE', 'oakDark', 8.3, 12.2, 8.83, 21.5, 0.04, 1.9);
    for (let i = 0; i < 4; i++) K.box('officeE', 'oak', 8.26, 12.3, 8.3, 21.4, 0.2 + i * 0.42, 0.26 + i * 0.42, false);
    for (let n = 12.4; n < 21.2; n += 0.9) K.box('officeE', 'brass', 8.24, n, 8.27, n + 0.16, 0.5, 0.54, false);

    // 修复室：中间一张大台子、一架压书机
    K.box('workW', 'oakLong', -8.2, 30.6, -5.6, 36.4, 0.84, 0.92);
    K.box('workW', 'oak', -8.15, 30.7, -5.65, 36.3, 0.78, 0.84, false);
    for (const [x, n] of [[-8.0, 30.9], [-5.8, 30.9], [-8.0, 36.1], [-5.8, 36.1]]) K.box('workW', 'oakDark', x - 0.06, n - 0.06, x + 0.06, n + 0.06, 0, 0.78);
    K.box('workW', 'paperAged', -7.8, 31.4, -6.6, 33.2, 0.92, 0.925, false);
    K.geo('workW', 'iron', place(new THREE.CylinderGeometry(0.09, 0.09, 0.3, 12), -6.2, 1.07, 34.6), 40);
    K.box('workW', 'iron', -6.4, 34.3, -6.0, 34.9, 1.22, 1.3);
    K.box('workW', 'iron', -6.35, 34.35, -6.05, 34.85, 0.92, 1.22, false);
    K.box('workW', 'oakDark', -8.6, 27.3, -5.9, 28.0, 0.04, 2.3);
    for (let i = 0; i < 6; i++) K.box('workW', 'oak', -8.58, 27.35, -5.94, 27.98, 0.16 + i * 0.34, 0.2 + i * 0.34, false);

    // 东书库：同样一列列压缩书架
    for (let n = 27.4; n < 40.6; n += 1.35) {
      K.box('stackE', 'oakDark', 5.5, n, 8.62, n + 0.44, 0.04, 2.2);
      bookRow(K, 'stackE', 5.5, 0.3, n + 0.02, n + 0.42, 2.2, 300 + n * 10);
      K.box('stackE', 'paperAged', 5.6, n + 0.06, 8.5, n + 0.38, 2.2, 2.32, false);
      K.box('stackE', 'iron', 5.4, n + 0.1, 5.46, n + 0.31, 0.5, 0.52, false);
    }
    K.box('stackE', 'oakLong', 6.6, 27.0, 8.5, 27.1, 0.74, 0.8);
  }

  // ==================================================================
  // 10. 前庭
  // ==================================================================
  const fore = new THREE.Mesh(new THREE.PlaneGeometry(FORE.x1 - FORE.x0, FORE.n1 - FORE.n0), M.gravel);
  fore.rotation.x = -Math.PI / 2;
  fore.position.set((FORE.x0 + FORE.x1) / 2, GROUND_Y + 0.014, -(FORE.n0 + FORE.n1) / 2);
  fore.receiveShadow = true;

  const lowWall = new THREE.Mesh(new THREE.BoxGeometry(FORE.x1 - FORE.x0, 0.95, 0.4), M.whitewash);
  lowWall.position.set(0, GROUND_Y + 0.47, -FORE.n0);
  lowWall.castShadow = lowWall.receiveShadow = true;

  const sideWallGeo = new THREE.BoxGeometry(0.4, 0.95, FORE.n1 - FORE.n0);
  for (const sx of [FORE.x0, FORE.x1]) {
    const m = new THREE.Mesh(sideWallGeo, M.whitewash);
    m.position.set(sx, GROUND_Y + 0.47, -(FORE.n0 + FORE.n1) / 2);
    m.castShadow = m.receiveShadow = true;
    sideWalls.push(m);
  }

  tree(K, 'out', 'greenDeep', -10.8, -4.2, GROUND_Y, 2.7, 1.75, 0.5, 31);
  tree(K, 'out', 'green', 10.4, -6.1, GROUND_Y, 2.3, 1.5, 2.2, 37);
  K.box('out', 'iron', -6.6, -1.0, -6.52, -0.92, GROUND_Y, 3.1, false);
  K.box('out', 'iron', -6.64, -1.04, -6.48, -0.88, 3.02, 3.16, false);
  K.box('out', 'lamp', -6.63, -1.03, -6.49, -0.89, 2.86, 3.02, false);

  return { shell, roof, kit: K, fore, lowWall, sideWalls };
}

// 交互点：馆里可以拿起来读的东西
export function interactives() {
  return [
    { id: 'court-index', room: 'court', kind: 'index', x: 2.55, y: 1.72, n: 11.2, label: '未归架总目', hint: '四类馆藏，十六件' },
    { id: 'maps-chart', room: 'maps', kind: 'item', item: 'MP-026', x: 0, y: 0.95, n: 15.35, label: '被涂黑的海图', hint: '展开阅读' },
    { id: 'man-letter', room: 'man', kind: 'item', item: 'MN-031', x: 3.7, y: 1.3, n: 25.25, label: '展柜里的盐账', hint: '展开阅读' },
    { id: 'print-folio', room: 'print', kind: 'item', item: 'PR-046', x: 0, y: 0.88, n: 30.0, label: '剜空的旧周报', hint: '展开阅读' },
    { id: 'img-viewer', room: 'img', kind: 'item', item: 'IM-045', x: 0, y: 0.84, n: 37.3, label: '灯箱上的底片', hint: '看一张底片' },
  ];
}

// 灯。位置都在平面坐标里；main.js 按房间的推进程度给强度。
export function lights() {
  return [
    { space: 'court', type: 'point', pos: [0, 3.0, -6.2], color: 0xffd8ae, intensity: 14, distance: 20, decay: 2 },
    { space: 'maps', type: 'point', pos: [0, 3.6, -15.2], color: 0xffe2c0, intensity: 34, distance: 14, decay: 2 },
    { space: 'maps', type: 'spot', pos: [-4.3, 4.4, -15.0], target: [2.0, 0, -15.0], color: 0xfff0d4, intensity: 70, angle: 0.8, penumbra: 0.9, distance: 24 },
    { space: 'man', type: 'point', pos: [0, 2.8, -22.8], color: 0xffd2a2, intensity: 26, distance: 12, decay: 2 },
    { space: 'man', type: 'spot', pos: [2.5, 2.8, -25.2], target: [3.85, 1.2, -25.25], color: 0xffe6c6, intensity: 22, angle: 0.65, penumbra: 0.8, distance: 7 },
    { space: 'print', type: 'point', pos: [0, 4.8, -30.3], color: 0xffdcae, intensity: 40, distance: 16, decay: 2 },
    { space: 'print', type: 'spot', pos: [-4.25, 6.0, -30.3], target: [1.6, 0, -30.3], color: 0xffeccd, intensity: 90, angle: 0.82, penumbra: 0.9, distance: 30 },
    { space: 'img', type: 'point', pos: [0, 2.2, -37.3], color: 0xffc386, intensity: 9, distance: 8, decay: 2 },
    { space: 'img', type: 'spot', pos: [2.4, 3.0, -37.3], target: [4.1, 1.9, -37.3], color: 0xffd9a8, intensity: 16, angle: 0.78, penumbra: 0.9, distance: 6 },
  ];
}

// 图版材质（海图、手稿、印本、底片、石牌）
export function artMaterials() {
  const M = {};
  M.chartTable = capMat(ART.tableChartTexture());
  M.chartWall = capMat(ART.wallChartTexture());
  M.plaque = capMat(ART.indexPlaqueTexture(ROOMS.map((r) => ({ name: r.name, latin: r.latin, count: r.count }))));
  M.letter = capMat(ART.letterTexture(5));
  M.letter2 = capMat(ART.letterTexture(12, { lines: 16 }));
  M.letterBig = capMat(ART.letterTexture(8, { lines: 22 }));
  M.folio = capMat(ART.folioTexture(9));
  for (let i = 0; i < 6; i++) M['plate' + i] = glow(ART.plateTexture(i + 1), 0.16);
  return M;
}
