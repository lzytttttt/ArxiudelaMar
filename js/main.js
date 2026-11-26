// 海隅档案馆：一页纸，滚下去就变成一栋楼。

import * as THREE from 'three';
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';

import { PAPER, INK, GROUND_Y, SUN_ELEV, SUN_AZ, SPACES } from './plan.js';
import {
  CUT, U, makeMaterials, texturesReady, loadProgress,
  setAnisotropy, setRoomReveal, setOutReveal, skyMaterial, contactShadowMaterial,
} from './materials.js';
import { buildArchive, artMaterials, interactives, lights } from './build.js';
import { bucketToGeometry } from './solid.js';
import { buildSheet } from './sheet.js';
import { makeRig } from './rig.js';
import { initUI, uiProgress } from './ui.js';

const params = new URLSearchParams(location.search);
const CAPTURE = params.has('capture');

const errors = (window.__errors = []);
window.addEventListener('error', (e) => errors.push(String(e.message)));
window.addEventListener('unhandledrejection', (e) => errors.push(String(e.reason)));

// ---------------------------------------------------------------------------
// 渲染器
// ---------------------------------------------------------------------------
const canvas = document.getElementById('gl');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', alpha: false });
const coarse = matchMedia('(pointer: coarse)').matches;
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, coarse ? 1.6 : 1.85));
renderer.setSize(window.innerWidth, window.innerHeight, false);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.03;
renderer.localClippingEnabled = true;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.shadowMap.autoUpdate = false;
setAnisotropy(Math.min(8, renderer.capabilities.getMaxAnisotropy()));

const scene = new THREE.Scene();
scene.background = new THREE.Color(PAPER);
scene.fog = new THREE.Fog(new THREE.Color(PAPER), 3000, 7000);

const camera = new THREE.PerspectiveCamera(2, window.innerWidth / window.innerHeight, 1, 6000);
camera.rotation.order = 'YXZ';

// 太阳：方向是光行进的单位向量。方位角从正北顺时针量，z = -n 所以南边是 +z。
const sunEl = (SUN_ELEV * Math.PI) / 180;
const sunAz = (SUN_AZ * Math.PI) / 180;
const sunDir = new THREE.Vector3(-Math.sin(sunAz) * Math.cos(sunEl), -Math.sin(sunEl), Math.cos(sunAz) * Math.cos(sunEl)).normalize();

// ---- 天穹 ----
const skyMat = skyMaterial({
  paper: PAPER,
  horizon: '#e8dcc6',
  zenith: '#5f8fbb',
  sun: [-sunDir.x, -sunDir.y, -sunDir.z],
});
const sky = new THREE.Mesh(new THREE.SphereGeometry(2000, 32, 20), skyMat);
sky.frustumCulled = false;
sky.renderOrder = -10;
scene.add(sky);

// 用天穹烘一张环境贴图，玻璃和金属才有东西可反射
{
  const pm = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  const envMat = skyMat.clone();
  envMat.uniforms.uMix.value = 0;
  envMat.uniforms.uHorizon.value.set('#e6d8bf');
  const dome = new THREE.Mesh(new THREE.SphereGeometry(200, 32, 20), envMat);
  envScene.add(dome);
  scene.environment = pm.fromScene(envScene, 0.02).texture;
  scene.environmentIntensity = 0.75;
  dome.geometry.dispose();
  envMat.dispose();
  pm.dispose();
}

// ---- 这张纸 ----
const paper = new THREE.Mesh(
  new THREE.PlaneGeometry(7000, 7000),
  new THREE.MeshBasicMaterial({ color: PAPER, toneMapped: false, fog: false })
);
paper.rotation.x = -Math.PI / 2;
paper.position.y = GROUND_Y;
scene.add(paper);

// ---- 远处那条海：只在最后穿过影像厅北窗时看得见 ----
let seaMesh = null;
{
  const c = document.createElement('canvas');
  c.width = 16;
  c.height = 256;
  const g = c.getContext('2d');
  const grd = g.createLinearGradient(0, 0, 0, 256);
  grd.addColorStop(0, '#cfdbe0');
  grd.addColorStop(0.42, '#9db4b8');
  grd.addColorStop(0.52, '#4f7378');
  grd.addColorStop(0.7, '#39616a');
  grd.addColorStop(1, '#2c4f58');
  g.fillStyle = grd;
  g.fillRect(0, 0, 16, 256);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  seaMesh = new THREE.Mesh(new THREE.PlaneGeometry(700, 30), new THREE.MeshBasicMaterial({ map: t, fog: false }));
  seaMesh.position.set(0, 6, -240);
  seaMesh.visible = false;
  scene.add(seaMesh);
}

// ---------------------------------------------------------------------------
// 墨线
// ---------------------------------------------------------------------------
const LINE = {
  structure: { w: 1.15, color: INK, cut: true },
  furniture: { w: 0.82, color: INK, cut: true },
  anno: { w: 0.85, color: INK },
  thin: { w: 0.6, color: INK },
  hatch: { w: 0.5, color: '#a8a294' },
  dash: { w: 0.62, color: INK, dashed: true },
};
const lineMats = [];
const planesFor = () => [CUT];

function lines(kind, room, positions) {
  const k = LINE[kind];
  if (!positions || !positions.length) return null;
  const g = new LineSegmentsGeometry();
  g.setPositions(positions);
  const m = new LineMaterial({
    color: new THREE.Color(k.color), linewidth: k.w, worldUnits: false, fog: true, toneMapped: false,
    dashed: !!k.dashed, dashSize: 0.26, gapSize: 0.17,
    clippingPlanes: k.cut ? planesFor(room) : [],
  });
  m.resolution.set(window.innerWidth, window.innerHeight);
  lineMats.push(m);
  const l = new LineSegments2(g, m);
  if (k.dashed) l.computeLineDistances();
  l.frustumCulled = false;
  l.renderOrder = 1;
  return l;
}

// ---------------------------------------------------------------------------
// 楼
// ---------------------------------------------------------------------------
const M = makeMaterials();
Object.assign(M, artMaterials());
M.book.vertexColors = true;
const H = buildArchive(M);
const house = new THREE.Group();
scene.add(house);

const solid = (geo, mat, shadows = true) => {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = shadows;
  m.receiveShadow = shadows;
  house.add(m);
  return m;
};
const FLAT = new Set(['plaque', 'chartTable', 'chartWall', 'folio', 'letter', 'letter2', 'letterBig']);
for (const key in H.shell.geos) solid(H.shell.geos[key], M[key]);
for (const key in H.roof.geos) solid(H.roof.geos[key], M[key]);
for (const key in H.kit.b) {
  const mat = key.split('|')[1];
  const noShadow = mat === 'glass' || mat === 'lamp' || mat === 'lampCool' || FLAT.has(mat) || mat.startsWith('plate');
  const mesh = solid(bucketToGeometry(H.kit.b[key]), M[mat], !noShadow);
  if (mat === 'glass') mesh.renderOrder = 4;
}
for (const room in H.shell.edges) {
  const l = lines('structure', room, H.shell.edges[room]);
  if (l) house.add(l);
}
for (const room in H.roof.edges) {
  const l = lines('structure', room, H.roof.edges[room]);
  if (l) house.add(l);
}
for (const room in H.kit.e) {
  const l = lines('furniture', room, H.kit.e[room]);
  if (l) house.add(l);
}
house.add(H.fore, H.lowWall, ...H.sideWalls);

// ---------------------------------------------------------------------------
// 光
// ---------------------------------------------------------------------------
const sun = new THREE.DirectionalLight(0xffd8a6, 8.4);
sun.target.position.set(0, 0.6, -20);
sun.position.copy(sun.target.position).addScaledVector(sunDir, -95);
sun.castShadow = true;
sun.shadow.mapSize.set(coarse ? 1024 : 2048, coarse ? 1024 : 2048);
Object.assign(sun.shadow.camera, { left: -30, right: 30, top: 44, bottom: -44, near: 20, far: 250 });
sun.shadow.bias = -0.00025;
sun.shadow.normalBias = 0.022;
scene.add(sun, sun.target);
scene.add(new THREE.HemisphereLight(0xd6e6f7, 0xe0cbaa, 1.35));

const roomLights = [];
for (const L of lights()) {
  let light;
  if (L.type === 'point') {
    light = new THREE.PointLight(L.color, 0, L.distance, L.decay ?? 2);
  } else {
    light = new THREE.SpotLight(L.color, 0, L.distance, L.angle, L.penumbra, 2);
    light.target.position.set(...L.target);
    scene.add(light.target);
  }
  light.position.set(...L.pos);
  light.userData.base = L.intensity;
  light.userData.space = L.space;
  scene.add(light);
  roomLights.push(light);
}

// 家具底下的柔和接触影
const contactMat = contactShadowMaterial(0.55);
const contact = (x, n, w, l) => {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, l), contactMat);
  m.rotation.x = -Math.PI / 2;
  m.position.set(x, 0.008, -n);
  m.renderOrder = 2;
  house.add(m);
};
contact(0, 15.35, 2.4, 4.2);
contact(0, 21.35, 1.5, 3.0);
contact(0, 24.05, 1.5, 3.0);
contact(0, 30.35, 2.0, 3.2);
contact(0, 37.3, 2.0, 1.7);
contact(0, 5.55, 3.0, 3.0);

// ---------------------------------------------------------------------------
// 相机、图纸、窗口
// ---------------------------------------------------------------------------
let rig, sheet, sheetGroup, sheetLineGroups = [];
const annoMats = [];

function layout() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, coarse ? 1.6 : 1.85));
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  for (const m of lineMats) m.resolution.set(w, h);
  rig = makeRig(w / h);

  if (sheetGroup) {
    scene.remove(sheetGroup);
    for (const l of sheetLineGroups) { l.geometry.dispose(); l.material.dispose(); }
    sheetLineGroups = [];
    sheet.dispose();
  }
  const pxPerMetre = h / rig.frame.h;
  sheet = buildSheet({
    frame: rig.frame, portrait: rig.portrait,
    labelScale: Math.min(1.3, Math.max(1, 14.5 / pxPerMetre)),
    anisotropy: renderer.capabilities.getMaxAnisotropy(),
    planesFor: (room) => planesFor(room),
  });
  sheetGroup = new THREE.Group();
  sheetGroup.add(sheet.group);
  for (const key in sheet.lines) {
    const [kind, room] = key.split('|');
    const l = lines(kind, room, sheet.lines[key]);
    if (l) { sheetLineGroups.push(l); sheetGroup.add(l); }
  }
  scene.add(sheetGroup);

  annoMats.length = 0;
  sheet.group.traverse((o) => {
    if (o.isMesh && o.material && o.material.transparent && o.userData.sheet === 'anno') annoMats.push(o.material);
  });
}

// ---------------------------------------------------------------------------
// 一帧
// ---------------------------------------------------------------------------
const hud = {
  lens: document.getElementById('hud-lens'),
  height: document.getElementById('hud-height'),
  cut: document.getElementById('hud-cut'),
  space: document.getElementById('hud-space'),
};
const sp = (v) => Math.round(v).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
let last = null;

function draw(s) {
  const o = rig.at(s);
  last = o;
  camera.position.set(o.x, o.y, o.z);
  camera.rotation.set(o.pitch, o.yaw, 0);
  camera.fov = o.fov;
  camera.near = o.near;
  camera.far = o.far;
  camera.updateProjectionMatrix();
  CUT.constant = o.cut;

  sky.position.copy(camera.position);
  skyMat.uniforms.uMix.value = Math.min(1, Math.max(0, (o.y - 3.2) / 42));
  scene.fog.color.copy(new THREE.Color(PAPER)).lerp(new THREE.Color('#e8dcc6'), 1 - skyMat.uniforms.uMix.value);
  scene.fog.near = o.fogNear;
  scene.fog.far = o.fogFar;
  paper.position.set(camera.position.x, GROUND_Y, camera.position.z);

  for (const spc of SPACES) setRoomReveal(spc.key, o.reveal[spc.key]);
  setOutReveal(o.out);
  if (seaMesh) seaMesh.visible = o.reveal.img > 0.25;

  for (const l of roomLights) {
    const t = o.reveal[l.userData.space] || 0;
    l.intensity = l.userData.base * Math.max(0, Math.min(1, (t - 0.15) / 0.7));
  }

  // 平面注记：楼一立起来就淡掉
  const fade = Math.min(1, Math.max(0, (s - 0.255) / 0.1));
  for (const m of annoMats) m.opacity = 1 - fade;
  for (const l of sheetLineGroups) {
    const mm = l.material;
    if (!mm.transparent) { mm.transparent = true; mm.depthWrite = false; }
    mm.opacity = 1 - fade;
    mm.visible = fade < 1;
  }

  renderer.shadowMap.needsUpdate = true;
  renderer.render(scene, camera);

  if (hud.lens) hud.lens.textContent = o.fov.toFixed(1) + '°';
  if (hud.height) {
    const above = o.y - GROUND_Y;
    hud.height.textContent = above > 20 ? sp(above) + ' m' : above.toFixed(2) + ' m';
  }
  if (hud.cut) hud.cut.textContent = o.cut > 5.4 ? '—' : '+' + o.cut.toFixed(2) + ' m';
  if (hud.space) {
    const cur = SPACES.find((p) => o.n > p.n0 && o.n < p.n1);
    hud.space.textContent = s < 0.36 ? '图 纸' : cur ? cur.name : '门 廊';
  }
}

// ---------------------------------------------------------------------------
// 滚动
// ---------------------------------------------------------------------------
const proxy = { s: 0 };
let tl = null;
const CAP = [
  ['#cap-lift', 0.10, 0.26],
  ['#cap-gate', 0.36, 0.47],
  ['#cap-court', 0.50, 0.60],
  ['#cap-maps', 0.69, 0.757],
  ['#cap-man', 0.80, 0.862],
  ['#cap-print', 0.895, 0.948],
  ['#cap-img', 0.962, 1.01],
];
let drawn = -1;
function tick() {
  if (proxy.s !== drawn) {
    drawn = proxy.s;
    draw(drawn);
    uiProgress(drawn, last);
  }
}

async function boot() {
  const T = (k) => { (window.__t ||= {})[k] = Math.round(performance.now()); };
  T('start');
  const loadingEl = document.getElementById('loading');
  const bar = document.getElementById('load-bar');

  await Promise.race([
    Promise.all([
      document.fonts.load('700 40px "Noto Serif SC"').catch(() => {}),
      document.fonts.load('400 20px "IBM Plex Mono"').catch(() => {}),
      document.fonts.load('400 40px "Cormorant Garamond"').catch(() => {}),
    ]),
    new Promise((r) => setTimeout(r, 2600)),
  ]);

  const poll = setInterval(() => {
    if (bar) bar.style.transform = `scaleX(${loadProgress().toFixed(3)})`;
  }, 60);
  await texturesReady();
  clearInterval(poll);
  if (bar) bar.style.transform = 'scaleX(1)';
  T('tex');

  layout();
  T('layout');
  for (const m of Object.values(M)) if (m) m.needsUpdate = true;
  draw(0);
  T('firstdraw');

  tl = gsap.timeline({ paused: true, defaults: { ease: 'none' } });
  tl.to(proxy, { s: 1, duration: 1 }, 0);
  tl.to('#hero', { autoAlpha: 0, y: -40, duration: 0.045 }, 0.03);
  tl.to('#titleblock', { autoAlpha: 0, y: -18, duration: 0.05 }, 0.20);
  const cap = (sel, a, b) => {
    tl.fromTo(sel, { autoAlpha: 0, y: 26 }, { autoAlpha: 1, y: 0, duration: 0.022 }, a);
    if (b < 1) tl.to(sel, { autoAlpha: 0, y: -18, duration: 0.022 }, b);
  };
  for (const [sel, a, b] of CAP) cap(sel, a, b);

  initUI({ rig, items: interactives(), camera, getProgress: () => proxy.s });
  uiProgress(0, last);

  if (CAPTURE) {
    loadingEl.style.display = 'none';
    window.__frame = (s) =>
      new Promise((res) => {
        const max = document.documentElement.scrollHeight - window.innerHeight;
        window.scrollTo(0, s * max);
        tl.progress(s);
        draw(proxy.s);
        uiProgress(proxy.s, last);
        requestAnimationFrame(() => requestAnimationFrame(() => res(true)));
      });
  } else {
    gsap.registerPlugin(ScrollTrigger);
    const lenis = new Lenis({ lerp: 0.085, wheelMultiplier: 0.92, touchMultiplier: 1.5 });
    window.__lenis = lenis;
    lenis.on('scroll', ScrollTrigger.update);
    gsap.ticker.add((t) => lenis.raf(t * 1000));
    gsap.ticker.lagSmoothing(0);
    ScrollTrigger.create({ trigger: '#track', start: 'top top', end: 'bottom bottom', scrub: 0.75, animation: tl });
    gsap.ticker.add(tick);
    gsap.from('#hero h1 .l > span', { yPercent: 108, duration: 1.35, ease: 'expo.out', stagger: 0.11, delay: 0.3 });
    gsap.from('#bar, #hero .eyebrow, #hero .lede, #hero .cue', { autoAlpha: 0, y: 14, duration: 1.1, ease: 'power2.out', stagger: 0.08, delay: 0.55 });
    loadingEl.classList.add('done');
  }

  window.addEventListener('resize', () => {
    layout();
    drawn = -1;
    if (CAPTURE) draw(proxy.s);
  });

  window.__state = () => ({ ...last, errors, calls: renderer.info.render.calls, tris: renderer.info.render.triangles });
  window.__U = U;
  window.__mats = M;
  window.__rigFrame = rig.frame;
  window.__flash = (v) => {
    for (const spc of SPACES) setRoomReveal(spc.key, v);
    setOutReveal(v);
    renderer.render(scene, camera);
  };
  window.__render = () => renderer.render(scene, camera);
  window.__draw = draw;
  window.__progress = () => proxy.s;
  window.__ready = true;
}

boot().catch((e) => {
  errors.push(String(e && e.stack ? e.stack : e));
  console.error(e);
  document.body.classList.add('failed');
  const l = document.getElementById('loading');
  if (l) l.innerHTML = '<span>这段动画需要 WebGL。你的浏览器好像不能画。</span>';
});
