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
