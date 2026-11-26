// 艾娜：馆里的管理员。
//
// 她不是「调一个大模型」（这页可能根本没有网）。她真的在馆藏的索引里检索：
// 把十六件藏品的标题、摘要、正文、题记、标签、柜位切成词，算词频与逆文档频率，
// 先判断你在问什么（找东西 / 要推荐 / 问这间屋子 / 随便聊聊），再按语气把答案说出来。
// 答不上来就说答不上来，并给出最接近的两件。

import { ITEMS, ROOMS, CURATOR, SUGGESTIONS } from './data/catalog.js';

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
    if (item.id.toLowerCase().includes(lower.trim()) && lower.trim().length >= 3) o.s += 14;
    if (lower.length >= 2 && item.title.toLowerCase().includes(lower.trim())) o.s += 10;
    if (item.tags.some((t) => t.toLowerCase() === lower.trim())) o.s += 8;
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

// ---- 关于这栋楼 ---------------------------------------------------------
const FACTS = [
  {
    k: ['这栋楼', '建筑', '房子', '历史', '什么时候', '谁建', '以前', '商馆'],
    a: '一六二〇年的商馆，做盐和橄榄油的买卖。后来空了四十年，二〇二六年才修成档案馆。中庭那口井的位置没动过，四个展厅是原来的库房改的。',
  },
  {
    k: ['几个房间', '几间', '布局', '平面', '路线', '怎么参观', '参观'],
    a: '中庭一间，四个展厅。从大门进来先到中庭，然后依次是舆图厅、手稿厅、印本厅、影像厅——门都开在同一条轴线上，一路走到底，不用回头。想看哪一间，我可以带你过去。',
  },
  {
    k: ['中庭', '院子', '天井', '喷泉'],
    a: '中庭八米四乘十米八五，唯一能抬头看天的地方。喷泉是后加的，原先那里是一口蓄水池。柑橘树三棵，年年结果，酸得很。',
  },
  {
    k: ['开放', '时间', '门票', '参观时间', '怎么来'],
    a: '周三到周日，上午十点到下午六点。不要门票。来之前不用预约，但你要是想调底片出来看，提前一天告诉我。',
  },
  {
    k: ['你', '管理员', '谁', '艾娜', '介绍'],
    a: `我是${CURATOR.name}，管这里的编目和借阅。你问藏品、问位置、问哪件能看，我都答得上来；问别的，我也许答不上来。`,
  },
  {
    k: ['能做什么', '帮我', '怎么用', '功能'],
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
    // ctx: { room: 'maps' | ... }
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

      // 关于这栋楼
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
          text: `${fmtItem(it)}在${room.name}，${it.shelf}。\n\n${it.summary}`,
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

export { SUGGESTIONS as CURATOR_SUGGESTIONS, ROOM_OF };
