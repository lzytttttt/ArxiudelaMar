// 艾娜：馆里的管理员。
//
// 她不是「调一个大模型」（这页可能根本没有网）。她真的在馆藏的索引里检索：
// 把十六件藏品的标题、摘要、正文、题记、标签、柜位切成词，算词频与逆文档频率，
// 先判断你在问什么（找东西 / 要推荐 / 问这间屋子 / 随便聊聊），再按语气把答案说出来。
//
// 但她不只是检索。馆藏里有七处对不上的地方，只要你自己把那处对上了、并且
// 拿它来问她，她就会从「管理员」变成别的东西——CLUE_TRIGGERS 就是那七处。
// 这些回答优先于下面所有的检索，也优先于关于这栋楼的常用说法。

import { ITEMS, ROOMS, CURATOR, SUGGESTIONS, CLUE_TRIGGERS } from './data/catalog.js';

const N = ITEMS.length;
const ROOM_OF = Object.fromEntries(ROOMS.map((r) => [r.key, r]));
const ITEM_OF = Object.fromEntries(ITEMS.map((i) => [i.id, i]));

// ---- 分词：中英各自处理 ------------------------------------------------
function tokenize(text) {
  const s = String(text).toLowerCase();
  const out = [];
  for (const m of s.matchAll(/[a-z0-9][a-z0-9'’._-]*/g)) {
    if (m[0].length > 1) out.push(m[0]);
  }
  const cjk = s.match(/[\u4e00-\u9fff]+/g) || [];
  for (const run of cjk) {
    const chars = [...run];
    for (let i = 0; i < chars.length; i++) {
      out.push(chars[i]);
      if (i < chars.length - 1) out.push(chars[i] + chars[i + 1]);
    }
  }
  return out;
}

const FIELD_WEIGHT = { title: 3.4, tags: 2.6, summary: 1.7, body: 1.0, quote: 1.2, meta: 1.1, room: 1.8, id: 1.0 };

// 每件藏品的词袋
const BAG = ITEMS.map((it) => {
  const bag = new Map();
  const put = (text, field) => {
    const w = FIELD_WEIGHT[field];
    for (const t of tokenize(text)) bag.set(t, Math.max(bag.get(t) || 0, w));
  };
  put(it.title, 'title');
  put(it.tags.join(' '), 'tags');
  put(it.summary, 'summary');
  put(it.body.join(' '), 'body');
  put(it.quote, 'quote');
  put(`${it.date} ${it.medium} ${it.extent} ${it.shelf}`, 'meta');
  put(it.id, 'id');
  const room = ROOM_OF[it.room];
  put(room ? `${room.name} ${room.latin}` : '', 'room');
  return bag;
});

// 逆文档频率
const DF = new Map();
for (const bag of BAG) for (const t of bag.keys()) DF.set(t, (DF.get(t) || 0) + 1);
const idf = (t) => Math.log(1 + N / (1 + (DF.get(t) || 0)));

// 纯函数式的打分
function score(query) {
  const qs = [...new Set(tokenize(query))];
  if (!qs.length) return [];
  const out = BAG.map((bag, i) => {
    let s = 0, hits = 0;
    for (const t of qs) {
      const w = bag.get(t);
      if (w) { s += idf(t) * w; hits += 1; }
    }
    const cover = hits / qs.length;
    return { i, s: s * (0.45 + 0.55 * cover), cover, hits };
  });
  const it = ITEMS;
  // 标题、编号、日期的整串命中给足权重
  out.forEach((o) => {
    const item = it[o.i];
    const lower = query.toLowerCase();
    const trimmed = lower.trim();
    if (trimmed.length >= 3 && item.id.toLowerCase().includes(trimmed)) o.s += 14;
    // 编号夹在句子里也算：「MP-026 在哪」「IM-045 那张底片」
    if (item.id.length >= 5 && lower.includes(item.id.toLowerCase())) o.s += 14;
    if (trimmed.length >= 2 && item.title.toLowerCase().includes(trimmed)) o.s += 10;
    if (item.tags.some((t) => t.toLowerCase() === trimmed)) o.s += 8;
  });
  return out.filter((o) => o.s > 0).sort((a, b) => b.s - a.s);
}

// ---- 语气 --------------------------------------------------------------
const has = (q, ...words) => words.some((w) => q.includes(w));

function fmtItem(it) {
  return `《${it.title}》，${it.date}`;
}

function cite(it) {
  return { id: it.id, label: `${it.id} ${it.title}` };
}

function citeAll(ids) {
  return ids.map((id) => ITEM_OF[id]).filter(Boolean).map(cite);
}

// ---------------------------------------------------------------------------
// 破防触发词
//
// 数字类的关键词必须按「独立出现」来认：不然 `1937` 会命中 `37`，`1884` 会命中 `84`。
// 判定顺序按关键词长度从长到短，最长的那个说了算。
// 「艾娜」与 `37` 这种太日常的单字不给力气：单独命中不触发，免得她一开口就被拆穿。
// ---------------------------------------------------------------------------
const WEAK = new Set(['艾娜', '37']);
const CLUE_ORDER = CLUE_TRIGGERS.map((t, i) => ({ ...t, index: i }));

function kwHits(low, kw) {
  const k = kw.toLowerCase();
  // 纯数字 / 带小数点的数字 / 时间：前后不能紧贴别的数字，免得 `1937` 命中 `37`
  if (/^[-+]?[0-9][0-9:.]*[a-z]*$/.test(k)) {
    const re = new RegExp(`(^|[^0-9])${k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^0-9]|$)`, 'i');
    return re.test(low);
  }
  return low.includes(k);
}

function matchClue(question, ctx) {
  const low = String(question).toLowerCase();
  let best = null;
  for (const t of CLUE_ORDER) {
    const hits = t.keywords.filter((k) => kwHits(low, k));
    if (!hits.length) continue;
    const strong = hits.filter((k) => !WEAK.has(k));
    if (!strong.length) continue; // 只有弱词命中，交给普通检索
    const strength = Math.max(...strong.map((k) => k.length));
    // T-07 是最深的一层：要么她自己说到这一步，要么玩家已经读了几件
    if (t.id === 'T-07' && !ctx.revealed && (ctx.readCount || 0) < 3) continue;
    if (!best || strength > best.strength) best = { t, strength, hits };
  }
  return best;
}

// ---- 关于这栋楼 ---------------------------------------------------------
const FACTS = [
  {
    k: ['这栋楼', '建筑', '房子', '历史', '什么时候', '谁建', '以前', '商馆', '多久', '多老'],
    a: '这里建于 1620 年。从南门到最北面朝海的窗，图纸上标着四十米。不过如果你拿尺子重头量一遍，数字可能会稍微长一点——海边石头受潮，总爱胀开。',
  },
  {
    k: ['管理员', '谁', '艾娜', '介绍', '名字', '你是谁'],
    a: `我是${CURATOR.name}，一直住在这里。多久了？记不太清了，大概从这些架子搬进来的时候起，我就一直在擦玻璃。`,
  },
  {
    k: ['1974', '马特', '测绘', '失踪', '钢尺', '四十米'],
    a: '马特是个很认真的测绘师，总爱拿钢尺敲墙。那天晚上潮退得很低，他在影像厅待到很晚。后来他没有走南门出去，仅此而已。',
  },
  {
    k: ['几个房间', '几间', '布局', '路线', '怎么参观', '参观', '展厅', '四个厅'],
    a: '中庭一间，四个展厅：舆图、手稿、印本、影像。门都开在同一条轴线上，一路走到底，不用回头。你要是留意，会发现屋顶一间比一间低——影印厅六米六，影像厅只剩三米六。',
  },
  {
    k: ['开放', '时间', '门票', '怎么来', '开门', '关门'],
    a: '周三到周日，上午十点到下午六点。不要门票。不过潮位低于 -0.42 m 的那两个小时我们不开门——不是为了安全，是不想让人在里头听见什么。',
  },
  {
    k: ['能做什么', '帮我', '怎么用', '功能', '干什么'],
    a: '你可以在馆里走，也可以直接问我。问我某件藏品在哪儿、哪几件跟海有关、哪件修过——我会翻索引给你找。找到的会给你一张卡片，点开就能读。',
  },
];

function facts(query) {
  let best = null, bestN = 0;
  for (const f of FACTS) {
    let n = 0;
    for (const k of f.k) if (query.includes(k)) n += k.length > 1 ? 2 : 1;
    if (n > bestN) { bestN = n; best = f; }
  }
  return bestN > 0 ? best : null;
}

// ---- 回答 --------------------------------------------------------------
export function createCurator() {
  return {
    // ctx: { room: 'maps' | ..., readCount: number, clues: string[] }
    ask(question, ctx = {}) {
      const q = String(question).trim();
      const low = q.toLowerCase();
      if (!q) return { text: '你问吧。', refs: [] };

      // 打招呼
      if (has(q, '你好', '在吗', 'hi', 'hello', '嗨') && q.length <= 6) {
        return { text: '在。要找什么？图、信、印本、底片，四类都在这栋楼里。', refs: [] };
      }
      if (has(q, '谢谢', '多谢', '感谢')) {
        return { text: '不客气。看完把东西放回原处就行。', refs: [] };
      }

      // 1. 先看有没有对上那七处
      const revealed = (ctx.clues || []).includes('T-07');
      const clue = matchClue(q, { revealed, readCount: ctx.readCount || 0 });
      if (clue) {
        const t = clue.t;
        return {
          text: t.reply,
          refs: citeAll(t.refs),
          clue: t.id,
          final: t.id === 'T-07',
        };
      }

      const f = facts(low);
      const hits = score(q);
      const wantingPlace = has(q, '在哪', '哪里', '带我去', '去看看', '哪个房间', '位置', '怎么走', '在哪儿');
      const wantingList = has(q, '有哪些', '有什么', '推荐', '列', '几件', '都有', '挑', '看看哪些');

      if (f && (!hits.length || f.k.some((k) => q.includes(k) && k.length > 2))) {
        return { text: f.a, refs: [] };
      }

      // 问这间屋子
      if (has(q, '这间', '这个厅', '这里', '这个房间', '当前') && ctx.room && ROOM_OF[ctx.room]) {
        const room = ROOM_OF[ctx.room];
        const items = ITEMS.filter((i) => i.room === ctx.room);
        const feat = items.find((i) => i.featured) || items[0];
        return {
          text: `这里是${room.name}，收${room.count}。${room.blurb}\n\n你现在能看的，是${fmtItem(feat)}。`,
          refs: items.slice(0, 2).map(cite),
        };
      }

      if (!hits.length || hits[0].s < 2.2) {
        // 答不上来：给最接近的两件，别装懂
        const near = score(q.replace(/[？?。，,、\s]/g, ' ')).slice(0, 2);
        const alt = near.length ? near : BAG.map((_, i) => ({ i, s: 0 }));
        const suggestion = alt.slice(0, 2).map((o) => ITEMS[o.i]);
        return {
          text: `馆里没有直接对得上的。${suggestion.length ? `最接近的是${suggestion.map(fmtItem).join('、')}——要不要看看？` : '你要不换个说法，或者直接说个年份、地名。'}`,
          refs: suggestion.map(cite),
          miss: true,
        };
      }

      const top = hits.slice(0, 3).map((o) => ITEMS[o.i]);

      // 找位置
      if (wantingPlace) {
        const it = top[0];
        const room = ROOM_OF[it.room];
        return {
          text: `${fmtItem(it)}，在${room.name}，${it.shelf}。\n\n${it.summary}`,
          refs: [cite(it)],
          nav: it.room,
        };
      }

      // 要清单
      if (wantingList) {
        const byRoom = new Map();
        for (const it of top) {
          if (!byRoom.has(it.room)) byRoom.set(it.room, []);
          byRoom.get(it.room).push(it);
        }
        const lines = [...byRoom.entries()].map(([rk, list]) => `${ROOM_OF[rk].name}：${list.map((i) => `《${i.title}》`).join('、')}`);
        return {
          text: `对得上的是这几件。\n\n${lines.join('\n')}\n\n要哪一件，我给你调出来。`,
          refs: top.map(cite),
        };
      }

      // 默认：讲一讲最相关的那件
      const it = top[0];
      const room = ROOM_OF[it.room];
      const others = top.slice(1);
      const lead = `${fmtItem(it)}，在${room.name}，${it.shelf}。\n\n${it.summary}`;
      const more = others.length ? `\n\n还有同一路的：${others.map((o) => `《${o.title}》`).join('、')}。` : '';
      return { text: lead + more, refs: top.map(cite), nav: null };
    },
  };
}

export { SUGGESTIONS as CURATOR_SUGGESTIONS, ROOM_OF, CLUE_TRIGGERS };
