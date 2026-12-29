const test = require('node:test');
const assert = require('node:assert/strict');
const P = require('../web/core.js');
const base = {
  strict: true,
  meal: '晚餐',
  source: 'stock',
  mains: 3,
  soups: 1,
  adult: 2,
  kids: 2,
  wish: '',
  time: 40,
};
const plan = (doc, opts = {}) => P.menus(doc, { ...base, ...opts });
const make = (...items) => ({ ...P.empty(), items });
const egg = (qty, day = 2) => P.item('雞蛋', 1, qty, '顆', 0, day);
const book = P.recipes(P.empty(), 2, 120, '');
const rows = (...names) => names.map((name) => book.find((r) => r.name === name));
test('300 distinct recipes, 210 dishes and 90 soups. Each ingredient has a consistent unit', () => {
  assert.equal(new Set(book.map((r) => r.name)).size, 300);
  assert.equal(book.filter((r) => r.soup).length, 90);
  const units = new Map();
  for (const r of book)
    for (const p of r.parts) {
      if (units.has(p.key)) assert.equal(units.get(p.key), p.unit);
      units.set(p.key, p.unit);
    }
});
test('inventory mode promises a whole feasible menu, no repeated recipes, no inventory mutation', () => {
  const d = P.demo(),
    before = structuredClone(d);
  for (const meal of ['午餐', '晚餐']) {
    const options = plan(d, { meal });
    assert(options.length > 1);
    for (const menu of options) {
      assert.equal(menu.filter((r) => r.soup).length, 1);
      assert.equal(menu.length, 4);
      assert.equal(new Set(menu.map((r) => r.name)).size, 4);
      assert.equal(P.budget(d, menu).missing.length, 0);
      assert(menu.every((r) => r.min <= 40));
    }
  }
  assert.deepEqual(d, before);
});
test('the same batch cannot feed two dishes or two courses twice', () => {
  const d = make(egg(3));
  assert.equal(plan(d, { mains: 1, soups: 1, kids: 0 }).length, 0);
  d.items[0].qty = 4;
  const menu = plan(d, { mains: 1, soups: 1, kids: 0 })[0];
  assert.equal(P.budget(d, menu).uses[0].amount, 4);
  assert.equal(plan(d, { mains: 1, soups: 1, kids: 2 }).length, 0);
});
test('shortage is whole-meal demand less current stock; shopping entries top up, never multiply', () => {
  const d = make(egg(3), P.item('蕃茄', 1, 2, '個', 0, 2));
  d.shopping.push({ id: P.id(), name: '雞蛋', unit: '顆', qty: 1, cat: 1 });
  const { missing } = P.budget(d, rows('番茄炒蛋', '蛋花清湯'));
  assert.equal(missing.length, 1);
  assert.equal(missing[0].missing, 2);
  P.addMissing(d, missing);
  P.addMissing(d, missing);
  assert.equal(d.shopping.length, 1);
  assert.equal(d.shopping[0].qty, 2);
  assert(P.valid(d));
});
test('exclude expired, empty, household, wrong units and misleading names', () => {
  const d = make(
    egg(8, -1),
    egg(0),
    { ...egg(8), cat: 4 },
    { ...egg(1), toggle: true },
    P.item('雞蛋', 1, 3, '盒', 0, 3),
    P.item('鮮奶', 1, 1, '瓶', 0, 2),
    P.item('番茄醬', 1, 3, '顆', 0, 2),
  );
  assert.equal(plan(d, { mains: 1, soups: 0, kids: 0 }).length, 0);
  assert.equal(P.budget(d, rows('番茄炒蛋')).missing.length, 2);
  assert.equal(P.budget(d, rows('番茄炒蛋')).uses.length, 0);
});
test('deduct earliest expiry first and keep remainder of partially used packs', () => {
  const d = make(egg(4, 9), egg(1, 0), P.item('花椰菜', 0, 2, '包', 300, 5));
  const use = P.budget(d, rows('家常煎蛋', '清燙花椰菜')).uses;
  assert.equal(use[0].id, d.items[1].id);
  assert.throws(() => P.consume(structuredClone(d), use, { [use[0].id]: 2 }));
  P.consume(d, use, {});
  assert.deepEqual(
    d.items.map((x) => x.qty),
    [3, 0, 1, 100],
  );
  assert.equal(d.items.at(-1).unit, '克');
  assert.equal(d.items.at(-1).expiry, d.items[2].expiry);
  assert(P.valid(d));
  const more = P.budget(d, rows('清燙花椰菜'));
  P.consume(d, more.uses, {});
  assert.equal(
    d.items.filter((x) => x.name === '花椰菜').reduce((n, x) => n + (x.grams || 1) * x.qty, 0),
    200,
  );
});
test('strict results stay empty when stock is empty, shopping works with every count', () => {
  const d = P.empty();
  assert.equal(plan(d).length, 0);
  for (const [mains, soups] of [
    [0, 1],
    [0, 3],
    [1, 0],
    [4, 2],
    [6, 3],
  ]) {
    const r = plan(d, { source: 'shop', time: 20, mains, soups })[0];
    assert.equal(r.length, mains + soups);
    assert.equal(r.filter((x) => x.soup).length, soups);
    assert(r.every((x) => x.min <= 20));
    assert(P.budget(d, r).missing.length > 0);
  }
  for (const [mains, soups] of [
    [0, 0],
    [7, 1],
    [-1, 2],
    [1, 4],
    [1.5, 1],
  ])
    assert.throws(() => plan(d, { mains, soups }));
});
test('single-dish requests and preferences work with incomplete stock', () => {
  const d = P.demo(),
    menu = plan(d, { mains: 1, soups: 0, source: 'shop', wish: '豆腐' })[0];
  assert(menu[0].name.includes('豆腐'));
  assert(P.budget(d, menu).missing.some((x) => x.name === '豆腐'));
  assert(
    !plan(d, { mains: 1, soups: 0, wish: '豆腐' })
      .flat()
      .some((r) => r.name.includes('豆腐')),
  );
});
test('All recipes can round-trip from empty shopping list through purchase, cooking and deduction', () => {
  for (const row of book) {
    const d = P.empty();
    const order = P.budget(d, [row]);
    P.addMissing(d, order.missing);
    assert.equal(d.shopping.length, row.parts.length, row.name);
    for (const x of [...d.shopping]) P.buy(d, x, x.qty, P.date(3));
    const plan = P.budget(d, [row]);
    assert.equal(plan.missing.length, 0, row.name + JSON.stringify(plan.missing));
    P.consume(d, plan.uses, {});
    assert(P.valid(d) && d.items.every((x) => !x.qty), row.name);
  }
});
test('New links and categories are present, and no remote recipe data is needed to cook', () => {
  const additions = book.filter((r) => r.url);
  assert.equal(additions.length, 64);
  assert.equal(additions.filter((r) => r.soup).length, 22);
  for (const r of book) {
    assert(['主食', '蛋豆', '肉類', '蔬菜', '海鮮', '湯品'].includes(r.category));
    assert.equal(r.category === '湯品', r.soup, r.name);
    assert(r.steps.length >= 2 && r.parts.length >= 1);
    assert(r.parts.every((p) => p.qty > 0 && p.unit && p.name));
    if (r.url) assert(['food.ltn.com.tw', 'icook.tw', 'cookpad.com'].includes(new URL(r.url).hostname));
  }
});
test('Pork cuts, corn and rice are distinct. Milk leftovers keep their volume unit.', () => {
  const d = make(
    P.item('白米', 2, 500, '克'),
    P.item('豬梅花火鍋肉片', 0, 450, '克'),
    P.item('玉米粒', 1, 3, '根'),
    P.item('全脂鮮乳', 1, 1, 'L'),
  );
  const menu = rows('蘿蔔玉米排骨湯', '火腿蛋炒飯', '南瓜玉米濃湯');
  const m = P.budget(d, menu);
  for (const required of ['白飯', '豬排骨', '玉米']) assert(m.missing.some((x) => x.name === required));
  P.consume(d, m.uses, {});
  assert.equal(d.items[3].unit, '毫升');
  assert.equal(d.items[3].qty, 850);
});
test('Shop mode retains desired dishes and returns distinct options for larger menus', () => {
  const d = P.demo();
  const menus = plan(d, { source: 'shop', mains: 6, soups: 3, time: 120, wish: '香菇雞湯' });
  assert(menus[0].some((x) => x.name === '香菇雞湯'));
  assert.equal(
    new Set(
      menus.map((rows) =>
        rows
          .map((r) => r.name)
          .sort()
          .join('|'),
      ),
    ).size,
    menus.length,
  );
});
test('a suggested meal can feature a preferred ingredient without using it in every course', () => {
  const d = P.demo();
  const menu = plan(d, { meal: '午餐', mains: 4, soups: 2, source: 'shop', wish: '豆腐' })[0];
  assert.equal(menu.filter((r) => r.wishes.includes('豆腐')).length, 1);
  assert.equal(menu.length, 6);
  assert.equal(P.ingredient('牛奶'), P.ingredient('鮮奶'));
});

test('Two frozen salmon pieces with no weight or date supply two slices and keep the stored unit', () => {
  const d = make(P.item('鮭魚', 0, 2, '塊', 0));
  const fish = P.recipes(d, 2, 120).find((r) => r.name === '香煎鮭魚');
  assert.equal(fish.parts[0].have, 2);
  const menu = plan(d, { mains: 1, soups: 0, kids: 0 })[0];
  assert.equal(menu[0].name, fish.name);
  const b = P.budget(d, menu);
  assert.deepEqual(b.missing, []);
  assert.equal(b.uses[0].unit, '塊');
  P.addMissing(d, b.missing);
  assert.equal(d.shopping.length, 0);
  assert.equal(P.parseUsage(d, '鮭魚 1 片').out[d.items[0].id], 1);
  P.consume(d, b.uses, { [d.items[0].id]: 1 });
  assert.equal(d.items[0].qty, 1);
  assert.equal(d.items[0].unit, '塊');
  assert.equal(P.budget(d, menu).toBuy[0].missing, 1);
  d.shopping = [{ id: P.id(), name: '鮭魚', cat: 0, qty: 1, unit: '塊' }];
  P.addMissing(d, P.budget(d, menu).missing);
  assert.equal(d.shopping.length, 1);
  assert.equal(d.shopping[0].qty, 1);
});
test('Fish equivalence is scoped and follows batch expiry and actual demand', () => {
  const d = make(
    P.item('鮭魚', 0, 2, '塊', 0, 4),
    P.item('冷凍鮭魚排', 0, 1, '片', 0, 1),
    P.item('鮭魚', 0, 3, '塊', 0, -1),
    P.item('鮭魚鬆', 0, 10, '塊', 0),
    P.item('鮭魚', 4, 7, '片', 0),
  );
  const b = P.budget(d, rows('香煎鮭魚', '香煎鮭魚佐花椰菜'));
  assert.deepEqual(
    b.uses.map((x) => [x.unit, x.amount]),
    [
      ['片', 1],
      ['塊', 2],
    ],
  );
  assert.equal(b.toBuy.find((p) => p.name === '鮭魚').missing, 1);
  assert.equal(P.budget(make(P.item('鮭魚', 0, 1, '包', 500)), rows('香煎鮭魚')).pending.length, 1);
  assert.equal(P.budget(make(P.item('雞蛋', 1, 2, '塊', 0)), rows('家常煎蛋')).uses.length, 0);
  const q = make(P.item('鯖魚片', 0, 2, '塊', 0));
  assert.equal(P.budget(q, rows('乾煎鯖魚')).missing.length, 0);
});
test('Existing food with an unknown amount is pending and never added as a shopping gap', () => {
  const d = make({ ...P.item('蝦仁', 0, 1, '包', 0), toggle: true }, P.item('鮭魚', 0, 2, '塊', 0));
  const soup = P.combinations(d, 2, ['鮭魚', '蝦'], true);
  assert.deepEqual(
    soup.map((x) => x.name),
    ['鮭魚鮮蝦清湯'],
  );
  const b = P.budget(d, soup);
  assert.equal(b.pending[0].name, '蝦仁');
  assert.deepEqual(b.toBuy, []);
  P.addMissing(d, b.missing);
  assert.deepEqual(d.shopping, []);
  P.consume(d, b.uses, {});
  assert.deepEqual(
    d.items.map((x) => x.qty),
    [1, 1],
  );
});
test('Mixing inventory uses the same totals and never invents food, including for a shared ingredient', () => {
  const d = make(
    P.item('鮭魚', 0, 2, '塊', 0),
    P.item('比目魚', 0, 3, '塊', 0),
    P.item('地瓜', 0, 1, '包', 250),
    P.item('蝦仁', 0, 200, '克', 0),
  );
  const list = P.combinations(d, 2);
  assert(list.length >= 8);
  assert.equal(new Set(list.map((r) => r.name)).size, list.length);
  for (const r of list) assert.deepEqual(P.budget(d, [r]).missing, []);
  const duo = P.combinations(d, 2, ['鮭魚', '地瓜'], true);
  assert.deepEqual(
    duo.map((r) => r.name),
    ['香煎鮭魚佐地瓜'],
  );
  const b = P.budget(d, [...duo, list.find((r) => r.name === '鮭魚鮮蝦清湯')]);
  assert.equal(b.toBuy[0].missing, 1);
  assert.equal(P.combinations(P.empty(), 2).length, 0);
  assert.equal(P.combinations(d, 3, ['鮭魚', '地瓜'], true).length, 0);
  const only = make(P.item('比目魚', 0, 2, '塊', 0));
  assert.equal(plan(only, { mains: 1, soups: 0, kids: 0, includeMix: true })[0][0].name, '香煎比目魚');
});

test('Default mode accepts packaging and presence alone, while precise mode requires evidence', () => {
  const d = make({ ...P.item('蝦仁', 0, 1, '份', 0), toggle: true }, P.item('雞蛋', 1, 2, '盒', 0));
  const options = {
    source: 'stock',
    adult: 2,
    kids: 0,
    mains: 1,
    soups: 0,
    time: 20,
    wish: '蝦仁',
    includeMix: true,
  };
  const menu = P.menus(d, options)[0];
  assert.equal(menu[0].name, '蝦仁滑蛋');
  assert.deepEqual(P.menus(d, { ...options, strict: true }), []);
  const b = P.budget(d, menu);
  assert.equal(b.pending.length, 2);
  assert.equal(b.toBuy.length, 0);
  assert.equal(b.uses.length, 0);
  const before = structuredClone(d);
  P.addMissing(d, b.missing);
  P.consume(d, b.manual, {});
  assert.deepEqual(d, before);
  P.consume(d, b.manual, { [d.items[0].id]: 1, [d.items[1].id]: 1 });
  assert.deepEqual(
    d.items.map((x) => x.qty),
    [0, 1],
  );
  assert(P.valid(d));
});
test('No assigned unit is required for the 300 recipes, but missing, expired and household goods never qualify', () => {
  for (const recipe of book) {
    const d = make(...recipe.parts.map((p) => ({ ...P.item(p.name, 1, 1, '份', 0), toggle: true })));
    const r = P.recipes(d, 2, 120).find((z) => z.name === recipe.name);
    assert(
      r.parts.every((p) => p.unknown),
      recipe.name,
    );
    assert(
      P.combinations(d, 2).some((z) => z.name === recipe.name),
      recipe.name,
    );
    const b = P.budget(d, [recipe]);
    assert.equal(b.toBuy.length, 0);
    assert.equal(b.manual.length, recipe.parts.length);
    assert.equal(b.uses.length, 0);
  }
  for (const x of [
    P.item('鮭魚', 0, 0, '包', 0),
    P.item('鮭魚', 0, 2, '包', 0, -1),
    P.item('鮭魚', 4, 2, '包', 0),
    P.item('鮭魚鬆', 0, 1, '包', 0),
  ]) {
    const d = make(x);
    assert.equal(plan(d, { strict: false, mains: 1, soups: 0, kids: 0 }).length, 0);
    assert.equal(P.budget(d, rows('香煎鮭魚')).toBuy.length, 1);
  }
});
test('Precise egg boxes and milk bottles preserve unopened packs, expiry and loose amounts', () => {
  for (const [name, u, each, kind, qty] of [
    ['雞蛋', '盒', 10, '顆', 3],
    ['鮮奶', '瓶', 950, '毫升', 200],
    ['鮭魚', '包', 4, '片', 1],
  ]) {
    const x = { ...P.item(name, 1, 2, u, 0, 6), packSize: each, packUnit: kind };
    const d = make(x);
    assert(P.valid(d));
    const b = P.budget(d, [{ parts: [{ name, key: name, unit: kind, qty }] }]);
    assert.deepEqual(b.missing, []);
    P.consume(d, b.uses, {});
    assert.equal(d.items.length, 2);
    assert.equal(d.items[0].packSize, each);
    assert.equal(d.items[0].qty, 1);
    assert.equal(d.items[1].qty, each - qty);
    assert.equal(d.items[1].unit, kind);
    assert.equal(d.items[1].packSize, undefined);
    assert.equal(d.items[1].expiry, x.expiry);
    assert(P.valid(JSON.parse(JSON.stringify(d))));
    d.items[0].qty = 0;
    assert(!P.lists(d).low.length);
    d.items[0].packSize = -1;
    assert(!P.valid(d));
  }
});
test('Same unknown package is shown once for the whole meal. An exact shortage is still a shortage.', () => {
  const d = make(P.item('雞蛋', 1, 1, '盒', 0));
  const b = P.budget(d, rows('蛋花清湯', '家常煎蛋'));
  assert.equal(b.manual.length, 1);
  assert.equal(b.pending[0].qty, 4);
  assert.throws(() => P.consume(d, b.manual, { [d.items[0].id]: 2 }));
  P.consume(d, b.manual, { [d.items[0].id]: 1 });
  assert.equal(d.items[0].qty, 0);
  const few = make(egg(3));
  assert.equal(plan(few, { strict: false, mains: 1, soups: 1, kids: 0 }).length, 0);
  assert.equal(P.budget(few, rows('蛋花清湯', '家常煎蛋')).toBuy[0].missing, 1);
});
test('A different shopping unit prevents duplicate purchases, without claiming the amount is enough', () => {
  const d = P.empty();
  d.shopping = [{ id: P.id(), name: '雞蛋', unit: '盒', qty: 1, cat: 1 }];
  P.addMissing(d, P.budget(d, rows('番茄炒蛋')).toBuy);
  assert.equal(d.shopping.length, 2);
  assert.equal(d.shopping.filter((x) => x.name === '雞蛋').length, 1);
  assert.equal(d.shopping[0].qty, 1);
  const m = make(P.item('雞蛋', 1, 3, '粒', 0), P.item('鮮奶', 1, 1, 'Ｌ', 0));
  assert.equal(P.budget(m, rows('家常煎蛋')).toBuy.length, 0);
  assert.equal(P.factor(m.items[1], '毫升'), 1000);
});
test('Open containers are consumed first within an expiry date, and one empty food has one reminder', () => {
  const d = make(
    { ...P.item('雞蛋', 1, 1, '盒', 0, 4), packSize: 10, packUnit: '顆' },
    P.item('雞蛋', 1, 2, '顆', 0, 4),
  );
  const b = P.budget(d, rows('家常煎蛋'));
  assert.equal(b.uses[0].id, d.items[1].id);
  P.consume(d, b.uses, {});
  assert.equal(d.items[0].qty, 1);
  assert.equal(P.lists(d).low.length, 0);
  d.items[0].qty = 0;
  assert.equal(P.lists(d).low.length, 1);
});

test('Recognize household labels while distinguishing prepared food from fresh ingredients', () => {
  for (const [label, key] of Object.entries({
    洗選蛋: '雞蛋',
    花枝漿墨魚漿: '海鮮漿',
    大成炸雞排: '炸雞排',
    '冷凍鮭魚 200g': '鮭魚',
    牛小排: '牛',
    吐司: '吐司',
    鮭魚茶泡飯: '',
  }))
    assert.equal(P.ingredient(label), key, label);
  for (const [key, n] of P.foods()) assert.equal(P.ingredient(n), key, n);
});
test('Remember custom names across backup and restore. Undo and disable work for all batches', () => {
  const d = make(P.item('家裡的魚排', 1, 2, '塊', 0, 2)),
    [fish] = rows('香煎鮭魚');
  assert.equal(P.budget(d, [fish]).missing.length, 1);
  P.mapFood(d, '家裡的 魚排', '鮭魚');
  const copy = JSON.parse(JSON.stringify(d));
  assert(P.valid(copy));
  assert.equal(P.budget(copy, [fish]).missing.length, 0);
  P.mapFood(copy, '家裡的魚排', 'auto');
  assert.equal(P.budget(copy, [fish]).missing.length, 1);
  P.mapFood(copy, '鮭魚', '');
  assert.equal(P.food(copy, '鮭魚'), '');
  P.mapFood(copy, '鮭魚', 'auto');
  assert.equal(P.food(copy, '鮭魚'), '鮭魚');
});
test('Pin a dish and rotate one slot or all other slots within the joint inventory budget', () => {
  const d = P.demo(),
    f = { ...base, kids: 0, includeMix: true, required: '香煎鮭魚' };
  const m = P.menus(d, f)[0],
    locks = [f.required],
    index = m.findIndex((r) => r.name === f.required),
    other = m.findIndex((r) => !r.soup && r.name !== f.required);
  assert(index >= 0);
  assert.equal(m.filter((r) => r.parts.some((p) => p.key === '鮭魚')).length, 1);
  assert.deepEqual(P.rotate(d, f, m, locks, index), m);
  for (const target of [other, -1]) {
    const out = P.rotate(d, f, m, locks, target);
    assert.notDeepEqual(out, m);
    assert.equal(out[index], m[index]);
    assert.deepEqual(
      out.map((r) => r.soup),
      m.map((r) => r.soup),
    );
    if (target >= 0)
      assert.deepEqual(
        out.filter((r, i) => i !== target),
        m.filter((r, i) => i !== target),
      );
    assert.equal(new Set(out.map((r) => r.name)).size, 4);
    assert.equal(P.budget(d, out).missing.length, 0);
  }
});
test('Household preferences exclude ingredients in stock, shopping, and replacement suggestions', () => {
  const d = P.demo();
  d.kitchen = { avoid: '海鮮、牛肉，雞肉' };
  for (const source of ['stock', 'shop'])
    assert.equal(plan(d, { source, required: '香煎鮭魚' }).length, 0);
  const check = (r) => !r.parts.some((p) => ['蝦', '牛', '雞胸肉', '雞腿肉', '鮭魚'].includes(p.key));
  assert(P.combinations(d, 2).every(check));
  assert(P.versions(d, { ...base, source: 'shop' }, rows('香煎鮭魚'), 0).every(check));
});
test('Expiry and recent cooking influence scores only during their configured windows', () => {
  const d = P.demo();
  const recipe = () => P.recipes(d, 2, 120).find((r) => r.name === '香煎鮭魚');
  const urgent = recipe();
  assert(urgent.urgent.includes('鮭魚'));
  d.kitchen = { soon: false };
  const before = recipe();
  assert(before.score < urgent.score);
  P.recordCooking(d, [before]);
  assert(P.valid(d));
  assert(recipe().recent && recipe().score < before.score);
  d.kitchen.history[0].day = P.date(-7);
  assert(!recipe().recent);
  d.kitchen.repeat = 14;
  assert(recipe().recent);
  d.kitchen.repeat = 0;
  assert(!recipe().recent);
});
test('Saved inventory combinations can be priced against empty stock. Reject malformed preferences', () => {
  const d = P.demo(),
    mix = P.recipes(d, 2, 120, '', true).find((r) => r.mixed);
  assert(mix);
  d.items = [];
  d.kitchen = { stars: [mix.name], saved: [{ meal: '晚餐', names: [mix.name] }] };
  assert(P.valid(d));
  const again = P.recipes(d, 2, 120, '', 'restore').find((r) => r.name === mix.name);
  assert(again);
  assert(P.budget(d, [again]).toBuy.length > 0);
  for (const bad of [
    { repeat: -1 },
    { history: [null] },
    { aliases: [['abc', 'unknown']] },
    { saved: [{}] },
    { defaults: {} },
  ])
    assert(!P.valid({ ...d, kitchen: bad }));
});

test('weekly reservations allocate each batch once and avoid food expiring before planned meals', () => {
  const d = P.empty();
  d.items = [P.item('鮭魚', 0, 3, '片', 0, 1), P.item('鮭魚', 0, 1, '片', 0, 4)];
  const make = (day, meal) => P.setPlan(d, { day, meal, adult: 2, kids: 0, names: ['香煎鮭魚'] });
  const e = make(P.date(), '午餐');
  const e2 = make(P.date(1), '晚餐');
  make(P.date(2), '早餐');
  const before = JSON.stringify(d),
    s = P.scheduled(d);
  assert.equal(s.plans.length, 3);
  assert.deepEqual(
    s.plans.map((p) => p.toBuy.reduce((n, x) => n + x.missing, 0)),
    [0, 0, 2],
  );
  assert.equal(
    [...s.reserved.values()].reduce((n, x) => n + x.amount, 0),
    4,
  );
  assert.equal(JSON.stringify(d), before);
  const available = P.available(d);
  assert(!available.items.some((x) => x.qty > 0));
  assert(P.valid(d));
  const rows = P.resolvePlan(d, e);
  assert.equal(P.budget(d, rows, { reserved: P.reservedExcept(s, e.id) }).toBuy.length, 0);
  P.removePlan(d, e2.id);
  assert.equal(P.scheduled(d).plans[1].toBuy[0].missing, 1);
});
test('week demand respects dates, unknown amounts and avoids double shopping quantities', () => {
  const d = P.empty();
  d.items = [{ ...P.item('鮭魚', 0, 1, '包', 0, 4), toggle: true }];
  const start = P.weekStart(),
    day = P.date();
  P.setPlan(d, { day, meal: '早餐', adult: 2, kids: 0, names: ['香煎鮭魚'] });
  P.setPlan(d, { day, meal: '宵夜', adult: 2, kids: 0, names: ['香煎鮭魚'] });
  const b = P.weeklyBudget(d, start);
  assert.equal(b.pending[0].pending, 4);
  assert(!b.toBuy.length);
  d.items = [];
  const k = P.weeklyBudget(d, start);
  assert.equal(k.toBuy[0].missing, 4);
  P.addMissing(d, k.toBuy);
  P.addMissing(d, k.toBuy);
  assert.equal(d.shopping[0].qty, 4);
  assert.equal(P.weeklyBudget(d, P.dayAdd(start, 7)).plans.length, 0);
});
test('completion records actual date, meal, family member and releases reservation without repeat cooking', () => {
  const d = P.demo(),
    e = P.setPlan(d, { day: P.date(), meal: '宵夜', adult: 2, kids: 0, names: ['香煎鮭魚'] });
  const before = structuredClone(d),
    rows = P.resolvePlan(d, e),
    s = P.scheduled(d),
    b = P.budget(d, rows, { reserved: P.reservedExcept(s, e.id) });
  P.consume(d, b.uses, {});
  P.completePlan(d, e.id, rows, { meal: e.meal, adult: 2, kids: 0, author: '家人' });
  assert.equal(P.calendar(d).entries[0].done, true);
  assert.equal(P.scheduled(d).plans.length, 0);
  assert.equal(P.kitchen(d).history[0].meal, '宵夜');
  assert.throws(() => P.completePlan(d, e.id, rows, {}));
  P.prepareUndo(before, d, '烹調');
  assert(P.valid(d));
  P.restoreStock(d);
  assert.deepEqual(d, before);
});
test('member ratings are individual, change recommendation scores and can be removed', () => {
  const d = P.demo(),
    name = '香煎鮭魚',
    score = () => P.recipes(d, 2, 120).find((r) => r.name === name).score;
  const before = score();
  P.rate(d, name, 'a', 5);
  assert(score() > before);
  P.rate(d, name, 'b', 1);
  assert.deepEqual(P.rating(d, name), { count: 2, average: 3 });
  assert.equal(score(), before);
  P.rate(d, name, 'a', 4);
  assert.equal(P.rating(d, name).average, 2.5);
  P.rate(d, name, 'b', 0);
  assert.equal(P.rating(d, name).average, 4);
  assert(P.valid(d));
});
test('future planned recipes reduce auto recommendation scores within the selected repeat window', () => {
  const d = P.demo(),
    name = '香煎鮭魚';
  const day = P.date();
  P.setPlan(d, { day, meal: '早餐', adult: 2, kids: 0, names: [name] });
  const view = P.available(d);
  view.planFor = { day: P.date(1) };
  const r = () => P.recipes(view, 2, 120).find((r) => r.name === name).score;
  const limited = r();
  view.kitchen = { repeat: 0 };
  assert(r() > limited);
  assert.throws(() =>
    P.setPlan(d, { day: '2026-02-31', meal: '午餐', adult: 2, kids: 0, names: [name] }),
  );
  assert(!P.valid({ ...d, planner: { entries: [{}], ratings: [] } }));
});
