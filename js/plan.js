// 死潮档案馆 · Arxiu de la Marea Morta
//
// 全部尺寸单位是米。平面坐标 (x, n)：x 向东，n 向北，从围墙外皮量起。
// 在 three.js 里 z = -n，所以「向北走」就是朝 -z 走，正是相机默认朝向。
// 楼层标高 y = 0 是室内地面，y < 0 是纸/场地。

export const PAPER = '#eee9dd';
export const INK = '#191a1d';

export const GROUND_Y = -0.18; // 场地（纸）标高
export const BASE_Y = -0.16; // 楼板底
export const CUT_PLAN = 1.2; // 建筑平面图的剖切高度
export const CUT_OPEN = 7.6; // 高过最高屋脊：不再剖切
export const EYE = 1.62;

export const WALL = 0.45; // 内墙厚
export const OUTER = 0.55; // 外墙厚

// 中庭：8.4 × 10.85
export const COURT = { x0: -4.2, x1: 4.2, n0: 0.55, n1: 11.4, h: 3.35 };

// 后馆：四个展厅排成一条穿堂轴线
export const BAR = { x0: -4.2, x1: 4.2, n0: 11.4 };

export const ROOMS = [
  { key: 'maps', name: '舆图厅', latin: 'Sala de Mapes', count: '1 486 件', n0: 11.85, n1: 18.85, h: 5.2, dir: [0, 1] },
  { key: 'man', name: '手稿厅', latin: 'Sala de Manuscrits', count: '3 214 件', n0: 19.3, n1: 26.3, h: 4.0, dir: [0, 1] },
  { key: 'print', name: '印本厅', latin: 'Sala d\'Impresos', count: '2 058 件', n0: 26.75, n1: 33.75, h: 6.6, dir: [0, 1] },
  { key: 'img', name: '影像厅', latin: 'Sala d\'Imatges', count: '4 372 件', n0: 34.2, n1: 41.2, h: 3.6, dir: [0, 1] },
];

for (const r of ROOMS) {
  r.x0 = BAR.x0;
  r.x1 = BAR.x1;
  r.wall0 = r.n0 - WALL; // 它的南墙（也是前一间的北墙）
  r.wall1 = r.n1 + WALL;
}

// 门洞：居中，宽 1.72，高 2.68
export const DOOR_W = 0.86; // 半宽
export const DOOR_H = 2.68;

export const BACK_N = ROOMS[ROOMS.length - 1].n1 + WALL; // 41.65
export const TERRACE = { x0: -4.2, x1: 4.2, n0: BACK_N, n1: 47.2, h: 2.6 };
export const FORE = { x0: -16.0, x1: 16.0, n0: -14.0, n1: 0 };

// 两翼：低矮的单层附楼，中间是通高的展厅。总宽 18.8 m。
export const W0 = -9.4, W1 = 9.4; // 总外皮
export const WI0 = -8.85, WI1 = 8.85; // 侧翼内墙外皮
export const RANGE_H = 3.0;

// 附楼里的房间。只有平面图上看得到，镜头不进去；但门是开着的，
// 走在展厅里能瞥见里面。它们跟着相邻展厅一起变成真材料。
export const SIDE_ROOMS = [
  { key: 'porchW', name: '门房', latin: 'Porteria', x0: -8.85, x1: -4.65, n0: 0.55, n1: 11.4, h: RANGE_H },
  { key: 'shopE', name: '书店', latin: 'Llibreria', x0: 4.65, x1: 8.85, n0: 0.55, n1: 11.4, h: RANGE_H },
  { key: 'stackW', name: '西书库', latin: 'Dipòsit', x0: -8.85, x1: -4.65, n0: 11.85, n1: 26.3, h: RANGE_H },
  { key: 'officeE', name: '办公室', latin: 'Oficina', x0: 4.65, x1: 8.85, n0: 11.85, n1: 26.3, h: RANGE_H },
  { key: 'workW', name: '修复室', latin: 'Restauració', x0: -8.85, x1: -4.65, n0: 26.75, n1: 41.65, h: RANGE_H },
  { key: 'stackE', name: '东书库', latin: 'Dipòsit', x0: 4.65, x1: 8.85, n0: 26.75, n1: 41.65, h: RANGE_H },
];

// 每个展厅的窗都开在侧翼屋顶以上（高侧窗），所以屋里既有直射光，
// 又不会对着隔壁房间的墙。
export const WINDOWS = {
  maps: { n0: 13.0, n1: 17.0, y0: 3.15, y1: 4.95, mull: [14.35, 15.7] },
  man: { n0: 21.3, n1: 23.3, y0: 3.1, y1: 3.9, mull: [] },
  print: { n0: 29.0, n1: 31.7, y0: 3.35, y1: 6.15, mull: [30.35] },
  img: { n0: 35.9, n1: 38.1, y0: 3.05, y1: 3.55, mull: [] },
};

// 展馆的空间序列。着色器按这个顺序判断每个像素属于哪一间，
// 每一间有自己的「材质推进波前」。
export const SPACES = [
  { key: 'court', name: '中庭', latin: 'El Pati', x0: COURT.x0, x1: COURT.x1, n0: COURT.n0, n1: COURT.n1, ceil: 12.0, dir: [0, 1] },
  ...ROOMS.map((r) => ({ key: r.key, name: r.name, latin: r.latin, x0: r.x0, x1: r.x1, n0: r.n0, n1: r.n1, ceil: r.h, dir: r.dir })),
  ...SIDE_ROOMS.map((r) => ({ key: r.key, name: r.name, latin: r.latin, x0: r.x0, x1: r.x1, n0: r.n0, n1: r.n1, ceil: r.h, dir: [0, 1] })),
];

// 室外（走道、屋顶、树、远处）：不在任何空间里的像素都归它。
export const OUT_SWEEP = { ox: 0, oz: 18, dx: 0, dz: -1, len: 66 };

export const PROJECT = {
  name: '死潮档案馆',
  latin: 'Arxiu de la Marea Morta',
  place: 'Cala Serena · Mallorca',
  drawing: '首层复测平面',
  sheet: 'A-101',
  scale: '1:100',
  date: '2026.11',
  cut: '+1.20 m',
};

// 太阳：午后，西南偏西，高度 42°。
export const SUN_ELEV = 42;
export const SUN_AZ = 246; // 从正北顺时针度数：西南偏西

// 某个点属于哪一间。'out' 是室外（街、屋顶、树、后园）。
export function spaceAt(x, n, y) {
  if (x > COURT.x0 && x < COURT.x1 && n > COURT.n0 && n < COURT.n1 && y < COURT.h) return 'court';
  for (const r of ROOMS) {
    if (x > r.x0 && x < r.x1 && n > r.n0 && n < r.n1 && y < r.h) return r.key;
  }
  for (const r of SIDE_ROOMS) {
    if (x > r.x0 && x < r.x1 && n > r.n0 && n < r.n1 && y < r.h) return r.key;
  }
  return 'out';
}

export function roomByKey(key) {
  return ROOMS.find((r) => r.key === key);
}
