// 相机路径：一个滚动进度 s (0..1) 的函数。
//
// 整页只有一台透视相机。在图纸上，它离房子 1 600 m，用 2° 的镜头，
// 把透视压到几乎没有，模型就读成了一张图。下落的过程中镜头一点点打开、
// 距离同步缩短，所以永远不会「切」一下。
//
//   0.00 - 0.05  图纸（正上方，2°）
//   0.05 - 0.25  起墙（镜头后仰，剖切面上升）
//   0.25 - 0.40  下落（屋盖合拢，镜头落到街上）
//   0.40 - 0.52  走近大门，穿过拱门
//   0.52 - 0.66  中庭（可停）
//   0.66 - 0.79  舆图厅
//   0.79 - 0.90  手稿厅
//   0.90 - 0.965 印本厅
//   0.965- 1.00  影像厅，最后看向北窗外的海

import { CUT_PLAN, CUT_OPEN, EYE, SPACES } from './plan.js';

const io = (t) => t * t * (3 - 2 * t);
const io5 = (t) => t * t * t * (t * (t * 6 - 15) + 10);
const lin = (t) => t;
const clamp01 = (t) => Math.min(1, Math.max(0, t));
const rad = Math.PI / 180;

// keys: [s, value, ease into this key]
function track(keys) {
  return (s) => {
    if (s <= keys[0][0]) return keys[0][1];
    for (let i = 1; i < keys.length; i++) {
      if (s <= keys[i][0]) {
        const t = (s - keys[i - 1][0]) / (keys[i][0] - keys[i - 1][0]);
        const e = (keys[i][2] ?? lin)(t);
        return keys[i - 1][1] + (keys[i][1] - keys[i - 1][1]) * e;
      }
    }
    return keys[keys.length - 1][1];
  };
}

// 一条不会过头、首尾静止的单调曲线（三次 Hermite，单调插值）。
// 用脚走路时用它，步速不会突然停住。
function glide(keys) {
  const n = keys.length;
  const xs = keys.map((k) => k[0]), ys = keys.map((k) => k[1]);
  const d = [], m = new Array(n).fill(0);
  for (let i = 0; i < n - 1; i++) d.push((ys[i + 1] - ys[i]) / (xs[i + 1] - xs[i]));
  for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (2 * d[i - 1] * d[i]) / (d[i - 1] + d[i]);
  return (s) => {
    if (s <= xs[0]) return ys[0];
    if (s >= xs[n - 1]) return ys[n - 1];
    let i = 0;
    while (s > xs[i + 1]) i++;
    const h = xs[i + 1] - xs[i], t = (s - xs[i]) / h;
    const t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * ys[i] + (t3 - 2 * t2 + t) * h * m[i] + (-2 * t3 + 3 * t2) * ys[i + 1] + (t3 - t2) * h * m[i + 1];
  };
}

export const STOPS = { sheetEnd: 0.05, liftEnd: 0.25, landed: 0.4, end: 1 };

// 一趟走到底的路线。n 是向北的距离。
// 一趟走到底的路线。每一行：进度 s、向北的 n、横向 x、偏航（+往西）、俯仰（+抬头）、镜头加宽。
// 走在长桌的一侧，不贴着桌子走；进门前回到中轴。
const WALK = [
  [0.400, -12.4, 0.35, 0, 0, 0],
  [0.445, -8.4, 0.18, 0, 0, 0],
  [0.475, -4.6, 0.05, 0, 0, 0],
  [0.492, -1.6, -0.05, -2, 0, 1],
  [0.505, 0.9, -0.15, 3, -1, 3],
  [0.518, 2.0, -0.35, 9, 2, 6],
  [0.532, 2.45, -0.55, 17, 7, 8],
  [0.558, 2.9, -0.45, -13, 5, 8],
  [0.582, 3.15, -0.25, 5, 2, 7],
  [0.600, 4.2, 0.95, -14, -1, 7],
  [0.614, 5.3, 1.82, -22, -4, 6],
  [0.632, 6.5, 1.75, -12, 2, 6],
  [0.652, 8.9, 0.75, -2, 12, 5],
  [0.672, 10.9, 0.12, 0, 6, 3],
  [0.688, 11.6, 0.05, 0, 2, 1],
  [0.705, 12.75, 0.35, -8, 0, 0],
  [0.722, 13.9, 1.15, -26, -16, 0],
  [0.740, 14.6, 1.62, 26, -6, 0],
  [0.758, 15.8, 1.52, 34, 14, 0],
  [0.775, 16.9, 1.15, 10, 12, 0],
  [0.790, 18.1, 0.40, 0, 2, 0],
  [0.802, 18.8, 0.05, 0, 0, 0],
  [0.814, 19.9, -0.60, -10, -4, 2],
  [0.832, 21.0, -1.45, -30, -6, 2],
  [0.848, 21.9, -1.72, -26, -8, 2],
  [0.864, 23.4, -1.58, 22, 8, 2],
  [0.878, 24.9, -1.10, 12, 4, 1],
  [0.892, 26.2, -0.30, 0, 0, 0],
  [0.902, 26.7, 0.05, 0, 0, 0],
  [0.914, 27.9, -0.90, -12, 2, 1],
  [0.930, 29.2, -1.95, -30, 8, 2],
  [0.946, 30.2, -2.05, -40, 24, 2],
  [0.960, 31.8, -1.75, 22, 12, 2],
  [0.970, 33.4, -0.70, 8, 14, 1],
  [0.978, 34.5, 0.30, 0, 4, 0],
  [0.986, 35.6, 1.10, -16, 2, 0],
  [0.993, 36.6, 0.95, -22, -2, -2],
  [0.997, 37.4, 0.45, -8, 0, -3],
  [1.000, 39.4, 0.10, 0, 2, -3],
];

const col = (i) => glide(WALK.map((k) => [k[0], k[i]]));

const pn = col(1);
const px = col(2);
const pyaw = col(3);
const ppitch = col(4);
const pfov = col(5);

export function makeRig(aspect) {
  const portrait = aspect < 0.9;
  const fovWalk = portrait ? 76 : aspect < 1.45 ? 64 : 56;
  // 图纸上镜头框住的那块地：F0 米高，(cx, cn) 居中
  const F0 = portrait ? 86 : 65;
  const cn = portrait ? 24.0 : 16.6;
  const cx = portrait ? 0.4 : -12.0;
  const frame = { cx, cn, w: F0 * aspect, h: F0 };

  const L = Math.log, T = (deg) => Math.tan((deg * rad) / 2);
  const DOOR_N = 0.2; // 盯着的那个点：门洞正中偏外
  const REST = 12.4;
  const landFrame = 2 * REST * T(fovWalk);
  const { sheetEnd: s1, liftEnd: s2, landed: s3 } = STOPS;

  // ---- 图纸与起墙 ----
  const early = (t) => 0.5 * io(t) + 0.5 * (1 - (1 - t) * (1 - t));
  const elev = track([[0, 90], [s1, 90], [s2, 33, early], [s3, 0, io]]);
  const fovL = track([[0, L(T(2))], [s1, L(T(2))], [s2, L(T(5.2)), io], [s3, L(T(fovWalk)), io5]]);
  const frmL = track([[0, L(F0)], [s1, L(F0)], [s2, L(portrait ? 58 : 44), io], [s3, L(landFrame), io5]]);
  const tx = track([[0, cx], [s1, cx], [s2, portrait ? 0.8 : -1.6, io], [s3, 0.35, io]]);
  const ty = track([[0, 0], [s1, 0], [s2, 1.25, io], [s3, EYE, io]]);
  const tz = track([[0, -cn], [s1, -cn], [s2, -15.0, io], [s3, -DOOR_N, io]]);
  // 墙先长起来，屋盖在最后一段才合上
  const cut = track([[0, CUT_PLAN], [s1 + 0.01, CUT_PLAN], [s2, 2.25, io], [s3 - 0.09, CUT_OPEN, io5]]);
  const fogN = track([[0, L(3000)], [s2, L(3000)], [s3, L(22), io]]);
  const fogF = track([[0, L(7000)], [s2, L(7000)], [s3, L(96), io]]);

  const outR = track([[0, 0], [0.13, 0], [0.34, 1, io], [1, 1]]);

  function at(sIn) {
    const s = clamp01(sIn);
    const o = { s };
    o.out = outR(s);
    o.cut = cut(s);
    o.fogNear = Math.exp(fogN(s));
    o.fogFar = Math.exp(fogF(s));
    if (s <= s3) {
      const e = elev(s) * rad;
      const tanHalf = Math.exp(fovL(s));
      const dist = Math.exp(frmL(s)) / (2 * tanHalf);
      o.fov = (2 * Math.atan(tanHalf)) / rad;
      o.pitch = -e;
      o.yaw = 0;
      o.x = tx(s);
      o.y = ty(s) + dist * Math.sin(e);
      o.z = tz(s) + dist * Math.cos(e);
      o.dist = dist;
      o.n = -o.z;
    } else {
      const n = pn(s);
      o.fov = fovWalk + pfov(s);
      o.yaw = pyaw(s) * rad;
      o.pitch = ppitch(s) * rad;
      o.x = px(s);
      o.y = EYE;
      o.z = -n;
      o.n = n;
      o.dist = 7;
    }
    // 每间房的材质推进：相机走到哪儿，哪间房就活过来。镜头还在天上时，全是线。
    o.reveal = {};
    for (const sp of SPACES) {
      o.reveal[sp.key] = s <= s3 ? 0 : clamp01((o.n - (sp.n0 - 0.9)) / 2.6);
    }
    // 深度缓冲要紧凑：从极高处看下去，一切都挤在很薄的一层里
    o.near = Math.max(0.07, (o.y - 7.5) * 0.55);
    o.far = Math.max(2400, o.y * 2 + 800);
    return o;
  }

  return { at, frame, portrait, fovWalk };
}
