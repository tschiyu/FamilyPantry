const test = require('node:test'),
  assert = require('node:assert/strict'),
  P = require('../web/core.js');
test('initial state & backup validation', () => {
  assert(P.valid(P.demo()));
  assert(P.valid(P.empty()));
  assert(!P.valid({}));
  const d = P.demo();
  d.items[0].qty = -1;
  assert(!P.valid(d));
  d.items[0].qty = 1;
  d.items[0].id = d.items[1].id;
  assert(!P.valid(d));
});
test('shopping & different expiry batches', () => {
  const d = P.demo(),
    x = d.items.find((x) => x.name === '花椰菜');
  assert(P.lists(d).low.find((y) => y.id === x.id));
  P.buy(d, x, 2, P.date(30));
  assert.equal(x.qty, 1);
  assert(!P.lists(d).low.find((y) => y.id === x.id));
  assert.equal(d.items.at(-1).qty, 2);
  const y = { id: P.id(), name: '杏仁', qty: 2, unit: '包', cat: 2 };
  d.shopping.push(y);
  P.buy(d, y, 2, '');
  assert.equal(d.shopping.length, 0);
  assert.equal(d.items.at(-1).name, '杏仁');
  assert(P.valid(d));
});
test('inclusive calendar days, skip expired and nonfood', () => {
  const d = P.demo();
  assert.equal(P.left({ expiry: P.date(3) }), 3);
  assert.equal(P.left({ expiry: P.date(-1) }), -1);
  d.items[1].expiry = P.date(-1);
  assert(!P.fresh(d).some((x) => x.name === '鮭魚' || x.cat === 4));
  assert(!P.recipes(d, 2, 20, '').some((x) => x.min > 20 || x.parts.some((p) => p.x?.name === '鮭魚')));
});
test('recipe amounts and usage parsing', () => {
  const d = P.demo();
  assert.equal(P.recipes(d, 2, 20, '番茄')[0].name, '番茄炒蛋');
  assert.equal(P.recipes(d, 4, 20, '番茄')[0].parts[0].qty, 4);
  const { out, unknown } = P.parseUsage(d, '雞蛋 2 顆、鮭魚 1 片、醬油 2 匙');
  assert.equal(out[d.items.find((x) => x.name === '雞蛋').id], 2);
  assert.equal(unknown.length, 1);
});
test('packing conserves total mass', () => {
  for (let g = 1; g <= 3400; g += 13) {
    let { bags, rest } = P.split(g, 250);
    assert.equal(bags * 250 + rest, g);
    assert(rest < 250);
  }
  assert.throws(() => P.split(500, 0));
  assert.throws(() => P.split(-1, 50));
});

test('batch input preserves names, quantities, category and presence mode, with bounded integer input', () => {
  const d = P.empty();
  const rows = P.parseBatch('鮭魚 2 塊\n雞蛋，牛奶1瓶\n3M 保鮮膜', 1, '上層');
  assert.deepEqual(
    rows.map((x) => [x.name, x.qty, x.unit, x.toggle]),
    [
      ['鮭魚', 2, '塊', false],
      ['雞蛋', 1, '份', true],
      ['牛奶', 1, '瓶', false],
      ['3M 保鮮膜', 1, '份', true],
    ],
  );
  assert(rows.every((x) => x.cat === 1 && x.location === '上層'));
  d.items = rows;
  assert(P.valid(d));
  for (const bad of ['雞蛋 -2 顆', '鮭魚 1.5 片', '鮭魚 9999999 片', Array(81).fill('雞蛋').join('\n')])
    assert.throws(() => P.parseBatch(bad, 0));
});
test('batch group totals are read only and preserve storage class, expiry and mixed count units', () => {
  const d = P.empty(),
    a = P.item('鮭魚', 0, 2, '塊', 0, 1),
    b = P.item('鮭魚', 0, 3, '片', 0, 4),
    c = P.item('鮭魚', 1, 1, '塊', 0, 3);
  d.items = [b, a, c];
  const before = JSON.stringify(d);
  const g = P.groupStock(d.items);
  assert.equal(g.length, 2);
  assert.deepEqual(
    g[0].map((x) => x.id),
    [a.id, b.id],
  );
  assert.equal(P.groupAmounts(g[0]), '2 塊、3 片');
  assert.equal(JSON.stringify(d), before);
});
test('common ingredients and safe shared image metadata validate and survive backups', () => {
  const d = P.demo(),
    x = d.items[0];
  P.setCommon(d, { ...x, location: '上層' }, true);
  const image = 'data:image/jpeg;base64,/9j/2Q==';
  P.setImage(d, x.name, image);
  assert(P.valid(d));
  assert.equal(P.customImage(JSON.parse(JSON.stringify(d)), x.name), image);
  assert.equal(P.stockInfo(d).common[0].location, '上層');
  assert.throws(() => P.setImage(d, x.name, 'data:image/svg+xml;base64,abc'));
  P.setImage(d, x.name, '');
  P.setCommon(d, x, false);
  assert(P.valid(d));
  assert(!P.customImage(d, x.name));
  assert.equal(P.stockInfo(d).common.length, 0);
});
test('undo is serialized, restores all related changes and cannot undo an older save', () => {
  const old = P.demo();
  let next = structuredClone(old);
  next.items.splice(0, 1);
  P.setCommon(next, next.items[0], true);
  P.mapFood(next, '家中的魚', '鮭魚');
  P.prepareUndo(old, next, '刪除庫存');
  assert(P.valid(next));
  next = JSON.parse(JSON.stringify(next));
  P.restoreStock(next);
  assert.deepEqual(next, old);
  P.prepareUndo(old, { ...old }, 'nothing');
  next = structuredClone(old);
  next.shopping.push({ id: P.id(), name: '魚', cat: 0, qty: 2, unit: '包' });
  P.prepareUndo(old, next, '採買');
  assert(next.undoStock);
  const later = structuredClone(next);
  later.kitchen = { repeat: 14 };
  P.prepareUndo(next, later, '家庭偏好');
  assert(!later.undoStock);
  assert(P.valid(later));
});
test('opened stock is kept separate on replenishment and split remainder remains opened', () => {
  const d = P.empty();
  const x = {
    ...P.item('雞蛋', 1, 1, '盒', 0, 5),
    packSize: 10,
    packUnit: '顆',
    opened: '已開封',
    location: '門邊',
  };
  d.items = [x];
  P.buy(d, x, 1, x.expiry);
  assert.equal(d.items.length, 2);
  assert.equal(d.items[1].location, '門邊');
  assert(!d.items[1].opened);
  P.consume(d, [{ id: x.id, amount: 2, scale: 10, unit: '顆' }], {});
  assert.equal(x.qty, 8);
  assert.equal(x.opened, '已開封');
  assert(P.valid(d));
});

test('dashboard counts safe stock groups, alert batches and shopping, frequency from real records', () => {
  const d = P.empty();
  d.items = [
    P.item('鮭魚', 0, 2, '塊', 0, 2), P.item('鮭魚', 0, 1, '片', 0, 10),
    P.item('鮭魚', 1, 1, '塊', 0, -1), P.item('蛋', 1, 0, '顆', 0, 1),
  ];
  d.shopping = [P.item('洋蔥', 2, 1, '顆', 0)];
  P.recordCooking(d, [{name:'香煎鮭魚'},{name:'香煎鮭魚'}], {meal:'午餐'});
  P.recordCooking(d, [{name:'番茄炒蛋'},{name:'香煎鮭魚'}], {meal:'晚餐'});
  d.log = ['最新','第二','第三','更早'];
  const original = JSON.stringify(d);
  const a = P.dashboard(d);
  assert.equal(a.stockCount, 1);
  assert.equal(a.expired, 1);
  assert.equal(a.alerts.length, 2);
  assert.deepEqual(a.frequent.map(x=>[x.name,x.count]), [['香煎鮭魚',2],['番茄炒蛋',1]]);
  assert.equal(a.shoppingCount, P.lists(d).low.length + P.lists(d).extra.length);
  assert.equal(a.todayRecords.length, 2);
  assert.deepEqual(a.logs, ['最新','第二','第三']);
  assert.equal(JSON.stringify(d),original);
  assert.deepEqual(P.dashboard(P.empty()).frequent,[]);
});
