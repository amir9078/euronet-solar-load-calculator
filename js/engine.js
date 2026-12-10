/*
 * Euronet Solar Load Calculator - sizing engine
 * Pure functions, no DOM. Runs in the browser and in Node (tests/engine.test.mjs).
 *
 * recommend() builds every system the stock in the chosen country allows, keeps the ones that
 * meet the need, scores them and returns the best one plus up to two clear alternatives.
 * If nothing fits from stock it repeats the search allowing items to be ordered.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.EuronetEngine = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  function byId(list, id) {
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return null;
  }

  /* ---------- preferred products ----------
   * data.PREFERRED lists what EURONET wants shown first, best first. An entry is a product id,
   * an inverter series or a battery chemistry. Among systems that do the job from stock, the
   * ones built on preferred products score higher. */
  function prefRank(data, group, item) {
    var list = (data.PREFERRED && data.PREFERRED[group]) || [];
    for (var i = 0; i < list.length; i++) if (list[i] === item.id || list[i] === item.series || list[i] === item.chem) return i;
    return -1;
  }
  function prefBonus(data, group, item) {
    var r = prefRank(data, group, item);
    if (r < 0) return 0;
    var w = (data.PREFERRED && data.PREFERRED.weight) || {};
    var first = w.first == null ? 25 : w.first, step = w.step == null ? 3 : w.step, floor = w.floor == null ? 5 : w.floor;
    return Math.max(floor, first - r * step);
  }

  /* ---------- load ---------- */
  // the customer typed the load and the consumption instead of picking appliances
  function directLoad(opts, A) {
    var runW = opts.loadW;
    var extra = opts.motors === false ? 0 : Math.min(runW * (A.directStartAllowance - 1), A.directStartMaxW);
    var known = opts.dailyKWh > 0;
    return {
      count: 1, items: [], simult: 1, direct: true, estimatedDaily: !known, motors: opts.motors !== false,
      connectedW: runW, runW: runW, avgW: runW, heavyW: 0, hasCompressor: opts.motors !== false,
      surgeExtraW: extra, surgeFrom: extra ? { id: 'motor', name: 'Motor start', surge: 3 } : null, peakW: runW + extra,
      dailyWh: known ? opts.dailyKWh * 1000 : runW * A.directDailyHours
    };
  }

  function computeLoad(qty, data, simult) {
    var s = simult > 0 ? simult : 1;
    var connectedW = 0, avgBase = 0, dailyWh = 0, surgeExtraW = 0, surgeFrom = null, count = 0, heavyW = 0, compressor = false;
    var items = [];
    data.APPLIANCES.forEach(function (a) {
      var q = Math.max(0, Math.floor(qty[a.id] || 0));
      if (!q) return;
      var wq = a.w * q;
      connectedW += wq;
      avgBase += wq * a.duty;
      dailyWh += wq * a.duty * a.hrs;
      count += q;
      if (a.heavy) heavyW += wq;
      if (a.surge >= 2.5) compressor = true;
      var extra = a.w * (a.surge - 1);
      if (extra > surgeExtraW) { surgeExtraW = extra; surgeFrom = a; }
      items.push({ id: a.id, name: a.name, qty: q, w: a.w, totalW: wq, dailyWh: wq * a.duty * a.hrs, heavy: !!a.heavy });
    });
    var runW = connectedW * s;
    return {
      count: count, items: items, simult: s, connectedW: connectedW, runW: runW, avgW: avgBase * s,
      heavyW: heavyW, hasCompressor: compressor, surgeExtraW: surgeExtraW, surgeFrom: surgeFrom, peakW: runW + surgeExtraW, dailyWh: dailyWh
    };
  }

  /* ---------- stock ---------- */
  function stockFn(stock, region) {
    return function (id) {
      var it = stock && stock.items && stock.items[id];
      return it ? (it[region] || 0) : 0;
    };
  }

  /* ---------- parts ---------- */
  var LFP_V = { 12: 12.8, 24: 25.6, 48: 51.2 };

  // smallest bank of one model that holds needWh (nominal) and can deliver runW
  function bankFor(model, busV, needWh, runW) {
    var series;
    if (model.chem === 'lfp') { if (Math.abs(model.v - LFP_V[busV]) > 0.01) return null; series = 1; }
    else { series = busV / model.v; if (series !== Math.floor(series)) return null; }
    for (var p = 1; p <= model.maxPar; p++) {
      var units = p * series;
      var totalWh = units * model.v * model.ah;
      if (totalWh >= needWh && units * model.maxW >= runW) {
        return { model: model, series: series, parallel: p, units: units, totalWh: totalWh };
      }
    }
    return null;
  }

  // panels for a target array size, capped by what the inverter takes
  function panelsFor(data, have, needW, maxW, strict) {
    var best = null;
    data.PANELS.forEach(function (p) {
      var avail = have(p.id);
      if (strict && avail <= 0) return;
      var want = Math.max(1, Math.ceil(needW / p.wp));
      var maxN = maxW ? Math.max(1, Math.floor(maxW / p.wp)) : Infinity;
      var n = Math.min(want, maxN);
      var short = Math.max(0, n - avail);
      var cand = { panel: p, count: n, capped: want > maxN, short: short, kWp: n * p.wp / 1000, over: n * p.wp - needW };
      if (!best) { best = cand; return; }
      var a = cand, b = best;
      var ra = prefRank(data, 'panels', a.panel), rb = prefRank(data, 'panels', b.panel);
      if (ra < 0) ra = 1e9;
      if (rb < 0) rb = 1e9;
      // fully stocked first, then fewer missing, then our preferred panel, then an array that reaches the target,
      // then the fewest panels (bigger panels, less roof and wiring), then closest to the target
      var better = (a.short === 0) !== (b.short === 0) ? a.short === 0
        : a.short !== b.short ? a.short < b.short
        : ra !== rb ? ra < rb
        : (a.over >= 0) !== (b.over >= 0) ? a.over >= 0
        : a.over >= 0 && a.count !== b.count ? a.count < b.count
        : Math.abs(a.over) !== Math.abs(b.over) ? Math.abs(a.over) < Math.abs(b.over)
        : a.panel.wp > b.panel.wp;
      if (better) best = cand;
    });
    if (!best) {
      // nothing in stock at all, so propose the standard panel to order
      var p = byId(data.PANELS, 'p540');
      var n = Math.max(1, Math.ceil(needW / p.wp));
      if (maxW) n = Math.min(n, Math.max(1, Math.floor(maxW / p.wp)));
      best = { panel: p, count: n, capped: false, short: n, kWp: n * p.wp / 1000, over: n * p.wp - needW };
    }
    return best;
  }

  /* When panels are short, list what stock can stand in for them. Each string stays one panel
   * model, so a second model may only go on a separate solar input. */
  function fillFor(pv, data, have, needW, maxW, inputs, dailyWh, psh, A) {
    if (!pv.short) return null;
    var main = pv.panel, inStock = pv.count - pv.short;
    var shortW = pv.short * main.wp;
    var room = maxW ? Math.max(0, maxW - inStock * main.wp) : Infinity;
    var options = [];
    data.PANELS.forEach(function (p) {
      if (p.id === main.id) return;
      var avail = have(p.id);
      if (avail <= 0) return;
      var n = Math.min(avail, Math.ceil(shortW / p.wp), Math.floor(room / p.wp));
      if (n < 1) return;
      options.push({ panel: p, count: n, avail: avail, kWp: n * p.wp / 1000, covers: n * p.wp >= shortW });
    });
    options.sort(function (a, b) { return (b.covers - a.covers) || (b.kWp - a.kWp); });
    var readyNow = null;
    if (inputs >= 2 && inStock > 0) {
      var second = options.filter(function (o) { return o.count >= 2; })[0];
      if (second) {
        var kWp = inStock * main.wp / 1000 + second.kWp;
        var y = kWp * psh * A.perfRatio;
        readyNow = { mix: [{ panel: main, count: inStock }, { panel: second.panel, count: second.count }], kWp: kWp, yieldKWh: y, coverage: dailyWh > 0 ? Math.min(1, y / (dailyWh / 1000)) : 0 };
      }
    }
    // a whole array of one in-stock model, for inverters with one solar input
    var swap = data.PANELS.filter(function (p) { return p.id !== main.id && have(p.id) >= Math.ceil(needW / p.wp) && (!maxW || Math.ceil(needW / p.wp) * p.wp <= maxW + p.wp); })
      .map(function (p) { var n = Math.ceil(needW / p.wp); return { panel: p, count: n, kWp: n * p.wp / 1000 }; })[0] || null;
    return { inStock: inStock, short: pv.short, inputs: inputs, options: options, readyNow: readyNow, swap: swap };
  }

  // MPPT controllers on the battery bus, the fewest units that carry the array current
  function pickControllers(data, have, needW, busV, strict) {
    var best = null;
    var needA = Math.max(1, needW / (busV * 1.2));
    (data.CONTROLLERS || []).forEach(function (c) {
      if (c.type !== 'MPPT' || c.volts.indexOf(busV) < 0) return;
      var n = Math.ceil(needA / c.amps);
      if (n > 4) return;
      var short = Math.max(0, n - have(c.id));
      if (strict && short) return;
      var cand = { item: c, units: n, short: short, capW: n * c.amps * busV * 1.2 };
      var better = !best ? true
        : (best.short === 0) !== (short === 0) ? short === 0
        : n !== best.units ? n < best.units
        : c.amps < best.item.amps;
      if (better) best = cand;
    });
    return best;
  }

  function pvSummary(pick, dailyWh, psh, A) {
    var yieldKWh = pick.kWp * psh * A.perfRatio;
    return {
      panel: pick.panel, count: pick.count, kWp: pick.kWp, capped: pick.capped, short: pick.short,
      yieldKWh: yieldKWh, monthlyKWh: yieldKWh * 30,
      coverage: dailyWh > 0 ? Math.min(1, yieldKWh / (dailyWh / 1000)) : 0,
      areaM2: pick.count * pick.panel.areaM2 * A.panelSpacing
    };
  }

  function pickAccessory(data, have, role, minAmps) {
    var list = data.ACCESSORIES.filter(function (a) { return a.role === role && (!minAmps || a.amps >= minAmps); });
    list.sort(function (a, b) { return (a.amps || 0) - (b.amps || 0); });
    for (var i = 0; i < list.length; i++) if (have(list[i].id) > 0) return list[i];
    return list[0] || null;
  }

  function kit(sys, data, have, A) {
    var out = [];
    function add(item, qty, why) { if (item && qty > 0) out.push({ item: item, qty: qty, why: why, short: Math.max(0, qty - have(item.id)) }); }
    var inv = sys.inverter.item, u = sys.inverter.units;
    if (sys.battery && inv.busV) {
      var iDc = 1.25 * inv.ratedW / (inv.busV * 0.9);
      add(pickAccessory(data, have, 'bat-breaker', iDc), u, 'Battery to inverter, sized for ' + Math.round(iDc) + ' A');
    }
    if (inv.phase !== 3) {
      var iAc = 1.25 * inv.ratedW / 230;
      if (iAc <= 60) add(pickAccessory(data, have, 'ac-breaker', iAc), u, 'Inverter output, sized for ' + Math.round(iAc) + ' A');
    }
    if (sys.pv) {
      var strings = Math.max(1, Math.ceil(sys.pv.count / A.panelsPerString));
      var inputs = Math.min(strings, sys.controllers ? sys.controllers.units : inv.trackers * u);
      add(byId(data.ACCESSORIES, 'dcb32'), inputs, 'Panel side isolation, one per solar input');
      add(byId(data.ACCESSORIES, 'spd2'), inputs, 'Lightning and surge protection, one per solar input');
      add(byId(data.ACCESSORIES, 'mc4'), strings * 2, 'Two per panel string');
      add(byId(data.ACCESSORIES, 'cable6'), Math.max(1, Math.ceil(sys.pv.count / 20)), 'Panel wiring');
      var per = Math.ceil(strings / inputs);
      var cb = data.ACCESSORIES.filter(function (a) { return a.role === 'combiner' && a.strings >= per; }).sort(function (a, b) { return a.strings - b.strings; })[0];
      add(cb, inputs, per > 1 ? 'Joins ' + per + ' strings into each solar input' : 'One safe connection point for the panel cables, one per solar input');
    }
    return out;
  }

  /* ---------- scoring ---------- */
  function depth(n) { return Math.min(4, Math.log10(n + 1) * 2); }

  function finish(sys, data, have, A, extra) {
    sys.kit = kit(sys, data, have, A);
    var shortMain = [];
    if (sys.inverter.short) shortMain.push(sys.inverter.item.name);
    (sys.extraInverters || []).forEach(function (x) { if (x.short) shortMain.push(x.item.name); });
    if (sys.battery && sys.battery.short) shortMain.push(sys.battery.model.name);
    if (sys.controllers && sys.controllers.short) shortMain.push(sys.controllers.item.name);
    if (sys.pv && sys.pv.short) shortMain.push(sys.pv.panel.name);
    sys.toOrder = shortMain;
    sys.kitShort = sys.kit.filter(function (k) { return k.short > 0; }).map(function (k) { return k.item.name; });
    sys.ready = !shortMain.length;
    var s = 100 + (extra || 0);
    if (sys.inverter.short) s -= 30;
    (sys.extraInverters || []).forEach(function (x) { if (x.short) s -= 20; });
    if (sys.battery && sys.battery.short) s -= 30;
    if (sys.controllers && sys.controllers.short) s -= 15;
    if (sys.pv && sys.pv.short) s -= 8 + 15 * sys.pv.short / sys.pv.count;
    s -= sys.kitShort.length;
    s += depth(have(sys.inverter.item.id));
    if (sys.battery && !sys.battery.builtIn) s += depth(have(sys.battery.model.id) / sys.battery.units);
    var pref = prefBonus(data, 'inverters', sys.inverter.item);
    if (sys.battery && !sys.battery.builtIn) pref += prefBonus(data, 'batteries', sys.battery.model);
    sys.preferred = pref > 0;
    s += pref;
    sys.score = s;
    return sys;
  }

  /* ---------- goals ---------- */
  function batterySystems(load, o, data, have, A, strict, biz) {
    var solar = o.goal === 'off' ? true : !!o.solar;
    var out = [];
    var needUse = load.backupW * o.backupHours / A.invEff;
    data.INVERTERS.forEach(function (inv) {
      if (!(inv.kind === 'hybrid' || inv.kind === 'offgrid' || ((inv.kind === 'lf' || inv.kind === 'mf') && !biz))) return;
      if (inv.business && !biz) return;
      // modified sine is not for compressors and pumps
      if (inv.kind === 'mf' && load.hasCompressor) return;
      var units = 0, tight = false;
      for (var u = 1; u <= inv.parallelMax && !units; u++) {
        var rated = inv.ratedW * u, surge = (inv.surgeW || inv.ratedW) * u;
        if (load.peakW > surge) continue;
        if (load.runW <= rated * 0.8) units = u;
      }
      if (!units) {
        for (u = 1; u <= inv.parallelMax && !units; u++) {
          if (load.peakW <= (inv.surgeW || inv.ratedW) * u && load.runW <= inv.ratedW * u * 0.95) { units = u; tight = true; }
        }
      }
      if (!units) return;
      var invShort = Math.max(0, units - have(inv.id));
      if (strict && invShort) return;

      // inverters without a solar charger get panels through MPPT charge controllers (DC-coupled)
      var needPvW = o.coverage * load.dailyWh / (o.psh * A.perfRatio) * (o.goal === 'off' ? A.offGridPvMargin : 1);
      var ctrl = null;
      if (solar && !inv.solar) {
        ctrl = pickControllers(data, have, needPvW, inv.busV, strict);
        if (!ctrl) return;
      }

      data.BATTERIES.forEach(function (m) {
        var nominal = needUse / m.dod * 1.15;
        var bank = bankFor(m, inv.busV, nominal, load.runW);
        if (!bank) return;
        var batShort = Math.max(0, bank.units - have(m.id));
        if (strict && batShort) return;
        var usableWh = bank.totalWh * m.dod;
        var runtimeH = load.backupW > 0 ? usableWh * A.invEff / load.backupW : 0;
        var pv = null;
        if (solar) {
          var capW = ctrl ? ctrl.capW : inv.pvMaxW * units;
          var inputs = ctrl ? ctrl.units : inv.trackers * units;
          pv = pvSummary(panelsFor(data, have, needPvW, capW, strict), load.dailyWh, o.psh, A);
          pv.target = o.coverage;
          pv.fill = fillFor(pv, data, have, needPvW, capW, inputs, load.dailyWh, o.psh, A);
        }
        var L = load.runW / (inv.ratedW * units);
        var r = runtimeH / o.backupHours;
        var x = 0;
        if (L > 0.75) x -= (L - 0.75) * 80;
        if (L < 0.3) x -= (0.3 - L) * 40;
        if (r > 1.5) x -= Math.min(15, (r - 1.5) * 8);
        if (m.chem === 'lfp') x += 8;
        if (m.chem === 'tubular') x -= 2;
        if (inv.kind === 'lf') x -= 2;
        if (inv.kind === 'mf') x -= 4;
        if (ctrl) x -= 3 + ctrl.units;
        x -= 6 * (units - 1);
        if (bank.units > 4) x -= 1.5 * (bank.units - 4);
        if (pv) x -= Math.max(0, pv.target - pv.coverage) * (o.goal === 'off' ? 200 : 40);
        if (tight) x -= 5;
        out.push(finish({
          goal: o.goal,
          inverter: { item: inv, units: units, short: invShort },
          controllers: ctrl,
          battery: {
            model: m, units: bank.units, series: bank.series, parallel: bank.parallel, busV: inv.busV,
            totalKWh: bank.totalWh / 1000, usableKWh: usableWh / 1000, needKWh: nominal / 1000, runtimeH: runtimeH, short: batShort
          },
          pv: pv,
          loadPct: L,
          peakPct: load.peakW / ((inv.surgeW || inv.ratedW) * units),
          tight: tight
        }, data, have, A, x));
      });
    });
    return out;
  }

  function gridSystems(load, o, data, have, A, strict) {
    var out = [];
    var needW = Math.max(1000, o.coverage * load.dailyWh / (o.psh * A.perfRatio));
    data.INVERTERS.forEach(function (inv) {
      if (inv.kind !== 'ongrid') return;
      var ratio = needW / inv.ratedW;
      if (ratio > 1.3) return;
      // a much bigger inverter than the array is allowed only when it is the smallest one we have
      if (ratio < 0.5 && inv.ratedW > 5000) return;
      var invShort = Math.max(0, 1 - have(inv.id));
      if (strict && invShort) return;
      var pick = panelsFor(data, have, needW, inv.ratedW * 1.3, strict);
      var pv = pvSummary(pick, load.dailyWh, o.psh, A);
      pv.target = o.coverage;
      pv.fill = fillFor(pv, data, have, needW, inv.ratedW * 1.3, inv.trackers, load.dailyWh, o.psh, A);
      var x = -Math.abs(pick.kWp * 1000 / inv.ratedW - A.gridDcAc) * 20;
      out.push(finish({ goal: 'grid', inverter: { item: inv, units: 1, short: invShort }, battery: null, pv: pv, dcAc: pick.kWp * 1000 / inv.ratedW }, data, have, A, x));
    });
    return out;
  }

  function pumpSystems(o, data, have, A, strict) {
    var out = [];
    if (o.pumpType === 'sub' || o.pumpType === 'surf') {
      (data.DC_PUMPS || []).forEach(function (p) {
        if (p.type !== o.pumpType) return;
        if (p.type === 'sub' && p.head < (o.depthM || 0) * 1.1) return;
        if (p.type === 'surf' && p.outlet !== o.outletIn) return;
        var short = Math.max(0, 1 - have(p.id));
        if (strict && short) return;
        var x = p.type === 'sub' ? -(p.head - (o.depthM || 0)) / 10 : (p.controller ? 5 : 0);
        out.push(finish({ goal: 'pump', dcPump: true, inverter: { item: p, units: 1, short: short }, battery: null, pv: null }, data, have, A, x));
      });
      return out;
    }
    var motorW = o.pumpKw * 1000;
    data.INVERTERS.forEach(function (inv) {
      if (inv.kind !== 'pump' || inv.ratedW < motorW) return;
      var invShort = Math.max(0, 1 - have(inv.id));
      if (strict && invShort) return;
      var pick = panelsFor(data, have, motorW * A.pumpArrayRatio, null, strict);
      var pv = pvSummary(pick, 0, o.psh, A);
      pv.fill = fillFor(pv, data, have, motorW * A.pumpArrayRatio, null, 1, 0, o.psh, A);
      var x = -(inv.ratedW / motorW - 1) * 30;
      out.push(finish({ goal: 'pump', inverter: { item: inv, units: 1, short: invShort }, battery: null, pv: pv, motorW: motorW }, data, have, A, x));
    });
    return out;
  }

  /* ---------- business, factory and project systems ---------- */

  // grid-tied inverter mixes for an array of needW, one or two models
  function gridPlants(needW, data, have, strict, allowSingle) {
    var models = data.INVERTERS.filter(function (i) { return i.kind === 'ongrid' && (allowSingle || i.phase === 3); })
      .sort(function (a, b) { return b.ratedW - a.ratedW; });
    var plans = [];
    function tryPlan(parts) {
      var rated = parts.reduce(function (t, p) { return t + p.item.ratedW * p.units; }, 0);
      var ratio = needW / rated;
      if (ratio < 0.8 || ratio > 1.3) return;
      var short = 0;
      parts.forEach(function (p) { p.short = Math.max(0, p.units - have(p.item.id)); short += p.short; });
      if (strict && short) return;
      var units = parts.reduce(function (t, p) { return t + p.units; }, 0);
      plans.push({ parts: parts, ratedW: rated, ratio: ratio, score: -Math.abs(ratio - 1.2) * 20 - short * 25 - (units - 1) * 1.5 });
    }
    models.forEach(function (m, i) {
      var n0 = Math.max(1, Math.round(needW / (1.2 * m.ratedW)));
      [n0 - 1, n0, n0 + 1].forEach(function (n) { if (n >= 1 && n <= 40) tryPlan([{ item: m, units: n }]); });
      models.slice(i + 1).forEach(function (m2) {
        var a = Math.floor(needW / (1.2 * m.ratedW));
        if (a < 1 || a > 40) return;
        var rem = needW / 1.2 - a * m.ratedW;
        var b = Math.max(1, Math.ceil(rem / m2.ratedW));
        if (b <= 6) tryPlan([{ item: m, units: a }, { item: m2, units: b }]);
      });
    });
    plans.sort(function (x, y) { return y.score - x.score; });
    return plans;
  }

  function plantSystem(plan, needW, load, o, data, have, A, strict, extra) {
    var pick = panelsFor(data, have, needW, plan.ratedW * 1.3, strict);
    var pv = pvSummary(pick, load.dailyWh, o.psh, A);
    pv.target = o.coverage;
    var trackers = plan.parts.reduce(function (t, p) { return t + p.item.trackers * p.units; }, 0);
    pv.fill = fillFor(pv, data, have, needW, plan.ratedW * 1.3, trackers, load.dailyWh, o.psh, A);
    var head = plan.parts[0];
    return {
      inverter: { item: head.item, units: head.units, short: head.short },
      extraInverters: plan.parts.slice(1).map(function (p) { return { item: p.item, units: p.units, short: p.short }; }),
      plantW: plan.ratedW, pv: pv, dcAc: pv.kWp * 1000 / plan.ratedW, score0: plan.score + (extra || 0)
    };
  }

  function businessSystems(load, o, data, have, A, strict) {
    var out = [];
    var needPvW = o.coverage * load.dailyWh / (o.psh * A.perfRatio) * (o.bizMode === 'off' ? A.offGridPvMargin : 1);
    if (o.bizMode === 'grid') {
      gridPlants(needPvW, data, have, strict, needPvW < 6500).slice(0, 6).forEach(function (plan) {
        var sys = plantSystem(plan, needPvW, load, o, data, have, A, strict);
        sys.goal = 'biz'; sys.bizMode = 'grid';
        out.push(finish(sys, data, have, A, sys.score0));
      });
      return out;
    }
    var off = o.bizMode === 'off';
    var nominal = load.backupW * o.backupHours / A.invEff / 0.9 * 1.15;

    // 1. low-voltage hybrids, paralleled where the datasheet allows
    batterySystems(load, { goal: off ? 'off' : 'backup', backupHours: o.backupHours, solar: true, coverage: o.coverage, psh: o.psh }, data, have, A, strict, true)
      .forEach(function (s) { s.goal = 'biz'; s.bizMode = o.bizMode; out.push(s); });

    // 2. Ultra Series with high-voltage packs
    data.INVERTERS.filter(function (i) { return i.kind === 'hv'; }).forEach(function (inv) {
      var units = 0, tight = false;
      for (var u = 1; u <= inv.parallelMax && !units; u++) if (load.runW <= inv.ratedW * u * 0.8 && load.peakW <= inv.ratedW * u) units = u;
      for (u = 1; u <= inv.parallelMax && !units; u++) if (load.runW <= inv.ratedW * u * 0.95 && load.peakW <= inv.ratedW * u) { units = u; tight = true; }
      if (!units) return;
      var invShort = Math.max(0, units - have(inv.id));
      if (strict && invShort) return;
      data.BATTERIES.filter(function (b) { return b.chem === 'hv'; }).forEach(function (m) {
        var n = Math.max(1, Math.ceil(nominal / (m.kWh * 1000)));
        if (n > m.maxPar) return;
        var bShort = Math.max(0, n - have(m.id));
        if (strict && bShort) return;
        var usable = n * m.kWh * m.dod * 1000;
        var pick = panelsFor(data, have, needPvW, inv.pvMaxW * units, strict);
        var pv = pvSummary(pick, load.dailyWh, o.psh, A); pv.target = o.coverage;
        pv.fill = fillFor(pv, data, have, needPvW, inv.pvMaxW * units, inv.trackers * units, load.dailyWh, o.psh, A);
        var L = load.runW / (inv.ratedW * units);
        var x = 4 - Math.max(0, L - 0.75) * 80 - Math.max(0, pv.target - pv.coverage) * (off ? 200 : 40) - (units - 1) * 1.5 - (tight ? 5 : 0) - Math.max(0, usable / nominal / 0.9 - 1.5) * 6;
        out.push(finish({
          goal: 'biz', bizMode: o.bizMode, inverter: { item: inv, units: units, short: invShort },
          battery: { model: m, units: n, series: 1, parallel: n, busV: m.v, hv: true, totalKWh: n * m.kWh, usableKWh: usable / 1000, needKWh: nominal / 1000, runtimeH: usable * A.invEff / load.backupW, short: bShort },
          pv: pv, loadPct: L, peakPct: load.peakW / (inv.ratedW * units), tight: tight
        }, data, have, A, x));
      });
    });

    // 3. all-in-one storage cabinets, with built-in or AC-coupled solar
    data.INVERTERS.filter(function (i) { return i.kind === 'ess' && (!off || i.offgrid); }).forEach(function (m) {
      var units = Math.max(Math.ceil(load.runW / (m.ratedW * 0.8)), Math.ceil(load.peakW / m.ratedW), Math.ceil(nominal / (m.kWh * 1000)));
      if (units > m.parallelMax) return;
      var invShort = Math.max(0, units - have(m.id));
      if (strict && invShort) return;
      var usable = units * m.kWh * 0.9 * 1000;
      var sys = { goal: 'biz', bizMode: o.bizMode, inverter: { item: m, units: units, short: invShort },
        battery: { model: m, builtIn: true, units: units, totalKWh: units * m.kWh, usableKWh: usable / 1000, needKWh: nominal / 1000, runtimeH: usable * A.invEff / load.backupW, short: 0 },
        loadPct: load.runW / (m.ratedW * units), peakPct: load.peakW / (m.ratedW * units), tight: false };
      var x = 2 - Math.max(0, usable / nominal / 0.9 - 1.5) * 6;
      if (m.pvMaxW) {
        var pick = panelsFor(data, have, needPvW, m.pvMaxW * units, strict);
        sys.pv = pvSummary(pick, load.dailyWh, o.psh, A); sys.pv.target = o.coverage;
        sys.pv.fill = fillFor(sys.pv, data, have, needPvW, m.pvMaxW * units, m.trackers * units, load.dailyWh, o.psh, A);
      } else {
        var plan = gridPlants(needPvW, data, have, strict, needPvW < 6500)[0];
        if (!plan) return;
        var plant = plantSystem(plan, needPvW, load, o, data, have, A, strict);
        sys.pv = plant.pv;
        sys.extraInverters = [{ item: plant.inverter.item, units: plant.inverter.units, short: plant.inverter.short }].concat(plant.extraInverters);
        sys.acCoupled = true;
      }
      x -= Math.max(0, sys.pv.target - sys.pv.coverage) * (off ? 200 : 40);
      out.push(finish(sys, data, have, A, x));
    });
    return out;
  }

  function search(load, o, data, have, A, strict) {
    if (o.goal === 'pump') return pumpSystems(o, data, have, A, strict);
    if (o.goal === 'grid') return gridSystems(load, o, data, have, A, strict);
    if (o.goal === 'biz') return businessSystems(load, o, data, have, A, strict);
    return batterySystems(load, o, data, have, A, strict);
  }

  function sameSystem(a, b) {
    return a && b && a.inverter.item.id === b.inverter.item.id && a.inverter.units === b.inverter.units && (a.battery ? a.battery.model.id : '') === (b.battery ? b.battery.model.id : '');
  }

  // the preferred lists for one country: its own list where it has one, else the general list
  function preferredFor(P, region) {
    if (!P) return null;
    var own = P[region] || {}, out = { weight: P.weight };
    ['inverters', 'batteries', 'panels'].forEach(function (g) { out[g] = own[g] && own[g].length ? own[g] : P[g] || []; });
    return out;
  }

  function recommend(qty, opts, data, stock) {
    var A = data.ASSUMPTIONS;
    data = Object.assign({}, data, { PREFERRED: preferredFor(data.PREFERRED, opts.region || 'ae') });
    var have = stockFn(stock, opts.region || 'ae');
    var o = {
      goal: opts.goal || 'backup', backupHours: opts.backupHours, solar: opts.solar, coverage: opts.coverage,
      psh: opts.psh, pumpKw: opts.pumpKw, bizMode: opts.bizMode || 'hybrid', pumpType: opts.pumpType || 'ac', depthM: opts.depthM, outletIn: opts.outletIn
    };
    var load;
    if (o.goal === 'biz') {
      // business: highest load and monthly use instead of an appliance list
      var runW = Math.max(1, (opts.peakKW || 0) * 1000);
      load = { count: 1, items: [], simult: 1, connectedW: runW, runW: runW, avgW: runW * A.bizAvgShare, heavyW: 0,
        surgeExtraW: runW * (A.bizStartAllowance - 1), surgeFrom: null, peakW: runW * A.bizStartAllowance, dailyWh: (opts.monthlyKWh || 0) * 1000 / 30 };
    } else if (o.goal !== 'pump' && opts.loadW > 0) load = directLoad(opts, A);
    else load = computeLoad(qty, data, opts.simult);
    // What the battery has to carry through a cut. It is the average draw, but a cut cannot use more
    // electricity than the whole day does, so a long cut is sized on the day's use spread over it.
    load.backupW = o.backupHours > 0 && load.dailyWh > 0 ? Math.min(load.avgW, load.dailyWh / o.backupHours) : load.avgW;
    var res = { load: load, goal: o.goal, opts: o, best: null, alternatives: [], expert: false, fromStock: true, firstChoice: null };
    if (o.goal === 'biz') {
      if (!(opts.peakKW > 0) || !(opts.monthlyKWh > 0)) return res;
    } else if (o.goal !== 'pump') {
      if (!load.count) return res;
      if (load.connectedW > A.maxConnectedW) { res.expert = true; return res; }
    }
    var all = search(load, o, data, have, A, true);
    if (!all.length) { all = search(load, o, data, have, A, false); res.fromStock = false; }
    if (!all.length) { res.expert = true; return res; }
    all.sort(function (a, b) { return b.score - a.score; });
    res.best = all[0];
    res.best.label = 'best';

    // what we would pick with every product on the shelf, shown when stock forced a different answer
    var ideal = search(load, o, data, function () { return 1e9; }, A, false).sort(function (a, b) { return b.score - a.score; })[0];
    if (ideal && !sameSystem(ideal, res.best)) {
      var again = search(load, o, data, have, A, false).filter(function (s) { return sameSystem(s, ideal) && (!s.pv || !ideal.pv || s.pv.panel.id === ideal.pv.panel.id); })[0]
        || search(load, o, data, have, A, false).filter(function (s) { return sameSystem(s, ideal); })[0];
      if (again && !again.ready) { again.label = 'first'; res.firstChoice = again; }
    }

    var fam = function (s) { return s.inverter.item.kind === 'ess' ? 'ess' : s.inverter.item.kind === 'hv' ? 'hv' : 'lv'; };
    function push(c, label) {
      if (c && !sameSystem(c, res.best) && !res.alternatives.some(function (x) { return sameSystem(x, c); })) { c.label = label; res.alternatives.push(c); }
    }
    if (o.goal === 'backup' || o.goal === 'off') {
      var lead = all.filter(function (s) { return s.battery.model.chem !== 'lfp'; })[0];
      var outdoor = all.filter(function (s) { return s.inverter.item.ip === 'IP65' && s.battery.model.chem === 'lfp'; })[0];
      var lfpAlt = all.filter(function (s) { return s.battery.model.chem === 'lfp'; })[0];
      if (res.best.battery.model.chem === 'lfp') { push(lead, 'lead'); push(outdoor, 'outdoor'); }
      else { push(lfpAlt, 'lithium'); push(outdoor, 'outdoor'); }
      // transformer (LF) or modified sine (MF) inverter, with charge controllers when there are panels
      push(all.filter(function (s) { return s.inverter.item.kind === 'lf' || s.inverter.item.kind === 'mf'; })[0], 'budget');
    } else if (o.goal === 'biz' && o.bizMode !== 'grid') {
      ['lv', 'hv', 'ess'].forEach(function (f) { if (f !== fam(res.best)) push(all.filter(function (s) { return fam(s) === f; })[0], 'fam-' + f); });
    } else {
      push(all.filter(function (s) { return s.inverter.item.id !== res.best.inverter.item.id; })[0], 'other');
    }
    if (res.firstChoice) res.alternatives.unshift(res.firstChoice);
    return res;
  }

  return { computeLoad: computeLoad, directLoad: directLoad, recommend: recommend, byId: byId, bankFor: bankFor };
});
