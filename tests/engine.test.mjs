import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const data = Object.assign({}, require('../js/data.js'), require('../js/catalog.js'));
const engine = require('../js/engine.js');
const stock = JSON.parse(fs.readFileSync(new URL('../data/stock.json', import.meta.url), 'utf8'));

let passed = 0;
function test(name, fn) {
  try { fn(); passed++; }
  catch (e) { console.error('  FAIL ' + name + '\n       ' + e.message); process.exitCode = 1; }
}
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, (msg || '') + ' expected ' + b + ' got ' + a);
const P = Object.fromEntries(data.PRESETS.map((p) => [p.id, p.qty]));
const have = (id, r) => (stock.items[id] ? stock.items[id][r] : 0);
const LFP_V = { 12: 12.8, 24: 25.6, 48: 51.2 };

test('2 BHK load worked by hand', () => {
  const l = engine.computeLoad(P.p2, data, 0.8);
  near(l.connectedW, 2299, 0.01); near(l.runW, 1839.2, 0.01); near(l.peakW, 3489.2, 0.01);
  near(l.avgW, 1479.2, 0.01); near(l.dailyWh, 12604, 0.5);
});

test('equipment list worked by hand: fridge, 1 ton AC, 4 bulbs, all on', () => {
  const l = engine.computeLoad({ fridge: 1, ac1: 1, led9: 4 }, data, 1);
  near(l.connectedW, 200 + 1100 + 36, 0.01); near(l.runW, 1336, 0.01);
  near(l.peakW, 1336 + 1100 * 1.5, 0.01, 'the AC is the biggest start, 2.5 times its running power');
  near(l.dailyWh, 200 * 0.4 * 24 + 1100 * 0.7 * 8 + 36 * 6, 0.01, 'watts x share of time drawing x hours a day');
  near(l.avgW, 200 * 0.4 + 1100 * 0.7 + 36, 0.01, 'average draw allows for compressors cycling');
});

test('stock file is capped and holds only catalogue ids and the three countries', () => {
  const ids = new Set([...data.INVERTERS, ...data.BATTERIES, ...data.PANELS, ...data.ACCESSORIES, ...data.CONTROLLERS, ...data.DC_PUMPS].map((i) => i.id));
  for (const [id, v] of Object.entries(stock.items)) {
    assert.ok(ids.has(id), 'unknown id ' + id);
    assert.deepEqual(Object.keys(v).sort(), ['ae', 'ng', 'sa']);
    for (const q of Object.values(v)) assert.ok(Number.isInteger(q) && q >= 0 && q <= stock.cap);
  }
  assert.ok(!/price|cost|standard_price|WHDXB|WHKSA/i.test(JSON.stringify(stock)), 'no prices or locations');
});

test('catalogue integrity', () => {
  for (const list of [data.INVERTERS, data.BATTERIES, data.PANELS]) for (const p of list) {
    assert.ok(p.url.startsWith('https://www.euronetworld.com/products/'), p.url);
    assert.ok(p.img.startsWith('https://heahnqdtjwoqfbbfwvrn.storage.supabase.co/') && !/ /.test(p.img), p.img);
    assert.ok(p.match && p.match.length, p.id + ' match');
  }
  for (const i of data.INVERTERS) if (i.kind === 'hybrid' || i.kind === 'offgrid') assert.ok(i.pvMaxW > 0 && i.busV, i.id);
  for (const p of data.PRESETS) for (const id of Object.keys(p.qty)) assert.ok(engine.byId(data.APPLIANCES, id), id);
});

function checkSystem(s, ctx, res, strict) {
  const { r, o } = ctx;
  const inv = s.inverter.item;
  if (strict) {
    assert.ok(have(inv.id, r) >= s.inverter.units, 'inverter in stock');
    if (s.battery) assert.ok(have(s.battery.model.id, r) >= s.battery.units, 'battery in stock');
  }
  if (o.goal === 'backup' || o.goal === 'off') {
    const L = res.load;
    assert.ok(L.runW <= inv.ratedW * s.inverter.units * 0.95 + 1e-6, 'running load fits');
    assert.ok(L.peakW <= (inv.surgeW || inv.ratedW) * s.inverter.units + 1e-6, 'peak fits');
    const b = s.battery;
    const vBank = b.model.chem === 'lfp' ? b.model.v : b.series * b.model.v;
    near(vBank, b.model.chem === 'lfp' ? LFP_V[inv.busV] : inv.busV, 0.01, 'bank voltage');
    assert.ok(b.runtimeH + 1e-6 >= o.backupHours, 'runtime ' + b.runtimeH.toFixed(2) + ' >= ' + o.backupHours);
    assert.ok(b.units * b.model.maxW + 1e-6 >= L.runW, 'bank power');
    assert.ok(b.parallel <= b.model.maxPar);
    if (o.goal === 'off' || o.solar) {
      assert.ok(s.pv && s.pv.count >= 1, 'panels');
      const cap = s.controllers ? s.controllers.capW : inv.pvMaxW * s.inverter.units;
      assert.ok(s.pv.count * s.pv.panel.wp <= cap + s.pv.panel.wp, 'within solar input');
      if (!inv.solar) assert.ok(s.controllers, 'inverter without solar charger has controllers');
    } else assert.ok(!s.pv);
    if (inv.kind === 'mf') assert.ok(!res.load.hasCompressor, 'MF only without compressors');
  }
  if (o.goal === 'grid') {
    assert.equal(inv.kind, 'ongrid');
    assert.ok(s.pv.kWp * 1000 / inv.ratedW <= 1.3 + 1e-6, 'DC to AC ratio');
  }
  if (o.goal === 'pump') {
    assert.equal(inv.kind, 'pump');
    assert.ok(inv.ratedW >= o.pumpKw * 1000);
    assert.ok(s.pv.count * s.pv.panel.wp >= o.pumpKw * 1000 * data.ASSUMPTIONS.pumpArrayRatio - 1e-6, 'pump array size');
  }
  for (const k of s.kit) assert.ok(k.qty >= 1 && k.item, 'kit line');
  assert.ok(Number.isFinite(s.score));
  assert.equal(s.ready, s.toOrder.length === 0);
}

for (const r of ['ae', 'sa', 'ng']) {
  for (const goal of ['backup', 'off', 'grid']) {
    for (const p of data.PRESETS.filter((x) => x.id !== 'p0')) {
      for (const d of data.DURATIONS) {
        for (const solar of goal === 'backup' ? [true, false] : [true]) {
          for (const simult of [0.6, 1]) {
            const o = { goal, region: r, backupHours: d.hours, solar, coverage: goal === 'grid' ? 0.7 : d.coverage, psh: 5.5, simult };
            test(`${r} ${goal} ${p.label} ${d.id} solar ${solar} ${simult}`, () => {
              const res = engine.recommend(p.qty, o, data, stock);
              assert.ok(res.best || res.expert, 'gives an answer');
              if (!res.best) return;
              checkSystem(res.best, { r, o }, res, res.fromStock);
              for (const a of res.alternatives) {
                if (a.label === 'first') { assert.ok(!a.ready, 'first choice is shown only when it needs ordering'); checkSystem(a, { r, o }, res, false); continue; }
                checkSystem(a, { r, o }, res, res.fromStock);
                assert.ok(a.inverter.item.id !== res.best.inverter.item.id || a.inverter.units !== res.best.inverter.units || (a.battery && res.best.battery && a.battery.model.id !== res.best.battery.model.id), 'alternative differs');
              }
              if (res.fromStock) assert.ok(res.best.ready || res.best.toOrder.every((n) => /Panel/.test(n)), 'from-stock answer only waits on panels');
            });
          }
        }
      }
    }
  }
  for (const pm of data.PUMPS) {
    const o = { goal: 'pump', region: r, pumpKw: pm.kw, psh: 5.5 };
    test(`${r} pump ${pm.hp} HP`, () => {
      const res = engine.recommend({}, o, data, stock);
      assert.ok(res.best);
      checkSystem(res.best, { r, o }, res, res.fromStock);
    });
  }
}


for (const r of ['ae', 'sa', 'ng']) for (const [peak, month] of [[15, 3000], [30, 6000], [120, 40000], [600, 200000]]) for (const mode of ['grid', 'hybrid', 'off']) {
  test('biz ' + r + ' ' + peak + ' kW ' + mode, () => {
    const o = { goal: 'biz', bizMode: mode, peakKW: peak, monthlyKWh: month, region: r, backupHours: 4, coverage: mode === 'off' ? 1 : 0.6, psh: 5.5 };
    const res = engine.recommend({}, o, data, stock);
    assert.ok(res.best, 'answer');
    for (const s of [res.best, ...res.alternatives]) {
      const invs = [s.inverter, ...(s.extraInverters || [])];
      for (const x of invs) assert.ok(x.units <= x.item.parallelMax || x.item.kind === 'ongrid', 'parallel limit ' + x.item.id);
      if (mode === 'grid') {
        const ac = invs.reduce((t, x) => t + x.item.ratedW * x.units, 0);
        assert.ok(s.pv.kWp * 1000 / ac <= 1.3 + 0.02, 'dc to ac');
        assert.ok(!s.battery);
      } else {
        const rated = s.inverter.item.ratedW * s.inverter.units;
        assert.ok(peak * 1000 <= rated * 0.95 + 1e-6, 'power ' + s.inverter.item.id);
        assert.ok(s.battery.runtimeH + 1e-6 >= 4, 'runtime');
        assert.ok(s.pv && s.pv.count > 0);
        if (mode === 'off') assert.ok(!(s.inverter.item.kind === 'ess' && !s.inverter.item.offgrid), 'off-grid capable');
      }
    }
  });
}


test('budget alternative: MF only without compressors, controllers sized to the array', () => {
  const light = { led9: 6, tube: 2, fan: 3, tv: 1, router: 1, laptop: 1 };
  for (const r of ['ae', 'sa', 'ng']) {
    const res = engine.recommend(light, { goal: 'backup', region: r, backupHours: 8, solar: true, coverage: 0.7, psh: 5.5, simult: 0.8 }, data, stock);
    const b = res.alternatives.find((a) => a.label === 'budget');
    if (!b) continue;
    assert.ok(['lf', 'mf'].includes(b.inverter.item.kind));
    assert.ok(b.controllers && b.controllers.item.type === 'MPPT', 'MPPT controller with panels');
    assert.ok(b.controllers.capW + 1e-6 >= b.pv.count * b.pv.panel.wp - b.pv.panel.wp, 'controllers carry the array');
  }
  const fridge = engine.recommend({ fridge: 1, led9: 4 }, { goal: 'backup', region: 'ae', backupHours: 4, solar: false, coverage: 0, psh: 5.5, simult: 0.8 }, data, stock);
  for (const s of [fridge.best, ...fridge.alternatives]) assert.notEqual(s.inverter.item.kind, 'mf', 'no modified sine with a fridge');
  // the mixer has the bigger start, but the fridge still rules modified sine out
  const mixed = engine.recommend({ fridge: 1, mixer: 1, led9: 4 }, { goal: 'backup', region: 'ae', backupHours: 4, solar: false, coverage: 0, psh: 5.5, simult: 0.8 }, data, stock);
  assert.equal(mixed.load.surgeFrom.id, 'mixer'); assert.ok(mixed.load.hasCompressor);
  for (const s of [mixed.best, ...mixed.alternatives]) assert.notEqual(s.inverter.item.kind, 'mf', 'no modified sine with a fridge and a mixer');
});
test('DC pumps by depth and outlet', () => {
  for (const [type, extra] of [['sub', { depthM: 40 }], ['sub', { depthM: 100 }], ['surf', { outletIn: 3 }], ['surf', { outletIn: 2 }]]) {
    const res = engine.recommend({}, Object.assign({ goal: 'pump', pumpType: type, region: 'ae', psh: 5.5 }, extra), data, stock);
    assert.ok(res.best && res.best.dcPump, type);
    if (type === 'sub') assert.ok(res.best.inverter.item.head >= extra.depthM * 1.1);
    else assert.equal(res.best.inverter.item.outlet, extra.outletIn);
  }
});

test('stock decides, AE 2 BHK backup ready from stock', () => {
  const res = engine.recommend(P.p2, { goal: 'backup', region: 'ae', backupHours: 3, solar: true, coverage: 0.4, psh: 5.5, simult: 0.8 }, data, stock);
  assert.ok(res.fromStock && res.best.ready);
});
test('an item with no stock is never chosen while stock alternatives exist', () => {
  const res = engine.recommend(P.p3, { goal: 'backup', region: 'ae', backupHours: 8, solar: false, coverage: 0, psh: 5.5, simult: 0.8 }, data, stock);
  assert.ok(have(res.best.inverter.item.id, 'ae') > 0 && have(res.best.battery.model.id, 'ae') > 0);
});
test('empty selection gives no system, huge load asks for an engineer', () => {
  assert.equal(engine.recommend({}, { goal: 'backup', region: 'ae', backupHours: 3, solar: true, coverage: 0.4, psh: 5.5, simult: 0.8 }, data, stock).best, null);
  assert.equal(engine.recommend({ ac2: 30 }, { goal: 'backup', region: 'ae', backupHours: 3, solar: true, coverage: 0.4, psh: 5.5, simult: 0.8 }, data, stock).expert, true);
});


// the customer types the load instead of picking appliances
test('typed-in load worked by hand', () => {
  const A = data.ASSUMPTIONS;
  const l = engine.directLoad({ loadW: 2000, dailyKWh: 0, motors: true }, A);
  near(l.runW, 2000, 0.01); near(l.peakW, 5000, 0.01, 'start adds 1.5 times the load'); near(l.avgW, 2000, 0.01); near(l.dailyWh, 14000, 0.01);
  near(engine.directLoad({ loadW: 500, motors: true }, A).peakW, 1250, 0.01, 'small load, motor start');
  const big = engine.directLoad({ loadW: 12000, dailyKWh: 40, motors: true }, A);
  near(big.peakW, 15300, 0.01, 'start allowance is capped'); near(big.dailyWh, 40000, 0.01, 'bill figure wins');
  near(engine.directLoad({ loadW: 800, motors: false }, A).peakW, 800, 0.01, 'no motors, no start');
});
for (const r of ['ae', 'sa', 'ng']) for (const goal of ['backup', 'off', 'grid']) for (const loadW of [300, 1000, 2000, 3500, 6000, 9000, 15000, 30000]) for (const motors of [true, false]) for (const monthly of [0, 600]) {
  const d = data.DURATIONS[goal === 'off' ? 2 : 1];
  const o = { goal, region: r, backupHours: d.hours, solar: true, coverage: goal === 'grid' ? 0.7 : d.coverage, psh: 5.5, loadW, dailyKWh: monthly / 30, motors };
  test(`${r} ${goal} typed load ${loadW} W motors ${motors} bill ${monthly}`, () => {
    const res = engine.recommend({}, o, data, stock);
    assert.ok(res.load.direct && res.load.runW === loadW, 'uses the typed load');
    assert.ok(res.best || res.expert, 'gives an answer');
    if (!res.best) return;
    checkSystem(res.best, { r, o }, res, res.fromStock);
    for (const a of res.alternatives) checkSystem(a, { r, o }, res, a.label === 'first' ? false : res.fromStock);
  });
}
test('typed load: modified sine only when there are no motors', () => {
  const res = engine.recommend({}, { goal: 'backup', region: 'ae', backupHours: 3, solar: false, coverage: 0, psh: 5.5, loadW: 600, motors: true }, data, stock);
  for (const s of [res.best, ...res.alternatives]) assert.notEqual(s.inverter.item.kind, 'mf');
  assert.equal(engine.recommend({}, { goal: 'backup', region: 'ae', backupHours: 3, solar: true, coverage: 0.4, psh: 5.5, loadW: 60000 }, data, stock).expert, true);
});

// the sums a customer could check with a calculator
test('backup worked by hand: 2 kW for 3 hours', () => {
  const o = { goal: 'backup', region: 'ae', backupHours: 3, solar: true, coverage: 0.4, psh: 5.5, loadW: 2000, motors: true };
  const res = engine.recommend({}, o, data, stock), s = res.best, b = s.battery;
  near(res.load.backupW, 2000, 0.01, 'short cut is sized on the full load');
  // 2000 W x 3 h = 6000 Wh at the socket, / 0.92 inverter = 6522 Wh from the battery, / 0.9 depth x 1.15 reserve = 8333 Wh
  near(b.needKWh, 2000 * 3 / 0.92 / b.model.dod * 1.15 / 1000, 1e-6, 'battery size asked for');
  if (b.model.chem === 'lfp') near(b.needKWh, 8.333, 0.001);
  assert.ok(b.totalKWh + 1e-9 >= b.needKWh, 'bank holds it');
  near(b.totalKWh, b.units * b.model.v * b.model.ah / 1000, 1e-6, 'bank energy is units x volts x amp-hours');
  near(b.usableKWh, b.totalKWh * b.model.dod, 1e-6, 'usable is the depth of discharge');
  near(b.runtimeH, b.usableKWh * 1000 * 0.92 / 2000, 1e-6, 'hours = usable x inverter efficiency / load');
  assert.ok(b.runtimeH >= 3 * 1.15 - 1e-6, 'the 15% reserve shows as extra time');
  const inv = s.inverter.item, u = s.inverter.units;
  assert.ok(2000 <= inv.ratedW * u * 0.95 && 5000 <= (inv.surgeW || inv.ratedW) * u, 'inverter carries the load and the 5 kW start');
  // solar: 40% of 14 kWh a day, / (5.5 sun hours x 0.75) = 1358 W of panels
  const needW = 0.4 * 14000 / (5.5 * 0.75);
  near(needW, 1357.6, 0.1);
  assert.ok(s.pv.kWp * 1000 >= needW - 1e-6 || s.pv.capped, 'array reaches the target');
  near(s.pv.yieldKWh, s.pv.kWp * 5.5 * 0.75, 1e-6, 'yield = kWp x sun hours x performance ratio');
});
test('a long cut is sized on the day of use, not on full load every hour', () => {
  const o = { goal: 'off', region: 'ae', backupHours: 14, solar: true, coverage: 1, psh: 5.5, loadW: 2000, dailyKWh: 12, motors: true };
  const res = engine.recommend({}, o, data, stock), b = res.best.battery;
  near(res.load.backupW, 12000 / 14, 0.01, '12 kWh over 14 hours');
  near(b.needKWh, 12 / 0.92 / b.model.dod * 1.15, 1e-6, 'the battery holds the day');
  assert.ok(b.runtimeH >= 14 - 1e-6);
  // no grid: the array aims 20% above the day
  const needW = 12000 / (5.5 * 0.75) * 1.2;
  assert.ok(res.best.pv.kWp * 1000 >= needW - 1e-6 || res.best.pv.capped, 'off-grid margin');
  assert.ok(res.best.pv.coverage >= 1 - 1e-9, 'with no grid the panels make the whole day');
  const home = engine.recommend(P.p2, { goal: 'backup', region: 'ae', backupHours: 14, solar: true, coverage: 1, psh: 5.5, simult: 0.8 }, data, stock);
  near(home.load.backupW, home.load.dailyWh / 14, 0.01, 'same rule for the home types');
});

// products EURONET wants shown first
test('preferred products come first when they do the job, and never break the sizing', () => {
  assert.deepEqual(Object.keys(data.PREFERRED).sort(), ['ae', 'batteries', 'inverters', 'ng', 'panels', 'sa', 'weight']);
  const ids = new Set([...data.INVERTERS, ...data.BATTERIES, ...data.PANELS].flatMap((i) => [i.id, i.series, i.chem]));
  for (const set of [data.PREFERRED, data.PREFERRED.ae, data.PREFERRED.sa, data.PREFERRED.ng]) for (const g of ['inverters', 'batteries', 'panels']) for (const e of set[g]) assert.ok(ids.has(e), 'unknown preferred entry ' + e);
  const o = { goal: 'backup', region: 'ae', backupHours: 8, solar: true, coverage: 0.7, psh: 5.5, loadW: 3000, motors: true };
  const base = engine.recommend({}, o, data, stock);
  const all = [base.best, ...base.alternatives].filter((s) => s.label !== 'first');
  const other = all.find((s) => s.inverter.item.id !== base.best.inverter.item.id);
  assert.ok(other, 'there is another inverter to prefer');
  const pref = Object.assign({}, data, { PREFERRED: { inverters: [other.inverter.item.id], batteries: [other.battery.model.id], panels: [], weight: { first: 25, step: 3, floor: 5 } } });
  const res = engine.recommend({}, o, pref, stock);
  assert.equal(res.best.inverter.item.id, other.inverter.item.id, 'preferred inverter is the best match');
  assert.ok(res.best.preferred);
  checkSystem(res.best, { r: 'ae', o }, res, res.fromStock);
  // a country's own list replaces the general one there, and only there
  const perCountry = Object.assign({}, data, { PREFERRED: { inverters: [], batteries: [], panels: [], ae: { inverters: [other.inverter.item.id], batteries: [other.battery.model.id] } } });
  assert.equal(engine.recommend({}, o, perCountry, stock).best.inverter.item.id, other.inverter.item.id, 'country list applies in that country');
  const saBase = engine.recommend({}, Object.assign({}, o, { region: 'sa' }), data, stock), saPref = engine.recommend({}, Object.assign({}, o, { region: 'sa' }), perCountry, stock);
  assert.equal(saPref.best.inverter.item.id, saBase.best.inverter.item.id, 'another country is untouched');
  // a series name and a battery type work as entries too
  const bySeries = Object.assign({}, data, { PREFERRED: { inverters: [other.inverter.item.series], batteries: ['gel'], panels: ['p450'] } });
  const res2 = engine.recommend({}, o, bySeries, stock);
  assert.ok(res2.best && Number.isFinite(res2.best.score));
  checkSystem(res2.best, { r: 'ae', o }, res2, res2.fromStock);
  // a preferred product that cannot carry the load is not forced in
  const tiny = Object.assign({}, data, { PREFERRED: { inverters: ['a10'], batteries: [], panels: [] } });
  assert.notEqual(engine.recommend({}, o, tiny, stock).best.inverter.item.id, 'a10');
});

console.log(passed + ' checks passed' + (process.exitCode ? ', with failures' : ''));
