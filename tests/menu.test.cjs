const test = require('node:test');
const assert = require('node:assert/strict');
const P = require('../web/core.js');
const base = { meal: '晚餐', source: 'stock', mains: 3, soups: 1, adult: 2, kids: 2, wish: '', time: 40 };
const plan = (doc, opts = {}) => P.menus(doc, { ...base, ...opts });
const make = (...items) => ({ ...P.empty(), items });
const egg = (qty, day = 2) => P.item('雞蛋', 1, qty, '顆', 0, day);
const book = P.recipes(P.empty(), 2, 120, '');
const rows = (...names) => names.map((name) => book.find((r) => r.name === name));
test('90 distinct recipes, 60 dishes and 30 soups. Each ingredient has a consistent unit', () => {
  assert.equal(new Set(book.map((r) => r.name)).size, 90);
  assert.equal(book.filter((r) => r.soup).length, 30);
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
