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
  const openStates = ['未開封', '已開封', '剩一半', '快用完'];
  const stockInfo = (d) => ({ common: [], photos: [], ...d.stockInfo });
  const imageOK = (s) =>
    typeof s === 'string' &&
    s.length <= 16000 &&
    /^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(s);
  const metaOK = (d) => {
    const s = stockInfo(d);
    return (
      (d.stockInfo === undefined ||
        (d.stockInfo && typeof d.stockInfo === 'object' && !Array.isArray(d.stockInfo))) &&
      Array.isArray(s.common) &&
      s.common.length <= 80 &&
      s.common.every(
        (x) =>
          x &&
          typeof x.name === 'string' &&
          x.name.trim() &&
          x.name.length <= 60 &&
          Number.isInteger(x.cat) &&
          x.cat >= 0 &&
          x.cat <= 4 &&
          typeof x.location === 'string' &&
          x.location.length <= 60,
      ) &&
      new Set(s.common.map((x) => JSON.stringify([normalize(x.name), x.cat]))).size === s.common.length &&
      Array.isArray(s.photos) &&
      s.photos.length <= 30 &&
      s.photos.every(
        (x) =>
          Array.isArray(x) &&
          x.length === 2 &&
          typeof x[0] === 'string' &&
          x[0].length <= 90 &&
          imageOK(x[1]),
      ) &&
      new Set(s.photos.map((x) => x[0])).size === s.photos.length
    );
  };
  const stockGroup = (x) => JSON.stringify([normalize(x.name), x.cat]);
  function groupStock(items) {
    const groups = new Map();
    for (const x of items) {
      const k = stockGroup(x);
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push(x);
    }
    return [...groups.values()].map((batches) => [...batches].sort((a, b) => left(a) - left(b)));
  }
  function groupAmounts(batches) {
    const sums = new Map();
    let presence = false;
    for (const x of batches) {
      if (!x.qty) continue;
      if (x.toggle) presence = true;
      else sums.set(x.unit, (sums.get(x.unit) || 0) + x.qty);
    }
    return (
      [...sums]
        .map(([u, n]) => n + ' ' + u)
        .concat(presence ? [sums.size ? '另有未計量' : '有'] : [])
        .join('、') || '沒有'
    );
  }
  function parseBatch(text, cat, location = '') {
    if (typeof text !== 'string' || !Number.isInteger(cat) || cat < 0 || cat > 4)
      throw Error('請確認新增內容及分類。');
    const lines = text
      .split(/[\n,，、；;]/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (!lines.length || lines.length > 80) throw Error('每次請輸入 1～80 項食材。');
    return lines.map((line, i) => {
      const m =
        line.match(/^(.+?)\s+(\d+)\s*([^\d\s]{0,8})$/u) ||
        line.match(/^(.+?)(\d+)\s*(包|盒|顆|塊|片|袋|瓶|根|把|條|份|罐|克|公斤|毫升|公升|[gG]|kg|ml)$/u);
      // A space allows custom units; without a space only common unit suffixes are parsed.
      if (
        /[+-]\d+(?:\s*(?:包|盒|顆|塊|片|袋|瓶|根|把|條|份|罐|克|公斤|毫升|公升|g|kg|ml)|$)|\d[.。]\d/u.test(
          line,
        ) ||
        (!m && /\s+\d+(?:\s+\d+|\s+\S{9,})/u.test(line))
      )
        throw Error('第 ' + (i + 1) + ' 項請使用整數數量。');
      const name = (m ? m[1] : line).trim(),
        qty = m ? +m[2] : 1,
        unit = m ? m[3] || '份' : '份';
      if (!name || name.length > 60 || !Number.isInteger(qty) || qty < 0 || qty > 999999)
        throw Error('第 ' + (i + 1) + ' 項品名或數量有誤。');
      return { ...item(name, cat, qty, unit, 0), toggle: !m, location: location.trim(), opened: '' };
    });
  }
  function setCommon(d, x, yes) {
    const s = stockInfo(d);
    s.common = s.common.filter((t) => stockGroup(t) !== stockGroup(x));
    if (yes) {
      if (s.common.length >= 80) throw Error('常用食材最多 80 項，請先移除不需要的項目。');
      s.common.unshift({ name: x.name, cat: x.cat, location: x.location || '' });
    }
    d.stockInfo = s;
  }
  function setImage(d, name, image) {
    const s = stockInfo(d),
      key = normalize(name);
    s.photos = s.photos.filter((x) => x[0] !== key);
    if (image) {
      if (!imageOK(image)) throw Error('圖片格式或容量有誤。');
      if (s.photos.length >= 30) throw Error('自訂照片最多 30 張，請先移除不需要的照片。');
      s.photos.push([key, image]);
    }
    d.stockInfo = s;
  }
  const customImage = (d, name) => stockInfo(d).photos.find((x) => x[0] === normalize(name))?.[1] || '';
  const bytes = (x) => new TextEncoder().encode(JSON.stringify(x)).length;
  // Only the immediately preceding inventory-related save can be undone. Never roll back a later family edit.
  function prepareUndo(before, after, label) {
    delete after.undoStock;
    const keys = ['items', 'shopping', 'stockInfo', 'kitchen', 'planner'];
    const changed = keys.filter((k) => JSON.stringify(before[k]) !== JSON.stringify(after[k]));
    if (
      !changed.some((k) => k !== 'kitchen') &&
      JSON.stringify(kitchen(before).history) === JSON.stringify(kitchen(after).history)
    )
      return;
    const previous = Object.fromEntries(
      changed.map((k) => [k, before[k] === undefined ? null : structuredClone(before[k])]),
    );
    after.undoStock = { label, previous };
    if (bytes(after.undoStock) > 240000 || bytes(after) >= 849000) delete after.undoStock;
  }
  function restoreStock(d) {
    if (!d.undoStock) throw Error('目前沒有可以復原的操作。');
    for (const [k, v] of Object.entries(d.undoStock.previous)) {
      if (v === null) delete d[k];
      else d[k] = structuredClone(v);
    }
    delete d.undoStock;
  }
  function undoOK(d) {
    if (d.undoStock === undefined) return true;
    const u = d.undoStock;
    if (
      !u ||
      typeof u.label !== 'string' ||
      u.label.length > 180 ||
      !u.previous ||
      typeof u.previous !== 'object' ||
      Array.isArray(u.previous) ||
      !Object.keys(u.previous).length ||
      !Object.keys(u.previous).every((k) =>
        ['items', 'shopping', 'stockInfo', 'kitchen', 'planner'].includes(k),
      ) ||
      bytes(u) > 240000
    )
      return false;
    const old = { ...d };
    restoreStock(old);
    return valid(old);
  }

  const mealTypes = ['早餐', '午餐', '晚餐', '宵夜'];
  const calendar = (d) => ({ entries: [], ratings: [], ...d?.planner });
  const dayOK = (s) =>
    typeof s === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(s) &&
    Number.isFinite(Date.parse(s)) &&
    new Date(s + 'T00:00:00Z').toISOString().slice(0, 10) === s;
  const dayAdd = (s, n) =>
    new Date(Date.parse(s + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);
  const weekStart = (s = date()) => dayAdd(s, -((new Date(s + 'T00:00:00Z').getUTCDay() + 6) % 7));
  const namesOK = (a) =>
    Array.isArray(a) &&
    a.length > 0 &&
    a.length <= 9 &&
    new Set(a).size === a.length &&
    a.every((n) => typeof n === 'string' && n.length > 0 && n.length <= 90);
  const portionOK = (e) =>
    Number.isInteger(e.adult) &&
    e.adult >= 1 &&
    e.adult <= 12 &&
    Number.isInteger(e.kids) &&
    e.kids >= 0 &&
    e.kids <= 12;
  function plannerOK(d) {
    if (d.planner === undefined) return true;
    if (!d.planner || typeof d.planner !== 'object' || Array.isArray(d.planner)) return false;
    const p = calendar(d),
      entries = p.entries,
      ratings = p.ratings;
    return (
      Array.isArray(entries) &&
      entries.length <= 420 &&
      entries.every(
        (e) =>
          e &&
          typeof e.id === 'string' &&
          /^[\da-f-]{36}$/i.test(e.id) &&
          dayOK(e.day) &&
          mealTypes.includes(e.meal) &&
          portionOK(e) &&
          namesOK(e.names) &&
          typeof e.done === 'boolean' &&
          (!e.done || dayOK(e.cookedDay)),
      ) &&
      new Set(entries.map((e) => e.id)).size === entries.length &&
      new Set(entries.map((e) => e.day + '|' + e.meal)).size === entries.length &&
      Array.isArray(ratings) &&
      ratings.length <= 2000 &&
      ratings.every(
        (r) =>
          r &&
          typeof r.name === 'string' &&
          r.name.length > 0 &&
          r.name.length <= 90 &&
          typeof r.by === 'string' &&
          r.by.length > 0 &&
          r.by.length <= 80 &&
          Number.isInteger(r.score) &&
          r.score >= 1 &&
          r.score <= 5,
      ) &&
      new Set(ratings.map((r) => JSON.stringify([r.name, r.by]))).size === ratings.length
    );
  }
  function setPlan(d, data) {
    const p = calendar(d),
      existing = p.entries.find((e) => e.day === data.day && e.meal === data.meal);
    if (existing?.done) throw Error('這餐已記錄烹調，請選擇其他餐別。');
    if (data.id && existing?.id !== data.id) throw Error('菜單已變更，請重新開啟。');
    if (!existing && p.entries.length >= 420)
      throw Error('菜單已達 420 餐上限，請先移除不需要的舊計畫。');
    const e = {
      id: existing?.id || id(),
      day: data.day,
      meal: data.meal,
      adult: +data.adult,
      kids: +data.kids,
      names: [...data.names],
      done: false,
    };
    if (
      !dayOK(e.day) ||
      e.day < date() ||
      e.day > date(180) ||
      !mealTypes.includes(e.meal) ||
      !portionOK(e) ||
      !namesOK(e.names)
    )
      throw Error('請核對日期、餐別、人數與料理。可安排未來 180 天。');
    const rows = resolvePlan(d, e);
    if (rows.length !== e.names.length) throw Error('食譜不存在，請重新選擇。');
    if (rows.filter((r) => r.soup).length > 3 || rows.filter((r) => !r.soup).length > 6)
      throw Error('每餐最多 6 菜 3 湯。');
    p.entries = p.entries.filter((t) => t.id !== e.id).concat(e);
    d.planner = p;
    return e;
  }
  function removePlan(d, id) {
    const p = calendar(d),
      e = p.entries.find((t) => t.id === id);
    if (!e) throw Error('找不到這餐。');
    p.entries = p.entries.filter((t) => t.id !== id);
    d.planner = p;
  }
  function rate(d, name, by, score) {
    const p = calendar(d);
    p.ratings = p.ratings.filter((r) => r.name !== name || r.by !== by);
    if (score) {
      if (!Number.isInteger(score) || score < 1 || score > 5 || p.ratings.length >= 2000)
        throw Error('請確認評分（1～5 星）及資料容量。');
      p.ratings.push({ name, by, score });
    }
    d.planner = p;
  }
  function rating(d, name) {
    const all = calendar(d).ratings.filter((r) => r.name === name);
    return {
      count: all.length,
      average: all.length ? all.reduce((n, r) => n + r.score, 0) / all.length : 0,
    };
  }
  function resolvePlan(d, e) {
    const book = new Map(recipes(d, +e.adult + +e.kids / 2, 120, '', 'restore').map((r) => [r.name, r]));
    return e.names.map((n) => book.get(n)).filter(Boolean);
  }
  function scheduled(d) {
    const entries = calendar(d)
      .entries.filter((e) => !e.done && e.day >= date())
      .sort(
        (a, b) => a.day.localeCompare(b.day) || mealTypes.indexOf(a.meal) - mealTypes.indexOf(b.meal),
      );
    const reserved = new Map(),
      unknown = new Set(),
      plans = [],
      books = new Map();
    for (const e of entries) {
      const size = e.adult + e.kids / 2;
      if (!books.has(size))
        books.set(size, new Map(recipes(d, size, 120, '', 'restore').map((r) => [r.name, r])));
      const rows = e.names.map((n) => books.get(size).get(n)).filter(Boolean);
      const b = budget(d, rows, { reserved, day: e.day });
      for (const u of b.uses) {
        const previous = reserved.get(u.id);
        reserved.set(u.id, { ...u, amount: (previous?.amount || 0) + u.amount });
      }
      for (const u of b.manual) unknown.add(u.id);
      plans.push({
        entry: e,
        rows,
        unresolved: e.names.filter((n) => !rows.some((r) => r.name === n)),
        ...b,
      });
    }
    return { plans, reserved, unknown };
  }
  function reservedExcept(s, id) {
    const map = new Map(s.reserved);
    if (id)
      for (const u of s.plans.find((p) => p.entry.id === id)?.uses || []) {
        const prev = map.get(u.id),
          amount = (prev?.amount || 0) - u.amount;
        if (amount > 0) map.set(u.id, { ...prev, amount });
        else map.delete(u.id);
      }
    return map;
  }
  function weeklyBudget(d, start, s = scheduled(d)) {
    const end = dayAdd(start, 6),
      plans = s.plans.filter((p) => p.entry.day >= start && p.entry.day <= end),
      items = new Map();
    for (const p of plans)
      for (const x of p.items) {
        if (!items.has(x.key))
          items.set(x.key, {
            key: x.key,
            name: x.name,
            unit: x.unit,
            qty: 0,
            reserved: 0,
            missing: 0,
            pending: 0,
          });
        const t = items.get(x.key);
        t.qty += x.qty;
        t.reserved += x.qty - x.missing;
        t.missing += x.unknown ? 0 : x.missing;
        t.pending += x.unknown ? x.missing : 0;
      }
    const sorted = [...items.values()].sort(
      (a, b) =>
        Number(b.missing > 0) - Number(a.missing > 0) ||
        Number(b.pending > 0) - Number(a.pending > 0) ||
        a.name.localeCompare(b.name, 'zh-TW'),
    );
    return {
      plans,
      items: sorted,
      toBuy: sorted.filter((x) => x.missing > 0),
      pending: sorted.filter((x) => x.pending > 0),
    };
  }
  // Derive availability without mutating real inventory. Exact reservations retain the original batch IDs in scheduled().
  function available(d, id = null, day = date(), s = scheduled(d)) {
    const copy = structuredClone(d),
      uses = [...reservedExcept(s, id).values()];
    if (uses.length) consume(copy, uses, {});
    copy.items = copy.items.filter((x) => !x.expiry || x.expiry >= day);
    return copy;
  }
  function completePlan(d, id, rows, info) {
    const p = calendar(d),
      entry = id ? p.entries.find((t) => t.id === id) : null;
    if (id && (!entry || entry.done)) throw Error('這餐已煮過或已取消。');
    if (entry) {
      entry.done = true;
      entry.cookedDay = date();
      entry.names = rows.map((r) => r.name);
      d.planner = p;
    }
    recordCooking(d, rows, { ...info, planId: id || undefined });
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
      validKitchen(d) &&
      plannerOK(d) &&
      metaOK(d) &&
      undoOK(d) &&
      int(d.days, 90) &&
      [d.items, d.shopping, d.log].every(Array.isArray) &&
      new Set([...d.items, ...d.shopping].map((x) => x?.id)).size ===
        d.items.length + d.shopping.length &&
      d.items.every(
        (x) =>
          common(x) &&
          int(x.low) &&
          int(x.grams, 9999999) &&
          ((x.packSize === undefined && x.packUnit === undefined) ||
            (int(x.packSize) &&
              x.packSize > 0 &&
              [...recipeUnits.values()].includes(x.packUnit) &&
              !!x.packUnit &&
              !x.toggle)) &&
          str(x.note, 160) &&
          (x.location === undefined || str(x.location, 60)) &&
          (x.opened === undefined || x.opened === '' || openStates.includes(x.opened)) &&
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
  // Read-only dashboard projection. Count stock by product/category, alerts by batch.
  function dashboard(d) {
    const today = date();
    const available = d.items.filter((x) => x.qty > 0 && left(x) >= 0);
    const alerts = d.items.filter((x) => x.qty > 0 && left(x) <= d.days)
      .sort((a, b) => left(a) - left(b) || a.name.localeCompare(b.name));
    const { low, extra } = lists(d);
    const records = kitchen(d).history;
    const frequency = new Map();
    for (const r of records) {
      if (r.day > today) continue;
      for (const name of new Set(r.names)) {
        const f = frequency.get(name) || { name, count: 0, last: r.day };
        f.count++;
        if (r.day > f.last) f.last = r.day;
        frequency.set(name, f);
      }
    }
    const entries = calendar(d).entries.filter((e) => e.day === today);
    return {
      today, stockCount: groupStock(available).length, alerts,
      expired: alerts.filter((x) => left(x) < 0).length,
      shoppingCount: low.length + extra.length,
      entries, todayRecords: records.filter((r) => r.day === today),
      frequent: [...frequency.values()].sort((a, b) =>
        b.count - a.count || b.last.localeCompare(a.last) || a.name.localeCompare(b.name)),
      logs: d.log.slice(0, 3),
    };
  }
  function lists(d) {
    const groups = new Map(),
      extra = d.shopping;
    for (const x of d.items) {
      let k = JSON.stringify([x.name, x.cat, x.unit, x.grams, x.toggle, x.packSize, x.packUnit]);
      if (!groups.has(k)) groups.set(k, { ...x, qty: 0 });
      let g = groups.get(k);
      g.low = Math.max(g.low, x.low);
      if (left(x) >= 0) g.qty += x.qty;
    }
    const all = [...groups.values()];
    const low = all.filter(
      (x, index) =>
        x.qty <= x.low &&
        !(
          x.cat !== 4 &&
          !x.qty &&
          !x.low &&
          all.some((y, j) => sameFood(x, y, d) && (y.qty > 0 || y.low > 0 || j < index))
        ) &&
        !extra.some((y) => x.cat !== 4 && y.cat !== 4 && sameFood(x, y, d)),
    );
    const have = d.items.filter(
      (x) => x.qty > x.low && left(x) >= 0 && ![...low, ...extra].some((y) => sameFood(x, y, d)),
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
          !openStates.slice(1).includes(x.opened) &&
          (x.location || '') === (source.location || '') &&
          !x.grams &&
          !x.packSize &&
          !source.grams &&
          !source.packSize &&
          x.expiry === expiry,
      );
    if (
      target &&
      (!target.qty || (target.expiry === expiry && !openStates.slice(1).includes(target.opened)))
    ) {
      if (!target.qty && target.opened) target.opened = '';
      target.qty = target.toggle ? 1 : target.qty + qty;
      target.expiry = expiry;
    } else {
      d.items.push({
        ...item(source.name, source.cat, qty, source.unit, source.grams || 0),
        expiry,
        ...(source.location ? { location: source.location } : {}),
        toggle: !!source.toggle,
        ...(source.packSize ? { packSize: source.packSize, packUnit: source.packUnit } : {}),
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
    ['清炒毛豆', 10, '毛豆:150:克', '去殼毛豆用水煮熟，瀝乾。|少油翻炒，撒鹽拌勻。'],
    [
      '洋蔥炒蛋',
      12,
      '洋蔥:1:顆 雞蛋:2:顆',
      '洋蔥切絲，雞蛋打勻。|小火炒軟洋蔥，倒入蛋液，拌炒至完全凝固。',
    ],
    ['香煎鮭魚', 15, '鮭魚:2:片', '鮭魚去刺，擦乾後撒少許鹽。|鍋中抹油，兩面煎香，轉小火煎至中心熟透。'],
    ['清燙花椰菜', 10, '花椰菜:200:克', '切小朵，清洗乾淨。|放入加鹽的滾水煮至熟軟，瀝乾拌少許油。'],
    [
      '高麗菜煎餅',
      18,
      '高麗菜:150:克 雞蛋:2:顆',
      '高麗菜切細絲，與蛋液及鹽拌勻。|薄鋪在油鍋中，兩面煎到中心熟透。',
    ],
    [
      '嫩煎雞胸',
      20,
      '雞胸肉:250:克',
      '雞胸切成均勻薄片，以鹽調味。|熱鍋加油，兩面煎香，加少許水加蓋燜至中心全熟。',
    ],
    [
      '玉米豆腐煲',
      18,
      '玉米粒:120:克 豆腐:1:盒',
      '豆腐切大塊，與玉米粒一起放入小鍋。|加半碗水，小火燜至熟透，起鍋前加鹽。',
    ],
    [
      '番茄蛋花湯',
      12,
      '番茄:1:顆 雞蛋:1:顆',
      '番茄切片，用少許油炒出汁。|加兩碗水煮滾，淋入蛋液煮至凝固，加鹽調味。',
    ],
    [
      '洋蔥清湯',
      18,
      '洋蔥:1:顆',
      '洋蔥切細絲，用少許油小火炒至金黃。|加兩碗水煮滾，轉小火煮至甘甜，加鹽。',
    ],
    ['蛋花清湯', 8, '雞蛋:2:顆', '兩碗水煮滾，加少許鹽。|蛋液沿鍋邊慢慢倒入，待蛋花熟透後輕拌。'],
    [
      '高麗菜肉片湯',
      18,
      '高麗菜:150:克 豬:120:克',
      '高麗菜洗淨切片，放入兩碗滾水中煮軟。|逐片放入豬肉，煮至全熟後加鹽。',
    ],
    [
      '玉米蛋花湯',
      15,
      '玉米粒:150:克 雞蛋:1:顆',
      '將玉米粒加入兩碗水中煮至熟軟。|淋入打散的蛋液，煮至全熟再加鹽。',
    ],
    [
      '花椰菜濃湯',
      20,
      '花椰菜:180:克 洋蔥:1:顆',
      '洋蔥切丁炒軟，放入花椰菜，加水蓋過食材。|煮至軟透，用壓泥器壓碎，再次煮滾後加鹽。',
    ],
    [
      '鮭魚豆腐湯',
      20,
      '鮭魚:1:片 豆腐:1:盒',
      '鮭魚去刺切塊、豆腐切丁。|鍋中加兩碗水煮滾，放入豆腐與鮭魚，煮至熟透，加鹽。',
    ],
    [
      '蒜炒空心菜',
      10,
      '空心菜:250:克 蒜:2:瓣',
      '洗淨空心菜切段，菜梗和葉分開，蒜切末。|熱油炒香蒜末，先炒梗再下葉，加鹽和一點水，翻炒至軟。',
      '蔬菜',
      'https://icook.tw/recipes/119176',
      '愛料理',
    ],
    [
      '香菇扒青江菜',
      15,
      '青江菜:250:克 香菇:100:克 醬油:1:匙',
      '青江菜縱切洗淨，燙熟排盤。|香菇切片煸出香氣，加入醬油和兩匙水煮透，淋在青江菜上。',
      '蔬菜',
      'https://icook.tw/recipes/418862',
      '愛料理',
    ],
    [
      '蒜香菠菜',
      10,
      '菠菜:250:克 蒜:2:瓣',
      '菠菜洗淨去根，切成短段，蒜切片。|蒜片用小火煎香，下菠菜快炒至熟，起鍋前撒鹽。',
      '蔬菜',
      'https://icook.tw/recipes/437721/',
      '愛料理',
    ],
    [
      '雙菇四季豆',
      18,
      '四季豆:180:克 蘑菇:80:克 杏鮑菇:80:克',
      '四季豆去筋切段，先下滾水煮至完全熟軟。|兩種菇切片乾煎，放入四季豆，加油、鹽和胡椒拌炒。',
      '蔬菜',
      'https://food.ltn.com.tw/article/6032',
      '食譜自由配',
    ],
    [
      '椒鹽杏鮑菇',
      12,
      '杏鮑菇:250:克',
      '杏鮑菇切厚片，兩面輕劃格紋。|少油煎至水分收乾，兩面上色後撒鹽和胡椒。',
      '蔬菜',
      'https://icook.tw/recipes/257582',
      '愛料理',
    ],
    [
      '蒜香玉米筍',
      12,
      '玉米筍:180:克 蒜:2:瓣 奶油:10:克',
      '玉米筍縱切，放入鍋中加少許水燜熟。|開蓋收乾水分，轉小火加入奶油和蒜末，翻炒至香。',
      '蔬菜',
      'https://icook.tw/recipes/447492/',
      '愛料理',
    ],
    [
      '肉末燒茄子',
      20,
      '茄子:250:克 豬絞肉:100:克 蒜:2:瓣 醬油:1:匙',
      '茄子切條，先蒸至軟。|熱鍋炒散絞肉至全熟，加入蒜末、醬油及少量水。|放入茄條，小火翻拌至醬汁收濃。',
      '蔬菜',
      'https://food.ltn.com.tw/article/12345',
      '食譜自由配',
    ],
    [
      '香煎馬鈴薯',
      20,
      '馬鈴薯:300:克',
      '馬鈴薯削皮切薄片，用水沖去表面澱粉並擦乾。|平鋪油鍋中，加蓋小火煎至中心軟透，再開蓋將兩面煎黃，撒鹽。',
      '蔬菜',
      'https://icook.tw/recipes/259521/',
      '愛料理',
    ],
    [
      '醋拌小黃瓜',
      15,
      '小黃瓜:200:克 蒜:1:瓣 白醋:1:匙 糖:1:匙',
      '小黃瓜洗淨拍裂切段，抓少許鹽靜置十分鐘，倒掉水分。|加入切碎的蒜、白醋及糖拌勻，冷藏入味。',
      '蔬菜',
      'https://food.ltn.com.tw/article/4406',
      '食譜自由配',
    ],
    [
      '什錦炒高麗菜',
      15,
      '高麗菜:200:克 紅蘿蔔:50:克 香菇:60:克',
      '高麗菜切片，紅蘿蔔和香菇切絲。|先炒香菇和紅蘿蔔，再放高麗菜，沿鍋邊加水燜熟後調味。',
      '蔬菜',
      'https://food.ltn.com.tw/article/9859',
      '食譜自由配',
    ],
    [
      '絲瓜烘蛋',
      18,
      '絲瓜:200:克 雞蛋:3:顆',
      '絲瓜削皮切小丁，先炒軟並收乾多餘水分。|蛋液用鹽調味後倒入，轉小火加蓋烘至中心凝固，翻面煎熟。',
      '蛋豆',
      'https://food.ltn.com.tw/article/3175',
      '食譜自由配',
    ],
    [
      '菜脯蛋',
      12,
      '菜脯:40:克 雞蛋:3:顆',
      '菜脯沖洗切碎，先在鍋裡炒乾。|加一點油，倒入打散的蛋液，以中小火煎到兩面熟透。',
      '蛋豆',
      'https://icook.tw/recipes/111830',
      '愛料理',
    ],
    [
      '塔香菜脯煎蛋',
      15,
      '菜脯:30:克 九層塔:10:克 雞蛋:3:顆',
      '菜脯洗去部分鹽分，炒香放涼；九層塔洗淨切碎。|兩者拌入蛋液，熱油入鍋，煎至兩面金黃且中心熟透。',
      '蛋豆',
      'https://icook.tw/recipes/80876',
      '愛料理',
    ],
    [
      '紅蘿蔔炒蛋',
      12,
      '紅蘿蔔:120:克 雞蛋:2:顆',
      '紅蘿蔔刨絲，雞蛋打散加少許鹽。|先把紅蘿蔔用油炒軟，加入蛋液，用鍋鏟輕推至全熟。',
      '蛋豆',
      'https://icook.tw/recipes/256999',
      '愛料理',
    ],
    [
      '玉米炒蛋',
      10,
      '玉米粒:100:克 雞蛋:3:顆',
      '玉米粒先煮熟並瀝乾，蛋液加少許鹽。|熱鍋放油，玉米略炒後倒入蛋液，用中小火翻炒至凝固。',
      '蛋豆',
      'https://icook.tw/recipes/126680',
      '愛料理',
    ],
    [
      '肉末蒸豆腐',
      25,
      '豬絞肉:120:克 豆腐:1:盒 醬油:1:匙 青蔥:1:支',
      '豆腐瀝水切片排入深盤，絞肉拌醬油鋪薄薄一層。|水滾後放入蒸鍋，加蓋蒸至肉末中心熟透，撒上蔥花再蒸一分鐘。',
      '蛋豆',
      'https://icook.tw/recipes/252001',
      '愛料理',
    ],
    [
      '蔥燒豆腐',
      18,
      '豆腐:1:盒 青蔥:2:支 醬油:1:匙',
      '豆腐擦乾切厚塊，蔥切段。|兩面煎上色後放蔥白，倒入醬油和半碗水煨煮。|收汁時加入蔥綠，輕晃鍋子讓豆腐入味。',
      '蛋豆',
      'https://food.ltn.com.tw/article/8982',
      '食譜自由配',
    ],
    [
      '皮蛋拌豆腐',
      10,
      '皮蛋:2:顆 豆腐:1:盒 醬油:1:匙 青蔥:1:支',
      '豆腐依包裝說明加熱後放涼瀝乾，皮蛋去殼切丁。|豆腐與皮蛋排盤，淋上醬油和洗淨切細的蔥花，食用前拌開。',
      '蛋豆',
      'https://icook.tw/recipes/465989/',
      '愛料理',
    ],
    [
      '馬鈴薯燉肉',
      40,
      '馬鈴薯:250:克 豬:200:克 紅蘿蔔:100:克 洋蔥:1:顆 醬油:2:匙',
      '根莖切小塊、洋蔥切絲，先下鍋炒香洋蔥和豬肉片。|放入馬鈴薯及紅蘿蔔，倒入醬油，加水至食材八分高。|加蓋小火燉到根莖軟透、豬肉熟透，再開蓋收汁。',
      '肉類',
      'https://food.ltn.com.tw/article/8828',
      '食譜自由配',
    ],
    [
      '薑燒豬肉',
      18,
      '豬:220:克 薑:15:克 洋蔥:1:顆 醬油:1:匙 糖:1:匙',
      '薑磨成泥，與糖、醬油及少許水調勻。|洋蔥切絲炒軟，加入肉片拌炒，倒入薑汁煮到全熟並略收汁。',
      '肉類',
      'https://food.ltn.com.tw/article/8357',
      '食譜自由配',
    ],
    [
      '瓜仔肉',
      25,
      '豬絞肉:200:克 醬瓜:60:克',
      '醬瓜切碎，和絞肉加兩匙水拌到有黏性。|輕壓成薄餅放入深盤，入蒸鍋蒸到中心全熟，取出後把盤汁淋回。',
      '肉類',
      'https://icook.tw/recipes/303748',
      '愛料理',
    ],
    [
      '蒜泥白肉',
      20,
      '豬:220:克 蒜:4:瓣 醬油:1:匙',
      '蒜壓泥，和醬油及少量開水拌成醬。|豬肉薄片逐片放入沸水，煮熟後撈起，瀝乾再淋上蒜泥醬。',
      '肉類',
      'https://icook.tw/recipes/404342',
      '愛料理',
    ],
    [
      '青椒洋蔥炒牛肉',
      20,
      '牛:200:克 青椒:1:顆 洋蔥:1:顆 醬油:1:匙',
      '牛肉逆紋切薄，青椒去籽切條，洋蔥切絲。|熱油快炒牛肉，再加入洋蔥和青椒。|沿鍋邊加入醬油，拌炒至牛肉熟透。',
      '肉類',
      'https://icook.tw/recipes/255851',
      '愛料理',
    ],
    [
      '番茄牛肉滑蛋',
      18,
      '牛:180:克 番茄:2:顆 雞蛋:2:顆',
      '牛肉切薄片，番茄切塊。蛋液先炒至凝固備用。|炒熟肉片，加入番茄煮出汁，蛋塊回鍋，加鹽拌勻。',
      '肉類',
      'https://icook.tw/recipes/190499',
      '愛料理',
    ],
    [
      '蒜香雞腿排',
      25,
      '雞腿肉:320:克 蒜:3:瓣',
      '去骨雞腿擦乾，厚處劃開，兩面抹鹽。|雞皮朝下慢煎，翻面後放蒜片，加蓋燜至肉的中心全熟。|開蓋收乾湯汁，切塊盛盤。',
      '肉類',
      'https://icook.tw/recipes/156732',
      '愛料理',
    ],
    [
      '香菇蒸雞',
      35,
      '雞腿肉:300:克 香菇:100:克 薑:10:克 醬油:1:匙',
      '去骨雞腿切小塊，鮮香菇切片，薑切絲。|全部拌醬油平鋪於深盤，放入已冒蒸氣的鍋中蒸到雞肉中心熟透。',
      '肉類',
      'https://icook.tw/recipes/422640',
      '愛料理',
    ],
    [
      '蔥爆雞丁',
      20,
      '雞胸肉:250:克 青蔥:3:支 蒜:2:瓣 醬油:1:匙',
      '雞胸切小丁；蔥切段，蔥白與蔥綠分開。|油鍋中炒香蒜末和蔥白，加入雞丁炒至熟透。|下醬油拌勻，最後加入蔥綠炒香。',
      '肉類',
      'https://icook.tw/recipes/481578/',
      '愛料理',
    ],
    [
      '塔香三杯雞',
      35,
      '雞腿肉:320:克 薑:15:克 蒜:4:瓣 九層塔:10:克 麻油:1:匙 醬油:2:匙 米酒:2:匙',
      '去骨雞腿切塊，麻油小火煸香薑片和蒜。|加入雞肉煎上色，倒入醬油與米酒，補少量水加蓋燒至雞肉全熟。|開蓋收汁，拌入九層塔即起鍋。',
      '肉類',
      'https://food.ltn.com.tw/article/880',
      '食譜自由配',
    ],
    [
      '薑蔥蒸鱸魚',
      20,
      '鱸魚:300:克 青蔥:1:支 薑:12:克 醬油:1:匙',
      '魚片挑刺，鋪上薑絲及蔥白。|水滾後入鍋蒸至魚肉熟透，倒去多餘湯水。|放上蔥綠，將醬油用熱水調開後淋上。',
      '海鮮',
      'https://food.ltn.com.tw/article/8599',
      '食譜自由配',
    ],
    [
      '乾煎鯖魚',
      15,
      '鯖魚:2:片',
      '鯖魚片擦乾去刺，無調味的魚片可薄撒鹽。|魚皮朝下入鍋，中小火煎至酥脆，翻面煎熟。',
      '海鮮',
      'https://icook.tw/recipes/272296',
      '愛料理',
    ],
    [
      '味噌煮鯖魚',
      20,
      '鯖魚:2:片 味噌:1:匙 薑:10:克 糖:1:匙',
      '薑切片，味噌用半碗溫水調散。|糖和薑片加半碗水煮開，放入鯖魚片蓋煮至熟。|倒入味噌汁，以小火浸煮入味。',
      '海鮮',
      'https://food.ltn.com.tw/article/12460',
      '食譜自由配',
    ],
    [
      '塔香蛤蜊',
      15,
      '蛤蜊:350:克 九層塔:10:克 蒜:3:瓣',
      '已吐沙的蛤蜊沖淨，九層塔洗淨摘葉。|炒香蒜末，倒入蛤蜊和少量水，加蓋燜至熟透。|去掉沒開口的蛤蜊，拌入九層塔。',
      '海鮮',
      'https://food.ltn.com.tw/article/4645',
      '食譜自由配',
    ],
    [
      '蛤蜊燴絲瓜',
      18,
      '蛤蜊:250:克 絲瓜:300:克 薑:8:克',
      '絲瓜去皮切滾刀塊，薑切絲。|薑絲與絲瓜略炒，加少許水燜至半透明。|加入吐沙洗淨的蛤蜊，煮透後去除未開口者，留少許湯汁盛盤。',
      '海鮮',
      'https://food.ltn.com.tw/article/3766',
      '食譜自由配',
    ],
    [
      '鮮蝦絲瓜炒蛋',
      15,
      '蝦:120:克 絲瓜:200:克 雞蛋:2:顆',
      '蛋液先炒熟，盛出備用。|先炒絲瓜，加少許水燜軟，加入蝦仁炒至全熟。|倒回蛋塊，加鹽輕輕翻勻。',
      '海鮮',
      'https://icook.tw/recipes/132756',
      '愛料理',
    ],
    [
      '蝦仁炒花椰菜',
      15,
      '蝦:150:克 花椰菜:200:克',
      '花椰菜切小朵，先用滾水燙熟。|熱鍋放油炒熟蝦仁，加入花椰菜，以鹽和胡椒拌勻。',
      '海鮮',
      'https://icook.tw/recipes/424815',
      '愛料理',
    ],
    [
      '蒜香奶油蝦仁',
      12,
      '蝦:180:克 奶油:15:克 蒜:3:瓣',
      '蝦仁去腸泥擦乾，蒜切細末。|以少量油煎蝦仁至熟，轉小火，加入奶油與蒜末裹勻。',
      '海鮮',
      'https://icook.tw/recipes/482180/',
      '愛料理',
    ],
    [
      '雞肉親子丼',
      20,
      '白飯:300:克 雞腿肉:180:克 洋蔥:1:顆 雞蛋:2:顆 醬油:1:匙',
      '去骨雞腿切丁，洋蔥切絲，醬油加半碗水煮滾。|加入洋蔥和雞肉煮透，淋入蛋液，加蓋燜至完全凝固。|分盛在熱白飯上。',
      '主食',
      'https://icook.tw/recipes/234282',
      '愛料理',
    ],
    [
      '咖哩雞肉飯',
      40,
      '白飯:300:克 雞胸肉:200:克 馬鈴薯:150:克 紅蘿蔔:80:克 咖哩塊:40:克',
      '雞肉切小塊，馬鈴薯與紅蘿蔔切丁。|雞肉炒香，放入蔬菜，加水蓋過煮到軟熟。|轉小火拌入咖哩塊，攪至濃稠，確認雞肉熟透後配熱飯。',
      '主食',
      'https://icook.tw/recipes/468761/',
      '愛料理',
    ],
    [
      '火腿蛋炒飯',
      12,
      '白飯:300:克 火腿:80:克 雞蛋:2:顆',
      '火腿切丁煎香，雞蛋打散後倒入炒熟。|放入煮好的白飯炒散，加鹽和胡椒炒到整鍋熱透。',
      '主食',
      'https://icook.tw/recipes/341216',
      '愛料理',
    ],
    [
      '蝦仁蛋炒飯',
      15,
      '白飯:300:克 蝦:120:克 雞蛋:2:顆 青蔥:1:支',
      '蝦仁去腸泥，蔥切末，雞蛋打散。|蝦仁炒熟，撥至一側，加入蛋液炒到凝固。|加入白飯翻炒至熱透，以鹽和蔥花收尾。',
      '主食',
      'https://icook.tw/recipes/408360',
      '愛料理',
    ],
    [
      '鮭魚炒飯',
      18,
      '白飯:300:克 鮭魚:1:片 雞蛋:1:顆',
      '鮭魚片煎熟後去刺剝碎。|蛋液炒熟，加入熟白飯壓散，放入鮭魚拌炒至熱透。',
      '主食',
      'https://icook.tw/recipes/399222',
      '愛料理',
    ],
    [
      '蒜香蛤蜊義大利麵',
      25,
      '義大利麵:180:克 蛤蜊:300:克 蒜:3:瓣',
      '麵條依包裝時間煮熟，保留少量煮麵水。|炒香蒜片，放入已吐沙蛤蜊和煮麵水，加蓋煮透，丟掉未開口者。|加入麵條拌到醬汁附著。',
      '主食',
      'https://food.ltn.com.tw/article/11482',
      '食譜自由配',
    ],
    [
      '香菇雞湯',
      55,
      '雞腿肉:300:克 香菇:120:克 薑:12:克',
      '雞腿肉切塊，鮮香菇對切，薑切片。|加入約三碗水煮滾，撈去浮沫，轉小火燉至雞肉熟軟，加鹽調味。',
      '湯品',
      'https://food.ltn.com.tw/article/3739',
      '食譜自由配',
    ],
    [
      '蒜頭蛤蜊雞湯',
      50,
      '雞腿肉:250:克 蒜:8:瓣 蛤蜊:200:克',
      '整瓣蒜頭和雞肉加三碗水煮開，小火燉至蒜頭綿軟、雞肉熟透。|加入吐沙洗淨的蛤蜊煮熟，去掉未開口者再試味道。',
      '湯品',
      'https://food.ltn.com.tw/article/5213',
      '食譜自由配',
    ],
    [
      '白蘿蔔排骨湯',
      65,
      '白蘿蔔:300:克 豬排骨:300:克 薑:10:克',
      '排骨汆燙洗淨，白蘿蔔削皮切塊。|排骨加薑片與四碗水煮滾，小火燉半小時。|放入蘿蔔，續煮至肉熟且蘿蔔能輕易插透，再加鹽。',
      '湯品',
      'https://food.ltn.com.tw/article/4938',
      '食譜自由配',
    ],
    [
      '蘿蔔玉米排骨湯',
      70,
      '白蘿蔔:180:克 玉米:1:根 豬排骨:300:克',
      '玉米切段、蘿蔔去皮切塊，排骨先汆燙。|排骨與玉米加四碗水燉煮約半小時，再下蘿蔔煮至食材熟軟。',
      '湯品',
      'https://icook.tw/recipes/87610',
      '愛料理',
    ],
    [
      '竹筍排骨湯',
      70,
      '竹筍:250:克 豬排骨:300:克',
      '選用煮熟的竹筍，切成厚片。排骨汆燙後洗淨。|排骨加四碗水燉煮，放入熟筍續煮至肉軟，以鹽提味。',
      '湯品',
      'https://food.ltn.com.tw/article/10688',
      '食譜自由配',
    ],
    [
      '金針排骨湯',
      65,
      '乾金針:15:克 豬排骨:300:克 薑:10:克',
      '乾金針依包裝指示浸泡清洗並瀝乾，排骨汆燙。|排骨、薑片加四碗水小火燉熟，再放金針煮透並調味。',
      '湯品',
      'https://food.ltn.com.tw/article/4348',
      '食譜自由配',
    ],
    [
      '冬瓜貢丸湯',
      30,
      '冬瓜:300:克 貢丸:6:顆 薑:8:克',
      '冬瓜去皮去籽切小塊，薑切絲。|加三碗水煮到冬瓜轉透明，放貢丸煮至中心熟透，加鹽。',
      '湯品',
      'https://cookpad.com/tw/%E9%A3%9F%E8%AD%9C/15305481',
      'Cookpad',
    ],
    [
      '山藥雞湯',
      55,
      '山藥:200:克 雞腿肉:300:克 薑:10:克',
      '雞肉與薑片加三碗水煮開，撇沫後小火燉熟。|山藥削皮切塊放入，繼續煮到鬆軟再調味。',
      '湯品',
      'https://food.ltn.com.tw/article/8636',
      '食譜自由配',
    ],
    [
      '麻油薑片雞湯',
      40,
      '雞腿肉:300:克 麻油:2:匙 薑:25:克',
      '麻油小火煸厚薑片，待邊緣略捲，放入雞肉塊煎香。|加三碗熱水煮開，轉小火煨至雞肉中心全熟，起鍋前加鹽。',
      '湯品',
      'https://food.ltn.com.tw/article/8404',
      '食譜自由配',
    ],
    [
      '蔬菜牛肉羅宋湯',
      90,
      '牛:250:克 番茄:2:顆 高麗菜:150:克 洋蔥:1:顆 馬鈴薯:150:克',
      '牛肉切小塊煎香，加入洋蔥絲及番茄塊炒軟。|加四碗水燉至牛肉熟軟，再放入馬鈴薯丁及高麗菜。|蔬菜煮透後用黑胡椒與鹽調味。',
      '湯品',
      'https://icook.tw/recipes/118285',
      '愛料理',
    ],
    [
      '鮭魚味噌湯',
      20,
      '鮭魚:1:片 味噌:1:匙 豆腐:1:盒 青蔥:1:支',
      '鮭魚去刺切塊，豆腐切丁。|兩碗水煮滾，魚肉與豆腐入鍋煮熟。|關小火，舀少量湯化開味噌，攪回鍋中，撒上蔥花。',
      '湯品',
      'https://food.ltn.com.tw/article/4547',
      '食譜自由配',
    ],
    [
      '菇香蔬菜味噌湯',
      18,
      '味噌:1:匙 香菇:80:克 高麗菜:120:克 紅蘿蔔:50:克',
      '鮮香菇與紅蘿蔔切片，加兩碗水煮至軟。|加入撕小片的高麗菜煮透，熄火後將味噌調開拌入。',
      '湯品',
      'https://food.ltn.com.tw/article/4546',
      '食譜自由配',
    ],
    [
      '薑絲蛤蜊湯',
      12,
      '蛤蜊:350:克 薑:10:克',
      '已吐沙的蛤蜊刷洗乾淨，薑切細絲。|薑絲放入兩碗水中煮開，加蛤蜊煮熟，未開口者丟棄，試味再決定是否加鹽。',
      '湯品',
      'https://icook.tw/recipes/448858/',
      '愛料理',
    ],
    [
      '薑絲鱸魚湯',
      18,
      '鱸魚:250:克 薑:12:克',
      '鱸魚片檢查魚刺後切厚塊。|薑絲加兩碗半水煮出香氣，下魚片，小火煮透，鹽與胡椒調味。',
      '湯品',
      'https://icook.tw/recipes/474592/',
      '愛料理',
    ],
    [
      '蛤蜊絲瓜湯',
      18,
      '蛤蜊:200:克 絲瓜:250:克 薑:8:克',
      '絲瓜削皮切厚片，薑切絲，加兩碗水煮至瓜肉柔軟。|放入吐沙洗淨的蛤蜊，煮至全熟並去除未開口者。',
      '湯品',
      'https://food.ltn.com.tw/article/12201',
      '食譜自由配',
    ],
    [
      '紫菜蛋花湯',
      10,
      '乾紫菜:5:克 雞蛋:2:顆',
      '乾紫菜撕小片，雞蛋打勻。|紫菜放入兩碗滾水煮軟，繞圈淋入蛋液，煮至蛋花熟透，撒鹽與胡椒。',
      '湯品',
      'https://icook.tw/recipes/396118',
      '愛料理',
    ],
    [
      '海帶芽豆腐蛋花湯',
      15,
      '乾海帶芽:5:克 豆腐:1:盒 雞蛋:1:顆',
      '乾海帶芽依包裝指示泡開瀝乾，豆腐切小丁。|加兩碗半水煮透，沿鍋邊緩緩淋入蛋液，待凝固後拌勻調味。',
      '湯品',
      'https://icook.tw/recipes/227282/',
      '愛料理',
    ],
    [
      '青江菜豆腐湯',
      12,
      '青江菜:150:克 豆腐:1:盒',
      '青江菜切段，菜梗與葉分開。|兩碗水煮開，下豆腐塊和菜梗，最後加入菜葉煮熟，鹽與胡椒調味。',
      '湯品',
      'https://icook.tw/recipes/316253/',
      '愛料理',
    ],
    [
      '蘿蔔貢丸湯',
      30,
      '白蘿蔔:250:克 貢丸:6:顆 青蔥:1:支',
      '白蘿蔔去皮切細條，加三碗水煮到半透明。|下貢丸煮至中心熟透，起鍋前加入蔥花和少許胡椒。',
      '湯品',
      'https://icook.tw/recipes/100796',
      '愛料理',
    ],
    [
      '南瓜玉米濃湯',
      30,
      '南瓜:300:克 玉米粒:100:克 鮮奶:150:毫升',
      '南瓜去皮去籽切丁，加水蓋過，煮軟後壓泥。|放入玉米粒煮熟，再倒入鮮奶，邊攪拌邊加熱至均勻，鹽調味。',
      '湯品',
      'https://icook.tw/recipes/123751/',
      '愛料理',
    ],
    [
      '馬鈴薯蘑菇濃湯',
      35,
      '馬鈴薯:200:克 蘑菇:150:克 洋蔥:1:顆 鮮奶:150:毫升',
      '洋蔥切丁與蘑菇片炒香，留少許菇片備用。|加入馬鈴薯小丁與兩碗水，煮透壓成泥。|拌入鮮奶小火加熱，放回菇片，調入胡椒和鹽。',
      '湯品',
      'https://icook.tw/recipes/248419/',
      '愛料理',
    ],
    [
      '白蘿蔔紫菜湯',
      25,
      '白蘿蔔:200:克 乾紫菜:5:克',
      '蘿蔔削皮刨絲，放入兩碗半水中煮至透明。|加入撕碎的紫菜繼續煮至柔軟，最後以鹽和胡椒調味。',
      '湯品',
      'https://icook.tw/recipes/449364/',
      '愛料理',
    ],
  ];
  dishes.push(
    ...[
      [
        '蒜炒高麗菜',
        12,
        '高麗菜:250:克 蒜:2:瓣',
        '高麗菜洗淨切段，較硬的菜梗與葉片分開，蒜拍碎。|熱鍋用少許油炒香蒜頭，先炒梗再放葉。|沿鍋邊加少許水，炒至熟軟，放鹽調味。',
        '蔬菜',
      ],
      [
        '蒜炒青江菜',
        12,
        '青江菜:250:克 蒜:2:瓣',
        '青江菜洗淨切段，較硬的菜梗與葉片分開，蒜拍碎。|熱鍋用少許油炒香蒜頭，先炒梗再放葉。|沿鍋邊加少許水，炒至熟軟，放鹽調味。',
        '蔬菜',
      ],
      [
        '蒜炒地瓜葉',
        12,
        '地瓜葉:250:克 蒜:2:瓣',
        '地瓜葉洗淨切段，較硬的菜梗與葉片分開，蒜拍碎。|熱鍋用少許油炒香蒜頭，先炒梗再放葉。|沿鍋邊加少許水，炒至熟軟，放鹽調味。',
        '蔬菜',
      ],
      [
        '蒜炒小白菜',
        12,
        '小白菜:250:克 蒜:2:瓣',
        '小白菜洗淨切段，較硬的菜梗與葉片分開，蒜拍碎。|熱鍋用少許油炒香蒜頭，先炒梗再放葉。|沿鍋邊加少許水，炒至熟軟，放鹽調味。',
        '蔬菜',
      ],
      [
        '蒜炒油菜',
        12,
        '油菜:250:克 蒜:2:瓣',
        '油菜洗淨切段，較硬的菜梗與葉片分開，蒜拍碎。|熱鍋用少許油炒香蒜頭，先炒梗再放葉。|沿鍋邊加少許水，炒至熟軟，放鹽調味。',
        '蔬菜',
      ],
      [
        '蒜炒豆苗',
        12,
        '豆苗:200:克 蒜:2:瓣',
        '豆苗洗淨切段，較硬的菜梗與葉片分開，蒜拍碎。|熱鍋用少許油炒香蒜頭，先炒梗再放葉。|沿鍋邊加少許水，炒至熟軟，放鹽調味。',
        '蔬菜',
      ],
      [
        '蒜炒莧菜',
        12,
        '莧菜:250:克 蒜:2:瓣',
        '莧菜洗淨切段，較硬的菜梗與葉片分開，蒜拍碎。|熱鍋用少許油炒香蒜頭，先炒梗再放葉。|沿鍋邊加少許水，炒至熟軟，放鹽調味。',
        '蔬菜',
      ],
      [
        '蒜炒大陸妹',
        12,
        '大陸妹:250:克 蒜:2:瓣',
        '大陸妹洗淨切段，較硬的菜梗與葉片分開，蒜拍碎。|熱鍋用少許油炒香蒜頭，先炒梗再放葉。|沿鍋邊加少許水，炒至熟軟，放鹽調味。',
        '蔬菜',
      ],
      [
        '奶油煎櫛瓜',
        15,
        '櫛瓜:200:克 奶油:12:克',
        '櫛瓜洗淨，切成厚度一致的小塊，擦乾。|平底鍋薄抹油，攤平煎至表面金黃、中心熟透。|放入奶油小火翻拌，撒少許鹽與胡椒。',
        '蔬菜',
      ],
      [
        '奶油煎杏鮑菇',
        15,
        '杏鮑菇:180:克 奶油:12:克',
        '杏鮑菇洗淨，切成厚度一致的小塊，擦乾。|平底鍋薄抹油，攤平煎至表面金黃、中心熟透。|放入奶油小火翻拌，撒少許鹽與胡椒。',
        '蔬菜',
      ],
      [
        '奶油煎玉米筍',
        15,
        '玉米筍:180:克 奶油:12:克',
        '玉米筍洗淨，切成厚度一致的小塊，擦乾。|平底鍋薄抹油，攤平煎至表面金黃、中心熟透。|放入奶油小火翻拌，撒少許鹽與胡椒。',
        '蔬菜',
      ],
      [
        '奶油煎蘑菇',
        15,
        '蘑菇:180:克 奶油:12:克',
        '蘑菇洗淨，切成厚度一致的小塊，擦乾。|平底鍋薄抹油，攤平煎至表面金黃、中心熟透。|放入奶油小火翻拌，撒少許鹽與胡椒。',
        '蔬菜',
      ],
      [
        '奶油煎蘆筍',
        15,
        '蘆筍:180:克 奶油:12:克',
        '蘆筍洗淨，切成厚度一致的小塊，擦乾。|平底鍋薄抹油，攤平煎至表面金黃、中心熟透。|放入奶油小火翻拌，撒少許鹽與胡椒。',
        '蔬菜',
      ],
      [
        '奶油煎茭白筍',
        15,
        '茭白筍:200:克 奶油:12:克',
        '茭白筍洗淨，切成厚度一致的小塊，擦乾。|平底鍋薄抹油，攤平煎至表面金黃、中心熟透。|放入奶油小火翻拌，撒少許鹽與胡椒。',
        '蔬菜',
      ],
      [
        '蒜泥涼拌小黃瓜',
        18,
        '小黃瓜:180:克 蒜:2:瓣 白醋:1:匙 香油:1:匙',
        '小黃瓜洗淨切成適口大小，用滾水煮熟，瀝乾放涼。|將蒜磨成泥，加白醋、香油和鹽調成醬汁。|拌勻後稍微靜置，讓配菜入味。',
        '蔬菜',
      ],
      [
        '蒜泥涼拌木耳',
        18,
        '木耳:120:克 蒜:2:瓣 白醋:1:匙 香油:1:匙',
        '木耳洗淨切成適口大小，用滾水煮熟，瀝乾放涼。|將蒜磨成泥，加白醋、香油和鹽調成醬汁。|拌勻後稍微靜置，讓配菜入味。',
        '蔬菜',
      ],
      [
        '蒜泥涼拌海帶絲',
        18,
        '海帶絲:150:克 蒜:2:瓣 白醋:1:匙 香油:1:匙',
        '海帶絲洗淨切成適口大小，用滾水煮熟，瀝乾放涼。|將蒜磨成泥，加白醋、香油和鹽調成醬汁。|拌勻後稍微靜置，讓配菜入味。',
        '蔬菜',
      ],
      [
        '蒜泥涼拌豆芽菜',
        18,
        '豆芽菜:200:克 蒜:2:瓣 白醋:1:匙 香油:1:匙',
        '豆芽菜洗淨切成適口大小，用滾水煮熟，瀝乾放涼。|將蒜磨成泥，加白醋、香油和鹽調成醬汁。|拌勻後稍微靜置，讓配菜入味。',
        '蔬菜',
      ],
      [
        '蒜泥涼拌秋葵',
        18,
        '秋葵:180:克 蒜:2:瓣 白醋:1:匙 香油:1:匙',
        '秋葵洗淨切成適口大小，用滾水煮熟，瀝乾放涼。|將蒜磨成泥，加白醋、香油和鹽調成醬汁。|拌勻後稍微靜置，讓配菜入味。',
        '蔬菜',
      ],
      [
        '蒜泥涼拌花椰菜',
        18,
        '花椰菜:180:克 蒜:2:瓣 白醋:1:匙 香油:1:匙',
        '花椰菜洗淨切成適口大小，用滾水煮熟，瀝乾放涼。|將蒜磨成泥，加白醋、香油和鹽調成醬汁。|拌勻後稍微靜置，讓配菜入味。',
        '蔬菜',
      ],
      [
        '醬燒冬瓜',
        25,
        '冬瓜:300:克 醬油:1:匙 薑:8:克',
        '冬瓜去皮去籽切厚片，薑切絲。|炒香薑絲，放冬瓜煎香，加入醬油與半碗水燜至透明，收汁。',
        '蔬菜',
      ],
      [
        '乾煸四季豆',
        20,
        '四季豆:220:克 豬絞肉:60:克 蒜:2:瓣',
        '四季豆去筋切段，汆燙至全熟，瀝乾。|少油煸出皺皮，加入蒜末、絞肉炒至全熟，用鹽調味。',
        '蔬菜',
      ],
      [
        '金沙南瓜',
        25,
        '南瓜:250:克 鹹蛋:1:顆',
        '南瓜切薄片蒸熟。熟鹹蛋的蛋黃壓碎、蛋白切末。|少油將蛋黃炒至起泡，放南瓜輕拌，再酌加蛋白調味。',
        '蔬菜',
      ],
      [
        '薑絲炒絲瓜',
        15,
        '絲瓜:300:克 薑:10:克',
        '絲瓜去皮切厚片，薑切細絲。|小火煸香薑，下絲瓜加少許水，加蓋燜至軟嫩，放鹽調味。',
        '蔬菜',
      ],
      [
        '梅漬番茄',
        35,
        '番茄:3:顆 話梅:12:克 糖:1:匙',
        '用熱水泡話梅和糖，冷卻後濾去果核。|番茄洗淨切塊，浸入梅汁，冷藏半小時。',
        '蔬菜',
      ],
      [
        '麻油薑煎杏鮑菇',
        18,
        '杏鮑菇:200:克 麻油:1:匙 薑:15:克',
        '菇切厚片劃淺紋，薑切片。|麻油小火煸薑，放菇煎至兩面上色且熟透，撒鹽。',
        '蔬菜',
      ],
      [
        '乾煎豆包',
        12,
        '豆包:180:克 醬油:1:匙',
        '豆包吸乾水分，切小塊。|薄油小火兩面煎熟，淋入醬油和少許水收乾。',
        '蔬菜',
      ],
      [
        '香菇燴白菜',
        25,
        '大白菜:300:克 香菇:100:克 蒜:2:瓣',
        '菜梗切條，菜葉撕片，香菇切片。|蒜末炒香後放菇和菜梗，添水燜軟，最後下菜葉煮熟，加鹽。',
        '蔬菜',
      ],
      [
        '糖醋蓮藕',
        20,
        '蓮藕:200:克 白醋:2:匙 糖:1:匙',
        '蓮藕削皮切薄片，沸水煮透瀝乾。|醋、糖和少許鹽加水煮開，趁熱拌入藕片，放涼。',
        '蔬菜',
      ],
      [
        '烤地瓜條',
        35,
        '地瓜:300:克',
        '地瓜刷洗切成粗條，拌油和少許鹽。|平鋪於烤盤，烤箱預熱至 200°C，烤至中心鬆軟，中途翻面。',
        '蔬菜',
      ],
      [
        '菠菜炒蛋',
        15,
        '菠菜:100:克 雞蛋:3:顆',
        '菠菜洗淨切小塊。雞蛋加鹽打散。|熱油先將菠菜炒熟，轉小火倒入蛋液。|沿鍋底輕推至蛋液完全凝固。',
        '蛋豆',
      ],
      [
        '韭菜炒蛋',
        15,
        '韭菜:100:克 雞蛋:3:顆',
        '韭菜洗淨切小塊。雞蛋加鹽打散。|熱油先將韭菜炒熟，轉小火倒入蛋液。|沿鍋底輕推至蛋液完全凝固。',
        '蛋豆',
      ],
      [
        '木耳炒蛋',
        15,
        '木耳:80:克 雞蛋:3:顆',
        '木耳洗淨切小塊。雞蛋加鹽打散。|熱油先將木耳炒熟，轉小火倒入蛋液。|沿鍋底輕推至蛋液完全凝固。',
        '蛋豆',
      ],
      [
        '櫛瓜炒蛋',
        15,
        '櫛瓜:120:克 雞蛋:3:顆',
        '櫛瓜洗淨切小塊。雞蛋加鹽打散。|熱油先將櫛瓜炒熟，轉小火倒入蛋液。|沿鍋底輕推至蛋液完全凝固。',
        '蛋豆',
      ],
      [
        '小黃瓜炒蛋',
        15,
        '小黃瓜:120:克 雞蛋:3:顆',
        '小黃瓜洗淨切小塊。雞蛋加鹽打散。|熱油先將小黃瓜炒熟，轉小火倒入蛋液。|沿鍋底輕推至蛋液完全凝固。',
        '蛋豆',
      ],
      [
        '蘑菇炒蛋',
        15,
        '蘑菇:100:克 雞蛋:3:顆',
        '蘑菇洗淨切小塊。雞蛋加鹽打散。|熱油先將蘑菇炒熟，轉小火倒入蛋液。|沿鍋底輕推至蛋液完全凝固。',
        '蛋豆',
      ],
      [
        '蔥花炒蛋',
        10,
        '青蔥:2:支 雞蛋:3:顆',
        '青蔥切末，加入蛋液和少許鹽打散。|平底鍋加少許油，中火下蛋液，沿鍋底輕推至全熟。',
        '蛋豆',
      ],
      [
        '火腿炒蛋',
        15,
        '火腿:60:克 雞蛋:3:顆',
        '火腿切小丁。雞蛋加鹽打散。|熱油先將火腿炒熟，轉小火倒入蛋液。|沿鍋底輕推至蛋液完全凝固。',
        '蛋豆',
      ],
      [
        '甜椒炒蛋',
        15,
        '甜椒:1:顆 雞蛋:3:顆',
        '甜椒洗淨切小塊。雞蛋加鹽打散。|熱油先將甜椒炒熟，轉小火倒入蛋液。|沿鍋底輕推至蛋液完全凝固。',
        '蛋豆',
      ],
      [
        '九層塔炒蛋',
        15,
        '九層塔:15:克 雞蛋:3:顆',
        '九層塔洗淨切小塊。雞蛋加鹽打散。|熱油先將九層塔炒熟，轉小火倒入蛋液。|沿鍋底輕推至蛋液完全凝固。',
        '蛋豆',
      ],
      [
        '蛤蜊蒸蛋',
        25,
        '雞蛋:3:顆 蛤蜊:180:克',
        '蛤蜊吐沙洗淨，煮至開殼，去掉未開者，取肉。|雞蛋打散，加等體積溫水和少許鹽，過篩倒入耐熱碗。|加入配料，蓋小盤隔開水滴，蒸至中心完全凝固。',
        '蛋豆',
      ],
      [
        '蝦仁蒸蛋',
        25,
        '雞蛋:3:顆 蝦:80:克',
        '蝦仁去腸泥切丁煮熟。|雞蛋打散，加等體積溫水和少許鹽，過篩倒入耐熱碗。|加入配料，蓋小盤隔開水滴，蒸至中心完全凝固。',
        '蛋豆',
      ],
      [
        '香菇蒸蛋',
        25,
        '雞蛋:3:顆 香菇:60:克',
        '香菇切成小塊或剝粒，先煮熟。|雞蛋打散，加等體積溫水和少許鹽，過篩倒入耐熱碗。|加入配料，蓋小盤隔開水滴，蒸至中心完全凝固。',
        '蛋豆',
      ],
      [
        '毛豆蒸蛋',
        25,
        '雞蛋:3:顆 毛豆:60:克',
        '毛豆切成小塊或剝粒，先煮熟。|雞蛋打散，加等體積溫水和少許鹽，過篩倒入耐熱碗。|加入配料，蓋小盤隔開水滴，蒸至中心完全凝固。',
        '蛋豆',
      ],
      [
        '南瓜蒸蛋',
        25,
        '雞蛋:3:顆 南瓜:80:克',
        '南瓜切成小塊或剝粒，先煮熟。|雞蛋打散，加等體積溫水和少許鹽，過篩倒入耐熱碗。|加入配料，蓋小盤隔開水滴，蒸至中心完全凝固。',
        '蛋豆',
      ],
      [
        '玉米粒蒸蛋',
        25,
        '雞蛋:3:顆 玉米粒:60:克',
        '玉米粒切成小塊或剝粒，先煮熟。|雞蛋打散，加等體積溫水和少許鹽，過篩倒入耐熱碗。|加入配料，蓋小盤隔開水滴，蒸至中心完全凝固。',
        '蛋豆',
      ],
      [
        '紅燒豆腐',
        20,
        '豆腐:1:盒 醬油:1:匙 青蔥:1:支',
        '豆腐切厚片，擦乾煎至金黃。|加醬油與半碗水燒至入味，撒蔥花。',
        '蛋豆',
      ],
      [
        '香煎雞蛋豆腐',
        15,
        '雞蛋豆腐:1:盒',
        '雞蛋豆腐切厚片，吸乾表面水分。|平底鍋抹油，兩面煎至金黃且中心熱透，撒胡椒。',
        '蛋豆',
      ],
      [
        '麻婆豆腐',
        25,
        '豆腐:1:盒 豬絞肉:80:克 辣豆瓣醬:1:匙 蒜:2:瓣',
        '豆腐切丁汆燙。蒜切末，和絞肉一起炒熟。|炒香豆瓣醬，加少許水，放豆腐小火燒透。',
        '蛋豆',
      ],
      [
        '豆干炒肉絲',
        20,
        '豆干:160:克 豬:120:克 青蔥:2:支 醬油:1:匙',
        '豆干、豬肉切絲，青蔥切段。|炒熟肉絲，放豆干翻炒，淋醬油，拌入蔥段。',
        '蛋豆',
      ],
      [
        '三杯豆腐',
        25,
        '豆腐:1:盒 九層塔:15:克 麻油:1:匙 醬油:1:匙 米酒:1:匙',
        '豆腐切塊擦乾，麻油煎至定型。|加米酒、醬油與少量水，小火燜至收汁，拌入九層塔。',
        '蛋豆',
      ],
      [
        '蔥花蛋捲',
        15,
        '雞蛋:3:顆 青蔥:2:支',
        '雞蛋加蔥花和鹽打勻。|薄油小火分次倒入蛋液，逐層捲起，最後加蓋煎至中心完全凝固，切段。',
        '蛋豆',
      ],
      [
        '苦瓜鹹蛋',
        18,
        '苦瓜:200:克 鹹蛋:1:顆 蒜:1:瓣',
        '苦瓜去籽切薄片汆燙，熟鹹蛋壓碎。|蒜末炒香，加鹹蛋炒至起泡，再加苦瓜炒至全熟。',
        '蛋豆',
      ],
      [
        '番茄燴豆腐',
        20,
        '番茄:2:顆 豆腐:1:盒 青蔥:1:支',
        '番茄切丁炒出汁，豆腐切塊。|加少量水和豆腐燜至入味，加鹽調味並撒蔥花。',
        '蛋豆',
      ],
      [
        '甜椒炒雞柳',
        22,
        '甜椒:1:顆 雞腿肉:220:克 蒜:2:瓣 醬油:1:匙',
        '甜椒洗淨切細，蒜切末，雞腿肉切細條。|熱油鍋將肉絲炒至熟透，先盛出。|蒜末爆香後下甜椒炒熟，放回肉絲，淋醬油拌勻。',
        '肉類',
      ],
      [
        '櫛瓜炒雞柳',
        22,
        '櫛瓜:150:克 雞腿肉:220:克 蒜:2:瓣 醬油:1:匙',
        '櫛瓜洗淨切細，蒜切末，雞腿肉切細條。|熱油鍋將肉絲炒至熟透，先盛出。|蒜末爆香後下櫛瓜炒熟，放回肉絲，淋醬油拌勻。',
        '肉類',
      ],
      [
        '芹菜炒雞柳',
        22,
        '芹菜:100:克 雞腿肉:220:克 蒜:2:瓣 醬油:1:匙',
        '芹菜洗淨切細，蒜切末，雞腿肉切細條。|熱油鍋將肉絲炒至熟透，先盛出。|蒜末爆香後下芹菜炒熟，放回肉絲，淋醬油拌勻。',
        '肉類',
      ],
      [
        '木耳炒雞柳',
        22,
        '木耳:80:克 雞腿肉:220:克 蒜:2:瓣 醬油:1:匙',
        '木耳洗淨切細，蒜切末，雞腿肉切細條。|熱油鍋將肉絲炒至熟透，先盛出。|蒜末爆香後下木耳炒熟，放回肉絲，淋醬油拌勻。',
        '肉類',
      ],
      [
        '蘆筍炒雞柳',
        22,
        '蘆筍:150:克 雞腿肉:220:克 蒜:2:瓣 醬油:1:匙',
        '蘆筍洗淨切細，蒜切末，雞腿肉切細條。|熱油鍋將肉絲炒至熟透，先盛出。|蒜末爆香後下蘆筍炒熟，放回肉絲，淋醬油拌勻。',
        '肉類',
      ],
      [
        '豆芽菜炒雞柳',
        22,
        '豆芽菜:160:克 雞腿肉:220:克 蒜:2:瓣 醬油:1:匙',
        '豆芽菜洗淨切細，蒜切末，雞腿肉切細條。|熱油鍋將肉絲炒至熟透，先盛出。|蒜末爆香後下豆芽菜炒熟，放回肉絲，淋醬油拌勻。',
        '肉類',
      ],
      [
        '竹筍炒雞柳',
        22,
        '竹筍:160:克 雞腿肉:220:克 蒜:2:瓣 醬油:1:匙',
        '竹筍洗淨切細，蒜切末，雞腿肉切細條。|熱油鍋將肉絲炒至熟透，先盛出。|蒜末爆香後下竹筍炒熟，放回肉絲，淋醬油拌勻。',
        '肉類',
      ],
      [
        '高麗菜炒雞柳',
        22,
        '高麗菜:200:克 雞腿肉:220:克 蒜:2:瓣 醬油:1:匙',
        '高麗菜洗淨切細，蒜切末，雞腿肉切細條。|熱油鍋將肉絲炒至熟透，先盛出。|蒜末爆香後下高麗菜炒熟，放回肉絲，淋醬油拌勻。',
        '肉類',
      ],
      [
        '甜椒炒牛肉絲',
        22,
        '甜椒:1:顆 牛:180:克 蒜:2:瓣 醬油:1:匙',
        '甜椒洗淨切細，蒜切末，牛肉切細條。|熱油鍋將肉絲炒至熟透，先盛出。|蒜末爆香後下甜椒炒熟，放回肉絲，淋醬油拌勻。',
        '肉類',
      ],
      [
        '櫛瓜炒牛肉絲',
        22,
        '櫛瓜:150:克 牛:180:克 蒜:2:瓣 醬油:1:匙',
        '櫛瓜洗淨切細，蒜切末，牛肉切細條。|熱油鍋將肉絲炒至熟透，先盛出。|蒜末爆香後下櫛瓜炒熟，放回肉絲，淋醬油拌勻。',
        '肉類',
      ],
      [
        '芹菜炒牛肉絲',
        22,
        '芹菜:100:克 牛:180:克 蒜:2:瓣 醬油:1:匙',
        '芹菜洗淨切細，蒜切末，牛肉切細條。|熱油鍋將肉絲炒至熟透，先盛出。|蒜末爆香後下芹菜炒熟，放回肉絲，淋醬油拌勻。',
        '肉類',
      ],
      [
        '木耳炒牛肉絲',
        22,
        '木耳:80:克 牛:180:克 蒜:2:瓣 醬油:1:匙',
        '木耳洗淨切細，蒜切末，牛肉切細條。|熱油鍋將肉絲炒至熟透，先盛出。|蒜末爆香後下木耳炒熟，放回肉絲，淋醬油拌勻。',
        '肉類',
      ],
      [
        '蘆筍炒牛肉絲',
        22,
        '蘆筍:150:克 牛:180:克 蒜:2:瓣 醬油:1:匙',
        '蘆筍洗淨切細，蒜切末，牛肉切細條。|熱油鍋將肉絲炒至熟透，先盛出。|蒜末爆香後下蘆筍炒熟，放回肉絲，淋醬油拌勻。',
        '肉類',
      ],
      [
        '豆芽菜炒牛肉絲',
        22,
        '豆芽菜:160:克 牛:180:克 蒜:2:瓣 醬油:1:匙',
        '豆芽菜洗淨切細，蒜切末，牛肉切細條。|熱油鍋將肉絲炒至熟透，先盛出。|蒜末爆香後下豆芽菜炒熟，放回肉絲，淋醬油拌勻。',
        '肉類',
      ],
      [
        '竹筍炒牛肉絲',
        22,
        '竹筍:160:克 牛:180:克 蒜:2:瓣 醬油:1:匙',
        '竹筍洗淨切細，蒜切末，牛肉切細條。|熱油鍋將肉絲炒至熟透，先盛出。|蒜末爆香後下竹筍炒熟，放回肉絲，淋醬油拌勻。',
        '肉類',
      ],
      [
        '高麗菜炒牛肉絲',
        22,
        '高麗菜:200:克 牛:180:克 蒜:2:瓣 醬油:1:匙',
        '高麗菜洗淨切細，蒜切末，牛肉切細條。|熱油鍋將肉絲炒至熟透，先盛出。|蒜末爆香後下高麗菜炒熟，放回肉絲，淋醬油拌勻。',
        '肉類',
      ],
      [
        '甜椒炒豬肉絲',
        22,
        '甜椒:1:顆 豬:180:克 蒜:2:瓣 醬油:1:匙',
        '甜椒洗淨切細，蒜切末，豬肉切細條。|熱油鍋將肉絲炒至熟透，先盛出。|蒜末爆香後下甜椒炒熟，放回肉絲，淋醬油拌勻。',
        '肉類',
      ],
      [
        '櫛瓜炒豬肉絲',
        22,
        '櫛瓜:150:克 豬:180:克 蒜:2:瓣 醬油:1:匙',
        '櫛瓜洗淨切細，蒜切末，豬肉切細條。|熱油鍋將肉絲炒至熟透，先盛出。|蒜末爆香後下櫛瓜炒熟，放回肉絲，淋醬油拌勻。',
        '肉類',
      ],
      [
        '芹菜炒豬肉絲',
        22,
        '芹菜:100:克 豬:180:克 蒜:2:瓣 醬油:1:匙',
        '芹菜洗淨切細，蒜切末，豬肉切細條。|熱油鍋將肉絲炒至熟透，先盛出。|蒜末爆香後下芹菜炒熟，放回肉絲，淋醬油拌勻。',
        '肉類',
      ],
      [
        '木耳炒豬肉絲',
        22,
        '木耳:80:克 豬:180:克 蒜:2:瓣 醬油:1:匙',
        '木耳洗淨切細，蒜切末，豬肉切細條。|熱油鍋將肉絲炒至熟透，先盛出。|蒜末爆香後下木耳炒熟，放回肉絲，淋醬油拌勻。',
        '肉類',
      ],
      [
        '蘆筍炒豬肉絲',
        22,
        '蘆筍:150:克 豬:180:克 蒜:2:瓣 醬油:1:匙',
        '蘆筍洗淨切細，蒜切末，豬肉切細條。|熱油鍋將肉絲炒至熟透，先盛出。|蒜末爆香後下蘆筍炒熟，放回肉絲，淋醬油拌勻。',
        '肉類',
      ],
      [
        '豆芽菜炒豬肉絲',
        22,
        '豆芽菜:160:克 豬:180:克 蒜:2:瓣 醬油:1:匙',
        '豆芽菜洗淨切細，蒜切末，豬肉切細條。|熱油鍋將肉絲炒至熟透，先盛出。|蒜末爆香後下豆芽菜炒熟，放回肉絲，淋醬油拌勻。',
        '肉類',
      ],
      [
        '竹筍炒豬肉絲',
        22,
        '竹筍:160:克 豬:180:克 蒜:2:瓣 醬油:1:匙',
        '竹筍洗淨切細，蒜切末，豬肉切細條。|熱油鍋將肉絲炒至熟透，先盛出。|蒜末爆香後下竹筍炒熟，放回肉絲，淋醬油拌勻。',
        '肉類',
      ],
      [
        '高麗菜炒豬肉絲',
        22,
        '高麗菜:200:克 豬:180:克 蒜:2:瓣 醬油:1:匙',
        '高麗菜洗淨切細，蒜切末，豬肉切細條。|熱油鍋將肉絲炒至熟透，先盛出。|蒜末爆香後下高麗菜炒熟，放回肉絲，淋醬油拌勻。',
        '肉類',
      ],
      [
        '照燒雞腿',
        25,
        '雞腿肉:300:克 醬油:2:匙 米酒:1:匙 糖:1:匙',
        '雞腿排擦乾，皮朝下入鍋煎香，翻面煎熟。|加醬油、酒、糖與少許水，反覆淋汁，收至醬汁裹住雞肉。',
        '肉類',
      ],
      [
        '沙茶牛肉',
        15,
        '牛:200:克 沙茶醬:1:匙 青蔥:2:支',
        '牛肉逆紋切片，蔥切段。|炒香蔥白與沙茶醬，加牛肉大火炒熟，拌入蔥綠。',
        '肉類',
      ],
      [
        '梅干扣肉',
        90,
        '五花肉:350:克 梅干菜:80:克 醬油:2:匙',
        '梅干菜泡洗去砂切碎，五花肉汆燙後切片。|肉片煎香，和梅干菜、醬油、少許水排入碗中，蒸至肉軟透。',
        '肉類',
      ],
      [
        '糖醋里肌',
        30,
        '豬里肌:250:克 番茄醬:2:匙 白醋:1:匙 糖:1:匙',
        '里肌切條加鹽抓勻，少油煎至全熟。|番茄醬、白醋與糖加少量水煮濃，倒入肉條裹勻。',
        '肉類',
      ],
      [
        '蘿蔔燒肉',
        50,
        '五花肉:250:克 白蘿蔔:300:克 薑:10:克 醬油:2:匙',
        '五花肉切塊煎出油，蘿蔔去皮切塊。|放薑片、蘿蔔和醬油，加水至八分滿，小火燉至肉熟軟。',
        '肉類',
      ],
      [
        '檸檬椒鹽雞翅',
        35,
        '雞翅:350:克 檸檬:1:顆',
        '雞翅以鹽、胡椒和少許檸檬汁抓勻。|排入烤盤，以 200°C 烤至中心熟透，中途翻面。起鍋擠上新鮮檸檬汁。',
        '肉類',
      ],
      [
        '檸檬香煎鮭魚',
        22,
        '鮭魚:2:片 檸檬:1:顆',
        '將鮭魚去刺。魚排擦乾，撒鹽和胡椒。|薄油兩面煎香，轉小火至中心熟透，起鍋擠檸檬汁。',
        '海鮮',
      ],
      [
        '薑絲清蒸鮭魚',
        22,
        '鮭魚:2:片 薑:15:克 青蔥:1:支',
        '將鮭魚去刺。薑切絲、蔥切段，鋪一半在盤底。|放魚排，撒鹽和剩餘蔥薑，水滾後入鍋蒸至中心熟透。',
        '海鮮',
      ],
      [
        '蒜香奶油鮭魚',
        22,
        '鮭魚:2:片 奶油:15:克 蒜:3:瓣',
        '將鮭魚去刺。魚排擦乾，蒜切末。|中火煎熟魚排，轉小火放奶油和蒜末，將蒜油淋在魚上。',
        '海鮮',
      ],
      [
        '醬燒鮭魚',
        22,
        '鮭魚:2:片 醬油:1:匙 米酒:1:匙 薑:10:克',
        '將鮭魚去刺。魚排擦乾，薑切片。|煎香薑片和魚排，倒入醬油、米酒和少許水，燜至熟透，收汁。',
        '海鮮',
      ],
      [
        '檸檬香煎比目魚',
        22,
        '比目魚:2:片 檸檬:1:顆',
        '將比目魚去刺。魚排擦乾，撒鹽和胡椒。|薄油兩面煎香，轉小火至中心熟透，起鍋擠檸檬汁。',
        '海鮮',
      ],
      [
        '薑絲清蒸比目魚',
        22,
        '比目魚:2:片 薑:15:克 青蔥:1:支',
        '將比目魚去刺。薑切絲、蔥切段，鋪一半在盤底。|放魚排，撒鹽和剩餘蔥薑，水滾後入鍋蒸至中心熟透。',
        '海鮮',
      ],
      [
        '蒜香奶油比目魚',
        22,
        '比目魚:2:片 奶油:15:克 蒜:3:瓣',
        '將比目魚去刺。魚排擦乾，蒜切末。|中火煎熟魚排，轉小火放奶油和蒜末，將蒜油淋在魚上。',
        '海鮮',
      ],
      [
        '醬燒比目魚',
        22,
        '比目魚:2:片 醬油:1:匙 米酒:1:匙 薑:10:克',
        '將比目魚去刺。魚排擦乾，薑切片。|煎香薑片和魚排，倒入醬油、米酒和少許水，燜至熟透，收汁。',
        '海鮮',
      ],
      [
        '檸檬香煎鯛魚',
        22,
        '鯛魚:2:片 檸檬:1:顆',
        '將鯛魚去刺。魚排擦乾，撒鹽和胡椒。|薄油兩面煎香，轉小火至中心熟透，起鍋擠檸檬汁。',
        '海鮮',
      ],
      [
        '薑絲清蒸鯛魚',
        22,
        '鯛魚:2:片 薑:15:克 青蔥:1:支',
        '將鯛魚去刺。薑切絲、蔥切段，鋪一半在盤底。|放魚排，撒鹽和剩餘蔥薑，水滾後入鍋蒸至中心熟透。',
        '海鮮',
      ],
      [
        '蒜香奶油鯛魚',
        22,
        '鯛魚:2:片 奶油:15:克 蒜:3:瓣',
        '將鯛魚去刺。魚排擦乾，蒜切末。|中火煎熟魚排，轉小火放奶油和蒜末，將蒜油淋在魚上。',
        '海鮮',
      ],
      [
        '醬燒鯛魚',
        22,
        '鯛魚:2:片 醬油:1:匙 米酒:1:匙 薑:10:克',
        '將鯛魚去刺。魚排擦乾，薑切片。|煎香薑片和魚排，倒入醬油、米酒和少許水，燜至熟透，收汁。',
        '海鮮',
      ],
      [
        '檸檬香煎鱈魚',
        22,
        '鱈魚:2:片 檸檬:1:顆',
        '將鱈魚去刺。魚排擦乾，撒鹽和胡椒。|薄油兩面煎香，轉小火至中心熟透，起鍋擠檸檬汁。',
        '海鮮',
      ],
      [
        '薑絲清蒸鱈魚',
        22,
        '鱈魚:2:片 薑:15:克 青蔥:1:支',
        '將鱈魚去刺。薑切絲、蔥切段，鋪一半在盤底。|放魚排，撒鹽和剩餘蔥薑，水滾後入鍋蒸至中心熟透。',
        '海鮮',
      ],
      [
        '蒜香奶油鱈魚',
        22,
        '鱈魚:2:片 奶油:15:克 蒜:3:瓣',
        '將鱈魚去刺。魚排擦乾，蒜切末。|中火煎熟魚排，轉小火放奶油和蒜末，將蒜油淋在魚上。',
        '海鮮',
      ],
      [
        '醬燒鱈魚',
        22,
        '鱈魚:2:片 醬油:1:匙 米酒:1:匙 薑:10:克',
        '將鱈魚去刺。魚排擦乾，薑切片。|煎香薑片和魚排，倒入醬油、米酒和少許水，燜至熟透，收汁。',
        '海鮮',
      ],
      [
        '檸檬香煎鯖魚',
        22,
        '鯖魚:2:片 檸檬:1:顆',
        '將鯖魚去刺。魚排擦乾，撒鹽和胡椒。|薄油兩面煎香，轉小火至中心熟透，起鍋擠檸檬汁。',
        '海鮮',
      ],
      [
        '薑絲清蒸鯖魚',
        22,
        '鯖魚:2:片 薑:15:克 青蔥:1:支',
        '將鯖魚去刺。薑切絲、蔥切段，鋪一半在盤底。|放魚排，撒鹽和剩餘蔥薑，水滾後入鍋蒸至中心熟透。',
        '海鮮',
      ],
      [
        '蒜香奶油鯖魚',
        22,
        '鯖魚:2:片 奶油:15:克 蒜:3:瓣',
        '將鯖魚去刺。魚排擦乾，蒜切末。|中火煎熟魚排，轉小火放奶油和蒜末，將蒜油淋在魚上。',
        '海鮮',
      ],
      [
        '醬燒鯖魚',
        22,
        '鯖魚:2:片 醬油:1:匙 米酒:1:匙 薑:10:克',
        '將鯖魚去刺。魚排擦乾，薑切片。|煎香薑片和魚排，倒入醬油、米酒和少許水，燜至熟透，收汁。',
        '海鮮',
      ],
      [
        '香煎花枝餅',
        18,
        '海鮮漿:200:克',
        '海鮮漿分小份，手沾水壓成薄餅。|平底鍋薄油，兩面煎至上色，蓋鍋小火煎至中心熟透。',
        '海鮮',
      ],
      [
        '芹菜炒花枝',
        18,
        '花枝:200:克 芹菜:120:克 薑:10:克',
        '花枝清理乾淨切條，芹菜切段。|薑絲炒香，加花枝和芹菜大火炒至全熟，加鹽。',
        '海鮮',
      ],
      [
        '塔香小卷',
        15,
        '小卷:250:克 九層塔:20:克 蒜:2:瓣 醬油:1:匙',
        '小卷清理內臟後切圈，蒜切末。|蒜末炒香，加小卷炒熟，淋醬油，下九層塔拌勻。',
        '海鮮',
      ],
      [
        '鳳梨蝦球',
        25,
        '蝦:200:克 鳳梨:120:克 美乃滋:1:匙',
        '蝦仁去腸泥，背部劃開，鳳梨切丁。|蝦仁煎至捲曲熟透，稍降溫，拌鳳梨與美乃滋。',
        '海鮮',
      ],
      [
        '豆豉蒸虱目魚肚',
        20,
        '虱目魚肚:250:克 豆豉:1:匙 薑:10:克',
        '魚肚去刺，薑切絲，豆豉略沖洗。|鋪上薑絲、豆豉，入蒸鍋蒸至魚肉中心熟透。',
        '海鮮',
      ],
      [
        '煎虱目魚肚',
        18,
        '虱目魚肚:250:克',
        '去刺魚肚吸乾表面水分，薄撒鹽。|冷鍋少油，皮朝下中小火煎香再翻面，煎至全熟。',
        '海鮮',
      ],
      [
        '薑蔥炒蝦仁',
        15,
        '蝦:200:克 青蔥:2:支 薑:12:克',
        '蝦仁去腸泥，蔥切段，薑切絲。|熱油炒香薑和蔥白，放蝦仁炒至全熟，拌入蔥綠。',
        '海鮮',
      ],
      [
        '蛤蜊蒸絲瓜',
        20,
        '蛤蜊:250:克 絲瓜:250:克 薑:10:克',
        '蛤蜊吐沙刷洗，絲瓜切厚片鋪盤。|排上蛤蜊與薑絲，水滾入鍋蒸至熟透，未開的蛤蜊丟棄。',
        '海鮮',
      ],
      [
        '味噌烤鮭魚',
        25,
        '鮭魚:2:片 味噌:1:匙 米酒:1:匙',
        '味噌以米酒和少量水調開，在去刺魚排表面塗薄層。|以 190°C 烤至中心熟透，注意表面不要焦黑。',
        '海鮮',
      ],
      [
        '洋蔥炒鮪魚',
        12,
        '洋蔥:1:顆 鮪魚罐頭:1:罐',
        '洋蔥切絲，罐頭瀝乾。|洋蔥炒軟後拌入鮪魚，加熱至熱透並撒胡椒。',
        '海鮮',
      ],
      [
        '火腿起司烤吐司',
        15,
        '吐司:2:片 火腿:60:克 起司片:2:片',
        '火腿切細或剝粒，用少許油炒熟。|將配料均勻分到兩片吐司，蓋上起司。|入烤箱以 180°C 烤至起司融化、邊緣微酥。',
        '主食',
      ],
      [
        '鮪魚起司烤吐司',
        15,
        '吐司:2:片 鮪魚罐頭:1:罐 起司片:2:片',
        '鮪魚瀝乾壓散。|將配料均勻分到兩片吐司，蓋上起司。|入烤箱以 180°C 烤至起司融化、邊緣微酥。',
        '主食',
      ],
      [
        '玉米粒起司烤吐司',
        15,
        '吐司:2:片 玉米粒:80:克 起司片:2:片',
        '玉米粒切細或剝粒，用少許油炒熟。|將配料均勻分到兩片吐司，蓋上起司。|入烤箱以 180°C 烤至起司融化、邊緣微酥。',
        '主食',
      ],
      [
        '蘑菇起司烤吐司',
        15,
        '吐司:2:片 蘑菇:100:克 起司片:2:片',
        '蘑菇切細或剝粒，用少許油炒熟。|將配料均勻分到兩片吐司，蓋上起司。|入烤箱以 180°C 烤至起司融化、邊緣微酥。',
        '主食',
      ],
      [
        '菠菜起司烤吐司',
        15,
        '吐司:2:片 菠菜:100:克 起司片:2:片',
        '菠菜切細或剝粒，用少許油炒熟。|將配料均勻分到兩片吐司，蓋上起司。|入烤箱以 180°C 烤至起司融化、邊緣微酥。',
        '主食',
      ],
      [
        '番茄起司烤吐司',
        15,
        '吐司:2:片 番茄:1:顆 起司片:2:片',
        '番茄切片瀝乾。|將配料均勻分到兩片吐司，蓋上起司。|入烤箱以 180°C 烤至起司融化、邊緣微酥。',
        '主食',
      ],
      [
        '牛肉蛋炒飯',
        18,
        '白飯:300:克 牛:120:克 雞蛋:2:顆 青蔥:1:支',
        '牛肉切小丁，炒熟盛起。|蛋打散下鍋炒至凝固，加入白飯壓鬆。|拌入牛肉和蔥花，炒至整鍋熱透，加鹽調味。',
        '主食',
      ],
      [
        '豬肉蛋炒飯',
        18,
        '白飯:300:克 豬:120:克 雞蛋:2:顆 青蔥:1:支',
        '豬肉切小丁，炒熟盛起。|蛋打散下鍋炒至凝固，加入白飯壓鬆。|拌入豬肉和蔥花，炒至整鍋熱透，加鹽調味。',
        '主食',
      ],
      [
        '雞胸肉蛋炒飯',
        18,
        '白飯:300:克 雞胸肉:140:克 雞蛋:2:顆 青蔥:1:支',
        '雞胸肉切小丁，炒熟盛起。|蛋打散下鍋炒至凝固，加入白飯壓鬆。|拌入雞胸肉和蔥花，炒至整鍋熱透，加鹽調味。',
        '主食',
      ],
      [
        '高麗菜蛋炒飯',
        18,
        '白飯:300:克 高麗菜:150:克 雞蛋:2:顆 青蔥:1:支',
        '高麗菜切小丁，炒熟盛起。|蛋打散下鍋炒至凝固，加入白飯壓鬆。|拌入高麗菜和蔥花，炒至整鍋熱透，加鹽調味。',
        '主食',
      ],
      [
        '鮪魚蛋炒飯',
        18,
        '白飯:300:克 鮪魚罐頭:1:罐 雞蛋:2:顆 青蔥:1:支',
        '罐頭瀝乾，鮪魚撥散。|蛋打散下鍋炒至凝固，加入白飯壓鬆。|拌入鮪魚和蔥花，炒至整鍋熱透，加鹽調味。',
        '主食',
      ],
      [
        '泡菜蛋炒飯',
        18,
        '白飯:300:克 泡菜:100:克 雞蛋:2:顆 青蔥:1:支',
        '泡菜切小丁，炒熟盛起。|蛋打散下鍋炒至凝固，加入白飯壓鬆。|拌入泡菜和蔥花，炒至整鍋熱透，加鹽調味。',
        '主食',
      ],
      [
        '豬肉炒烏龍麵',
        22,
        '烏龍麵:300:克 豬:140:克 高麗菜:120:克 醬油:1:匙',
        '豬肉清理後切薄片，高麗菜切絲，麵條按包裝煮熟瀝乾。|熱油先炒熟豬肉，再放高麗菜炒軟。|下麵條與醬油，加少許水拌炒至收汁。',
        '主食',
      ],
      [
        '牛肉炒烏龍麵',
        22,
        '烏龍麵:300:克 牛:140:克 高麗菜:120:克 醬油:1:匙',
        '牛肉清理後切薄片，高麗菜切絲，麵條按包裝煮熟瀝乾。|熱油先炒熟牛肉，再放高麗菜炒軟。|下麵條與醬油，加少許水拌炒至收汁。',
        '主食',
      ],
      [
        '雞腿肉炒烏龍麵',
        22,
        '烏龍麵:300:克 雞腿肉:180:克 高麗菜:120:克 醬油:1:匙',
        '雞腿肉清理後切薄片，高麗菜切絲，麵條按包裝煮熟瀝乾。|熱油先炒熟雞腿肉，再放高麗菜炒軟。|下麵條與醬油，加少許水拌炒至收汁。',
        '主食',
      ],
      [
        '蝦仁炒烏龍麵',
        22,
        '烏龍麵:300:克 蝦:150:克 高麗菜:120:克 醬油:1:匙',
        '蝦仁去腸泥，高麗菜切絲，麵條按包裝煮熟瀝乾。|熱油先炒熟蝦仁，再放高麗菜炒軟。|下麵條與醬油，加少許水拌炒至收汁。',
        '主食',
      ],
      [
        '花枝炒烏龍麵',
        22,
        '烏龍麵:300:克 花枝:150:克 高麗菜:120:克 醬油:1:匙',
        '花枝清理後切薄片，高麗菜切絲，麵條按包裝煮熟瀝乾。|熱油先炒熟花枝，再放高麗菜炒軟。|下麵條與醬油，加少許水拌炒至收汁。',
        '主食',
      ],
      [
        '蘑菇炒烏龍麵',
        22,
        '烏龍麵:300:克 蘑菇:150:克 高麗菜:120:克 醬油:1:匙',
        '蘑菇清理後切薄片，高麗菜切絲，麵條按包裝煮熟瀝乾。|熱油先炒熟蘑菇，再放高麗菜炒軟。|下麵條與醬油，加少許水拌炒至收汁。',
        '主食',
      ],
      [
        '番茄雞胸肉義大利麵',
        30,
        '義大利麵:180:克 番茄:3:顆 雞胸肉:150:克 蒜:2:瓣',
        '雞胸肉清理後切小塊，番茄切丁，麵煮熟留少許麵水。|蒜末炒香，放番茄煮成醬，加雞胸肉燜至全熟。|拌入麵和少量麵水，撒鹽與胡椒。',
        '主食',
      ],
      [
        '番茄蝦仁義大利麵',
        30,
        '義大利麵:180:克 番茄:3:顆 蝦:150:克 蒜:2:瓣',
        '蝦仁去腸泥，番茄切丁，麵煮熟留少許麵水。|蒜末炒香，放番茄煮成醬，加蝦仁燜至全熟。|拌入麵和少量麵水，撒鹽與胡椒。',
        '主食',
      ],
      [
        '番茄蘑菇義大利麵',
        30,
        '義大利麵:180:克 番茄:3:顆 蘑菇:150:克 蒜:2:瓣',
        '蘑菇清理後切小塊，番茄切丁，麵煮熟留少許麵水。|蒜末炒香，放番茄煮成醬，加蘑菇燜至全熟。|拌入麵和少量麵水，撒鹽與胡椒。',
        '主食',
      ],
      [
        '番茄花枝義大利麵',
        30,
        '義大利麵:180:克 番茄:3:顆 花枝:150:克 蒜:2:瓣',
        '花枝清理後切小塊，番茄切丁，麵煮熟留少許麵水。|蒜末炒香，放番茄煮成醬，加花枝燜至全熟。|拌入麵和少量麵水，撒鹽與胡椒。',
        '主食',
      ],
      [
        '番茄鮭魚義大利麵',
        30,
        '義大利麵:180:克 番茄:3:顆 鮭魚:1:片 蒜:2:瓣',
        '鮭魚去刺切塊，番茄切丁，麵煮熟留少許麵水。|蒜末炒香，放番茄煮成醬，加鮭魚燜至全熟。|拌入麵和少量麵水，撒鹽與胡椒。',
        '主食',
      ],
      [
        '番茄牛肉義大利麵',
        30,
        '義大利麵:180:克 番茄:3:顆 牛:150:克 蒜:2:瓣',
        '牛肉清理後切小塊，番茄切丁，麵煮熟留少許麵水。|蒜末炒香，放番茄煮成醬，加牛肉燜至全熟。|拌入麵和少量麵水，撒鹽與胡椒。',
        '主食',
      ],
      [
        '炸雞排三明治',
        25,
        '炸雞排:1:片 吐司:4:片 高麗菜:80:克',
        '雞排依包裝指示加熱至中心完全熟透，切成兩半。|高麗菜洗淨切絲炒熟，吐司烤香，夾入雞排和菜絲。',
        '主食',
      ],
      [
        '雞排咖哩飯',
        30,
        '炸雞排:1:片 白飯:300:克 咖哩塊:40:克 洋蔥:1:顆',
        '雞排按包裝指示烹調至熟透，切條。|洋蔥炒軟，加一碗水和咖哩塊煮成醬，淋在熱飯上，放雞排。',
        '主食',
      ],
      [
        '法式吐司',
        15,
        '吐司:4:片 雞蛋:2:顆 鮮奶:100:毫升',
        '雞蛋與鮮奶打勻，吐司兩面均勻吸取蛋液。|鍋內薄抹油，小火兩面煎至中心蛋液凝固。',
        '主食',
      ],
      [
        '香蕉花生吐司',
        10,
        '吐司:2:片 香蕉:1:根 花生醬:2:匙',
        '吐司烤酥，香蕉去皮切薄片。|趁熱抹一層花生醬，排上香蕉片。',
        '主食',
      ],
      [
        '藍莓優格吐司',
        10,
        '吐司:2:片 藍莓:80:克 優格:100:克',
        '吐司烤香放涼，藍莓洗淨煮軟後冷卻。|吐司抹上濃稠優格，再鋪上藍莓。',
        '主食',
      ],
      [
        '櫻桃燕麥粥',
        15,
        '櫻桃:100:克 燕麥片:80:克 鮮奶:300:毫升',
        '櫻桃洗淨去核切半。|燕麥加入鮮奶小火煮軟，拌入櫻桃煮熱，靜置至濃稠。',
        '主食',
      ],
      [
        '地瓜稀飯',
        40,
        '地瓜:180:克 白米:100:克',
        '白米洗好，地瓜去皮切小丁。|白米加約 900 毫升水煮滾，下地瓜，小火攪煮至米粒開花。',
        '主食',
      ],
      [
        '南瓜香菇炊飯',
        45,
        '南瓜:180:克 白米:180:克 香菇:100:克 醬油:1:匙',
        '米洗淨，南瓜切丁，香菇切片炒香。|米加平時煮飯的水量與醬油，鋪菇片和南瓜，電鍋煮熟後拌鬆。',
        '主食',
      ],
      [
        '鮮蝦粥',
        25,
        '白飯:240:克 蝦:140:克 薑:10:克 青蔥:1:支',
        '熱飯加三碗水與薑絲煮成粥。|下去腸泥的蝦仁，煮至熟透，撒蔥花與鹽。',
        '主食',
      ],
      [
        '蔥花蛋餅',
        12,
        '蛋餅皮:2:張 雞蛋:2:顆 青蔥:1:支',
        '蔥切末加入蛋液。|分兩次煎蛋，蓋上餅皮後翻面，兩面煎至熟透捲起切段。',
        '主食',
      ],
      [
        '鮪魚飯糰',
        15,
        '白飯:300:克 鮪魚罐頭:1:罐 海苔:4:克',
        '鮪魚瀝乾，用叉子壓鬆。|熱飯分四份，以保鮮膜包住鮪魚餡捏緊，貼上海苔。',
        '主食',
      ],
      [
        '海鮮吐司捲',
        20,
        '吐司:4:片 海鮮漿:160:克',
        '吐司壓薄，每片均勻抹一層海鮮漿，捲起固定。|蒸至內餡熟透，平底鍋少油煎至外層酥脆。',
        '主食',
      ],
      [
        '蓮藕雞湯',
        45,
        '雞腿肉:280:克 蓮藕:200:克 薑:10:克',
        '蓮藕削皮切片，薑切片。|雞腿切塊汆燙，與薑片加四碗水煮滾，轉小火燉 20 分鐘。|放入蓮藕續煮至雞肉熟透、蔬菜軟嫩，加鹽。',
        '湯品',
      ],
      [
        '苦瓜雞湯',
        45,
        '雞腿肉:280:克 苦瓜:180:克 薑:10:克',
        '苦瓜剖半去籽切塊，薑切片。|雞腿切塊汆燙，與薑片加四碗水煮滾，轉小火燉 20 分鐘。|放入苦瓜續煮至雞肉熟透、蔬菜軟嫩，加鹽。',
        '湯品',
      ],
      [
        '冬瓜雞湯',
        45,
        '雞腿肉:280:克 冬瓜:250:克 薑:10:克',
        '冬瓜去皮去籽切塊，薑切片。|雞腿切塊汆燙，與薑片加四碗水煮滾，轉小火燉 20 分鐘。|放入冬瓜續煮至雞肉熟透、蔬菜軟嫩，加鹽。',
        '湯品',
      ],
      [
        '竹筍雞湯',
        45,
        '雞腿肉:280:克 竹筍:180:克 薑:10:克',
        '竹筍去殼切片，先另鍋煮熟瀝乾，薑切片。|雞腿切塊汆燙，與薑片加四碗水煮滾，轉小火燉 20 分鐘。|放入竹筍續煮至雞肉熟透、蔬菜軟嫩，加鹽。',
        '湯品',
      ],
      [
        '玉米雞湯',
        45,
        '雞腿肉:280:克 玉米:1:根 薑:10:克',
        '玉米切段，薑切片。|雞腿切塊汆燙，與薑片加四碗水煮滾，轉小火燉 20 分鐘。|放入玉米續煮至雞肉熟透、蔬菜軟嫩，加鹽。',
        '湯品',
      ],
      [
        '白蘿蔔雞湯',
        45,
        '雞腿肉:280:克 白蘿蔔:200:克 薑:10:克',
        '白蘿蔔削皮切塊，薑切片。|雞腿切塊汆燙，與薑片加四碗水煮滾，轉小火燉 20 分鐘。|放入白蘿蔔續煮至雞肉熟透、蔬菜軟嫩，加鹽。',
        '湯品',
      ],
      [
        '蓮藕排骨湯',
        65,
        '豬排骨:300:克 蓮藕:200:克 薑:10:克',
        '蓮藕削皮切片，薑切片。|排骨汆燙後瀝乾，與薑片加五碗水燉約 40 分鐘。|放入蓮藕續煮至排骨與蔬菜熟軟，撈除浮沫再加鹽。',
        '湯品',
      ],
      [
        '苦瓜排骨湯',
        65,
        '豬排骨:300:克 苦瓜:180:克 薑:10:克',
        '苦瓜剖半去籽切塊，薑切片。|排骨汆燙後瀝乾，與薑片加五碗水燉約 40 分鐘。|放入苦瓜續煮至排骨與蔬菜熟軟，撈除浮沫再加鹽。',
        '湯品',
      ],
      [
        '冬瓜排骨湯',
        65,
        '豬排骨:300:克 冬瓜:250:克 薑:10:克',
        '冬瓜去皮去籽切塊，薑切片。|排骨汆燙後瀝乾，與薑片加五碗水燉約 40 分鐘。|放入冬瓜續煮至排骨與蔬菜熟軟，撈除浮沫再加鹽。',
        '湯品',
      ],
      [
        '玉米排骨湯',
        65,
        '豬排骨:300:克 玉米:1:根 薑:10:克',
        '玉米切段，薑切片。|排骨汆燙後瀝乾，與薑片加五碗水燉約 40 分鐘。|放入玉米續煮至排骨與蔬菜熟軟，撈除浮沫再加鹽。',
        '湯品',
      ],
      [
        '山藥排骨湯',
        65,
        '豬排骨:300:克 山藥:200:克 薑:10:克',
        '山藥去皮切塊，薑切片。|排骨汆燙後瀝乾，與薑片加五碗水燉約 40 分鐘。|放入山藥續煮至排骨與蔬菜熟軟，撈除浮沫再加鹽。',
        '湯品',
      ],
      [
        '蓮藕肉片湯',
        25,
        '豬:140:克 蓮藕:200:克 薑:10:克',
        '蓮藕削皮切片，薑切片。|薑片和蓮藕加三碗水煮至軟。|豬肉切薄片，下鍋撥散，煮至熟透，撈去浮沫後加鹽。',
        '湯品',
      ],
      [
        '苦瓜肉片湯',
        25,
        '豬:140:克 苦瓜:180:克 薑:10:克',
        '苦瓜剖半去籽切塊，薑切片。|薑片和苦瓜加三碗水煮至軟。|豬肉切薄片，下鍋撥散，煮至熟透，撈去浮沫後加鹽。',
        '湯品',
      ],
      [
        '冬瓜肉片湯',
        25,
        '豬:140:克 冬瓜:250:克 薑:10:克',
        '冬瓜去皮去籽切塊，薑切片。|薑片和冬瓜加三碗水煮至軟。|豬肉切薄片，下鍋撥散，煮至熟透，撈去浮沫後加鹽。',
        '湯品',
      ],
      [
        '竹筍肉片湯',
        25,
        '豬:140:克 竹筍:180:克 薑:10:克',
        '竹筍去殼切片，先另鍋煮熟瀝乾，薑切片。|薑片和竹筍加三碗水煮至軟。|豬肉切薄片，下鍋撥散，煮至熟透，撈去浮沫後加鹽。',
        '湯品',
      ],
      [
        '玉米肉片湯',
        25,
        '豬:140:克 玉米:1:根 薑:10:克',
        '玉米切段，薑切片。|薑片和玉米加三碗水煮至軟。|豬肉切薄片，下鍋撥散，煮至熟透，撈去浮沫後加鹽。',
        '湯品',
      ],
      [
        '白蘿蔔肉片湯',
        25,
        '豬:140:克 白蘿蔔:200:克 薑:10:克',
        '白蘿蔔削皮切塊，薑切片。|薑片和白蘿蔔加三碗水煮至軟。|豬肉切薄片，下鍋撥散，煮至熟透，撈去浮沫後加鹽。',
        '湯品',
      ],
      [
        '山藥肉片湯',
        25,
        '豬:140:克 山藥:200:克 薑:10:克',
        '山藥去皮切塊，薑切片。|薑片和山藥加三碗水煮至軟。|豬肉切薄片，下鍋撥散，煮至熟透，撈去浮沫後加鹽。',
        '湯品',
      ],
      [
        '蓮藕貢丸湯',
        25,
        '貢丸:6:顆 蓮藕:200:克 薑:10:克',
        '蓮藕削皮切片，薑切片。|薑片和蓮藕加三碗水煮至軟。|加入貢丸，小火煮到中心全熟，以鹽和白胡椒調味。',
        '湯品',
      ],
      [
        '苦瓜貢丸湯',
        25,
        '貢丸:6:顆 苦瓜:180:克 薑:10:克',
        '苦瓜剖半去籽切塊，薑切片。|薑片和苦瓜加三碗水煮至軟。|加入貢丸，小火煮到中心全熟，以鹽和白胡椒調味。',
        '湯品',
      ],
      [
        '竹筍貢丸湯',
        25,
        '貢丸:6:顆 竹筍:180:克 薑:10:克',
        '竹筍去殼切片，先另鍋煮熟瀝乾，薑切片。|薑片和竹筍加三碗水煮至軟。|加入貢丸，小火煮到中心全熟，以鹽和白胡椒調味。',
        '湯品',
      ],
      [
        '玉米貢丸湯',
        25,
        '貢丸:6:顆 玉米:1:根 薑:10:克',
        '玉米切段，薑切片。|薑片和玉米加三碗水煮至軟。|加入貢丸，小火煮到中心全熟，以鹽和白胡椒調味。',
        '湯品',
      ],
      [
        '山藥貢丸湯',
        25,
        '貢丸:6:顆 山藥:200:克 薑:10:克',
        '山藥去皮切塊，薑切片。|薑片和山藥加三碗水煮至軟。|加入貢丸，小火煮到中心全熟，以鹽和白胡椒調味。',
        '湯品',
      ],
      [
        '青江菜魚丸湯',
        20,
        '青江菜:150:克 魚丸:6:顆 薑:8:克',
        '青江菜洗淨切段或切塊，薑切絲，加三碗水煮滾。|魚丸放進薑湯煮至中心全熟。|加入青江菜煮至全熟，試味後再加鹽。',
        '湯品',
      ],
      [
        '青江菜花枝丸湯',
        20,
        '青江菜:150:克 海鮮漿:150:克 薑:8:克',
        '青江菜洗淨切段或切塊，薑切絲，加三碗水煮滾。|用兩支小湯匙把海鮮漿刮成小丸子下鍋，煮至中心熟透。|加入青江菜煮至全熟，試味後再加鹽。',
        '湯品',
      ],
      [
        '青江菜蛤蜊湯',
        20,
        '青江菜:150:克 蛤蜊:250:克 薑:8:克',
        '青江菜洗淨切段或切塊，薑切絲，加三碗水煮滾。|蛤蜊事先吐沙刷淨，放入薑湯煮開，煮熟後丟棄未開口的蛤蜊。|加入青江菜煮至全熟，試味後再加鹽。',
        '湯品',
      ],
      [
        '大白菜魚丸湯',
        20,
        '大白菜:180:克 魚丸:6:顆 薑:8:克',
        '大白菜洗淨切段或切塊，薑切絲，加三碗水煮滾。|魚丸放進薑湯煮至中心全熟。|加入大白菜煮至全熟，試味後再加鹽。',
        '湯品',
      ],
      [
        '大白菜花枝丸湯',
        20,
        '大白菜:180:克 海鮮漿:150:克 薑:8:克',
        '大白菜洗淨切段或切塊，薑切絲，加三碗水煮滾。|用兩支小湯匙把海鮮漿刮成小丸子下鍋，煮至中心熟透。|加入大白菜煮至全熟，試味後再加鹽。',
        '湯品',
      ],
      [
        '大白菜蛤蜊湯',
        20,
        '大白菜:180:克 蛤蜊:250:克 薑:8:克',
        '大白菜洗淨切段或切塊，薑切絲，加三碗水煮滾。|蛤蜊事先吐沙刷淨，放入薑湯煮開，煮熟後丟棄未開口的蛤蜊。|加入大白菜煮至全熟，試味後再加鹽。',
        '湯品',
      ],
      [
        '番茄魚丸湯',
        20,
        '番茄:2:顆 魚丸:6:顆 薑:8:克',
        '番茄洗淨切段或切塊，薑切絲，加三碗水煮滾。|魚丸放進薑湯煮至中心全熟。|加入番茄煮至全熟，試味後再加鹽。',
        '湯品',
      ],
      [
        '番茄花枝丸湯',
        20,
        '番茄:2:顆 海鮮漿:150:克 薑:8:克',
        '番茄洗淨切段或切塊，薑切絲，加三碗水煮滾。|用兩支小湯匙把海鮮漿刮成小丸子下鍋，煮至中心熟透。|加入番茄煮至全熟，試味後再加鹽。',
        '湯品',
      ],
      [
        '番茄蛤蜊湯',
        20,
        '番茄:2:顆 蛤蜊:250:克 薑:8:克',
        '番茄洗淨切段或切塊，薑切絲，加三碗水煮滾。|蛤蜊事先吐沙刷淨，放入薑湯煮開，煮熟後丟棄未開口的蛤蜊。|加入番茄煮至全熟，試味後再加鹽。',
        '湯品',
      ],
      [
        '絲瓜魚丸湯',
        20,
        '絲瓜:180:克 魚丸:6:顆 薑:8:克',
        '絲瓜洗淨切段或切塊，薑切絲，加三碗水煮滾。|魚丸放進薑湯煮至中心全熟。|加入絲瓜煮至全熟，試味後再加鹽。',
        '湯品',
      ],
      [
        '絲瓜花枝丸湯',
        20,
        '絲瓜:180:克 海鮮漿:150:克 薑:8:克',
        '絲瓜洗淨切段或切塊，薑切絲，加三碗水煮滾。|用兩支小湯匙把海鮮漿刮成小丸子下鍋，煮至中心熟透。|加入絲瓜煮至全熟，試味後再加鹽。',
        '湯品',
      ],
      [
        '金針菇魚丸湯',
        20,
        '金針菇:120:克 魚丸:6:顆 薑:8:克',
        '金針菇洗淨切段或切塊，薑切絲，加三碗水煮滾。|魚丸放進薑湯煮至中心全熟。|加入金針菇煮至全熟，試味後再加鹽。',
        '湯品',
      ],
      [
        '金針菇花枝丸湯',
        20,
        '金針菇:120:克 海鮮漿:150:克 薑:8:克',
        '金針菇洗淨切段或切塊，薑切絲，加三碗水煮滾。|用兩支小湯匙把海鮮漿刮成小丸子下鍋，煮至中心熟透。|加入金針菇煮至全熟，試味後再加鹽。',
        '湯品',
      ],
      [
        '金針菇蛤蜊湯',
        20,
        '金針菇:120:克 蛤蜊:250:克 薑:8:克',
        '金針菇洗淨切段或切塊，薑切絲，加三碗水煮滾。|蛤蜊事先吐沙刷淨，放入薑湯煮開，煮熟後丟棄未開口的蛤蜊。|加入金針菇煮至全熟，試味後再加鹽。',
        '湯品',
      ],
      [
        '小白菜魚丸湯',
        20,
        '小白菜:150:克 魚丸:6:顆 薑:8:克',
        '小白菜洗淨切段或切塊，薑切絲，加三碗水煮滾。|魚丸放進薑湯煮至中心全熟。|加入小白菜煮至全熟，試味後再加鹽。',
        '湯品',
      ],
      [
        '小白菜花枝丸湯',
        20,
        '小白菜:150:克 海鮮漿:150:克 薑:8:克',
        '小白菜洗淨切段或切塊，薑切絲，加三碗水煮滾。|用兩支小湯匙把海鮮漿刮成小丸子下鍋，煮至中心熟透。|加入小白菜煮至全熟，試味後再加鹽。',
        '湯品',
      ],
      [
        '小白菜蛤蜊湯',
        20,
        '小白菜:150:克 蛤蜊:250:克 薑:8:克',
        '小白菜洗淨切段或切塊，薑切絲，加三碗水煮滾。|蛤蜊事先吐沙刷淨，放入薑湯煮開，煮熟後丟棄未開口的蛤蜊。|加入小白菜煮至全熟，試味後再加鹽。',
        '湯品',
      ],
      [
        '菠菜蛋花湯',
        16,
        '菠菜:100:克 雞蛋:2:顆 青蔥:1:支',
        '菠菜洗淨切小段，蔥切末。|三碗水煮滾，先放入菠菜煮軟。|蛋打散繞圈淋入，煮至完全凝固，加鹽及蔥花。',
        '湯品',
      ],
      [
        '菠菜豆腐湯',
        16,
        '菠菜:100:克 豆腐:1:盒 青蔥:1:支',
        '菠菜洗淨切小段，蔥切末。|三碗水煮滾，先放入菠菜煮軟。|豆腐切小塊下鍋，小火煮透，加鹽及蔥花。',
        '湯品',
      ],
      [
        '大白菜蛋花湯',
        16,
        '大白菜:150:克 雞蛋:2:顆 青蔥:1:支',
        '大白菜洗淨切小段，蔥切末。|三碗水煮滾，先放入大白菜煮軟。|蛋打散繞圈淋入，煮至完全凝固，加鹽及蔥花。',
        '湯品',
      ],
      [
        '大白菜豆腐湯',
        16,
        '大白菜:150:克 豆腐:1:盒 青蔥:1:支',
        '大白菜洗淨切小段，蔥切末。|三碗水煮滾，先放入大白菜煮軟。|豆腐切小塊下鍋，小火煮透，加鹽及蔥花。',
        '湯品',
      ],
      [
        '金針菇蛋花湯',
        16,
        '金針菇:100:克 雞蛋:2:顆 青蔥:1:支',
        '金針菇洗淨切小段，蔥切末。|三碗水煮滾，先放入金針菇煮軟。|蛋打散繞圈淋入，煮至完全凝固，加鹽及蔥花。',
        '湯品',
      ],
      [
        '金針菇豆腐湯',
        16,
        '金針菇:100:克 豆腐:1:盒 青蔥:1:支',
        '金針菇洗淨切小段，蔥切末。|三碗水煮滾，先放入金針菇煮軟。|豆腐切小塊下鍋，小火煮透，加鹽及蔥花。',
        '湯品',
      ],
      [
        '香菇蛋花湯',
        16,
        '香菇:80:克 雞蛋:2:顆 青蔥:1:支',
        '香菇洗淨切小段，蔥切末。|三碗水煮滾，先放入香菇煮軟。|蛋打散繞圈淋入，煮至完全凝固，加鹽及蔥花。',
        '湯品',
      ],
      [
        '香菇豆腐湯',
        16,
        '香菇:80:克 豆腐:1:盒 青蔥:1:支',
        '香菇洗淨切小段，蔥切末。|三碗水煮滾，先放入香菇煮軟。|豆腐切小塊下鍋，小火煮透，加鹽及蔥花。',
        '湯品',
      ],
      [
        '豆芽菜蛋花湯',
        16,
        '豆芽菜:100:克 雞蛋:2:顆 青蔥:1:支',
        '豆芽菜洗淨切小段，蔥切末。|三碗水煮滾，先放入豆芽菜煮軟。|蛋打散繞圈淋入，煮至完全凝固，加鹽及蔥花。',
        '湯品',
      ],
      [
        '豆芽菜豆腐湯',
        16,
        '豆芽菜:100:克 豆腐:1:盒 青蔥:1:支',
        '豆芽菜洗淨切小段，蔥切末。|三碗水煮滾，先放入豆芽菜煮軟。|豆腐切小塊下鍋，小火煮透，加鹽及蔥花。',
        '湯品',
      ],
      [
        '高麗菜蛋花湯',
        16,
        '高麗菜:150:克 雞蛋:2:顆 青蔥:1:支',
        '高麗菜洗淨切小段，蔥切末。|三碗水煮滾，先放入高麗菜煮軟。|蛋打散繞圈淋入，煮至完全凝固，加鹽及蔥花。',
        '湯品',
      ],
      [
        '高麗菜豆腐湯',
        16,
        '高麗菜:150:克 豆腐:1:盒 青蔥:1:支',
        '高麗菜洗淨切小段，蔥切末。|三碗水煮滾，先放入高麗菜煮軟。|豆腐切小塊下鍋，小火煮透，加鹽及蔥花。',
        '湯品',
      ],
      [
        '奶香玉米濃湯',
        32,
        '玉米粒:220:克 奶油:15:克 鮮奶:200:毫升',
        '玉米粒洗淨切小塊或剝粒。|奶油小火炒香，加入兩碗水，煮至軟透。|略放涼再打成泥，倒回鍋中拌入鮮奶小火加熱，撒鹽和胡椒。',
        '湯品',
      ],
      [
        '奶香地瓜濃湯',
        32,
        '地瓜:200:克 奶油:15:克 鮮奶:200:毫升',
        '地瓜洗淨切小塊或剝粒。|奶油小火炒香，加入兩碗水，煮至軟透。|略放涼再打成泥，倒回鍋中拌入鮮奶小火加熱，撒鹽和胡椒。',
        '湯品',
      ],
      [
        '奶香紅蘿蔔濃湯',
        32,
        '紅蘿蔔:180:克 奶油:15:克 鮮奶:200:毫升',
        '紅蘿蔔洗淨切小塊或剝粒。|奶油小火炒香，加入兩碗水，煮至軟透。|略放涼再打成泥，倒回鍋中拌入鮮奶小火加熱，撒鹽和胡椒。',
        '湯品',
      ],
      [
        '奶香花椰菜濃湯',
        32,
        '花椰菜:200:克 奶油:15:克 鮮奶:200:毫升',
        '花椰菜洗淨切小塊或剝粒。|奶油小火炒香，加入兩碗水，煮至軟透。|略放涼再打成泥，倒回鍋中拌入鮮奶小火加熱，撒鹽和胡椒。',
        '湯品',
      ],
      [
        '奶香蘑菇濃湯',
        32,
        '蘑菇:200:克 奶油:15:克 鮮奶:200:毫升',
        '蘑菇洗淨切小塊或剝粒。|奶油小火炒香，加入兩碗水，煮至軟透。|略放涼再打成泥，倒回鍋中拌入鮮奶小火加熱，撒鹽和胡椒。',
        '湯品',
      ],
      [
        '奶香南瓜濃湯',
        32,
        '南瓜:240:克 奶油:15:克 鮮奶:200:毫升',
        '南瓜洗淨切小塊或剝粒。|奶油小火炒香，加入兩碗水，煮至軟透。|略放涼再打成泥，倒回鍋中拌入鮮奶小火加熱，撒鹽和胡椒。',
        '湯品',
      ],
      [
        '奶香馬鈴薯濃湯',
        32,
        '馬鈴薯:250:克 奶油:15:克 鮮奶:200:毫升',
        '馬鈴薯洗淨切小塊或剝粒。|奶油小火炒香，加入兩碗水，煮至軟透。|略放涼再打成泥，倒回鍋中拌入鮮奶小火加熱，撒鹽和胡椒。',
        '湯品',
      ],
      [
        '奶香洋蔥濃湯',
        32,
        '洋蔥:2:顆 奶油:15:克 鮮奶:200:毫升',
        '洋蔥洗淨切小塊或剝粒。|奶油小火炒香，加入兩碗水，煮至軟透。|略放涼再打成泥，倒回鍋中拌入鮮奶小火加熱，撒鹽和胡椒。',
        '湯品',
      ],
    ],
  );
  const fresh = (d) =>
    d.items.filter((x) => x.cat !== 4 && x.qty > 0 && left(x) >= 0).sort((a, b) => left(a) - left(b));
  // One inventory batch can supply only one ingredient. Never infer a package weight.
  const labels = { 豬: '豬肉', 牛: '牛肉', 蝦: '蝦仁', 蒜: '蒜頭' };
  const categories = [
    '蛋豆',
    '海鮮',
    '肉類',
    '海鮮',
    '肉類',
    '主食',
    '蛋豆',
    '海鮮',
    '蔬菜',
    '蛋豆',
    '湯品',
    '肉類',
    '蔬菜',
    '蛋豆',
    '海鮮',
    '蔬菜',
    '蛋豆',
    '肉類',
    '蛋豆',
  ];
  // Inventory-only ideas combine known cooking methods with the ingredients actually on hand.
  function mixIdeas(stock) {
    const ideas = [];
    const add = (name, minutes, parts, method, group) =>
      ideas.push([name, minutes, parts, method, group]);
    const veg = {
      地瓜: 200,
      南瓜: 200,
      馬鈴薯: 200,
      花椰菜: 180,
      高麗菜: 180,
      菠菜: 160,
      青江菜: 180,
      玉米筍: 150,
      杏鮑菇: 150,
      香菇: 100,
      毛豆: 120,
      四季豆: 160,
      紅蘿蔔: 120,
    };
    const sides = Object.keys(veg).filter((k) => stock.has(k));
    const prepare = (v) =>
      ['地瓜', '南瓜', '馬鈴薯', '紅蘿蔔'].includes(v)
        ? v + '去皮切小塊，蒸至鬆軟。'
        : v + '洗淨切成適口大小，用滾水煮至全熟，瀝乾。';
    const fish = ['鮭魚', '比目魚', '鯖魚', '鯛魚', '鱈魚'].filter((k) => stock.has(k));
    for (const f of fish) {
      const pan = f + '去刺、擦乾後薄撒鹽，熱油鍋兩面煎香，轉小火煎至中心熟透。';
      if (f === '比目魚')
        add(
          '香煎比目魚',
          15,
          f + ':2:片',
          '魚片退冰後擦乾，兩面薄撒鹽。|平底鍋抹油，中小火煎到定型再翻面，煎至中心熟透。',
          '海鮮',
        );
      for (const v of sides) {
        if (f !== '鮭魚' || v !== '花椰菜')
          add(
            '香煎' + f + '佐' + v,
            30,
            f + ':2:片 ' + v + ':' + veg[v] + ':克',
            prepare(v) + '|' + pan + '|把' + v + '拌少許鹽與胡椒，放在魚排旁。',
            '海鮮',
          );
        if (['高麗菜', '青江菜', '香菇', '南瓜'].includes(v))
          add(
            v + f + '湯',
            25,
            f + ':1:片 ' + v + ':' + veg[v] + ':克',
            v + '洗淨切小塊，加入三碗水煮至軟。|' + f + '去刺切塊，放入湯中煮至中心熟透，加鹽調味。',
            '湯品',
          );
      }
      if (stock.has('蝦'))
        add(
          f + '鮮蝦清湯',
          20,
          f + ':1:片 蝦:100:克',
          f + '剔刺切塊，蝦仁去腸泥。|三碗水煮滾，先下魚塊，再加入蝦仁，煮至魚蝦熟透，加鹽和胡椒。',
          '湯品',
        );
    }
    for (const v of sides) {
      const part = v + ':' + veg[v] + ':克';
      if (['地瓜', '馬鈴薯', '南瓜'].includes(v))
        add('清蒸' + v, 25, part, prepare(v) + '|以筷子確認中心已鬆軟，盛盤後撒少許鹽。', '蔬菜');
      if (stock.has('蝦') && v !== '花椰菜')
        add(
          '鮮蝦拌' + v,
          25,
          '蝦:150:克 ' + part,
          prepare(v) + '|蝦仁去腸泥，熱鍋加少許油炒至全熟。|放入' + v + '，加鹽和胡椒輕拌均勻。',
          '海鮮',
        );
      if (stock.has('雞蛋') && !['毛豆', '紅蘿蔔'].includes(v))
        add(
          v + '烘蛋',
          30,
          part + ' 雞蛋:3:顆',
          prepare(v) +
            '|雞蛋加鹽打散，拌入切碎的' +
            v +
            '。|熱鍋抹油倒入蛋液，小火加蓋煎至凝固，再翻面煎至全熟。',
          '蛋豆',
        );
      for (const meat of ['豬', '牛', '雞胸肉'])
        if (stock.has(meat) && ['杏鮑菇', '香菇', '青江菜', '四季豆', '玉米筍', '菠菜'].includes(v)) {
          const label = labels[meat] || meat;
          add(
            v + '炒' + label,
            25,
            meat + ':180:克 ' + part,
            prepare(v) +
              '|' +
              label +
              '切薄片，加少許鹽和胡椒，熱油下鍋炒至全熟。|加入' +
              v +
              '翻炒均勻，起鍋前調味。',
            '肉類',
          );
        }
    }
    if (stock.has('蝦') && stock.has('雞蛋'))
      add(
        '蝦仁滑蛋',
        12,
        '蝦:120:克 雞蛋:3:顆',
        '蝦仁去腸泥炒熟，雞蛋加鹽打散。|轉小火倒入蛋液，輕推至蛋液完全凝固。',
        '蛋豆',
      );
    for (const v of sides) {
      if (stock.has('炸雞排'))
        add(
          '酥脆雞排佐' + v,
          32,
          '炸雞排:1:片 ' + v + ':' + veg[v] + ':克',
          prepare(v) +
            '|雞排依包裝指示烹調至中心熟透，靜置後切條。|將雞排與' +
            v +
            '排盤，依口味撒鹽與胡椒。',
          '肉類',
        );
      if (stock.has('海鮮漿') && ['玉米筍', '紅蘿蔔', '高麗菜', '香菇'].includes(v))
        add(
          v + '海鮮煎餅',
          22,
          '海鮮漿:180:克 ' + v + ':80:克',
          v +
            '洗淨切碎，炒熟放涼瀝乾。|拌入海鮮漿，壓成小薄餅。|平底鍋加少許油，兩面煎香，加蓋小火煎至中心熟透。',
          '海鮮',
        );
    }
    return ideas;
  }
  const ingredientKeys = new Set(
    dishes.flatMap((row) => row[2].split(' ').map((item) => item.split(':')[0])),
  );
  const otherNames = new Map(
    Object.entries({
      地瓜: '地瓜',
      番薯: '地瓜',
      甘藷: '地瓜',
      甘薯: '地瓜',
      比目魚: '比目魚',
      比目魚片: '比目魚',
      比目魚排: '比目魚',
      鮭魚排: '鮭魚',
      鯖魚排: '鯖魚',
      乾燥紫菜: '乾紫菜',
      紫菜: '乾紫菜',
      海帶芽乾: '乾海帶芽',
      海帶芽: '乾海帶芽',
      金針乾: '乾金針',
      金針菜乾: '乾金針',
      新鮮香菇: '香菇',
      鮮香菇: '香菇',
      鮮菇香菇: '香菇',
      洋菇: '蘑菇',
      甜玉米: '玉米',
      甜玉米粒: '玉米粒',
      去骨雞腿: '雞腿肉',
      雞腿: '雞腿肉',
      雞腿排: '雞腿肉',
      去骨雞腿肉: '雞腿肉',
      去骨雞腿排: '雞腿肉',
      排骨: '豬排骨',
      豬小排: '豬排骨',
      豬肋排: '豬排骨',
      豬軟骨: '豬排骨',
      豬肉末: '豬絞肉',
      豬肉餡: '豬絞肉',
      絞豬肉: '豬絞肉',
      豬肉絲: '豬',
      豬肉片: '豬',
      肉片: '豬',
      牛肉片: '牛',
      胡蘿蔔: '紅蘿蔔',
      蘿蔔乾: '菜脯',
      蘿蔔干: '菜脯',
      白菜頭: '白蘿蔔',
      菜頭: '白蘿蔔',
      小胡瓜: '小黃瓜',
      胡瓜: '小黃瓜',
      雞胸: '雞胸肉',
      蔥: '青蔥',
      香蔥: '青蔥',
      蔥段: '青蔥',
      薑片: '薑',
      薑絲: '薑',
      生薑: '薑',
      嫩薑: '薑',
      老薑: '薑',
      蛤蠣: '蛤蜊',
      花蛤: '蛤蜊',
      蛤仔: '蛤蜊',
      金目鱸: '鱸魚',
      鱸魚片: '鱸魚',
      鯖魚片: '鯖魚',
      薄鹽鯖魚: '鯖魚',
      無鹽奶油: '奶油',
      有鹽奶油: '奶油',
      白砂糖: '糖',
      砂糖: '糖',
      糯米醋: '白醋',
      白米醋: '白醋',
      黑麻油: '麻油',
      白味噌: '味噌',
      赤味噌: '味噌',
      醬瓜罐頭: '醬瓜',
      花瓜: '醬瓜',
      熟白飯: '白飯',
      米飯: '白飯',
      冷飯: '白飯',
      隔夜飯: '白飯',
      義大利直麵: '義大利麵',
      義大利麵條: '義大利麵',
      熟竹筍: '竹筍',
      綠竹筍: '竹筍',
      鮮乳: '鮮奶',
      牛奶: '鮮奶',
      全脂鮮乳: '鮮奶',
      全脂鮮奶: '鮮奶',
    }),
  );
  const aliases = {
    豬: /豬肉|豬梅花|梅花肉片|豬五花|五花豬|里肌豬|豬里肌/,
    牛: /牛肉|牛腱|牛排|牛肋|牛腩|牛小排/,
    蝦: /蝦仁|蝦肉/,
    蒜: /蒜頭|蒜瓣|大蒜|^蒜$/,
    雞蛋: /雞蛋|土雞蛋|^蛋$|鮮蛋/,
    番茄: /[番蕃]茄/,
    花椰菜: /花椰|青花菜/,
    白米: /白米|生米|蓬萊米/,
    雞胸肉: /雞胸/,
    鮭魚: /鮭魚/,
    豆腐: /豆腐/,
    洋蔥: /洋蔥/,
    玉米粒: /玉米粒/,
    毛豆: /毛豆/,
    高麗菜: /高麗菜|包心菜|甘藍菜/,
  };
  function ingredient(name) {
    const n = name
      .normalize('NFKC')
      .replace(/\s+/g, '')
      .replace(
        /^(?:COSTCO|Kirkland|好市多|全聯|家樂福|大成|有機|新鮮|冷凍|冷藏|國產|台灣|臺灣|進口)+/i,
        '',
      )
      .replace(/[（(]?\d+(?:\.\d+)?(?:公?克|kg|g|毫升|ml|入|片裝|顆裝|公?斤)[）)]?$/i, '');
    if (/茶泡飯|調理包|飯糰|拌飯|油飯|燴飯|魚鬆|零食|三明治|濃縮湯|風味|炸雞排飯/.test(n)) return '';
    if (/(?:洗選蛋|洗選雞蛋|放牧蛋|白殼蛋|紅殼蛋|雞卵)$/.test(n)) return '雞蛋';
    if (/(?:炸雞排|香雞排|酥炸雞排)$/.test(n)) return '炸雞排';
    if (/(?:墨魚漿|花枝漿|海鮮漿)$/.test(n)) return '海鮮漿';
    if (/(?:吐司|土司|吐司麵包)$/.test(n)) return '吐司';
    if (/^(?:無刺|去刺)?虱目魚肚$/.test(n)) return '虱目魚肚';
    if (/^(?:美國|澳洲|安格斯)?牛小排/.test(n)) return '牛';
    if (/^(?:無糖|原味)?優格$/.test(n)) return '優格';
    if (/鮭魚(?:鬆|酥|卵|罐頭|丸|漿|飯糰)|鮭魚切丁|鮭魚丁/.test(n)) return '';
    if (otherNames.has(n)) return otherNames.get(n);
    if (ingredientKeys.has(n) && !['豬', '牛', '蝦'].includes(n)) return n;
    if (
      /絞肉|排骨|雞蛋豆腐|豬肉乾|牛肉乾|香腸|肉丸|炒麵|便當|水餃|魚卵|肉鬆|海苔|牛肉麵|豬肉麵|白米醋/.test(
        n,
      )
    )
      return '';
    if (
      /餅乾|蛋糕|果汁|番茄醬|蕃茄醬|牛奶|牛乳|鮮奶|豬油|肉鬆|魚鬆|罐頭湯|口味|濃縮|調味粉|沙拉醬/.test(n)
    )
      return '';
    if (n === '醬油' || /^(薄鹽|低鈉|日式)醬油$/.test(n)) return '醬油';
    if (/醬|飲料|湯包|乾粉|炒飯|布丁|冰淇淋|濃湯|麵包|蝦仁飯|洋蔥圈|鍋貼|水餃|泡麵|豬排飯|飼料/.test(n))
      return '';
    const matches = Object.keys(aliases).filter((k) => aliases[k].test(n));
    return matches.length === 1 ? matches[0] : '';
  }
  const equivalents = new Map([
    ['g', '克'],
    ['公克', '克'],
    ['克重', '克'],
    ['毫公升', '毫升'],
    ['c.c.', '毫升'],
    ['公升裝', '公升'],
    ['個', '顆'],
    ['枚', '顆'],
    ['kg', '公斤'],
    ['千克', '公斤'],
    ['ml', '毫升'],
    ['cc', '毫升'],
    ['l', '公升'],
    ['升', '公升'],
    ['大匙', '匙'],
    ['條', '根'],
    ['枝', '支'],
    ['罐頭', '罐'],
  ]);
  const unitOf = (u) => equivalents.get(u.normalize('NFKC').trim().toLowerCase()) || u.trim();
  const recipeUnits = new Map(
    dishes.flatMap((row) =>
      row[2].split(' ').map((str) => {
        const [key, , unit] = str.split(':');
        return [key, unit];
      }),
    ),
  );
  recipeUnits.set('地瓜', '克');
  recipeUnits.set('比目魚', '片');
  const foods = () =>
    [...recipeUnits.keys()]
      .map((key) => [key, labels[key] || key])
      .sort((a, b) => a[1].localeCompare(b[1], 'zh-TW'));
  function kitchen(d) {
    return {
      aliases: [],
      stars: [],
      saved: [],
      history: [],
      avoid: '',
      repeat: 7,
      soon: true,
      defaults: null,
      ...d?.kitchen,
    };
  }
  function validKitchen(d) {
    if (d.kitchen === undefined) return true;
    const k = kitchen(d),
      pref = k.defaults;
    const names = (a, max) =>
      Array.isArray(a) &&
      a.length <= max &&
      a.every((n) => typeof n === 'string' && n.length > 0 && n.length <= 90);
    return (
      typeof d.kitchen === 'object' &&
      !!d.kitchen &&
      !Array.isArray(d.kitchen) &&
      typeof k.avoid === 'string' &&
      k.avoid.length <= 250 &&
      [0, 3, 7, 14, 30].includes(k.repeat) &&
      typeof k.soon === 'boolean' &&
      Array.isArray(k.aliases) &&
      k.aliases.every(
        (p) =>
          Array.isArray(p) &&
          p.length === 2 &&
          typeof p[0] === 'string' &&
          p[0].length <= 90 &&
          (p[1] === '' || recipeUnits.has(p[1])),
      ) &&
      names(k.stars, 500) &&
      Array.isArray(k.saved) &&
      k.saved.length <= 60 &&
      k.saved.every((s) => s && names(s.names, 9) && s.names.length && mealTypes.includes(s.meal)) &&
      Array.isArray(k.history) &&
      k.history.length <= 120 &&
      k.history.every(
        (s) =>
          s &&
          names(s.names, 9) &&
          dayOK(s.day) &&
          (s.meal === undefined || mealTypes.includes(s.meal)) &&
          (s.adult === undefined || portionOK(s)) &&
          (s.author === undefined || (typeof s.author === 'string' && s.author.length <= 40)) &&
          (s.planId === undefined || typeof s.planId === 'string'),
      ) &&
      (!pref ||
        (['stock', 'shop'].includes(pref.source) &&
          [20, 40, 120].includes(pref.time) &&
          mealTypes.includes(pref.meal) &&
          typeof pref.strict === 'boolean' &&
          [pref.adult, pref.kids, pref.mains, pref.soups].every(
            (n) => Number.isInteger(n) && n >= 0 && n <= 12,
          ) &&
          pref.adult &&
          pref.mains <= 6 &&
          pref.soups <= 3 &&
          pref.mains + pref.soups > 0))
    );
  }
  const normalize = (n) => n.normalize('NFKC').replace(/\s+/g, '').toLowerCase();
  function food(d, name) {
    const match = d?.kitchen?.aliases?.find((p) => p[0] === normalize(name));
    return match ? match[1] : ingredient(name);
  }
  function mapFood(d, name, key) {
    const k = kitchen(d),
      n = normalize(name);
    k.aliases = k.aliases.filter((p) => p[0] !== n);
    if (key !== 'auto') k.aliases.push([n, key]);
    d.kitchen = k;
  }
  function recordCooking(d, rows, info = {}) {
    const k = kitchen(d);
    k.history = [{ day: date(), names: rows.map((r) => r.name), ...info }, ...k.history].slice(0, 120);
    d.kitchen = k;
  }
  function fits(plan, f) {
    return f.source !== 'stock' || (!plan.toBuy.length && (!f.strict || !plan.pending.length));
  }
  function versions(d, f, rows, index, seen = []) {
    const others = rows.filter((r, i) => i !== index),
      used = new Set(others.flatMap((r) => r.parts.map((p) => p.key)));
    const all = recipes(d, +f.adult + +f.kids / 2, +f.time, '', f.source === 'stock');
    const choice = all.filter(
      (r) =>
        !r.excluded &&
        r.soup === rows[index].soup &&
        !rows.some((t) => t.name === r.name) &&
        fits(budget(d, [...others, r]), f),
    );
    const score = (r) =>
      r.score -
      r.parts.filter((p) => used.has(p.key)).length * 16 -
      (seen.includes(r.name) ? 1000 : 0) -
      (r.category === '主食' && others.some((t) => t.category === '主食') ? 25 : 0);
    return choice.sort((a, b) => score(b) - score(a));
  }
  function rotate(d, f, rows, locks = [], only = -1, seen = []) {
    const result = [...rows],
      excluded = rows.map((r) => r.name);
    for (let i = 0; i < rows.length; i++) {
      if ((only !== -1 && i !== only) || locks.includes(rows[i].name)) continue;
      const options = versions(d, f, result, i, seen).filter((r) => !excluded.includes(r.name));
      if (options.length) result[i] = options[0];
    }
    return result;
  }

  const recipeUnit = (name, d, key) => recipeUnits.get(key ?? food(d, name)) || '';
  function sameFood(x, y, d) {
    if (x.cat === 4 || y.cat === 4) return x.cat === y.cat && x.name === y.name;
    const key = food(d, x.name);
    return key ? key === food(d, y.name) : x.name.trim() === y.name.trim();
  }
  // Only fillet-based recipes count a whole piece as one slice. Never infer grams or pack size.
  function sameCount(key, a, b) {
    const u = unitOf(a),
      v = unitOf(b);
    return (
      u === v ||
      (['雞蛋', '皮蛋', '貢丸', '番茄', '洋蔥', '青椒'].includes(key) &&
        ['顆', '粒'].includes(u) &&
        ['顆', '粒'].includes(v)) ||
      (['鮭魚', '比目魚', '鯖魚'].includes(key) && ['片', '塊'].includes(u) && ['片', '塊'].includes(v))
    );
  }
  function factor(x, unit, key = ingredient(x.name)) {
    const u = unitOf(x.unit);
    if (x.toggle && !x.grams) return 0;
    if (x.packSize && x.packUnit === unit && !x.toggle) return x.packSize;
    if (u === unit || sameCount(key, u, unit)) return 1;
    if (unit === '毫升' && u === '公升') return 1000;
    if (unit === '根' && u === '支') return 1;
    if (unit === '支' && u === '根') return 1;
    if (unit !== '克') return 0;
    return u === '公斤' ? 1000 : ['台斤', '臺斤'].includes(u) ? 600 : x.grams || 0;
  }
  function supplies(d) {
    const map = new Map();
    for (const x of fresh(d)) {
      const key = food(d, x.name);
      if (!key) continue;
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(x);
    }
    return map;
  }
  const foodGroups = new Map([
    ['豬肉', ['豬', '豬排骨', '豬里肌', '五花肉', '豬絞肉']],
    ['雞肉', ['雞腿肉', '雞胸肉', '雞翅', '炸雞排']],
    ['魚肉', ['鮭魚', '比目魚', '鯖魚', '鯛魚', '鱈魚', '鱸魚', '虱目魚肚', '鮪魚罐頭']],
  ]);
  foodGroups.set('海鮮', [...foodGroups.get('魚肉'), '海鮮漿', '蝦', '小卷', '花枝', '蛤蜊', '魚丸']);
  function recipes(d, people, time, wish = '', withMix = false) {
    const terms = wish
        .trim()
        .split(/[\s,，、]+/)
        .filter(Boolean),
      stock = supplies(d);
    const extra = withMix ? mixIdeas(withMix === 'restore' ? recipeUnits : stock) : [];
    const pool = dishes.concat(extra.filter((row) => !dishes.some((r) => r[0] === row[0])));
    const k = kitchen(d),
      cutoff = date(1 - k.repeat);
    const recent = new Set(
      k.repeat ? k.history.filter((e) => e.day >= cutoff && e.day <= date()).flatMap((e) => e.names) : [],
    );
    const avoid = k.avoid
      .split(/[、,，\n；;]+/)
      .map((x) => x.trim())
      .filter(Boolean);

    const opinions = new Map();
    for (const r of calendar(d).ratings) {
      const a = opinions.get(r.name) || [0, 0];
      a[0] += r.score;
      a[1]++;
      opinions.set(r.name, a);
    }
    const upcoming = new Set(
      d.planFor && k.repeat
        ? calendar(d)
            .entries.filter(
              (e) =>
                !e.done &&
                e.id !== d.planFor.id &&
                e.day >= dayAdd(d.planFor.day, 1 - k.repeat) &&
                e.day <= dayAdd(d.planFor.day, k.repeat - 1),
            )
            .flatMap((e) => e.names)
        : [],
    );
    const avoidKeys = new Set(avoid.flatMap((t) => foodGroups.get(t) || [food(d, t)]));
    return pool
      .map(([name, min, ingredients, steps, category, url, source], index) => {
        let score = 0;
        const parts = ingredients.split(' ').map((v) => {
          const [key, num, unit] = v.split(':');
          const qty = Math.max(1, Math.round((+num * people) / 2));
          const matching = stock.get(key) || [];
          const batches = matching.filter((x) => factor(x, unit, key));
          const have = batches.reduce((n, x) => n + x.qty * factor(x, unit, key), 0);
          const x = batches[0] || matching[0];
          score += have ? 4 : matching.length ? 2 : -5;
          if (k.soon && matching.some((t) => left(t) <= d.days)) score += 7;
          return {
            key,
            name: labels[key] || key,
            x,
            qty,
            unit,
            have,
            unknown: have < qty && matching.length > batches.length,
            unmeasured: matching.length > batches.length,
            stock: matching,
          };
        });
        const description = [name, ...parts.flatMap((p) => [p.name, ...p.stock.map((t) => t.name)])].join(
          ' ',
        );
        const excluded =
          avoid.some((t) => description.includes(t)) || parts.some((p) => avoidKeys.has(p.key));
        const urgent = k.soon
          ? parts.filter((p) => p.stock.some((t) => left(t) <= d.days)).map((p) => p.name)
          : [];
        if (recent.has(name)) score -= 36;
        if (upcoming.has(name)) score -= 30;
        if (opinions.has(name)) {
          const [sum, count] = opinions.get(name);
          score += (sum / count - 3) * 6;
        }
        if (k.stars.includes(name)) score += 2;
        const wishes = [
          ...new Set(
            terms.filter((t) => description.includes(t) || parts.some((p) => p.key === food(d, t))),
          ),
        ];
        // For a requested ingredient prefer simpler dishes when coverage is similar.
        score += wishes.length * 42 + (wishes.length && parts.length <= 2 ? 5 : 0);
        return {
          name,
          excluded,
          urgent,
          recent: recent.has(name),
          mixed: index >= dishes.length,
          min,
          category: category || categories[index] || '湯品',
          url,
          source,
          soup: name.endsWith('湯'),
          steps: steps.split('|'),
          parts,
          score,
          wishes,
        };
      })
      .filter((r) => r.min <= time)
      .sort((a, b) => b.score - a.score);
  }

  function combinations(d, people, focus = [], all = false) {
    return recipes(d, people, 120, '', true)
      .filter(
        (r) =>
          !r.excluded &&
          r.parts.every((p) => p.have >= p.qty || p.unknown) &&
          (!focus.length || focus[all ? 'every' : 'some']((k) => r.parts.some((p) => p.key === k))),
      )
      .sort(
        (a, b) =>
          Number(a.parts.some((p) => p.unknown)) - Number(b.parts.some((p) => p.unknown)) ||
          b.parts.filter((p) => focus.includes(p.key)).length -
            a.parts.filter((p) => focus.includes(p.key)).length ||
          a.min - b.min ||
          b.score - a.score,
      );
  }
  // Rebuild the shopping gap and the deduction from the same totals, even on reopening a menu.
  function budget(d, rows, options = {}) {
    const stock = supplies(d),
      sums = new Map(),
      uses = [];
    for (const row of rows)
      for (const p of row.parts) {
        if (!sums.has(p.key)) sums.set(p.key, { key: p.key, name: p.name, unit: p.unit, qty: 0 });
        sums.get(p.key).qty += p.qty;
      }
    const items = [...sums.values()];
    for (const p of items) {
      p.missing = p.qty;
      p.unknown = false;
      p.stock = (stock.get(p.key) || []).filter(
        (x) => !options.day || !x.expiry || x.expiry >= options.day,
      );
      p.manual = [];
      // Within one expiry date, finish loose units before opening another pack.
      const ordered = p.stock
        .slice()
        .sort(
          (a, b) =>
            left(a) - left(b) ||
            Number(openStates.slice(1).includes(b.opened)) -
              Number(openStates.slice(1).includes(a.opened)) ||
            Number(factor(a, p.unit, p.key) > 1) - Number(factor(b, p.unit, p.key) > 1),
        );
      for (const x of ordered) {
        if (!p.missing) break;
        const scale = factor(x, p.unit, p.key);
        if (!scale) {
          p.unknown = true;
          p.manual.push({
            id: x.id,
            name: x.name,
            unit: x.unit,
            expiry: x.expiry,
            toggle: x.toggle,
            scale: 1,
            max: x.qty,
            amount: 0,
            manual: true,
          });
          continue;
        }
        const free = Math.max(0, scale * x.qty - (options.reserved?.get(x.id)?.amount || 0));
        if (!free) continue;
        const amount = Math.min(p.missing, free);
        p.missing -= amount;
        uses.push({
          id: x.id,
          name: x.name,
          expiry: x.expiry,
          unit: scale === 1 && !x.packSize && sameCount(p.key, x.unit, p.unit) ? x.unit : p.unit,
          scale,
          amount,
          max: free,
        });
      }
    }
    const missing = items.filter((p) => p.missing);
    return {
      items,
      uses,
      missing,
      pending: missing.filter((p) => p.unknown),
      manual: missing.flatMap((p) => p.manual),
      toBuy: missing.filter((p) => !p.unknown),
    };
  }

  // Enumerate distinct sets in score order. Reject shortages immediately in stock-only mode.
  function menus(d, f) {
    const n = +f.mains,
      s = +f.soups;
    if (![n, s].every(Number.isInteger) || n < 0 || s < 0 || n > 6 || s > 3 || !(n + s))
      throw Error('請選 0～6 道菜、0～3 道湯，合計至少一道。');
    const all = recipes(d, +f.adult + +f.kids / 2, +f.time, f.wish, f.source === 'stock' && f.includeMix);
    const stockOnly = f.source === 'stock';
    // Units affect confidence, not the existence of a fresh ingredient.
    const canCover = (part, amount) => amount <= part.have || (!f.strict && part.unmeasured);
    const eligible = all.filter(
      (r) => !r.excluded && (!stockOnly || r.parts.every((p) => canCover(p, p.qty))),
    );
    if (f.shuffle) {
      for (const r of eligible) r.score += Math.random() * 4;
      eligible.sort((a, b) => b.score - a.score);
    }
    if (f.required) {
      const must = eligible.find((r) => r.name === f.required);
      if (!must) return [];
      must.score += 5000;
      eligible.sort((a, b) => b.score - a.score);
    }
    const groups = [eligible.filter((r) => !r.soup), eligible.filter((r) => r.soup)];
    if (groups[0].length < n || groups[1].length < s) return [];
    // Start with the scarcer category to avoid enumerating millions of impossible menus.
    const counts = [n, s];
    if (s && n && groups[1].length / s < groups[0].length / n) {
      groups.reverse();
      counts.reverse();
    }
    const used = new Map(),
      chosen = new Map(),
      selected = [],
      best = [];
    let found = 0,
      limit = 12000,
      visited = 0;
    const seen = new Set();
    function search(group, start, leftCount, score) {
      if (!leftCount) {
        if (group === 0) return search(1, 0, counts[1], score);
        if (f.required && !selected.some((r) => r.name === f.required)) return;
        found++;
        if (best.length < 24 || score > best.at(-1).score) {
          const key = selected
            .map((r) => r.name)
            .sort()
            .join('|');
          if (seen.has(key)) return;
          seen.add(key);
          best.push({ rows: selected.slice(), score });
          best.sort((a, b) => b.score - a.score);
          if (best.length > 24) best.pop();
        }
        return;
      }
      const pool = groups[group];
      if (
        stockOnly &&
        group === 0 &&
        leftCount > 1 &&
        counts[1] &&
        selected.length &&
        groups[1].filter((r) => r.parts.every((p) => canCover(p, (used.get(p.key) || 0) + p.qty)))
          .length < counts[1]
      )
        return;
      for (let i = start; i <= pool.length - leftCount; i++) {
        if (found >= limit || ++visited > 180000) return;
        const row = pool[i];
        let valid = true,
          delta = row.score;
        if (row.category === '主食' && selected.some((r) => r.category === '主食')) delta -= 25;
        if (row.soup && selected.some((r) => r.soup && r.parts[0].key === row.parts[0].key)) delta -= 18;
        if (!row.soup && selected.some((r) => r.category === row.category)) delta -= 4;
        // Reward each requested ingredient once, so an entire meal need not repeat it.
        for (const term of row.wishes) if (chosen.get(term)) delta -= 42;
        for (const p of row.parts) {
          const was = used.get(p.key) || 0;
          if (was + p.qty > p.have) {
            if (stockOnly && !canCover(p, was + p.qty)) {
              valid = false;
              break;
            }
            delta -= p.unmeasured ? (was ? 6 : 1) : was <= p.have ? 9 : 3;
          }
          if (was) delta -= 16;
        }
        if (!valid) continue;
        if (f.meal === '午餐') delta -= row.min / 20;
        else if (row.min > 15) delta += 0.5;
        for (const p of row.parts) used.set(p.key, (used.get(p.key) || 0) + p.qty);
        for (const t of row.wishes) chosen.set(t, (chosen.get(t) || 0) + 1);
        selected.push(row);
        search(group, i + 1, leftCount - 1, score + delta);
        selected.pop();
        for (const t of row.wishes) chosen.set(t, chosen.get(t) - 1);
        for (const p of row.parts) used.set(p.key, used.get(p.key) - p.qty);
      }
    }
    // Resample the larger pools when the first traversal filled its candidate budget.
    limit = 4800;
    search(0, 0, counts[0], 0);
    if (found >= limit)
      for (let pass = 1; pass <= 6; pass++) {
        // Keep one early candidate per preference, then try complementary dishes.
        if (pass === 2 && n && s) {
          groups.reverse();
          counts.reverse();
        }
        const covered = new Set();
        for (const pool of groups) {
          const head = [],
            more = [],
            tail = [];
          for (const r of pool) {
            if (r.name === f.required) head.unshift(r);
            else if (!r.wishes.length) tail.push(r);
            else if (r.wishes.some((t) => !covered.has(t))) {
              head.push(r);
              for (const t of r.wishes) covered.add(t);
            } else more.push(r);
          }
          const hop = pass <= 2 ? 0 : Math.max(1, Math.floor(tail.length / 7));
          pool.splice(0, pool.length, ...head, ...tail.slice(hop), ...tail.slice(0, hop), ...more);
        }
        limit = found + 1200;
        search(0, 0, counts[0], 0);
      }
    return best.map((x) => x.rows.sort((a, b) => Number(a.soup) - Number(b.soup)));
  }
  function addMissing(d, parts) {
    for (const p of parts) {
      if (p.unknown) continue;
      const existing = d.shopping.filter((x) => x.cat !== 4 && food(d, x.name) === p.key);
      // One existing box may already cover the request. Never append an unverified duplicate.
      if (existing.some((x) => !factor(x, p.unit, p.key))) continue;
      const matches = existing.filter((x) => sameCount(p.key, x.unit, p.unit));
      const gap = p.missing - existing.reduce((n, x) => n + x.qty * factor(x, p.unit, p.key), 0);
      if (gap <= 0) continue;
      if (matches.length) matches[0].qty += gap;
      else
        d.shopping.push({
          id: id(),
          name: p.name,
          unit: p.unit,
          qty: gap,
          cat: ['白米', '乾金針', '馬鈴薯', '義大利麵', '乾紫菜', '乾海帶芽', '咖哩塊'].includes(p.key)
            ? 2
            : ['醬油', '麻油', '白醋', '糖', '米酒', '味噌'].includes(p.key)
              ? 3
              : 1,
        });
    }
  }
  function consume(d, uses, values) {
    for (const u of uses) {
      const amount = Number(values[u.id] ?? u.amount);
      if (amount === 0) continue;
      const x = d.items.find((x) => x.id === u.id);
      if (!x || left(x) < 0 || !Number.isInteger(amount) || amount < 0 || amount > x.qty * u.scale)
        throw Error('請核對庫存數量與效期。');
      const remaining = x.qty * u.scale - amount;
      x.qty = Math.floor(remaining / u.scale);
      const loose = remaining % u.scale;
      if (loose) {
        // Unopened packages retain their conversion. The opened one becomes loose units.
        const part = {
          ...x,
          qty: loose,
          unit: u.unit,
          grams: 0,
          toggle: false,
          low: 0,
          opened: '已開封',
        };
        delete part.packSize;
        delete part.packUnit;
        if (x.qty) d.items.push({ ...part, id: id() });
        else {
          delete x.packSize;
          delete x.packUnit;
          Object.assign(x, part);
        }
      }
    }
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
      const list = fresh(d).filter(
        (x) => x.name.includes(m[1].trim()) && sameCount(food(d, x.name), x.unit, m[3]),
      );
      if (list.length !== 1 || !Number(m[2])) unknown.push(part);
      else out[list[0].id] = (out[list[0].id] || 0) + Number(m[2]);
    }
    return { out, unknown };
  }
  return {
    cats,
    photo,
    mealTypes,
    calendar,
    dayAdd,
    weekStart,
    setPlan,
    removePlan,
    rate,
    rating,
    resolvePlan,
    scheduled,
    reservedExcept,
    weeklyBudget,
    available,
    completePlan,
    openStates,
    stockInfo,
    groupStock,
    groupAmounts,
    stockGroup,
    parseBatch,
    setCommon,
    setImage,
    customImage,
    prepareUndo,
    restoreStock,
    id,
    date,
    left,
    empty,
    item,
    demo,
    valid,
    split,
    lists,
    dashboard,
    buy,
    fresh,
    kitchen,
    food,
    foods,
    normalize,
    mapFood,
    recordCooking,
    rotate,
    versions,
    ingredient,
    recipeUnit,
    factor,
    recipes,
    combinations,
    menus,
    budget,
    addMissing,
    consume,
    parseUsage,
  };
})();
if (typeof module !== 'undefined') module.exports = Pantry;
