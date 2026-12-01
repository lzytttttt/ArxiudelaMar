// 界面：路线、房间卡、可以点开的物件、阅读面板、目录、艾娜，还有最后一幕。
// 三维那边只管画，这里只管「你看到了什么、能做什么」。

import * as THREE from 'three';
import { ROOMS as CAT, ITEMS, CURATOR, SUGGESTIONS, FINAL_SEQUENCE } from './data/catalog.js';
import { createCurator } from './curator.js';
import * as ART from './art.js';
import { spaceAt } from './plan.js';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const ROOM_BY_KEY = Object.fromEntries(CAT.map((r) => [r.key, r]));
const ITEM_BY_ID = Object.fromEntries(ITEMS.map((i) => [i.id, i]));

// 每间厅在页面上的起止（与 rig 的走位对应）
const ROOM_RANGE = {
  maps: [0.703, 0.797],
  man: [0.802, 0.897],
  print: [0.906, 0.973],
  img: [0.978, 1.002],
};
const NAV = { court: 0.556, maps: 0.737, man: 0.848, print: 0.948, img: 0.988 };

const curator = createCurator();

let api = null;
let state = { room: null, s: 0, status: null };
let hotspots = [];
let openLayer = null;

const clamp01 = (v) => Math.min(1, Math.max(0, v));

// ---------------------------------------------------------------------------
// 勘验进度：读过几件、对上了哪几处。存本地，刷新不丢。
// ---------------------------------------------------------------------------
const STORE_KEY = 'marea-morta.progress.v1';

function loadProgress() {
  const empty = { read: new Set(), clues: new Set() };
  try {
    const raw = JSON.parse(localStorage.getItem(STORE_KEY) || 'null');
    if (!raw || typeof raw !== 'object') return empty;
    return {
      read: new Set(Array.isArray(raw.read) ? raw.read.filter((id) => ITEM_BY_ID[id]) : []),
      clues: new Set(Array.isArray(raw.clues) ? raw.clues.filter((c) => typeof c === 'string') : []),
    };
  } catch (e) {
    return empty;
  }
}

const progress = loadProgress();

function persist() {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify({ read: [...progress.read], clues: [...progress.clues] }));
  } catch (e) { /* 无痕模式 / 本地文件：算了，不存 */ }
}

const readCount = () => progress.read.size;
// 读满六件，或者她已经把最后那句话说出来过，就可以核对最后一张图纸了。
const canFinal = () => readCount() >= 6 || progress.clues.has('T-07');

// ---------------------------------------------------------------------------
// 滚动：跳到一个进度
// ---------------------------------------------------------------------------
function goTo(s) {
  const max = document.documentElement.scrollHeight - window.innerHeight;
  const target = Math.round(s * max);
  if (window.__lenis) {
    window.__lenis.scrollTo(target, { duration: 1.6, easing: (t) => 1 - Math.pow(1 - t, 3) });
  } else {
    window.scrollTo({ top: target, behavior: 'smooth' });
  }
  closeAll();
}

// ---------------------------------------------------------------------------
// 覆盖层的开关
// ---------------------------------------------------------------------------
function lock(on) {
  document.documentElement.classList.toggle('locked', on);
  if (window.__lenis) (on ? window.__lenis.stop() : window.__lenis.start());
}

function show(el) {
  el.hidden = false;
  requestAnimationFrame(() => el.classList.add('on'));
  lock(true);
  openLayer = el;
  document.body.classList.add('panel-open');
}

function hide(el) {
  el.classList.remove('on');
  el.hidden = true;
  if (openLayer === el) openLayer = null;
  lock(false);
  document.body.classList.toggle('panel-open', openLayer !== null);
}

function closeAll() {
  for (const id of ['#reader', '#catalog', '#curator']) {
    const e = $(id);
    if (e && !e.hidden) hide(e);
  }
}

// ---------------------------------------------------------------------------
// 房间卡
// ---------------------------------------------------------------------------
const card = {
  root: null, idx: null, count: null, name: null, latin: null, blurb: null, list: null, read: null, ask: null, key: null,
};

function initCard() {
  card.root = $('#room-card');
  card.idx = $('#rc-idx');
  card.count = $('#rc-count');
  card.name = $('#rc-name');
  card.latin = $('#rc-latin');
  card.blurb = $('#rc-blurb');
  card.list = $('#rc-list');
  card.read = $('#rc-read');
  card.ask = $('#rc-ask');

  card.read.addEventListener('click', () => {
    const item = featuredOf(state.room);
    if (item) openItem(item.id);
  });
  card.ask.addEventListener('click', () => {
    const room = ROOM_BY_KEY[state.room];
    if (!room) return;
    openCurator(`讲讲${room.name}里你最想让我看的那件。`);
  });
}

function featuredOf(key) {
  const list = ITEMS.filter((i) => i.room === key);
  return list.find((i) => i.featured) || list[0];
}

function fillCard(key) {
  const room = ROOM_BY_KEY[key];
  if (!room) return;
  card.key = key;
  card.idx.textContent = '0' + (CAT.findIndex((r) => r.key === key) + 5);
  card.count.textContent = room.count;
  card.name.textContent = room.name;
  card.latin.textContent = room.latin;
  card.blurb.textContent = room.blurb;
  card.list.innerHTML = '';
  for (const h of room.highlights || []) {
    const li = document.createElement('li');
    li.textContent = h;
    card.list.appendChild(li);
  }
  const feat = featuredOf(key);
  card.read.textContent = feat ? '打开这件藏品' : '打开藏品';
}

// ---------------------------------------------------------------------------
// 可以点开的物件：投影到屏幕上的一枚小圆点
// ---------------------------------------------------------------------------
function initHotspots(items) {
  const host = document.createElement('div');
  host.id = 'hotspots';
  document.body.appendChild(host);
  hotspots = items.map((it) => {
    const b = document.createElement('button');
    b.className = 'hs';
    b.type = 'button';
    b.innerHTML = `<i></i><b>${escapeHtml(it.label)}</b><em>${escapeHtml(it.hint || '')}</em>`;
    b.addEventListener('click', () => {
      if (it.kind === 'index') openIndex();
      else openItem(it.item);
    });
    host.appendChild(b);
    return { el: b, it, v: new THREE.Vector3(it.x, it.y, -it.n) };
  });
}

function updateHotspots(st) {
  if (!st || !api) return;
  const w = window.innerWidth, h = window.innerHeight;
  const cam = api.camera;
  const inside = spaceAt(cam.position.x, -cam.position.z, Math.max(0.1, cam.position.y - 1.05));
  for (const hs of hotspots) {
    const { it } = hs;
    const rev = st.reveal ? st.reveal[it.room] : 0;
    const dist = cam.position.distanceTo(hs.v);
    let on = rev > 0.62 && dist < 8.5 && inside === it.room;
    if (on) {
      const p = hs.v.clone().project(cam);
      if (p.z > 1 || p.x < -0.95 || p.x > 0.95 || p.y < -0.95 || p.y > 0.95) on = false;
      else {
        hs.el.style.transform = `translate3d(${((p.x + 1) / 2) * w}px, ${((1 - p.y) / 2) * h}px, 0)`;
        hs.el.style.opacity = String(clamp01((8.5 - dist) / 2.5) * clamp01((rev - 0.6) / 0.3));
      }
    }
    if (!on) hs.el.style.opacity = '0';
    hs.el.classList.toggle('on', on);
  }
}

// ---------------------------------------------------------------------------
// 阅读：图版、检视工具、正文
// ---------------------------------------------------------------------------

// 六张底片的时间与潮位（对应 plate0~plate5）
const PLATE_FRAMES = [
  { seed: 1, t: '21:10', d: '+0.18 m' },
  { seed: 2, t: '22:00', d: '-0.05 m' },
  { seed: 3, t: '22:45', d: '-0.26 m' },
  { seed: 4, t: '23:20', d: '-0.39 m' },
  { seed: 5, t: '23:45', d: '-0.42 m' },
  { seed: 6, t: '23:55', d: 'MF-41' },
];

// 哪几件藏品有自己的图版（其余走通用图版）
function buildPlate(item) {
  const spec = { canvas: null, frames: null, tools: [], note: item.id };
  try {
    if (item.id === 'MP-026') {
      spec.canvas = ART.tableChartTexture().image;
      spec.tools = ['zoom'];
      spec.note = 'CALA SERENA · FONS NORD';
    } else if (item.id === 'MP-063') {
      spec.canvas = ART.wallChartTexture().image;
      spec.tools = ['zoom'];
      spec.note = 'M-5 · 第 2 柜 · 抽屉 6';
    } else if (item.id === 'MN-031') {
      spec.canvas = ART.letterTexture(31, { puzzle: true }).image;
      spec.tools = ['zoom'];
      spec.note = 'MN-3 · 第 1 柜 · 函 19';
    } else if (item.id === 'PR-046') {
      spec.canvas = ART.folioTexture(9).image;
      spec.tools = ['zoom', 'mirror'];
      spec.note = 'P-4 · 第 3 柜 · 函 14';
    } else if (item.id === 'IM-045') {
      spec.frames = PLATE_FRAMES.map((f) => ({ ...f, canvas: ART.plateTexture(f.seed).image }));
      spec.canvas = spec.frames[spec.frames.length - 1].canvas;
      spec.tools = ['zoom', 'light'];
      spec.note = 'I-3 · 第 4 柜 · 盒 7';
    } else {
      const seed = (parseInt(String(item.id).replace(/\D/g, ''), 10) || 3) % 90;
      if (item.object === 'chart') spec.canvas = ART.chartTexture(seed + 2, { label: item.title.slice(0, 22).toUpperCase(), sub: item.date }).image;
      else if (item.object === 'letter') spec.canvas = ART.letterTexture(seed + 1, { lines: 20 }).image;
      else if (item.object === 'book') spec.canvas = ART.folioTexture(seed).image;
      else spec.canvas = ART.plateTexture(seed).image;
      spec.tools = ['zoom'];
    }
  } catch (e) {
    console.warn(e);
  }
  return spec;
}

function toolButton(kind, label) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'vtool';
  b.dataset.tool = kind;
  b.textContent = label;
  b.setAttribute('aria-pressed', 'false');
  return b;
}

function renderArt(item) {
  const viewer = $('#rd-viewer');
  const plate = $('#rd-plate');
  const bar = $('#rd-tools');
  const strip = $('#rd-strip');
  plate.innerHTML = '';
  bar.innerHTML = '';
  strip.innerHTML = '';
  strip.hidden = true;
  viewer.classList.remove('zoomed', 'mirror', 'light');

  const spec = buildPlate(item);
  if (!spec.canvas) {
    viewer.hidden = true;
    viewer.classList.add('missing');
    return;
  }
  viewer.hidden = false;
  viewer.classList.remove('missing');

  const cv = spec.canvas;
  cv.classList.add('plate-canvas');
  plate.appendChild(cv);

  const note = document.createElement('span');
  note.className = 'viewer-id';
  note.textContent = spec.note;

  // 六连底片：底下一排缩略图
  if (spec.frames) {
    strip.hidden = false;
    let cur = spec.frames.length - 1;
    const meta = document.createElement('p');
    meta.className = 'viewer-meta';
    const setFrame = (i) => {
      cur = i;
      const f = spec.frames[i];
      const old = plate.querySelector('canvas');
      if (old && old !== f.canvas) old.replaceWith(f.canvas);
      f.canvas.classList.add('plate-canvas');
      f.canvas.classList.toggle('light', viewer.classList.contains('light'));
      f.canvas.classList.toggle('mirror', viewer.classList.contains('mirror'));
      meta.textContent = `${String(i + 1).padStart(2, '0')} · ${f.t} · ${f.d}`;
      [...strip.children].forEach((b, k) => b.classList.toggle('on', k === i && b.classList.contains('vframe')));
    };
    spec.frames.forEach((f, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'vframe';
      b.title = `${f.t}  ${f.d}`;
      b.innerHTML = `<i>0${i + 1}</i><span>${f.t}</span>`;
      b.addEventListener('click', () => setFrame(i));
      strip.appendChild(b);
    });
    strip.appendChild(meta);
    setFrame(cur);
  }

  // 工具条
  if (spec.tools.includes('zoom')) {
    const b = toolButton('zoom', '放大检视');
    b.addEventListener('click', () => {
      const on = viewer.classList.toggle('zoomed');
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', String(on));
      b.textContent = on ? '复原尺寸' : '放大检视';
    });
    bar.appendChild(b);
  }
  if (spec.tools.includes('mirror')) {
    const b = toolButton('mirror', '镜像翻转');
    b.addEventListener('click', () => {
      const on = viewer.classList.toggle('mirror');
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', String(on));
      plate.querySelectorAll('canvas').forEach((c) => c.classList.toggle('mirror', on));
    });
    bar.appendChild(b);
  }
  if (spec.tools.includes('light')) {
    const b = toolButton('light', '灯箱增亮');
    b.addEventListener('click', () => {
      const on = viewer.classList.toggle('light');
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', String(on));
      plate.querySelectorAll('canvas').forEach((c) => c.classList.toggle('light', on));
    });
    bar.appendChild(b);
  }
  if (!bar.children.length) bar.hidden = true;
  else {
    bar.hidden = false;
    bar.appendChild(note);
  }
}

function openItem(id) {
  const item = ITEM_BY_ID[id];
  if (!item) return;
  const room = ROOM_BY_KEY[item.room] || {};
  const reader = $('#reader');

  $('#rd-id').textContent = item.id;
  $('#rd-room').textContent = room.name || '';
  $('#rd-date').textContent = item.date;
  $('#rd-title').textContent = item.title;
  $('#rd-sub').textContent = `${room.latin || ''} · ${item.medium}`;

  renderArt(item);

  const spec = $('#rd-spec');
  spec.innerHTML = '';
  const rows = [['尺寸 / 件数', item.extent], ['材质', item.medium], ['柜位', item.shelf], ['主题', (item.tags || []).join(' · ')]];
  for (const [k, v] of rows) {
    if (!v) continue;
    const dt = document.createElement('dt');
    dt.textContent = k;
    const dd = document.createElement('dd');
    dd.textContent = v;
    spec.append(dt, dd);
  }

  $('#rd-quote').textContent = item.quote ? '「' + item.quote + '」' : '';
  $('#rd-quote').style.display = item.quote ? '' : 'none';

  const text = $('#rd-text');
  text.innerHTML = '';
  for (const p of item.body || []) {
    const e = document.createElement('p');
    e.textContent = p;
    text.appendChild(e);
  }
  $('#rd-shelf').textContent = `${room.name || ''} · ${item.shelf} · ${item.id}`;

  const links = $('#rd-links');
  links.innerHTML = '';
  for (const lid of item.links || []) {
    const other = ITEM_BY_ID[lid];
    if (!other) continue;
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = `→ ${other.title}`;
    b.addEventListener('click', () => openItem(lid));
    links.appendChild(b);
  }
  const nav = document.createElement('button');
  nav.type = 'button';
  nav.textContent = `→ 带我去${room.name || '那间'}`;
  nav.addEventListener('click', () => {
    closeAll();
    goTo(NAV[item.room] ?? 0.98);
  });
  links.appendChild(nav);

  // 记一笔：这件翻过了
  if (!progress.read.has(item.id)) {
    progress.read.add(item.id);
    persist();
    maybeShowFinalEntry();
  }

  reader.hidden = false;
  requestAnimationFrame(() => reader.classList.add('on'));
  lock(true);
  openLayer = reader;
  document.body.classList.add('panel-open');
  reader.querySelector('.reader-sheet').scrollTop = 0;
}

// ---------------------------------------------------------------------------
// 目录（中庭索引墙点开的那一面）
// ---------------------------------------------------------------------------
function openIndex() {
  const box = $('#cat-list');
  box.innerHTML = '';
  for (const room of CAT) {
    const wrap = document.createElement('div');
    wrap.className = 'cat-room';
    const h = document.createElement('h3');
    h.innerHTML = `${escapeHtml(room.name)}<i>${escapeHtml(room.latin)}</i><span class="cat-count">${escapeHtml(room.count)}</span>`;
    wrap.appendChild(h);
    for (const it of ITEMS.filter((i) => i.room === room.key)) {
      const b = document.createElement('button');
      b.className = 'cat-item';
      b.type = 'button';
      b.innerHTML = `<span class="id">${escapeHtml(it.id)}</span><b>${escapeHtml(it.title)}</b><span class="date">${escapeHtml(it.date)}</span>`;
      b.addEventListener('click', () => {
        hide($('#catalog'));
        openItem(it.id);
      });
      wrap.appendChild(b);
    }
    box.appendChild(wrap);
  }
  const cat = $('#catalog');
  cat.hidden = false;
  requestAnimationFrame(() => cat.classList.add('on'));
  lock(true);
  openLayer = cat;
  document.body.classList.add('panel-open');
}

// ---------------------------------------------------------------------------
// 艾娜
// ---------------------------------------------------------------------------
let typing = null;

function addMessage(who, html) {
  const log = $('#cur-log');
  const m = document.createElement('div');
  m.className = 'msg ' + who;
  m.innerHTML = html;
  log.appendChild(m);
  log.scrollTop = log.scrollHeight;
  return m;
}

function typeOut(node, text, done) {
  clearInterval(typing);
  const full = text.split('\n\n');
  let i = 0;
  if (full.length === 1) {
    const chars = [...text];
    typing = setInterval(() => {
      i += 4;
      const part = chars.slice(0, i).join('');
      node.innerHTML = `<p>${escapeHtml(part).replace(/《([^》]+)》/g, '<em>《$1》</em>')}<span class="cursor"></span></p>`;
      if (i >= chars.length) {
        clearInterval(typing);
        typing = null;
        node.innerHTML = `<p>${escapeHtml(text).replace(/《([^》]+)》/g, '<em>《$1》</em>')}</p>`;
        done && done();
      }
    }, 16);
  } else {
    let acc = '';
    typing = setInterval(() => {
      if (i < text.length) {
        i += 3;
        acc = text.slice(0, i);
        node.innerHTML = acc.split('\n\n').map((p) => `<p>${escapeHtml(p).replace(/《([^》]+)》/g, '<em>《$1》</em>')}</p>`).join('') + '<span class="cursor"></span>';
        $('#cur-log').scrollTop = $('#cur-log').scrollHeight;
      } else {
        clearInterval(typing);
        typing = null;
        node.innerHTML = text.split('\n\n').map((p) => `<p>${escapeHtml(p).replace(/《([^》]+)》/g, '<em>《$1》</em>')}</p>`).join('');
        $('#cur-log').scrollTop = $('#cur-log').scrollHeight;
        done && done();
      }
    }, 18);
  }
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function maybeShowFinalEntry() {
  const btn = $('#cur-final');
  if (!btn) return;
  btn.hidden = !canFinal();
}

function askCurator(question) {
  const q = String(question || '').trim();
  if (!q) return;
  addMessage('me', escapeHtml(q));
  $('#cur-input').value = '';
  clearInterval(typing);
  $('#cur-sugg').style.display = 'none';

  const thinking = addMessage('bot', '<p class="thinking">在翻索引…</p>');
  const answer = curator.ask(q, { room: state.room, readCount: readCount(), clues: [...progress.clues] });

  if (answer.clue && !progress.clues.has(answer.clue)) {
    progress.clues.add(answer.clue);
    persist();
  }

  setTimeout(() => {
    thinking.innerHTML = '';
    typeOut(thinking, answer.text, () => {
      const log = $('#cur-log');
      log.scrollTop = log.scrollHeight;
      if (answer.refs && answer.refs.length) {
        const wrap = document.createElement('div');
        wrap.className = 'refs';
        for (const ref of answer.refs) {
          const b = document.createElement('button');
          b.className = 'cite';
          b.type = 'button';
          b.textContent = ref.label;
          b.addEventListener('click', () => openItem(ref.id));
          wrap.appendChild(b);
        }
        if (answer.nav) {
          const b = document.createElement('button');
          b.className = 'cite go';
          b.type = 'button';
          b.textContent = `带我过去 · ${ROOM_BY_KEY[answer.nav]?.name || ''}`;
          b.addEventListener('click', () => {
            closeAll();
            goTo(NAV[answer.nav] ?? 0.98);
          });
          wrap.appendChild(b);
        }
        log.appendChild(wrap);
        log.scrollTop = log.scrollHeight;
      }
      if (answer.clue) thinking.classList.add('clue');
      if (answer.final) {
        maybeShowFinalEntry();
        if (!log.querySelector('.msg.final-invite')) {
          const inv = document.createElement('div');
          inv.className = 'msg bot final-invite';
          inv.innerHTML = '<p>最后一张图纸在南门那边等着。点下面那行字。</p>';
          log.appendChild(inv);
        }
      }
      log.scrollTop = log.scrollHeight;
    });
  }, 320 + Math.random() * 240);
}

function openCurator(prefill) {
  const panel = $('#curator');
  if (panel.hidden) {
    panel.hidden = false;
    requestAnimationFrame(() => panel.classList.add('on'));
    lock(true);
    openLayer = panel;
    document.body.classList.add('panel-open');
    if (!$('#cur-log').children.length) {
      addMessage('bot', `<p>我是${CURATOR.name}。想找什么？说个年份、地名，或者直接问哪件东西在哪儿。</p>`);
    }
    const sugg = $('#cur-sugg');
    if (!sugg.children.length) {
      for (const s of SUGGESTIONS) {
        const b = document.createElement('button');
        b.type = 'button';
        b.textContent = s;
        b.addEventListener('click', () => askCurator(s));
        sugg.appendChild(b);
      }
    }
    maybeShowFinalEntry();
  }
  if (prefill) setTimeout(() => askCurator(prefill), 260);
  setTimeout(() => $('#cur-input').focus({ preventScroll: true }), 320);
}

function initCurator() {
  $('#ask-fab').addEventListener('click', () => {
    if ($('#curator').hidden) openCurator();
    else hide($('#curator'));
  });
  $('#cur-form').addEventListener('submit', (e) => {
    e.preventDefault();
    askCurator($('#cur-input').value);
  });
  $('#cur-final').addEventListener('click', () => {
    hide($('#curator'));
    openFinalAsk();
  });
}

// ---------------------------------------------------------------------------
// 终幕：两问
// ---------------------------------------------------------------------------
const FINAL_QUESTIONS = [
  {
    q: '在打开最后一页前，告诉我——1620 年建起这座四十米长的房子，究竟是为了什么？',
    opts: [
      { t: '走私红珊瑚与海盐的秘密货栈', ok: false, say: '那是说给海关听的。去印本厅再看一眼 PR-003。' },
      { t: '压住北崖水下那道裂隙与死潮的「覆口」', ok: true },
    ],
  },
  {
    q: '那 1974 年 11 月 14 日的 41 号底片里，站在马特身后、看着镜头的人是谁？',
    opts: [
      { t: '失踪前连夜逃离马略卡的女摄影师', ok: false, say: '摄影师握着快门。把灯箱再调亮一点，看 IM-045。' },
      { t: '艾娜——五十二年没有变老的你', ok: true },
    ],
  },
];

let faIndex = 0;

function openFinalAsk() {
  const el = $('#final-ask');
  el.hidden = false;
  requestAnimationFrame(() => el.classList.add('on'));
  lock(true);
  openLayer = el;
  document.body.classList.add('panel-open');
  faStep(0);
}

function closeFinalAsk() {
  const el = $('#final-ask');
  el.classList.remove('on');
  el.hidden = true;
  if (openLayer === el) openLayer = null;
  lock(false);
  document.body.classList.toggle('panel-open', openLayer !== null);
}

function faStep(i) {
  faIndex = i;
  const q = FINAL_QUESTIONS[i];
  $('#fa-step').textContent = `0${i + 1} / 02`;
  $('#fa-q').textContent = q.q;
  const reply = $('#fa-reply');
  reply.hidden = true;
  reply.textContent = '';
  const box = $('#fa-opts');
  box.innerHTML = '';
  delete box.dataset.busy;
  q.opts.forEach((opt, k) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'fa-opt';
    const i0 = document.createElement('i');
    i0.textContent = k ? 'B' : 'A';
    const s0 = document.createElement('span');
    s0.textContent = opt.t;
    b.append(i0, s0);
    b.addEventListener('click', () => faPick(opt, b));
    box.appendChild(b);
  });
}

function faPick(opt, btn) {
  const box = $('#fa-opts');
  if (box.dataset.busy) return;
  if (!opt.ok) {
    const reply = $('#fa-reply');
    reply.hidden = false;
    reply.textContent = opt.say;
    btn.classList.add('no');
    setTimeout(() => btn.classList.remove('no'), 1200);
    return;
  }
  box.dataset.busy = '1';
  btn.classList.add('ok');
  setTimeout(() => {
    delete box.dataset.busy;
    if (faIndex === 0) faStep(1);
    else {
      closeFinalAsk();
      startFinalCurtain();
    }
  }, 640);
}

// ---------------------------------------------------------------------------
// 终幕：四拍纸墨演出
// ---------------------------------------------------------------------------
const curtain = { tl: null, p: 0, sound: true, drone: null };

function planCanvas() {
  return $('#fc-plan');
}

function drawPlan(p) {
  curtain.p = p;
  const c = planCanvas();
  if (!c) return;
  if (typeof ART.renderFinalPlan !== 'function') return;
  try {
    ART.renderFinalPlan(c, p);
  } catch (e) {
    console.warn(e);
  }
}

function sizePlanCanvas() {
  const c = planCanvas();
  if (!c) return;
  const r = c.getBoundingClientRect();
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = Math.max(240, Math.round(r.width * dpr));
  const h = Math.max(360, Math.round(r.height * dpr));
  if (c.width !== w || c.height !== h) {
    c.width = w;
    c.height = h;
  }
  drawPlan(curtain.p);
}

function startDrone() {
  if (curtain.drone || !curtain.sound) return;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = new AC();
    const master = ctx.createGain();
    master.gain.value = 0.0001;
    master.connect(ctx.destination);
    const o1 = ctx.createOscillator();
    o1.type = 'sine';
    o1.frequency.value = 55;
    const o2 = ctx.createOscillator();
    o2.type = 'sine';
    o2.frequency.value = 82.5;
    const g2 = ctx.createGain();
    g2.gain.value = 0.28;
    o1.connect(master);
    o2.connect(g2);
    g2.connect(master);
    o1.start();
    o2.start();
    master.gain.linearRampToValueAtTime(0.08, ctx.currentTime + 5);
    curtain.drone = { ctx, master, o1, o2 };
  } catch (e) {
    curtain.drone = null;
  }
}

function stopDrone() {
  const d = curtain.drone;
  if (!d) return;
  curtain.drone = null;
  try {
    d.master.gain.cancelScheduledValues(d.ctx.currentTime);
    d.master.gain.setTargetAtTime(0.0001, d.ctx.currentTime, 0.5);
    setTimeout(() => {
      try { d.o1.stop(); d.o2.stop(); d.ctx.close(); } catch (e) { /* 已经关了 */ }
    }, 2200);
  } catch (e) { /* 忽略 */ }
}

function playCurtain() {
  const mono = $('#fc-monologue');
  mono.innerHTML = '';
  const lines = FINAL_SEQUENCE.monologue.map((t) => {
    const p = document.createElement('p');
    p.className = 'fc-line';
    p.textContent = t;
    mono.appendChild(p);
    return p;
  });
  // 卡片先占好位置（不然图纸会在开场跳一下），透明度交给时间线
  const cardEl = $('#fc-card');
  cardEl.hidden = false;
  gsap.set('#fc-card', { autoAlpha: 0, y: 18, rotation: -0.5 });
  gsap.set('#fc-whisper', { autoAlpha: 0 });
  gsap.set('#fc-plan', { autoAlpha: 0 });
  $('#fc-reset').hidden = true;
  drawPlan(0);

  const tl = gsap.timeline({ defaults: { ease: 'none' } });
  // ---- 第 1 拍：0–4s，褪去伪装 ----
  lines.forEach((p, i) => {
    tl.fromTo(p, { autoAlpha: 0, y: 10 }, { autoAlpha: 1, y: 0, duration: 0.62, ease: 'power2.out' }, 0.3 + i * 0.74);
  });
  tl.to(mono, { autoAlpha: 0, duration: 0.8, ease: 'power2.inOut' }, 4.0);

  // ---- 第 2 拍：4–9s，图纸畸变与封门 ----
  tl.fromTo('#fc-plan', { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.95, ease: 'power2.out' }, 4.15);
  tl.fromTo('#fc-plan', { scale: 0.985 }, { scale: 1, duration: 1.6, ease: 'power2.out' }, 4.15);
  tl.to(curtain, { p: 0.78, duration: 4.7, ease: 'power1.inOut', onUpdate: () => drawPlan(curtain.p) }, 4.5);

  // ---- 第 3 拍：9–14s，北窗渗墨与新的藏品 ----
  tl.to(curtain, { p: 1, duration: 4.3, ease: 'power1.inOut', onUpdate: () => drawPlan(curtain.p) }, 9.1);
  tl.fromTo('#fc-card', { autoAlpha: 0, y: 18, rotation: -0.5 }, { autoAlpha: 1, y: 0, rotation: -0.5, duration: 0.95, ease: 'power2.out' }, 9.35);

  // ---- 第 4 拍：14s 之后，留白与冷收尾 ----
  tl.call(() => {
    $('#fc-whisper').textContent = `「${FINAL_SEQUENCE.closingLine}」`;
  }, null, 13.9);
  tl.to('#fc-whisper', { autoAlpha: 1, duration: 1.5, ease: 'power2.out' }, 14.0);
  tl.call(() => {
    const b = $('#fc-reset');
    b.hidden = false;
    gsap.fromTo(b, { autoAlpha: 0 }, { autoAlpha: 1, duration: 1.1 });
  }, null, 15.4);

  curtain.tl = tl;
}

function startFinalCurtain() {
  const c = $('#final-curtain');
  c.hidden = false;
  document.body.classList.add('curtain-open');
  lock(true);
  openLayer = c;
  if (curtain.sound) startDrone();
  requestAnimationFrame(() => {
    sizePlanCanvas();
    c.classList.add('on');
    playCurtain();
  });
}

function endFinalCurtain() {
  const c = $('#final-curtain');
  if (curtain.tl) {
    curtain.tl.kill();
    curtain.tl = null;
  }
  stopDrone();
  c.classList.remove('on');
  document.body.classList.remove('curtain-open');
  if (openLayer === c) openLayer = null;
  lock(false);
  setTimeout(() => {
    if (!c.classList.contains('on')) c.hidden = true;
  }, 640);
}

function initCurtain() {
  $('#fc-reset').addEventListener('click', endFinalCurtain);
  $('#fc-sound').addEventListener('click', () => {
    curtain.sound = !curtain.sound;
    const b = $('#fc-sound');
    b.textContent = curtain.sound ? '低鸣 · 开' : '低鸣 · 关';
    b.setAttribute('aria-pressed', String(curtain.sound));
    if (curtain.sound && !$('#final-curtain').hidden) startDrone();
    else stopDrone();
  });
}

// ---------------------------------------------------------------------------
// 路线
// ---------------------------------------------------------------------------
function initRail() {
  $$('#rail button').forEach((b) => {
    b.addEventListener('click', () => goTo(parseFloat(b.dataset.s)));
  });
}

function updateRail(s) {
  let on = 0;
  $$('#rail button').forEach((b, i) => {
    if (s >= parseFloat(b.dataset.s) - 0.004) on = i;
    b.classList.remove('on');
  });
  $$('#rail button')[on]?.classList.add('on');
}

// ---------------------------------------------------------------------------
// 主循环里调用：进度变了就更新界面
// ---------------------------------------------------------------------------
export function uiProgress(s, st) {
  state.s = s;
  state.status = st;
  updateRail(s);
  updateHotspots(st);

  // 房间卡
  let room = null;
  for (const k in ROOM_RANGE) {
    const [a, b] = ROOM_RANGE[k];
    if (s >= a && s <= b) room = k;
  }
  state.room = room;
  if (room) {
    if (card.key !== room) fillCard(room);
    card.root.hidden = false;
    requestAnimationFrame(() => card.root.classList.add('show'));
  } else {
    card.root.classList.remove('show');
    setTimeout(() => { if (!state.room) card.root.hidden = true; }, 420);
  }
}

// ---------------------------------------------------------------------------
// 启动
// ---------------------------------------------------------------------------
export function initUI(options) {
  api = options;
  initRail();
  initCard();
  initCurator();
  initCurtain();
  initHotspots(options.items || []);
  maybeShowFinalEntry();

  // 关闭
  for (const b of $$('[data-close]')) {
    b.addEventListener('click', () => {
      const layer = b.closest('#reader, #catalog, #curator');
      if (layer) hide(layer);
    });
  }
  window.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (!$('#final-curtain').hidden) endFinalCurtain();
    else if (!$('#final-ask').hidden) closeFinalAsk();
    else if (openLayer) hide(openLayer);
  });
  window.addEventListener('resize', () => {
    if (!$('#final-curtain').hidden) sizePlanCanvas();
  });

  // 开发用：_tools/shots-ui.mjs 靠这一组钩子把每个面板截一遍
  window.__ui = {
    openItem,
    openIndex,
    openCurator,
    askCurator,
    openFinalAsk,
    startFinalCurtain,
    endFinalCurtain,
    closeAll,
    progress,
    canFinal,
  };

  uiProgress(0, null);
}
