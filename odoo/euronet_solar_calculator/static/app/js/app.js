/* Euronet Solar System Finder - interface */
(function () {
  'use strict';

  var D = Object.assign({}, window.EURONET_DATA, window.EURONET_CATALOG);
  var E = window.EuronetEngine;
  var A = D.ASSUMPTIONS;
  var STORE = 'euronet-finder-v3';
  var MAXQ = 30;
  var MAXOWN = 10;
  // every product counts as available, so the best system is picked from the whole range
  var STOCK = (function () {
    var all = {}, items = {};
    D.REGIONS.forEach(function (r) { all[r.id] = 1e6; });
    ['INVERTERS', 'BATTERIES', 'PANELS', 'CONTROLLERS', 'ACCESSORIES', 'DC_PUMPS'].forEach(function (g) { (D[g] || []).forEach(function (x) { items[x.id] = all; }); });
    return { items: items };
  })();

  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function byId(list, id) { return E.byId(list, id); }
  function clamp(n, a, b) { return Math.min(b, Math.max(a, n)); }
  function nd(x, d) { return Number(x).toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: d }); }
  function n0(x) { return nd(Math.round(x), 0); }
  function pw(w) { return w >= 1000 ? nd(w / 1000, 1) + ' kW' : n0(w) + ' W'; }
  function kwh(x) { return nd(x, x < 10 ? 1 : 0) + ' kWh'; }
  function hrs(h) { var t = h < 10 ? nd(h, 1) : n0(h); return t + (t === '1' ? ' hour' : ' hours'); }
  function pct(x) { return Math.round(x * 100) + '%'; }

  /* ---------- state ---------- */
  function defaults() {
    return { goal: 'backup', loadMode: 'appliances', loadW: 2000, homeKWh: 0, motors: true, preset: 'custom', qty: {}, region: 'ae', duration: 'custom', hours: 4,
      solar: true, coverage: 0.7, psh: 5.5, simult: 1, pumpHp: 3, pumpType: 'ac', depthM: 40, outletIn: 3, monthlyKWh: 25000, peakKW: 80, bizMode: 'hybrid', custom: {}, own: [], view: 0, all: false, search: '' };
  }
  var state = defaults();
  var KEEP = ['goal', 'loadMode', 'loadW', 'homeKWh', 'motors', 'preset', 'qty', 'region', 'duration', 'hours', 'solar', 'coverage', 'psh', 'simult', 'pumpHp', 'pumpType', 'depthM', 'outletIn', 'monthlyKWh', 'peakKW', 'bizMode', 'custom', 'own'];

  function sanitize(src) {
    var s = defaults();
    if (!src || typeof src !== 'object') return s;
    // the page asks for appliances only, so the goal and the load mode stay at their defaults
    if (+src.loadW > 0) s.loadW = clamp(Math.round(+src.loadW), 50, 200000);
    if (+src.homeKWh > 0) s.homeKWh = clamp(Math.round(+src.homeKWh), 1, 100000);
    if (typeof src.motors === 'boolean') s.motors = src.motors;
    if (Array.isArray(src.own)) src.own.slice(0, MAXOWN).forEach(function (o, i) {
      if (o && +o.w > 0) s.own.push({ id: 'own' + (i + 1), name: String(o.name || 'My device').slice(0, 30), w: clamp(Math.round(+o.w), 1, 20000), hrs: clamp(Math.round((+o.hrs || 1) * 10) / 10, 0.1, 24) });
    });
    if (src.qty && typeof src.qty === 'object') {
      s.qty = {};
      D.APPLIANCES.concat(s.own).forEach(function (a) { var n = Math.floor(Number(src.qty[a.id])); if (n > 0) s.qty[a.id] = Math.min(n, MAXQ); });
    }
    if (src.custom && typeof src.custom === 'object') {
      D.APPLIANCES.forEach(function (a) {
        var c = src.custom[a.id]; if (!c || typeof c !== 'object') return;
        var o = {};
        if (+c.w > 0) o.w = clamp(Math.round(+c.w), 1, 20000);
        if (+c.hrs > 0) o.hrs = clamp(Math.round(+c.hrs * 10) / 10, 0.1, 24);
        if (o.w || o.hrs) s.custom[a.id] = o;
      });
    }
    s.preset = src.preset === 'custom' || byId(D.PRESETS, src.preset) ? src.preset : 'custom';
    if (byId(D.REGIONS, src.region)) s.region = src.region;
    if (byId(D.DURATIONS, src.duration) || src.duration === 'custom') s.duration = src.duration;
    if (isFinite(+src.hours)) s.hours = clamp(Math.round(+src.hours), 1, 24);
    if (typeof src.solar === 'boolean') s.solar = src.solar;
    if (isFinite(+src.coverage)) s.coverage = clamp(+src.coverage, 0.1, 1);
    if (isFinite(+src.psh)) s.psh = clamp(+src.psh, 3, 7.5);
    if (D.PUMPS.some(function (p) { return p.hp === +src.pumpHp; })) s.pumpHp = +src.pumpHp;
    if (['ac', 'sub', 'surf'].indexOf(src.pumpType) > -1) s.pumpType = src.pumpType;
    if (+src.depthM > 0) s.depthM = clamp(Math.round(+src.depthM), 1, 300);
    if ([2, 3, 4].indexOf(+src.outletIn) > -1) s.outletIn = +src.outletIn;
    if (+src.monthlyKWh > 0) s.monthlyKWh = clamp(Math.round(+src.monthlyKWh), 100, 5000000);
    if (+src.peakKW > 0) s.peakKW = clamp(+src.peakKW, 1, 5000);
    if (['grid', 'hybrid', 'off'].indexOf(src.bizMode) > -1) s.bizMode = src.bizMode;
    return s;
  }
  function keep() { var o = {}; KEEP.forEach(function (k) { o[k] = state[k]; }); return o; }
  function save() { try { localStorage.setItem(STORE, JSON.stringify(keep())); } catch (e) { /* blocked storage */ } }
  function restore() { try { var r = localStorage.getItem(STORE); if (r) return sanitize(JSON.parse(r)); } catch (e) { /* ignore */ } return null; }
  function shareUrl() {
    var code = '';
    try { code = btoa(JSON.stringify(keep())).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); } catch (e) { /* ignore */ }
    return location.origin + location.pathname + '#s=' + code;
  }
  function decodeShare(str) {
    try { var b = str.replace(/-/g, '+').replace(/_/g, '/'); while (b.length % 4) b += '='; return sanitize(JSON.parse(atob(b))); } catch (e) { return null; }
  }

  // the appliance list with the watts and hours the customer changed
  function AD() {
    if (!Object.keys(state.custom).length && !state.own.length) return D;
    return Object.assign({}, D, { APPLIANCES: D.APPLIANCES.map(function (a) { return state.custom[a.id] ? Object.assign({}, a, state.custom[a.id]) : a; })
      // a device the customer typed in: taken as a plain load with no motor start
      .concat(state.own.map(function (o) { return { id: o.id, own: true, cat: 'home', name: o.name, note: '', w: o.w, surge: 1, duty: 1, hrs: o.hrs, kw: '' }; })) });
  }
  function region() { return byId(D.REGIONS, state.region); }
  function pump() { return D.PUMPS.filter(function (p) { return p.hp === state.pumpHp; })[0]; }
  function goal() { return byId(D.GOALS, state.goal); }
  function direct() { return state.loadMode === 'direct' && state.goal !== 'pump' && state.goal !== 'biz'; }
  function result() {
    return E.recommend(state.qty, {
      loadW: direct() ? state.loadW : 0, dailyKWh: state.homeKWh / 30, motors: state.motors,
      goal: state.goal, region: state.region, backupHours: state.hours, solar: state.goal === 'off' ? true : state.solar,
      coverage: state.coverage, psh: state.psh, simult: state.simult, pumpKw: pump().kw, pumpType: state.pumpType, depthM: state.depthM, outletIn: state.outletIn,
      monthlyKWh: state.monthlyKWh, peakKW: state.peakKW, bizMode: state.bizMode
    }, AD(), STOCK);
  }

  /* ---------- questions ---------- */
  function renderQuestions() {
    $('#region').innerHTML = D.REGIONS.map(function (r) { return '<option value="' + r.id + '"' + (r.id === state.region ? ' selected' : '') + '>' + esc(r.label) + '</option>'; }).join('');
    renderAppliances();
    syncControls();
  }

  function meter(L, note) {
    return '<div class="lm-figs"><div><span>Total load</span><b>' + pw(L.runW) + '</b></div><div><span>Used in a day</span><b>' + kwh(L.dailyWh / 1000) + '</b></div></div>' +
      '<p class="hint">' + esc(note) + '</p>';
  }

  function syncControls() {
    $('#solar').checked = state.solar;
    $('#sun-note').textContent = region().label === 'Another country' ? 'We use 5 hours of full sun a day to size your panels.' : region().label + ' gets about ' + nd(region().psh, 1) + ' hours of full sun a day. We use this to size your panels.';
    var L = E.computeLoad(state.qty, AD(), state.simult);
    $('#appl-meter').innerHTML = meter(L, !L.count ? 'Nothing picked yet. Tap your appliances above.' : L.connectedW > A.maxConnectedW ? 'This is a big load. Our engineers will size it with you.'
      : 'Everything on your list, switched on together.');
  }

  /* ---------- appliance list (fine-tune) ---------- */
  var POPULAR = ['led9', 'fan', 'ac1', 'ac15', 'fridge', 'freezer', 'tv', 'router', 'laptop', 'wm', 'micro', 'pump05'];
  var CAT_ICONS = {
    lights: '<path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-4 10.5c.7.7 1 1.5 1 2.5h6c0-1 .3-1.8 1-2.5A6 6 0 0 0 12 3z"/>',
    cooling: '<path d="M12 3v18M4.2 7.5l15.6 9M19.8 7.5l-15.6 9"/><path d="M9.5 4.5L12 7l2.5-2.5M9.5 19.5L12 17l2.5 2.5"/>',
    kitchen: '<rect x="6" y="3" width="12" height="18" rx="2"/><path d="M6 10h12M9 6.5v1.5M9 13v3"/>',
    home: '<rect x="5" y="3" width="14" height="18" rx="2"/><circle cx="12" cy="13.5" r="4"/><path d="M8 6.5h2"/>',
    it: '<rect x="3" y="4.5" width="18" height="12" rx="2"/><path d="M8.5 20h7M12 16.5V20"/>',
    motors: '<path d="M12 3s5.5 6.2 5.5 10.5a5.5 5.5 0 0 1-11 0C6.5 9.2 12 3 12 3z"/>',
    shop: '<path d="M4 9.5l1.5-5h13l1.5 5"/><path d="M5 9.5V20h14V9.5"/><path d="M4 9.5h16M10 20v-5.5h4V20"/>'
  };
  function matches(a) {
    if (a.own) return false;
    var q = state.search.trim().toLowerCase();
    if (q) return (a.name + ' ' + a.note + ' ' + a.kw).toLowerCase().indexOf(q) > -1;
    return state.all || state.qty[a.id] > 0 || POPULAR.indexOf(a.id) > -1;
  }
  function renderAppliances() {
    var focus = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset : {};
    var list = AD().APPLIANCES, items = list.filter(matches);
    $('#appliances').innerHTML = items.map(function (a) {
      var n = state.qty[a.id] || 0;
      return '<div class="tile' + (n ? ' on' : '') + '"><button type="button" class="tile-add" data-add="' + a.id + '" aria-label="Add ' + esc(a.name) + (n ? ', ' + n + ' added' : '') + '"' + (n >= MAXQ ? ' disabled' : '') + '>' +
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + CAT_ICONS[a.cat] + '</svg>' +
        '<span class="tile-name">' + esc(a.name) + '</span><span class="tile-w">' + n0(a.w) + ' W</span></button>' +
        (n ? '<span class="tile-n" aria-hidden="true">' + n + '</span><button type="button" class="tile-less" data-less="' + a.id + '" aria-label="One fewer ' + esc(a.name) + '">&minus;</button>' : '') + '</div>';
    }).join('');
    $('#no-match').hidden = items.length > 0;
    var more = $('#show-all');
    more.hidden = !!state.search.trim();
    more.textContent = state.all ? 'Show the common ones only' : 'Show all ' + D.APPLIANCES.length + ' appliances';
    $('#add-own').disabled = state.own.length >= MAXOWN;
    $('#clear-all').hidden = !Object.keys(state.qty).length;
    var mine = list.filter(function (a) { return state.qty[a.id] > 0; });
    $('#mylist').innerHTML = !mine.length ? '' : '<div class="mylist"><div class="ml-head"><span>Your appliances</span><span>How many</span><span>Watts each</span><span>Hours a day</span><span></span></div>' + mine.map(function (a) {
      var n = state.qty[a.id];
      return '<div class="ml-row">' + (a.own ? '<label class="ml-name"><span class="sr">Device name</span><input type="text" maxlength="30" data-cn="' + a.id + '" value="' + esc(a.name) + '"></label>' : '<span class="ml-name">' + esc(a.name) + '</span>') +
        '<div class="qty"><button type="button" data-act="dec" data-id="' + a.id + '" aria-label="Fewer ' + esc(a.name) + '">&minus;</button><span class="n">' + n + '</span><button type="button" data-act="inc" data-id="' + a.id + '" aria-label="More ' + esc(a.name) + '"' + (n >= MAXQ ? ' disabled' : '') + '>+</button></div>' +
        '<label class="ml-f"><span>Watts each</span><input type="number" min="1" max="20000" step="1" inputmode="numeric" data-cw="' + a.id + '" value="' + a.w + '"></label>' +
        '<label class="ml-f"><span>Hours a day</span><input type="number" min="0.1" max="24" step="0.5" inputmode="decimal" data-ch="' + a.id + '" value="' + a.hrs + '"></label>' +
        '<button type="button" class="ml-x" data-rm="' + a.id + '" aria-label="Remove ' + esc(a.name) + '">&times;</button></div>';
    }).join('') + '</div>';
    // put the keyboard back where it was after the redraw
    var sel = focus.add ? '[data-add="' + focus.add + '"]' : focus.less ? '[data-less="' + focus.less + '"], [data-add="' + focus.less + '"]' : focus.act ? '[data-act="' + focus.act + '"][data-id="' + focus.id + '"]' : null;
    var back = sel && $(sel);
    if (back && !back.disabled) back.focus();
  }
  function setQty(id, n) {
    n = clamp(n, 0, MAXQ);
    if (n) state.qty[id] = n; else { delete state.qty[id]; state.own = state.own.filter(function (o) { return o.id !== id; }); }
    renderAppliances();
    changed();
  }

  /* ---------- answer ---------- */
  function partRow(role, item, qtyLine, need, short, why, extra) {
    return '<li class="prod"><div class="ph"><img src="' + esc(item.img) + '" alt="" loading="lazy" width="160" height="160"></div><div>' +
      '<span class="role">' + esc(role) + '</span><a class="pn" href="' + esc(item.url) + '" target="_blank" rel="noopener">' + esc(item.name) + '</a>' +
      '<p class="pq">' + qtyLine + '</p>' + (why ? '<p class="why-pick"><b>Why this one</b> ' + esc(why) + '</p>' : '') + (extra || '') + '</div></li>';
  }

  function short(name) { return name.replace(/ Hybrid Inverter| Off Grid Inverter| Inverter/i, '').replace(/^Hybrid /, '').replace(/ Series/, ''); }

  function headline(sys, res) {
    var t = 'This system keeps your home running through a ' + state.hours + ' hour power cut';
    if (sys.pv) t += ', and its solar panels make about ' + kwh(sys.pv.yieldKWh) + ' a day';
    return t + '.';
  }

  function partsHtml(sys, res) {
    var inv = sys.inverter.item, html = '', L = res.load, n = sys.inverter.units;
    html += partRow('Inverter', inv, '<b>' + n + ' &times;</b> ' + pw(inv.ratedW) + ' inverter', n, sys.inverter.short,
      'It runs everything on your list together (' + pw(L.runW) + ')' + (L.surgeExtraW ? ' and handles the extra pull when an AC, fridge or pump starts.' : '.'));
    if (sys.battery && !sys.battery.builtIn) {
      var b = sys.battery;
      html += partRow('Battery', b.model, '<b>' + b.units + ' &times;</b> ' + (b.units > 1 ? 'batteries' : 'battery') + ' &middot; ' + kwh(b.totalKWh) + ' in total', b.units, b.short,
        'Sized for your ' + hrs(state.hours) + ' of backup. At normal use it lasts about ' + hrs(b.runtimeH) + '.' + (b.model.chem === 'lfp' ? ' Lithium batteries last for years.' : ''));
    }
    if (sys.controllers) html += partRow('Solar charger', sys.controllers.item, '<b>' + sys.controllers.units + ' &times;</b> solar charger', sys.controllers.units, sys.controllers.short, 'It charges the battery from the panels.');
    if (sys.pv) html += partRow('Solar panels', sys.pv.panel, '<b>' + sys.pv.count + ' &times;</b> ' + sys.pv.panel.wp + ' W panels &middot; about ' + n0(sys.pv.areaM2) + ' m&sup2; of roof', sys.pv.count, sys.pv.short,
      'They make about ' + kwh(sys.pv.yieldKWh) + ' a day, around ' + pct(Math.min(1, sys.pv.coverage)) + ' of what you use.');
    return '<ul class="parts">' + html + '</ul>';
  }

  function statsHtml(sys, res) {
    var L = res.load, h = state.hours, on = !!sys;
    var backup = '<div class="stat-tile stat-backup"><span class="k">Backup time</span>' +
      '<span class="v">' + hrs(h) + '</span>' +
      '<div class="bat-adj" role="group" aria-label="Adjust the backup time"><button type="button" data-bat="-1" aria-label="One hour less"' + (h <= 1 ? ' disabled' : '') + '>&minus;</button>' +
      '<span>Adjust</span><button type="button" data-bat="1" aria-label="One hour more"' + (h >= 24 ? ' disabled' : '') + '>+</button></div>' +
      '<span class="sub">' + (on ? 'This battery lasts about ' + hrs(sys.battery.runtimeH) + ' without sun' : 'How long it should run in a power cut') + '</span></div>';
    var t = [['Peak load', pw(L.runW), 'Everything running together'], ['Daily energy', kwh(L.dailyWh / 1000), 'Power needed in a day']];
    if (on && sys.pv) t.push(['Solar a day', kwh(sys.pv.yieldKWh), nd(state.psh, 1) + ' sun hours in ' + region().label, ' stat-sun']);
    return '<div class="stats' + (t.length === 3 ? ' stats-4' : '') + '">' + t.map(function (x) { return '<div class="stat-tile' + (x[3] || '') + '"><span class="k">' + x[0] + '</span><span class="v">' + x[1] + '</span><span class="sub">' + esc(x[2]) + '</span></div>'; }).join('') + backup + '</div>';
  }

  var ALT_NAMES = { lead: 'Lead-acid battery version', outdoor: 'Outdoor version (IP65)', lithium: 'Lithium battery version', other: 'Another inverter', budget: 'Budget inverter version' };
  var KIT_GROUPS = [
    { title: 'Breakers', what: 'Safety switches that cut the power if something goes wrong.', roles: ['bat-breaker', 'ac-breaker', 'pv-breaker'] },
    { title: 'Surge protection', what: 'Protects the system from lightning and power spikes.', roles: ['spd'] },
    { title: 'Combiner box and connectors', what: 'Joins the solar panels to the inverter.', roles: ['combiner', 'mc4'] },
    { title: 'Cable', what: 'Wiring between the panels and the inverter.', roles: ['cable'] }
  ];
  function kitHtml(sys) {
    if (!sys.kit.length) return '';
    var groups = KIT_GROUPS.map(function (g) {
      var rows = sys.kit.filter(function (k) { return g.roles.indexOf(k.item.role) >= 0; })
        .sort(function (a, b) { return g.roles.indexOf(a.item.role) - g.roles.indexOf(b.item.role); });
      if (!rows.length) return '';
      return '<div class="kit-group"><h4>' + g.title + '</h4><p class="kit-what">' + g.what + '</p><ul>' + rows.map(function (k) {
        return '<li><span class="kq">' + k.qty + '</span><span><strong>' + esc(k.item.name) + '</strong><span class="why">' + esc(k.why) + '</span></span></li>';
      }).join('') + '</ul></div>';
    }).join('');
    return '<div class="related"><h3>Parts to fit it</h3><div class="kit-groups">' + groups +
      '</div><p class="hint">Typical quantities. Your installer confirms them on site.</p></div>';
  }
  function altsHtml(opts) {
    var html = opts.map(function (o, i) {
      if (i === state.view) return '';
      var label = i === 0 ? 'Our best match' : ALT_NAMES[o.label] || 'Another option';
      var desc = (o.inverter.units > 1 ? o.inverter.units + ' x ' : '') + o.inverter.item.name + (o.battery && !o.battery.builtIn ? ' with ' + o.battery.units + ' x ' + o.battery.model.name : '');
      return '<div class="alt"><div class="ph"><img src="' + esc(o.inverter.item.img) + '" alt="" loading="lazy"></div><div><strong>' + esc(label) + '</strong><p>' + esc(desc) + '</p>' +
        '<button type="button" class="btn btn-small btn-ghost" data-view="' + i + '">Show this one</button></div></div>';
    }).join('');
    return html ? '<div class="related alts"><h3>Other systems that also work</h3>' + html + '</div>' : '';
  }
  function notesHtml(sys, res) {
    var n = [];
    if (sys.tight) n.push('The inverter runs close to its limit. Moving a heavy appliance off the battery gives it more room.');
    if (sys.pv && sys.pv.capped) n.push('The inverter takes about ' + pw(sys.inverter.item.pvMaxW * sys.inverter.units) + ' of panels at most, so solar covers ' + pct(sys.pv.coverage) + ' instead of ' + pct(state.coverage) + '.');
    if (sys.pv && sys.pv.coverage < 0.99 && (sys.goal === 'off' || (sys.goal === 'biz' && sys.bizMode === 'off'))) n.push('The panels make about ' + pct(sys.pv.coverage) + ' of what you use in a day. With no grid, the rest needs a generator, or a lighter load.');
    if (sys.goal === 'grid') n.push('Grid-tied inverters switch off in a power cut for safety. Choose Power backup if you need power during cuts.');
    if (sys.inverter.item.phase === 3) n.push('This inverter needs a three-phase supply.');
    if (sys.dcPump) n.push('The DC pump datasheets give head and outlet size but no wattage, so our team sizes the panels from the pump curve and your daily water need on the quote.' + (sys.inverter.item.controller || sys.inverter.item.type === 'sub' && sys.inverter.item.head === 120 ? '' : ' Ask for the matching DC pump controller with it.'));
    if (sys.controllers) n.push('This inverter has no solar charger of its own, so MPPT charge controllers put the panels on the battery. Your installer sets the panel string voltage to the controller datasheet.');
    if (sys.inverter.item.kind === 'mf') n.push('Modified sine wave suits lights, fans, TVs and chargers. Fridges, ACs and pumps need a pure sine inverter.');
    if (sys.goal === 'pump' && !sys.dcPump) n.push('Match the drive to the pump motor phase. Panels are sized at ' + nd(A.pumpArrayRatio, 1) + ' times the motor power so the pump keeps running in weaker sun.');
    if (sys.inverter.item.pvPublished === false && sys.pv && sys.pv.count * sys.pv.panel.wp >= 0.75 * sys.inverter.item.pvMaxW * sys.inverter.units) n.push('The solar input limit for this inverter is our estimate from its charge current. Our engineers confirm it from the datasheet.');
    return n.length ? '<ul class="notes">' + n.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>' : '';
  }

  function message(sys, res) {
    var r = region(), L = res.load, lines = ['Hello EURONET, I used the solar system finder and would like a quote.', ''];
    lines.push('Goal ' + goal().label + (sys.goal === 'pump' ? ', ' + state.pumpHp + ' HP pump' : ''));
    lines.push((sys.inverter.units > 1 ? sys.inverter.units + ' x ' : '1 x ') + sys.inverter.item.name);
    (sys.extraInverters || []).forEach(function (x) { lines.push(x.units + ' x ' + x.item.name); });
    if (sys.goal === 'biz') lines.push('Site ' + n0(state.peakKW) + ' kW highest load, ' + n0(state.monthlyKWh) + ' kWh a month');
    if (sys.battery && !sys.battery.builtIn) lines.push(sys.battery.units + ' x ' + sys.battery.model.name + ' (' + kwh(sys.battery.totalKWh) + ')');
    if (sys.controllers) lines.push(sys.controllers.units + ' x ' + sys.controllers.item.name);
    if (sys.dcPump) lines.push(sys.inverter.item.type === 'sub' ? 'Well depth ' + state.depthM + ' m' : 'Outlet ' + sys.inverter.item.outlet + ' inch');
    if (sys.pv) lines.push(sys.pv.count + ' x ' + sys.pv.panel.name + ' (' + nd(sys.pv.kWp, 2) + ' kWp)');
    sys.kit.forEach(function (k) { lines.push(k.qty + ' x ' + k.item.name); });
    if (sys.goal !== 'pump' && sys.goal !== 'biz') lines.push('', 'Load ' + n0(L.connectedW) + (L.direct ? ' W, about ' : ' W connected, about ') + nd(L.dailyWh / 1000, 1) + ' kWh a day' + (sys.battery ? ', backup ' + hrs(state.hours) : '') + '.');
    lines.push('Country ' + r.label + '.', '', 'My results ' + shareUrl());
    return lines.join('\n');
  }

  function howHtml(sys, res) {
    var L = res.load, s = [];
    s.push('Everything on your list adds up to ' + pw(L.runW) + '. The inverter is big enough to run it all at the same time' + (L.surgeExtraW ? ', with room for the extra pull when an AC, fridge or pump starts.' : '.'));
    s.push('In a day your appliances use about ' + kwh(L.dailyWh / 1000) + '. Fridges and ACs switch on and off by themselves, so they use less than their watts times their hours.');
    s.push('The battery is sized for the ' + hrs(state.hours) + ' of backup you chose, with some kept in reserve so the battery lasts longer. Use the minus and plus on Backup time to change it one hour at a time.');
    if (sys.pv) s.push(region().label + ' gets about ' + nd(state.psh, 1) + ' hours of full sun a day, so these panels make about ' + kwh(sys.pv.yieldKWh) + ' a day after normal losses.');
    s.push('We compared every EURONET system that can do this job and picked the one that fits your load and backup time most closely.');
    return '<details class="how"><summary>Why we picked this system</summary><div class="how-body"><ol>' + s.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ol></div></details>';
  }

  // one hour more or less backup; the battery is sized again each time
  function stepBackup(dir) {
    state.hours = clamp(state.hours + dir, 1, 24);
    // stay on the same kind of system if the customer was looking at another option
    if (state.view && shown) {
      var r2 = result(), o2 = r2.best ? [r2.best].concat(r2.alternatives) : [], at = -1;
      o2.forEach(function (o, i) { if (at < 0 && o.label === shown.label) at = i; });
      state.view = at > 0 ? at : 0;
    }
    save(); renderAnswer(true);
    var again = $('[data-bat="' + dir + '"]'); if (again && !again.disabled) again.focus({ preventScroll: true });
  }

  var current = null, shown = null;
  function renderAnswer(quiet) {
    var host = $('#answer-body'), pane = $('#answer'), top = pane.scrollTop, howOpen = !!$('.how[open]', host);
    if (!STOCK) return;
    var res = result();
    current = res;
    var r = region();
    if (!res.best) {
      var why = res.expert ? 'This is bigger than we size online. Our engineers design systems like this from a site survey.' : 'Tap your appliances above and your system appears here.';
      host.innerHTML = '<div class="answer-card' + (quiet ? ' still' : '') + '"><p class="headline">' + esc(why) + '</p>' + (res.expert ? '' : statsHtml(null, res)) + '<div class="answer-cta"><a class="btn btn-wa" target="_blank" rel="noopener" href="https://wa.me/' + r.wa + '?text=' + encodeURIComponent('Hello EURONET, I need help sizing a solar system. ' + shareUrl()) + '">Talk to an engineer on WhatsApp</a></div></div>';
      $('#jump-text').textContent = 'Your system';
      return;
    }
    var opts = [res.best].concat(res.alternatives);
    if (state.view >= opts.length) state.view = 0;
    var sys = opts[state.view];
    shown = sys;
    var wa = 'https://wa.me/' + r.wa + '?text=' + encodeURIComponent(message(sys, res));
    var mail = 'mailto:contact@euronet.co?subject=' + encodeURIComponent('Solar quote request') + '&body=' + encodeURIComponent(message(sys, res));
    host.innerHTML = '<div class="answer-card' + (quiet ? ' still' : '') + '">' +
      '<p class="answer-tag">' + (state.view === 0 ? 'Your best system' : esc(ALT_NAMES[sys.label] || 'Another option')) + '</p>' +
      '<p class="headline">' + esc(headline(sys, res)) + '</p>' +
      statsHtml(sys, res) + partsHtml(sys, res) + howHtml(sys, res) + notesHtml(sys, res) + kitHtml(sys) +
      '<div class="answer-cta"><a class="btn btn-wa" href="' + esc(wa) + '" target="_blank" rel="noopener">Get a quote on WhatsApp</a><a class="btn btn-ghost" href="' + esc(mail) + '">Email this system</a></div>' +
      altsHtml(opts) +
      '<p class="fine">This is a guide for a quote. Our team confirms the final system for your home.</p>' +
      '</div>';
    if (quiet) { if (howOpen) $('.how', host).open = true; pane.scrollTop = top; } else countUp(host);
    $('#jump-text').textContent = short(sys.inverter.item.name) + (sys.battery ? ' + ' + kwh(sys.battery.totalKWh) : '') + (sys.pv ? ' + ' + sys.pv.count + ' panels' : '');
  }

  // stat figures count up to their value
  var calm = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  function countUp(host) {
    if (calm || !window.requestAnimationFrame) return;
    $$('.stat-tile .v', host).forEach(function (el) {
      var full = el.textContent, m = /^([\d,]*\.?\d+)(.*)$/.exec(full);
      if (!m) return;
      var end = parseFloat(m[1].replace(/,/g, '')), dec = (m[1].split('.')[1] || '').length, t0 = null;
      function frame(t) {
        if (!el.isConnected) return;
        if (t0 === null) t0 = t;
        var k = Math.min(1, (t - t0) / 600), e = 1 - Math.pow(1 - k, 3);
        el.textContent = k < 1 ? (end * e).toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec }) + m[2] : full;
        if (k < 1) requestAnimationFrame(frame);
      }
      requestAnimationFrame(frame);
    });
  }

  var timer = null;
  function changed() {
    save();
    syncControls();
    clearTimeout(timer);
    timer = setTimeout(function () { state.view = 0; renderAnswer(); }, 60);
  }

  /* ---------- events ---------- */
  document.addEventListener('change', function (e) {
    var t = e.target;
    if (t.name === 'goal') {
      state.goal = t.value;
      if (state.goal === 'off') { state.duration = 'night'; state.hours = 14; state.coverage = 1; }
      else if (state.goal === 'grid') state.coverage = 0.7;
      else if (state.goal === 'biz') state.coverage = state.bizMode === 'off' ? 1 : 0.6;
      else if (state.goal === 'backup') { var d = byId(D.DURATIONS, state.duration) || D.DURATIONS[0]; state.coverage = d.coverage; state.hours = d.hours; }
      $$('input[name="duration"]').forEach(function (r) { r.checked = r.value === state.duration; });
      changed();
    } else if (t.name === 'loadmode') { state.loadMode = t.value; changed(); }
    else if (t.id === 'loadw') { state.loadW = clamp(Math.round(+t.value || 0), 50, 200000); changed(); }
    else if (t.id === 'homekwh') { state.homeKWh = +t.value > 0 ? clamp(Math.round(+t.value), 1, 100000) : 0; changed(); }
    else if (t.id === 'motors') { state.motors = t.checked; changed(); }
    else if (t.name === 'preset') {
      state.preset = t.value; state.qty = clone(byId(D.PRESETS, t.value).qty); renderAppliances(); changed();
    } else if (t.name === 'pump') { state.pumpHp = +t.value; changed(); }
    else if (t.name === 'pumptype') { state.pumpType = t.value; changed(); }
    else if (t.name === 'outlet') { state.outletIn = +t.value; changed(); }
    else if (t.id === 'depth') { state.depthM = clamp(Math.round(+t.value || 0), 1, 300); changed(); }
    else if (t.name === 'bizmode') { state.bizMode = t.value; state.coverage = t.value === 'off' ? 1 : 0.6; if (t.value === 'off') { state.hours = 14; state.duration = 'night'; } changed(); }
    else if (t.id === 'monthly') { state.monthlyKWh = clamp(Math.round(+t.value || 0), 100, 5000000); changed(); }
    else if (t.id === 'peak') { state.peakKW = clamp(+t.value || 0, 1, 5000); changed(); }
    else if (t.name === 'duration') {
      var du = byId(D.DURATIONS, t.value); state.duration = du.id; state.hours = du.hours; state.coverage = state.goal === 'grid' ? state.coverage : du.coverage; changed();
    }
    else if (t.id === 'region') { state.region = t.value; state.psh = region().psh; syncControls(); changed(); }
    else if (t.id === 'solar') { state.solar = t.checked; changed(); }
    else if (t.id === 'hours') { state.duration = 'custom'; $$('input[name="duration"]').forEach(function (r) { r.checked = false; }); changed(); }
    else if (t.id === 'coverage') changed();
    else if (t.dataset.cn || ((t.dataset.cw || t.dataset.ch) && /^own/.test(t.dataset.cw || t.dataset.ch))) {
      var oid = t.dataset.cn || t.dataset.cw || t.dataset.ch, dev = state.own.filter(function (o) { return o.id === oid; })[0];
      if (dev) {
        if (t.dataset.cn) dev.name = t.value.trim().slice(0, 30) || 'My device';
        else if (t.dataset.cw) dev.w = clamp(Math.round(+t.value || 0), 1, 20000);
        else dev.hrs = clamp(Math.round((+t.value || 0) * 10) / 10, 0.1, 24);
        renderAppliances(); changed();
      }
    }
    else if (t.dataset.cw || t.dataset.ch) {
      var cid = t.dataset.cw || t.dataset.ch, base = byId(D.APPLIANCES, cid), c = Object.assign({}, state.custom[cid]);
      if (t.dataset.cw) { var w = clamp(Math.round(+t.value || 0), 1, 20000); if (+t.value > 0 && w !== base.w) c.w = w; else delete c.w; }
      else { var h = clamp(Math.round((+t.value || 0) * 10) / 10, 0.1, 24); if (+t.value > 0 && h !== base.hrs) c.hrs = h; else delete c.hrs; }
      if (c.w || c.hrs) state.custom[cid] = c; else delete state.custom[cid];
      renderAppliances(); changed();
    }
    else if (t.id === 'psh') { var v = +t.value; state.psh = isFinite(v) && v > 0 ? clamp(v, 3, 7.5) : region().psh; changed(); }
  });
  document.addEventListener('input', function (e) {
    var t = e.target;
    if (t.id === 'hours') { state.hours = +t.value; $('#hours-out').textContent = state.hours + ' h'; }
    if (t.id === 'coverage') { state.coverage = +t.value / 100; $('#coverage-out').textContent = t.value + '%'; }
    if (t.id === 'search') { state.search = t.value; renderAppliances(); }
  });
  document.addEventListener('click', function (e) {
    var act = e.target.closest('[data-act]');
    if (act && !act.disabled) { var id = act.dataset.id; setQty(id, (state.qty[id] || 0) + (act.dataset.act === 'inc' ? 1 : -1)); return; }
    var qk = e.target.closest('[data-loadw]');
    if (qk) { state.loadW = +qk.dataset.loadw; changed(); return; }
    var add = e.target.closest('[data-add]');
    if (add && !add.disabled) { setQty(add.dataset.add, (state.qty[add.dataset.add] || 0) + 1); return; }
    var less = e.target.closest('[data-less]');
    if (less) { setQty(less.dataset.less, (state.qty[less.dataset.less] || 0) - 1); return; }
    var rm = e.target.closest('[data-rm]');
    if (rm) { setQty(rm.dataset.rm, 0); return; }
    if (e.target.id === 'show-all') { state.all = !state.all; renderAppliances(); return; }
    if (e.target.id === 'add-own') {
      var k = 1; while (state.own.some(function (o) { return o.id === 'own' + k; })) k++;
      state.own.push({ id: 'own' + k, name: 'My device', w: 100, hrs: 4 }); state.qty['own' + k] = 1;
      renderAppliances(); changed();
      var nameBox = $('[data-cn="own' + k + '"]'); if (nameBox) { nameBox.focus(); nameBox.select(); }
      return;
    }
    if (e.target.id === 'clear-all') { state.qty = {}; state.own = []; state.custom = {}; renderAppliances(); changed(); return; }
    var v = e.target.closest('[data-view]');
    if (v) { state.view = +v.dataset.view; renderAnswer(true); $('#answer').scrollTop = 0; if (window.innerWidth < 1100) $('#answer').scrollIntoView({ block: 'start' }); return; }
    var bat = e.target.closest('[data-bat]');
    if (bat && !bat.disabled) { stepBackup(+bat.dataset.bat); return; }
  });
  document.addEventListener('error', function (e) { if (e.target && e.target.tagName === 'IMG') e.target.style.visibility = 'hidden'; }, true);

  /* ---------- start ---------- */
  var m = /[#&]s=([^&]+)/.exec(location.hash);
  var saved = (m && decodeShare(m[1])) || restore();
  if (saved) { state = saved; state.all = false; state.search = ''; state.view = 0; }
  state.psh = region().psh;
  renderQuestions();
  // the shortcut bar steps aside once the system is on screen
  if (window.IntersectionObserver) new IntersectionObserver(function (en) { document.body.classList.toggle('at-answer', en[0].isIntersecting); }, { rootMargin: '0px 0px -30% 0px' }).observe($('#answer'));
  renderAnswer();
})();
