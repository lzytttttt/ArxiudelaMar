// RectSolid：一个只认直角的极简实体建模器。
//
// 加/减轴对齐的方块，build() 返回这个实体的外表面（一张不漏水的皮，内部面全部去掉）
// 和它真正的棱（只保留两个面成角度相交的地方，不会是两块砖碰在一起接缝）。
//
// 为什么重要：平面图就是这栋楼被一个水平面切开的剖面。因为皮是漏水的（水密），
// 剖切处看到的永远是墙体的内侧，把内侧涂黑，就得到了建筑图上那种实心黑墙，
// 一根多余的线都不用画。

import * as THREE from 'three';

const R = (v) => Math.round(v * 1e4) / 1e4;

export class RectSolid {
  constructor() {
    this.ops = [];
  }

  add(x0, y0, z0, x1, y1, z1) {
    this.ops.push([1, R(Math.min(x0, x1)), R(Math.min(y0, y1)), R(Math.min(z0, z1)), R(Math.max(x0, x1)), R(Math.max(y0, y1)), R(Math.max(z0, z1))]);
    return this;
  }

  sub(x0, y0, z0, x1, y1, z1) {
    this.ops.push([0, R(Math.min(x0, x1)), R(Math.min(y0, y1)), R(Math.min(z0, z1)), R(Math.max(x0, x1)), R(Math.max(y0, y1)), R(Math.max(z0, z1))]);
    return this;
  }

  // faceKey(cx, cy, cz, nx, ny, nz) -> 材质键
  // edgeKey(mx, my, mz, ax, ay, az)  -> 线组键，ax/ay/az 是棱外一点（在空气里）
  build(faceKey, edgeKey) {
    const uniq = (arr) => [...new Set(arr)].sort((a, b) => a - b);
    const xs = uniq(this.ops.flatMap((o) => [o[1], o[4]]));
    const ys = uniq(this.ops.flatMap((o) => [o[2], o[5]]));
    const zs = uniq(this.ops.flatMap((o) => [o[3], o[6]]));
    const ix = new Map(xs.map((v, i) => [v, i]));
    const iy = new Map(ys.map((v, i) => [v, i]));
    const iz = new Map(zs.map((v, i) => [v, i]));
    const nx = xs.length - 1, ny = ys.length - 1, nz = zs.length - 1;
    const occ = new Uint8Array(nx * ny * nz);
    const id = (i, j, k) => i + nx * (j + ny * k);
    for (const o of this.ops) {
      const i0 = ix.get(o[1]), i1 = ix.get(o[4]);
      const j0 = iy.get(o[2]), j1 = iy.get(o[5]);
      const k0 = iz.get(o[3]), k1 = iz.get(o[6]);
      for (let k = k0; k < k1; k++) for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) occ[id(i, j, k)] = o[0];
    }
    const at = (i, j, k) => (i < 0 || j < 0 || k < 0 || i >= nx || j >= ny || k >= nz ? 0 : occ[id(i, j, k)]);

    // ---- 面 ----
    const buckets = {};
    const bucket = (key) => (buckets[key] ??= { p: [], n: [], uv: [], idx: [] });
    const quad = (key, a, b, c, d, n) => {
      const B = bucket(key);
      const base = B.p.length / 3;
      for (const v of [a, b, c, d]) {
        B.p.push(v[0], v[1], v[2]);
        B.n.push(n[0], n[1], n[2]);
        // 世界对齐的 UV，单位是米，所以每个面的贴图密度都一样
        if (n[0] !== 0) B.uv.push(v[2], v[1]);
        else if (n[1] !== 0) B.uv.push(v[0], v[2]);
        else B.uv.push(v[0], v[1]);
      }
      B.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    };
    let faceCount = 0;
    for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      if (!occ[id(i, j, k)]) continue;
      const x0 = xs[i], x1 = xs[i + 1], y0 = ys[j], y1 = ys[j + 1], z0 = zs[k], z1 = zs[k + 1];
      const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, cz = (z0 + z1) / 2;
      if (!at(i + 1, j, k)) { quad(faceKey(x1, cy, cz, 1, 0, 0), [x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0]); faceCount++; }
      if (!at(i - 1, j, k)) { quad(faceKey(x0, cy, cz, -1, 0, 0), [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0]); faceCount++; }
      if (!at(i, j + 1, k)) { quad(faceKey(cx, y1, cz, 0, 1, 0), [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0]); faceCount++; }
      if (!at(i, j - 1, k)) { quad(faceKey(cx, y0, cz, 0, -1, 0), [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0]); faceCount++; }
      if (!at(i, j, k + 1)) { quad(faceKey(cx, cy, z1, 0, 0, 1), [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1]); faceCount++; }
      if (!at(i, j, k - 1)) { quad(faceKey(cx, cy, z0, 0, 0, -1), [x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1]); faceCount++; }
    }
    const geos = {};
    for (const key in buckets) {
      const B = buckets[key];
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(B.p, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(B.n, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(B.uv, 2));
      g.setIndex(B.idx);
      geos[key] = g;
    }

    // ---- 棱 ----
    // 沿每一条网格线走一遍。线周围有四个格子：填了 1 或 3 个是真的角；
    // 相邻两个填了说明有平面穿过去；对角两个填了是两个角相碰。
    const edges = {};
    const pushEdge = (key, a, b) => (edges[key] ??= []).push(a[0], a[1], a[2], b[0], b[1], b[2]);
    const axes = [
      { n: [nx, ny, nz], c: [xs, ys, zs], perm: [0, 1, 2] },
      { n: [ny, nz, nx], c: [ys, zs, xs], perm: [1, 2, 0] },
      { n: [nz, nx, ny], c: [zs, xs, ys], perm: [2, 0, 1] },
    ];
    const OFF = 0.06;
    for (const A of axes) {
      const [na, nb, nc] = A.n;
      const [ca, cb, cc] = A.c;
      const P = A.perm;
      const cell = (a, b, c) => {
        const v = [0, 0, 0];
        v[P[0]] = a; v[P[1]] = b; v[P[2]] = c;
        return at(v[0], v[1], v[2]);
      };
      const point = (a, b, c) => {
        const v = [0, 0, 0];
        v[P[0]] = a; v[P[1]] = b; v[P[2]] = c;
        return v;
      };
      for (let b = 0; b <= nb; b++) for (let c = 0; c <= nc; c++) {
        let runStart = -1, runSig = '', runKey = '';
        const flush = (endA) => {
          if (runStart < 0) return;
          pushEdge(runKey, point(ca[runStart], cb[b], cc[c]), point(ca[endA], cb[b], cc[c]));
          runStart = -1;
        };
        for (let a = 0; a < na; a++) {
          const f00 = cell(a, b - 1, c - 1), f10 = cell(a, b, c - 1), f01 = cell(a, b - 1, c), f11 = cell(a, b, c);
          const sum = f00 + f10 + f01 + f11;
          const diag = sum === 2 && f00 === f11;
          if (sum === 1 || sum === 3 || diag) {
            let db = 0, dc = 0;
            if (!f00) { db -= 1; dc -= 1; }
            if (!f10) { db += 1; dc -= 1; }
            if (!f01) { db -= 1; dc += 1; }
            if (!f11) { db += 1; dc += 1; }
            const len = Math.hypot(db, dc) || 1;
            const mid = point((ca[a] + ca[a + 1]) / 2, cb[b], cc[c]);
            const air = point((ca[a] + ca[a + 1]) / 2, cb[b] + (db / len) * OFF, cc[c] + (dc / len) * OFF);
            const key = edgeKey(mid[0], mid[1], mid[2], air[0], air[1], air[2]);
            const sig = '' + f00 + f10 + f01 + f11;
            if (runStart >= 0 && (sig !== runSig || key !== runKey)) flush(a);
            if (runStart < 0) { runStart = a; runSig = sig; runKey = key; }
          } else {
            flush(a);
          }
        }
        flush(na);
      }
    }
    return { geos, edges, stats: { cells: nx * ny * nz, faces: faceCount } };
  }
}

// 一个普通的盒子，UV 同样按世界坐标对齐（单位米），可选是否输出 12 条棱。
export function pushBox(B, E, x0, y0, z0, x1, y1, z1) {
  const quad = (a, b, c, d, n) => {
    const base = B.p.length / 3;
    for (const v of [a, b, c, d]) {
      B.p.push(v[0], v[1], v[2]);
      B.n.push(n[0], n[1], n[2]);
      if (n[0] !== 0) B.uv.push(v[2], v[1]);
      else if (n[1] !== 0) B.uv.push(v[0], v[2]);
      else B.uv.push(v[0], v[1]);
    }
    B.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  };
  quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0]);
  quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0]);
  quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0]);
  quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0]);
  quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1]);
  quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1]);
  if (E) {
    const c = [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]];
    const L = [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4], [0, 4], [1, 5], [2, 6], [3, 7]];
    for (const [a, b] of L) E.push(c[a][0], c[a][1], c[a][2], c[b][0], c[b][1], c[b][2]);
  }
}

// 旋转过的盒子：顶点自己给，UV 按世界坐标的主导法线轴算，
// 所以一圈拱石接起来时贴图是连续的。
export function pushRotBox(B, E, mat4, w, h, d) {
  const hw = w / 2, hh = h / 2, hd = d / 2;
  const corners = [
    [-hw, -hh, -hd], [hw, -hh, -hd], [hw, -hh, hd], [-hw, -hh, hd],
    [-hw, hh, -hd], [hw, hh, -hd], [hw, hh, hd], [-hw, hh, hd],
  ].map((v) => new THREE.Vector3(v[0], v[1], v[2]).applyMatrix4(mat4));
  const faces = [
    { i: [1, 2, 6, 5], n: [1, 0, 0] },
    { i: [0, 3, 7, 4], n: [-1, 0, 0] },
    { i: [4, 5, 6, 7], n: [0, 1, 0] },
    { i: [0, 1, 2, 3], n: [0, -1, 0] },
    { i: [3, 2, 6, 7], n: [0, 0, 1] },
    { i: [1, 0, 4, 5], n: [0, 0, -1] },
  ];
  const nm = new THREE.Matrix3().getNormalMatrix(mat4);
  for (const f of faces) {
    const n = new THREE.Vector3(f.n[0], f.n[1], f.n[2]).applyMatrix3(nm).normalize();
    const base = B.p.length / 3;
    for (const i of f.i) {
      const v = corners[i];
      B.p.push(v.x, v.y, v.z);
      B.n.push(n.x, n.y, n.z);
      const ax = Math.abs(n.x), ay = Math.abs(n.y), az = Math.abs(n.z);
      if (ax >= ay && ax >= az) B.uv.push(v.z, v.y);
      else if (ay >= az) B.uv.push(v.x, v.z);
      else B.uv.push(v.x, v.y);
    }
    B.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  if (E) {
    const L = [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4], [0, 4], [1, 5], [2, 6], [3, 7]];
    for (const [a, b] of L) {
      const A = corners[a], Bq = corners[b];
      E.push(A.x, A.y, A.z, Bq.x, Bq.y, Bq.z);
    }
  }
}

export function emptyBucket() {
  return { p: [], n: [], uv: [], idx: [] };
}

export function bucketToGeometry(B, extra) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(B.p, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(B.n, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(B.uv, 2));
  if (extra && extra.color) g.setAttribute('color', new THREE.Float32BufferAttribute(extra.color, 3));
  g.setIndex(B.idx);
  return g;
}

// 给一段几何体加顶点色（书脊、陶罐之类，一次画完几十万个面）
export function tintBucket(B, hex) {
  B.color ??= [];
  const c = new THREE.Color(hex);
  const n = B.p.length / 3;
  for (let i = 0; i < n; i++) B.color.push(c.r, c.g, c.b);
}
