// 界面：路线、房间卡、可以点开的物件、阅读面板、目录、还有艾娜。
// 三维那边只管画，这里只管「你看到了什么、能做什么」。

import * as THREE from 'three';
import { ROOMS as CAT, ITEMS, CURATOR, SUGGESTIONS } from './data/catalog.js';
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
const fmt = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');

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
    b.innerHTML = `<i></i><b>${it.label}</b><em>${it.hint}</em>`;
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
    let show = rev > 0.62 && dist < 8.5 && inside === it.room;
    if (show) {
      const p = hs.v.clone().project(cam);
      if (p.z > 1 || p.x < -0.95 || p.x > 0.95 || p.y < -0.95 || p.y > 0.95) show = false;
      else {
        hs.el.style.transform = `translate3d(${((p.x + 1) / 2) * w}px, ${((1 - p.y) / 2) * h}px, 0)`;
        hs.el.style.opacity = String(clamp01((8.5 - dist) / 2.5) * clamp01((rev - 0.6) / 0.3));
      }
    }
    if (!show) hs.el.style.opacity = '0';
    hs.el.classList.toggle('on', show);
  }
}

// ---------------------------------------------------------------------------
// 阅读
// ---------------------------------------------------------------------------
function artFor(item) {
  const seed = (parseInt(String(item.id).replace(/\D/g, ''), 10) || 3) % 90;
  try {
    if (item.object === 'chart') return ART.chartTexture(seed + 2, { label: item.title.slice(0, 22).toUpperCase(), sub: item.date }).image;
    if (item.object === 'letter') return ART.letterTexture(seed + 1, { lines: 20 }).image;
    if (item.object === 'book') return ART.folioTexture(seed).image;
    return ART.plateTexture(seed).image;
  } catch (e) {
    console.warn(e);
    return null;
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

  const fig = $('#rd-art');
  fig.innerHTML = '';
  const cv = artFor(item);
  if (cv) {
    cv.style.width = '100%';
    cv.style.display = 'block';
    fig.appendChild(cv);
    const note = document.createElement('span');
    note.className = 'plate-note';
    note.textContent = item.id;
    fig.appendChild(note);
  } else {
    fig.textContent = '（图版暂缺）';
  }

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
    h.innerHTML = `${room.name}<i>${room.latin}</i><span class="cat-count">${room.count}</span>`;
    wrap.appendChild(h);
    for (const it of ITEMS.filter((i) => i.room === room.key)) {
      const b = document.createElement('button');
      b.className = 'cat-item';
      b.type = 'button';
      b.innerHTML = `<span class="id">${it.id}</span><b>${it.title}</b><span class="date">${it.date}</span>`;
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
  const render = (n) => {
    node.innerHTML = full
      .slice(0, n + 1)
      .map((p, k) => `<p>${escapeHtml(p).replace(/《([^》]+)》/g, '<em>《$1》</em>')}</p>`)
      .join('');
    node.querySelector('p:last-child')?.insertAdjacentHTML('beforeend', '<span class="cursor"></span>');
  };
  if (full.length === 1) {
    const chars = [...text];
    typing = setInterval(() => {
      i += 4;
      const part = chars.slice(0, i).join('');
      node.innerHTML = `<p>${escapeHtml(part).replace(/《([^》]+)》/g, '<em>《$1》</em>')}<span class="cursor"></span></p>`;
      if (i >= chars.length) {
        clearInterval(typing);
        node.innerHTML = `<p>${escapeHtml(text).replace(/《([^》]+)》/g, '<em>《$1》</em>')}</p>`;
        done && done();
      }
    }, 16);
  } else {
    const paras = text.split('\n\n');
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

function askCurator(question) {
  const q = String(question || '').trim();
  if (!q) return;
  addMessage('me', escapeHtml(q));
  $('#cur-input').value = '';
  clearInterval(typing);
  $('#cur-sugg').style.display = 'none';

  const thinking = addMessage('bot', '<p class="thinking">在翻索引…</p>');
  const answer = curator.ask(q, { room: state.room });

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
      for (const s of SUGGESTIONS.slice(0, 4)) {
        const b = document.createElement('button');
        b.type = 'button';
        b.textContent = s;
        b.addEventListener('click', () => askCurator(s));
        sugg.appendChild(b);
      }
    }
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

  // 物件标签在打开面板时藏起来
}

// ---------------------------------------------------------------------------
// 启动
// ---------------------------------------------------------------------------
export function initUI(options) {
  api = options;
  initRail();
  initCard();
  initCurator();
  initHotspots(options.items || []);

  // 关闭
  for (const b of $$('[data-close]')) {
    b.addEventListener('click', () => {
      const layer = b.closest('#reader, #catalog, #curator');
      if (layer) hide(layer);
    });
  }
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && openLayer) hide(openLayer);
  });

  uiProgress(0, null);
}
