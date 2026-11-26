// 每一样表面都有两副面孔，一个着色器负责在两者之间过渡。
//
//   ink      平涂的纸色，不受光。加上黑色轮廓线，就是一张线稿。
//   material 真的东西：有贴图、有光、有影子。
//
// 一个像素拿到哪一副面孔，取决于它所在的房间，以及那间房的「推进波前」走到了哪。
// 墙体实体永远从反面看是黑的，这就是平面上那些实心黑墙的来历。

import * as THREE from 'three';
import { PAPER, INK, SPACES, OUT_SWEEP } from './plan.js';

// ---- 剖切 ----
// 所有材质共用的一个水平面：保留 constant 以下的部分。
export const CUT = new THREE.Plane(new THREE.Vector3(0, -1, 0), 1.2);

// ---- 每间房的推进波前 ----
const raw = (hex) => new THREE.Color().setStyle(hex, THREE.LinearSRGBColorSpace);
const IDLE = -1e4;
const SOFT = 1.15;

const sweepOf = (r) => {
  const dx = r.dir[0], dz = -r.dir[1];
  const ox = dx > 0 ? r.x0 : dx < 0 ? r.x1 : (r.x0 + r.x1) / 2;
  const oz = dz < 0 ? -r.n0 : dz > 0 ? -r.n1 : -(r.n0 + r.n1) / 2;
  return { ox, oz, dx, dz, len: Math.abs(dx) * (r.x1 - r.x0) + Math.abs(dz) * (r.n1 - r.n0) };
};
const SW = SPACES.map(sweepOf);
const NR = SPACES.length;

export const U = {
  uPaper: { value: raw(PAPER) },
  uInkCol: { value: raw(INK) },
  uRoomBox: { value: SPACES.map((r) => new THREE.Vector4(r.x0, -r.n1, r.x1, -r.n0)) },
  uRoomSweep: { value: SW.map((s) => new THREE.Vector4(s.ox, s.oz, s.dx, s.dz)) },
  uRoomState: { value: SPACES.map((r) => new THREE.Vector2(IDLE, r.ceil)) },
  uOutSweep: { value: new THREE.Vector4(OUT_SWEEP.ox, OUT_SWEEP.oz, OUT_SWEEP.dx, OUT_SWEEP.dz) },
  uOutFront: { value: IDLE },
  uOutLen: { value: OUT_SWEEP.len },
  uSoft: { value: SOFT },
  uInkTone: { value: 0.09 },
};

// 每个房间一块裁剪面：把推进波前之后（还没铺到的）墨线切掉。
export const SWEEP_PLANES = {};
SPACES.forEach((r, i) => {
  SWEEP_PLANES[r.key] = new THREE.Plane(new THREE.Vector3(SW[i].dx, 0, SW[i].dz), 1e4);
});
export const SWEEP_PLANES_OUT = new THREE.Plane(new THREE.Vector3(OUT_SWEEP.dx, 0, OUT_SWEEP.dz), 1e4);

// t: 0 = 线稿，1 = 全是真材料
export function setRoomReveal(key, t) {
  const i = SPACES.findIndex((r) => r.key === key);
  if (i < 0) return;
  const s = SW[i];
  const front = t <= 0 ? IDLE : -0.5 + t * (s.len + SOFT + 1.0);
  U.uRoomState.value[i].x = front;
  SWEEP_PLANES[key].constant = -(s.ox * s.dx + s.oz * s.dz + front);
}

export function setOutReveal(t) {
  const o = OUT_SWEEP;
  const front = t <= 0 ? IDLE : -1.0 + t * (o.len + 4.0);
  U.uOutFront.value = front;
  SWEEP_PLANES_OUT.constant = -(o.ox * o.dx + o.oz * o.dz + front);
}

const DECL = /* glsl */ `
#define NR ${NR}
varying vec3 vWp;
varying vec3 vWn;
uniform vec3 uPaper;
uniform vec3 uInkCol;
uniform vec4 uRoomBox[NR];
uniform vec4 uRoomSweep[NR];
uniform vec2 uRoomState[NR];
uniform vec4 uOutSweep;
uniform float uOutFront;
uniform float uSoft;
uniform float uInkTone;
uniform float uBackInk;
uniform float uGlass;
uniform float uSat;
uniform vec3 uTint;
uniform vec3 uMean;
uniform float uContrast;
uniform float uAO;
uniform float uTone;      // 自发光/灯具用：不要被墨色覆盖

int roomOf(vec3 q) {
  for (int i = 0; i < NR; i++) {
    vec4 b = uRoomBox[i];
    if (q.x > b.x && q.x < b.z && q.z > b.y && q.z < b.w && q.y < uRoomState[i].y + 0.1) return i;
  }
  return -1;
}
// 1 = 线稿，0 = 真材料
float inkOf(vec3 q, int r) {
  vec4 s = r < 0 ? uOutSweep : uRoomSweep[r];
  float f = r < 0 ? uOutFront : uRoomState[r].x;
  float d = dot(q.xz - s.xy, s.zw);
  return smoothstep(f - uSoft, f, d);
}
// 假的环境光遮蔽：靠近自己房间的墙、地、顶时略暗一点
float roomAO(vec3 p, vec3 nn, int r) {
  if (r < 0) return 1.0;
  vec4 b = uRoomBox[r];
  float top = uRoomState[r].y;
  float R = 1.15;
  float occ = 0.0;
  occ += (1.0 - abs(nn.x)) * (exp(-max(p.x - b.x - 0.12, 0.0) / R) + exp(-max(b.z - 0.12 - p.x, 0.0) / R));
  occ += (1.0 - abs(nn.z)) * (exp(-max(p.z - b.y - 0.12, 0.0) / R) + exp(-max(b.w - 0.12 - p.z, 0.0) / R));
  occ += (1.0 - abs(nn.y)) * (exp(-max(p.y - 2.0, 0.0) / R) + exp(-max(top - p.y, 0.0) / R));
  return clamp(1.0 - uAO * occ, 0.25, 1.0);
}
`;

const VERT_DECL = /* glsl */ `
varying vec3 vWp;
varying vec3 vWn;
`;
const VERT_MAIN = /* glsl */ `
vWp = (modelMatrix * vec4(transformed, 1.0)).xyz;
vWn = normalize(mat3(modelMatrix) * objectNormal);
`;

// 贴图调色：向这张图的平均色收一点，降饱和，再乘一个色偏
const GRADE = /* glsl */ `
{
  vec3 c = uMean + (diffuseColor.rgb - uMean) * uContrast;
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  diffuseColor.rgb = max(mix(vec3(l), c, uSat), 0.0) * uTint;
}
`;

const AO = /* glsl */ `
{
  vec3 nnA = normalize(vWn) * (gl_FrontFacing ? 1.0 : -1.0);
  vec3 qA = vWp + nnA * 0.03;
  float rao = roomAO(vWp, nnA, roomOf(qA));
  reflectedLight.indirectDiffuse *= rao;
  reflectedLight.indirectSpecular *= rao;
  reflectedLight.directDiffuse *= mix(1.0, rao, 0.4);
}
`;

const INKMIX = /* glsl */ `
{
  vec3 nnI = normalize(vWn) * (gl_FrontFacing ? 1.0 : -1.0);
  vec3 qI = vWp + nnI * 0.03;
  float ink = inkOf(qI, roomOf(qI));
  ink *= (1.0 - uTone);
  if (uGlass > 0.5) {
    gl_FragColor.a *= (1.0 - ink);
  } else if (uBackInk > 0.5 && !gl_FrontFacing) {
    gl_FragColor.rgb = uInkCol;
  } else {
    vec3 wash = uPaper * (1.0 - uInkTone * (abs(nnI.x) + 0.55 * abs(nnI.z)));
    gl_FragColor.rgb = mix(gl_FragColor.rgb, wash, ink);
  }
}
`;

// 把一个 MeshStandardMaterial 变成懂墨线的材质。
export function inkAware(material, { backInk = false, glass = false, sat = 1, tint = [1, 1, 1], mean = [0.5, 0.5, 0.5], contrast = 1, ao = 0.3, tone = 0 } = {}) {
  material.side = THREE.DoubleSide;
  material.clippingPlanes = [CUT];
  material.polygonOffset = true;
  material.polygonOffsetFactor = 1;
  material.polygonOffsetUnits = 1;
  const own = {
    uBackInk: { value: backInk ? 1 : 0 },
    uGlass: { value: glass ? 1 : 0 },
    uSat: { value: sat },
    uTint: { value: new THREE.Vector3(...tint) },
    uMean: { value: new THREE.Vector3(...mean) },
    uContrast: { value: contrast },
    uAO: { value: ao },
    uTone: { value: tone },
  };
  material.userData.ink = own;
  material.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U, own);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\n' + VERT_DECL)
      .replace('#include <fog_vertex>', '#include <fog_vertex>\n' + VERT_MAIN);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\n' + DECL)
      .replace('#include <map_fragment>', '#include <map_fragment>\n' + GRADE)
      .replace('#include <aomap_fragment>', '#include <aomap_fragment>\n' + AO)
      .replace('#include <dithering_fragment>', '#include <dithering_fragment>\n' + INKMIX);
  };
  material.customProgramCacheKey = () => 'ink|' + (backInk ? 'B' : '') + (glass ? 'G' : '') + (tone ? 'T' : '') + (material.vertexColors ? 'V' : '');
  return material;
}

// ---- 贴图 ----
const loader = new THREE.TextureLoader();
const pending = [];
let maxAniso = 8;
let loaded = 0;
let total = 0;
export const setAnisotropy = (n) => (maxAniso = n);
export const loadProgress = () => (total ? loaded / total : 0);

export const TEX_BASE = 'assets/tex/';

function tex(slug, kind, { size = 1, rot = 0, srgb = false } = {}) {
  const t = new THREE.Texture();
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(1 / size, 1 / size);
  t.rotation = rot;
  t.anisotropy = maxAniso;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  total++;
  pending.push(
    loader.loadAsync(`${TEX_BASE}${slug}/${kind}.webp`).then((src) => {
      t.image = src.image;
      t.needsUpdate = true;
      loaded++;
    }).catch((e) => {
      console.warn('texture failed', slug, kind, e);
      loaded++;
    })
  );
  return t;
}
export const texturesReady = () => Promise.all(pending);

function pbr(slug, { size = 1, rot = 0, normalScale = 1, roughness = 1, ...ink } = {}) {
  const m = new THREE.MeshStandardMaterial({
    map: tex(slug, 'diff', { size, rot, srgb: true }),
    normalMap: tex(slug, 'nor', { size, rot }),
    roughnessMap: tex(slug, 'rough', { size, rot }),
    roughness,
    metalness: 0,
  });
  m.normalScale.set(normalScale, normalScale);
  return inkAware(m, ink);
}

const flat = (color, { roughness = 0.8, metalness = 0, emissive = 0x000000, emissiveIntensity = 1, ...ink } = {}) =>
  inkAware(new THREE.MeshStandardMaterial({ color, roughness, metalness, emissive, emissiveIntensity }), ink);

// ---- 程序生成的小图：窗外的光、地上的柔影 ----
function radialTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(64, 64, 2, 64, 64, 62);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.55, 'rgba(255,255,255,0.55)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// 地上的柔和接触影。只在房间已经变成真材料的地方出现。
export function contactShadowMaterial(strength = 0.5) {
  const tex0 = radialTexture();
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
    uniforms: {
      ...U,
      uMap: { value: tex0 },
      uStrength: { value: strength },
      uBackInk: { value: 0 }, uGlass: { value: 0 }, uSat: { value: 1 },
      uTint: { value: new THREE.Vector3(1, 1, 1) }, uMean: { value: new THREE.Vector3(0.5, 0.5, 0.5) },
      uContrast: { value: 1 }, uAO: { value: 0 }, uTone: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWp; varying vec3 vWn; varying vec2 vUv;
      void main() {
        vUv = uv;
        vWp = (modelMatrix * vec4(position, 1.0)).xyz;
        vWn = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * vec4(vWp, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      ${DECL}
      varying vec2 vUv;
      uniform sampler2D uMap;
      uniform float uStrength;
      void main() {
        vec3 q = vWp + normalize(vWn) * 0.03;
        float ink = inkOf(q, roomOf(q));
        float a = texture2D(uMap, vUv).a;
        gl_FragColor = vec4(0.04, 0.028, 0.018, a * a * uStrength * (1.0 - ink));
      }`,
  });
}

// ---- 天穹：一开始是一张纸，镜头落下来以后变成地中海的天 ----
export function skyMaterial({ paper, horizon, zenith, sun }) {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uPaper: { value: new THREE.Color(paper) },
      uHorizon: { value: new THREE.Color(horizon) },
      uZenith: { value: new THREE.Color(zenith) },
      uSun: { value: new THREE.Vector3(...sun) },
      uSunCol: { value: new THREE.Color('#fff1d2') },
      uMix: { value: 1 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = position;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vDir;
      uniform vec3 uPaper, uHorizon, uZenith, uSunCol, uSun;
      uniform float uMix;
      void main() {
        vec3 d = normalize(vDir);
        float h = clamp(d.y, -1.0, 1.0);
        vec3 sky = mix(uHorizon, uZenith, pow(clamp(h, 0.0, 1.0), 0.62));
        sky = mix(sky, uHorizon * 0.94, clamp(-h * 3.2, 0.0, 1.0));
        float sd = max(dot(d, normalize(uSun)), 0.0);
        sky += uSunCol * pow(sd, 320.0) * 2.2;
        sky += uSunCol * pow(sd, 7.0) * 0.30;
        sky += uSunCol * pow(sd, 2.0) * 0.05;
        gl_FragColor = vec4(mix(sky, uPaper, uMix), 1.0);
      }`,
  });
}

// ---- 材质表 ----
// mean 是贴图的平均色（线性空间），用来把贴图的对比压回设计好的色调。
export function makeMaterials() {
  const M = {};

  // 外墙：刷白石灰
  M.whitewash = pbr('white_rough_plaster', { size: 4.8, normalScale: 0.4, roughness: 0.95, mean: [0.62, 0.6, 0.56], contrast: 0.24, sat: 0.2, tint: [1.34, 1.32, 1.26], backInk: true });
  // 室内：暖的石灰砂浆
  M.plaster = pbr('plastered_wall', { size: 3.0, normalScale: 0.3, roughness: 0.95, mean: [0.56, 0.5, 0.42], contrast: 0.55, sat: 0.26, tint: [1.3, 1.27, 1.2], backInk: true });
  M.plasterWarm = pbr('plastered_wall', { size: 2.6, normalScale: 0.35, roughness: 0.95, mean: [0.56, 0.5, 0.42], contrast: 0.6, sat: 0.42, tint: [1.24, 1.13, 1.0], backInk: true });
  // 影像厅：压得很低的海绿灰泥
  M.plasterDeep = pbr('plastered_wall', { size: 2.6, normalScale: 0.4, roughness: 0.97, mean: [0.56, 0.5, 0.42], contrast: 0.5, sat: 0.3, tint: [0.72, 0.82, 0.78], backInk: true });

  // 地面：赤陶方砖
  M.floor = pbr('terracotta_floor_tiles', { size: 2.6, normalScale: 0.55, roughness: 0.74, mean: [0.30, 0.16, 0.11], contrast: 0.72, sat: 0.9, tint: [1.42, 1.1, 0.86] });
  // 石地面 / 门槛 / 台面
  M.stoneFloor = pbr('marble_01', { size: 2.2, normalScale: 0.35, roughness: 0.55, mean: [0.44, 0.42, 0.39], contrast: 0.9, sat: 0.3, tint: [1.28, 1.24, 1.16] });
  // 粗石：门廊、喷泉、柱子
  M.stone = pbr('rustic_stone_wall', { size: 1.6, normalScale: 0.8, roughness: 0.9, mean: [0.36, 0.33, 0.28], contrast: 0.8, sat: 0.35, tint: [1.36, 1.3, 1.19] });
  // 细石（雕刻件）
  M.stoneCut = pbr('marble_01', { size: 1.4, normalScale: 0.28, roughness: 0.62, mean: [0.44, 0.42, 0.39], contrast: 0.95, sat: 0.22, tint: [1.36, 1.3, 1.2] });

  // 木：浅色橡木（桌、梯、门）
  M.oak = pbr('white_oak_veneer', { size: 1.1, normalScale: 0.5, roughness: 0.72, mean: [0.36, 0.25, 0.15], contrast: 1.0, sat: 0.9, tint: [1.24, 1.2, 1.12], backInk: true });
  M.oakDark = pbr('white_oak_veneer', { size: 1.1, normalScale: 0.55, roughness: 0.78, mean: [0.36, 0.25, 0.15], contrast: 1.0, sat: 0.8, tint: [0.72, 0.6, 0.48] });
  // 家具：木纹顺着走
  M.oakLong = pbr('white_oak_veneer', { size: 1.1, rot: Math.PI / 2, normalScale: 0.5, roughness: 0.7, mean: [0.36, 0.25, 0.15], contrast: 1.0, sat: 0.9, tint: [1.18, 1.13, 1.05] });

  // 皮
  M.leather = pbr('brown_leather', { size: 0.65, normalScale: 0.9, roughness: 0.62, mean: [0.16, 0.07, 0.03], contrast: 1.0, sat: 0.75, tint: [2.0, 1.85, 1.55] });
  // 砾石庭院
  M.gravel = pbr('gravel_floor_02', { size: 3.4, normalScale: 0.9, roughness: 0.95, mean: [0.42, 0.38, 0.32], contrast: 0.8, sat: 0.3, tint: [1.3, 1.24, 1.12] });
  // 屋瓦（从上面看是赤陶的屋顶）
  M.roofTiles = pbr('clay_roof_tiles', { size: 1.5, normalScale: 1.0, roughness: 0.85, mean: [0.3, 0.24, 0.19], contrast: 0.95, sat: 0.5, tint: [1.3, 1.1, 0.94] });

  M.book = flat(0xffffff, { roughness: 0.86, vertexColors: true, sat: 1 });
  M.paper = flat(0xf2ecdd, { roughness: 0.92 });
  M.paperAged = flat(0xe6dbbe, { roughness: 0.94 });
  M.linen = flat(0xcfc4ab, { roughness: 0.95 });
  M.bronze = flat(0x9c7343, { roughness: 0.42, metalness: 0.45 });
  M.brass = flat(0xd0a869, { roughness: 0.36, metalness: 0.35 });
  M.iron = flat(0x35332e, { roughness: 0.66, metalness: 0.3 });
  M.ceramic = flat(0x2c2723, { roughness: 0.5 });
  M.ceramicSand = flat(0xd8c3a0, { roughness: 0.82 });
  M.terracotta = flat(0xa65a3e, { roughness: 0.9 });
  M.green = flat(0x53613a, { roughness: 0.95 });
  M.greenDeep = flat(0x3d4b2c, { roughness: 0.95 });
  M.trunk = flat(0x5a4b3a, { roughness: 0.95 });
  M.lamp = flat(0xfff2d8, { roughness: 0.5, emissive: 0xffc98a, emissiveIntensity: 4.0, tone: 1 });
  M.lampCool = flat(0xe9f0ff, { roughness: 0.5, emissive: 0xcfe0ff, emissiveIntensity: 2.2, tone: 1 });
  M.generic = flat(0xcdc5b6, { roughness: 0.9 });
  M.ceiling = flat(0xece6d8, { roughness: 1 });
  M.dark = flat(0x3a352e, { roughness: 0.9 });

  M.glass = inkAware(
    new THREE.MeshPhysicalMaterial({ color: 0xdca, roughness: 0.06, metalness: 0, transparent: true, opacity: 0.18, depthWrite: false, envMapIntensity: 1.3 }),
    { glass: true, ao: 0 }
  );
  M.glass.color.setHex(0xd9e4dc);
  M.glass.polygonOffset = false;

  M.water = inkAware(
    new THREE.MeshPhysicalMaterial({ color: 0x5d8a84, roughness: 0.04, metalness: 0.0, transparent: true, opacity: 0.82, envMapIntensity: 2.6 }),
    { ao: 0 }
  );
  M.water.polygonOffset = false;
  M.water.depthWrite = true;

  return M;
}
