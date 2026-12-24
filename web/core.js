const Pantry = (() => {
  const cats = ['冷凍', '冷藏', '常溫', '調味料', '日用品'];
  const art = [
    '牛',
    '鮭',
    '豬|肉片',
    '蝦',
    '花椰|青花',
    '毛豆',
    '蛋',
    '番茄|蕃茄',
    '牛奶|鮮乳|鮮奶',
    '洋蔥',
    '豆腐',
    '白飯|白米|米飯',
    '紅蘿蔔|胡蘿蔔',
    '高麗菜',
    '醬油',
    '衛生紙',
  ];
  const photo = (name) => art.findLastIndex((r) => new RegExp(r).test(name));
  const id = () =>
    crypto.randomUUID?.() ||
    'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
      const n = crypto.getRandomValues(new Uint8Array(1))[0] & 15;
      return (c === 'x' ? n : (n & 3) | 8).toString(16);
    });
  function date(add = 0) {
    const d = new Date();
    d.setDate(d.getDate() + add);
    return [
      d.getFullYear(),
      String(d.getMonth() + 1).padStart(2, '0'),
      String(d.getDate()).padStart(2, '0'),
    ].join('-');
  }
  const left = (x) =>
    x.expiry ? Math.round((Date.parse(x.expiry) - Date.parse(date())) / 86400000) : Infinity;
  const empty = () => ({ schema: 1, items: [], shopping: [], days: 3, log: [] });
  function item(name, cat, qty, unit, grams, days, low = 0) {
    return {
      id: id(),
      name,
      cat,
      qty,
      unit,
      grams,
      expiry: days == null ? '' : date(days),
      low,
      note: '',
      toggle: false,
    };
  }
  function demo() {
    let d = empty();
    d.items = [
      item('牛腱切塊', 0, 7, '包', 500, 28),
      item('鮭魚', 0, 3, '片', 200, 2),
      item('豬梅花火鍋肉片', 0, 2, '盒', 300, 14),
      item('阿根廷蝦仁', 0, 1, '包', 450, 21),
      item('花椰菜', 0, 1, '包', 500, 12, 1),
      item('毛豆', 0, 2, '包', 350, 16),
      item('雞蛋', 1, 8, '顆', 0, 10),
      item('番茄', 1, 3, '顆', 0, 1),
      item('鮮奶', 1, 1, '瓶', 0, 3),
      item('洋蔥', 2, 2, '顆', 0, 12),
      item('白米', 2, 1, '袋', 2000, 90),
      item('醬油', 3, 1, '瓶', 0, 120),
      item('衛生紙', 4, 2, '串', 0, null, 2),
    ];
    d.items[3].toggle = true;
    return d;
  }
  function valid(d) {
    const int = (n, max = 999999) => Number.isInteger(n) && n >= 0 && n <= max;
    const str = (s, n = 100) => typeof s === 'string' && s.length <= n;
    const common = (x) =>
      x &&
      str(x.id) &&
      /^[\da-f-]{36}$/i.test(x.id) &&
      str(x.name, 60) &&
      x.name.trim() &&
      str(x.unit, 8) &&
      x.unit.trim() &&
      int(x.qty) &&
      int(x.cat, 4);
    return (
      d?.schema === 1 &&
      int(d.days, 90) &&
      [d.items, d.shopping, d.log].every(Array.isArray) &&
      new Set([...d.items, ...d.shopping].map((x) => x?.id)).size ===
        d.items.length + d.shopping.length &&
      d.items.every(
        (x) =>
          common(x) &&
          int(x.low) &&
          int(x.grams, 9999999) &&
          str(x.note, 160) &&
          typeof x.toggle === 'boolean' &&
          (!x.toggle || x.qty <= 1) &&
          str(x.expiry) &&
          (!x.expiry || (/^\d{4}-\d\d-\d\d$/.test(x.expiry) && Number.isFinite(Date.parse(x.expiry)))),
      ) &&
      d.shopping.every((x) => common(x) && x.qty > 0) &&
      d.log.every((x) => str(x, 240)) &&
      new TextEncoder().encode(JSON.stringify(d)).length < 850000
    );
  }
  function split(total, each) {
    if (![total, each].every((n) => Number.isInteger(n) && n >= 1 && n <= 999999))
      throw Error('重量請填 1 到 999999 之間的整數');
    return { bags: Math.floor(total / each), rest: total % each };
  }
  function lists(d) {
    const groups = new Map(),
      extra = d.shopping;
    for (const x of d.items) {
      let k = JSON.stringify([x.name, x.cat, x.unit, x.grams, x.toggle]);
      if (!groups.has(k)) groups.set(k, { ...x, qty: 0 });
      let g = groups.get(k);
      g.low = Math.max(g.low, x.low);
      if (left(x) >= 0) g.qty += x.qty;
    }
    const low = [...groups.values()].filter((x) => x.qty <= x.low);
    const have = d.items.filter(
      (x) => x.qty > x.low && left(x) >= 0 && ![...low, ...extra].some((y) => y.name === x.name),
    );
    return { low, extra, have };
  }
  function buy(d, source, qty, expiry) {
    const i = d.items.find((x) => x.id === source.id);
    if (!i) d.shopping = d.shopping.filter((x) => x.id !== source.id);
    const target =
      i ||
      d.items.find(
        (x) =>
          x.name === source.name &&
          x.cat === source.cat &&
          x.unit === source.unit &&
          !x.toggle &&
          !x.grams &&
          x.expiry === expiry,
      );
    if (target && (!target.qty || target.expiry === expiry)) {
      target.qty = target.toggle ? 1 : target.qty + qty;
      target.expiry = expiry;
    } else {
      d.items.push({
        ...item(source.name, source.cat, qty, source.unit, source.grams || 0),
        expiry,
        toggle: !!source.toggle,
      });
    }
  }
  // Base quantities are for two adults. Only matching units are selected for deduction.
  const dishes = [
    [
      '番茄炒蛋',
      12,
      '番茄:2:顆 雞蛋:3:顆',
      '番茄切塊，雞蛋打散。|熱油炒蛋，凝固後盛起。|炒軟番茄，加少許鹽，再拌入雞蛋炒熟。',
    ],
    [
      '香煎鮭魚佐花椰菜',
      20,
      '鮭魚:2:片 花椰菜:200:克',
      '花椰菜切小朵，汆燙瀝乾。|鮭魚擦乾、撒鹽，魚皮朝下煎香，再翻面煎熟。|放入花椰菜，拌入少許胡椒。',
    ],
    [
      '洋蔥豬肉片',
      18,
      '豬:200:克 洋蔥:1:顆 醬油:1:匙',
      '洋蔥切絲，肉片攤開。|洋蔥煸至透明，加入豬肉炒散。|拌入醬油及少許水，煮至肉片全熟。',
    ],
    [
      '毛豆蝦仁炒蛋',
      15,
      '毛豆:100:克 蝦:150:克 雞蛋:2:顆',
      '去殼毛豆煮熟。|蝦仁炒熟，拌入毛豆。|淋入蛋液，推炒至凝固，加鹽調味。',
    ],
    [
      '番茄燉牛肉',
      95,
      '牛:500:克 番茄:3:顆 洋蔥:1:顆',
      '牛肉切塊汆燙，洋蔥切絲。|炒香洋蔥與番茄，拌入牛肉，加水淹過食材。|煮滾轉小火燉至軟嫩，起鍋前調味。',
    ],
    [
      '洋蔥鮭魚炊飯',
      40,
      '鮭魚:1:片 洋蔥:1:顆 白米:180:克',
      '白米洗淨，放入電鍋並按平時比例加水。|鋪上洋蔥絲和去刺鮭魚，依電鍋程序煮熟。|確認魚肉熟透，撥鬆拌飯。',
    ],
    [
      '豆腐蒸蛋',
      25,
      '豆腐:1:盒 雞蛋:3:顆',
      '嫩豆腐切塊放碗底。|蛋液拌入約等量的水和少許鹽，過篩後淋上。|中小火蒸至中心凝固，趁熱享用。',
    ],
    [
      '蝦仁炒高麗菜',
      15,
      '高麗菜:250:克 蝦:150:克',
      '高麗菜洗淨撕片。|蝦仁炒香，加入高麗菜拌炒。|加少許水燜到菜軟、蝦仁熟透，以鹽調味。',
    ],
    [
      '蒜香花椰菜',
      12,
      '花椰菜:300:克 蒜:2:瓣',
      '花椰菜切小朵燙熟。|蒜末小火炒香。|加入花椰菜翻炒，以少許鹽調味。',
    ],
    [
      '家常煎蛋',
      8,
      '雞蛋:2:顆',
      '雞蛋加少許鹽打散。|平底鍋放油，倒入蛋液。|煎到兩面金黃、中心熟透，切塊盛盤。',
    ],
    [
      '番茄豆腐湯',
      20,
      '番茄:2:顆 豆腐:1:盒',
      '番茄切塊，豆腐切丁。|番茄炒出汁，加清水煮滾。|放入豆腐再煮約五分鐘，加鹽調味。',
    ],
    [
      '高麗菜炒肉片',
      18,
      '豬:200:克 高麗菜:300:克',
      '肉片切小，高麗菜剝成小片。|先將肉片炒散，再加入菜葉。|加一點水燜煮至全熟，以鹽調味。',
    ],
  ];
  const fresh = (d) =>
    d.items.filter((x) => x.cat !== 4 && x.qty > 0 && left(x) >= 0).sort((a, b) => left(a) - left(b));
  function recipes(d, people, time, wish) {
    const terms = wish
        .trim()
        .split(/[\s,，、]+/)
        .filter(Boolean),
      foods = fresh(d);
    return dishes
      .filter((r) => r[1] <= time)
      .map(([name, min, ingredients, steps]) => {
        let score = 0;
        const parts = ingredients.split(' ').map((v) => {
          let [key, num, unit] = v.split(':'),
            x = foods.find((y) => y.name.includes(key) && !(key === '牛' && /奶|乳/.test(y.name)));
          let qty = Math.max(1, Math.round((+num * people) / 2));
          if (x) score += 4 + (left(x) <= d.days ? 3 : 0);
          else score -= 3;
          return { key, x, qty, unit };
        });
        score +=
          terms.filter((t) =>
            (name + ingredients + parts.map((p) => p.x?.name || '').join()).includes(t),
          ).length * 15;
        return { name, min, steps: steps.split('|'), parts, score };
      })
      .filter((r) => r.parts.some((p) => p.x))
      .sort((a, b) => b.score - a.score);
  }
  function parseUsage(d, text) {
    let out = {},
      unknown = [];
    for (let part of text
      .split(/[,，、\n;；]+/)
      .map((x) => x.trim())
      .filter(Boolean)) {
      const m = part.match(/^(.+?)\s*(\d+)\s*([^\d\s]+)$/);
      if (!m) {
        unknown.push(part);
        continue;
      }
      const list = fresh(d).filter((x) => x.name.includes(m[1].trim()) && x.unit === m[3]);
      if (list.length !== 1 || !Number(m[2])) unknown.push(part);
      else out[list[0].id] = (out[list[0].id] || 0) + Number(m[2]);
    }
    return { out, unknown };
  }
  return {
    cats,
    photo,
    id,
    date,
    left,
    empty,
    item,
    demo,
    valid,
    split,
    lists,
    buy,
    fresh,
    recipes,
    parseUsage,
  };
})();
if (typeof module !== 'undefined') module.exports = Pantry;
