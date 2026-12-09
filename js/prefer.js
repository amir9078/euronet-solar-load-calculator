/* Euronet Solar System Finder - picker for the products shown first (PREFERRED in catalog.js).
 * It changes nothing by itself. It builds the list, and the list is pasted into catalog.js. */
(function () {
  'use strict';

  var C = window.EURONET_CATALOG;
  var STORE = 'euronet-prefer-v1';
  var STOCK = { items: {}, cap: 50 };
  var HUBS = [['ae', 'UAE'], ['sa', 'KSA'], ['ng', 'Nigeria']];
  var COUNTRIES = [['all', 'Every country'], ['ae', 'UAE'], ['sa', 'Saudi Arabia'], ['ng', 'Nigeria']];
  var GROUPS = [
    { id: 'inverters', label: 'Inverters', one: 'Inverter', list: C.INVERTERS },
    { id: 'batteries', label: 'Batteries', one: 'Battery', list: C.BATTERIES },
    { id: 'panels', label: 'Panels', one: 'Panel', list: C.PANELS }
  ];
  // the sections inside each group, and what each one is sold for
  var KINDS = {
    hybrid: ['Hybrid inverters', 'Home backup with solar'], offgrid: ['Off-grid inverters', 'Homes with no grid'],
    lf: ['Backup inverters, LF', 'Budget backup, takes motor starts'], mf: ['Modified sine inverters, MF', 'Lights, fans and TV only'],
    ongrid: ['Grid-tied inverters', 'Cutting the bill, no battery'], pump: ['Pump drives', 'Solar water pumps'],
    hv: ['High-voltage hybrids', 'Business and factory'], ess: ['Storage cabinets', 'Business and factory'],
    lfp: ['Lithium batteries', 'Longest life, first choice'], gel: ['Gel batteries', 'Lower cost'],
    tubular: ['Tubular batteries', 'Lower cost, long backup'], 'hv-bat': ['High-voltage packs', 'For the Ultra Series'],
    panel: ['Solar panels', 'Every solar system']
  };

  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function kindOf(g, p) { return g.id === 'panels' ? 'panel' : g.id === 'batteries' ? (p.chem === 'hv' ? 'hv-bat' : p.chem) : p.kind; }
  function pw(w) { return w >= 1000 ? (w / 1000).toLocaleString('en-US', { maximumFractionDigits: 1 }) + ' kW' : w + ' W'; }
  function spec(g, p) {
    if (g.id === 'panels') return p.wp + ' W';
    if (g.id === 'batteries') return p.kWh ? p.kWh + ' kWh at ' + p.v + ' V' : p.v + ' V ' + p.ah + ' Ah';
    return pw(p.ratedW) + (p.busV ? ', ' + p.busV + ' V battery' : '') + (p.kWh ? ', ' + p.kWh + ' kWh' : '') + (p.phase === 3 ? ', three-phase' : '');
  }
  function qty(id, r) { var it = STOCK.items[id]; return it ? it[r] || 0 : 0; }
  function qtyText(n) { return n >= STOCK.cap ? STOCK.cap + '+' : String(n); }
  function find(g, id) { for (var i = 0; i < g.list.length; i++) if (g.list[i].id === id) return g.list[i]; return null; }

  /* ---------- state ---------- */
  function blank() { return { inverters: [], batteries: [], panels: [] }; }
  function fromLive() {
    var P = C.PREFERRED || {}, s = { all: blank(), ae: blank(), sa: blank(), ng: blank() };
    GROUPS.forEach(function (g) {
      s.all[g.id] = (P[g.id] || []).slice();
      HUBS.forEach(function (h) { s[h[0]][g.id] = ((P[h[0]] || {})[g.id] || []).slice(); });
    });
    return s;
  }
  var sel = fromLive();
  var view = { country: 'all', type: 'inverters', q: '', instock: false };
  try {
    var saved = JSON.parse(localStorage.getItem(STORE));
    if (saved && saved.all && saved.ae && saved.sa && saved.ng) sel = saved;
  } catch (e) { /* no saved list */ }
  function save() { try { localStorage.setItem(STORE, JSON.stringify(sel)); } catch (e) { /* blocked storage */ } }
  function list(gid) { return sel[view.country][gid]; }

  /* ---------- catalogue ---------- */
  function stockCells(id) {
    return HUBS.map(function (h) {
      var n = qty(id, h[0]);
      return '<span class="sq' + (h[0] === view.country ? ' cur' : '') + (n ? '' : ' zero') + '"><span class="sq-k">' + h[1] + '</span><span class="sq-v">' + qtyText(n) + '</span></span>';
    }).join('');
  }
  function renderCatalogue() {
    var g = GROUPS.filter(function (x) { return x.id === view.type; })[0];
    var q = view.q.trim().toLowerCase(), order = [], by = {};
    g.list.forEach(function (p) {
      if (q && (p.name + ' ' + (p.series || '')).toLowerCase().indexOf(q) < 0) return;
      if (view.instock && !(view.country === 'all' ? HUBS.some(function (h) { return qty(p.id, h[0]) > 0; }) : qty(p.id, view.country) > 0)) return;
      var k = kindOf(g, p);
      if (!by[k]) { by[k] = []; order.push(k); }
      by[k].push(p);
    });
    $('#catalogue').innerHTML = order.map(function (k) {
      return '<section class="group"><h3>' + esc(KINDS[k][0]) + '<span class="for">' + esc(KINDS[k][1]) + '</span></h3><ul class="pick-rows">' + by[k].map(function (p) {
        var at = list(g.id).indexOf(p.id);
        return '<li class="pick-row' + (at > -1 ? ' on' : '') + '"><div class="ph"><img src="' + esc(p.img) + '" alt="" loading="lazy" width="56" height="56"></div>' +
          '<div class="pick-main"><a class="pn" href="' + esc(p.url) + '" target="_blank" rel="noopener">' + esc(p.name) + '</a><span class="meta">' + esc(spec(g, p)) + '</span>' +
          '<div class="sqs" aria-label="Free stock">' + stockCells(p.id) + '</div></div>' +
          '<button type="button" class="btn btn-small ' + (at > -1 ? 'btn-primary' : 'btn-ghost') + '" data-toggle="' + p.id + '" aria-pressed="' + (at > -1) + '">' + (at > -1 ? 'Number ' + (at + 1) : 'Show first') + '</button></li>';
      }).join('') + '</ul></section>';
    }).join('');
    $('#none').hidden = order.length > 0;
  }

  /* ---------- the chosen list ---------- */
  function name(g, id) { var p = find(g, id); return p ? p.name : id + ' (all of them)'; }
  function renderPicked() {
    var c = COUNTRIES.filter(function (x) { return x[0] === view.country; })[0];
    $('#h-picked').textContent = view.country === 'all' ? 'Shown first in every country' : 'Shown first in ' + c[1];
    $('#picked').innerHTML = GROUPS.map(function (g) {
      var ids = list(g.id);
      var rows = ids.map(function (id, i) {
        return '<li><span class="rank">' + (i + 1) + '</span><span class="pk-name">' + esc(name(g, id)) + '</span>' +
          '<button type="button" data-move="-1" data-g="' + g.id + '" data-i="' + i + '" aria-label="Move ' + esc(name(g, id)) + ' up"' + (i ? '' : ' disabled') + '>&uarr;</button>' +
          '<button type="button" data-move="1" data-g="' + g.id + '" data-i="' + i + '" aria-label="Move ' + esc(name(g, id)) + ' down"' + (i < ids.length - 1 ? '' : ' disabled') + '>&darr;</button>' +
          '<button type="button" data-drop="' + i + '" data-g="' + g.id + '" aria-label="Remove ' + esc(name(g, id)) + '">&times;</button></li>';
      }).join('');
      var none = view.country === 'all' ? 'None yet. The finder picks on fit and stock alone.' : sel.all[g.id].length ? 'None yet. ' + c[1] + ' follows the list for every country.' : 'None yet.';
      return '<div class="pk-group"><h3>' + g.label + '</h3>' + (rows ? '<ol class="pk-list">' + rows + '</ol>' : '<p class="hint">' + none + '</p>') + '</div>';
    }).join('');
    $('#out').value = output();
  }

  // the block that goes into js/catalog.js, with the product names alongside so it can be read
  function output() {
    function arr(ids) { return '[' + ids.map(function (id) { return "'" + id.replace(/'/g, '') + "'"; }).join(', ') + ']'; }
    var lines = ['var PREFERRED = {'];
    GROUPS.forEach(function (g) { lines.push('  ' + g.id + ': ' + arr(sel.all[g.id]) + ','); });
    HUBS.forEach(function (h) {
      lines.push('  ' + h[0] + ': { ' + GROUPS.map(function (g) { return g.id + ': ' + arr(sel[h[0]][g.id]); }).join(', ') + ' },');
    });
    lines.push('  weight: { first: 25, step: 3, floor: 5 }', '};', '');
    COUNTRIES.forEach(function (c) {
      GROUPS.forEach(function (g) {
        var ids = sel[c[0]][g.id];
        if (ids.length) lines.push('// ' + c[1] + ', ' + g.label.toLowerCase() + ': ' + ids.map(function (id, i) { return (i + 1) + '. ' + name(g, id); }).join('; '));
      });
    });
    return lines.join('\n');
  }

  function render() {
    $('#countries').innerHTML = COUNTRIES.map(function (c) {
      var n = GROUPS.reduce(function (t, g) { return t + sel[c[0]][g.id].length; }, 0);
      return '<label class="chip"><input type="radio" name="country" value="' + c[0] + '"' + (c[0] === view.country ? ' checked' : '') + '><span class="chip-body"><span class="chip-title">' + c[1] + (n ? ' (' + n + ')' : '') + '</span></span></label>';
    }).join('');
    $('#country-hint').textContent = view.country === 'all' ? 'This list applies everywhere, unless a country has a list of its own.' : 'A list made here replaces the every-country list in this country only. Leave it empty to follow that list.';
    $('#types').innerHTML = GROUPS.map(function (g) { return '<button type="button" data-type="' + g.id + '" aria-pressed="' + (g.id === view.type) + '">' + g.label + '</button>'; }).join('');
    $('#instock-label').textContent = view.country === 'all' ? 'Only what is in stock somewhere' : 'Only what is in stock in this country';
    renderCatalogue();
    renderPicked();
  }

  /* ---------- events ---------- */
  document.addEventListener('change', function (e) {
    var t = e.target;
    if (t.name === 'country') { view.country = t.value; render(); }
    else if (t.id === 'instock') { view.instock = t.checked; renderCatalogue(); }
  });
  document.addEventListener('input', function (e) { if (e.target.id === 'q') { view.q = e.target.value; renderCatalogue(); } });
  document.addEventListener('click', function (e) {
    var b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.type) { view.type = b.dataset.type; render(); return; }
    if (b.dataset.toggle) {
      var ids = list(view.type), at = ids.indexOf(b.dataset.toggle);
      if (at > -1) ids.splice(at, 1); else ids.push(b.dataset.toggle);
    } else if (b.dataset.move) {
      var l = list(b.dataset.g), i = +b.dataset.i, j = i + +b.dataset.move;
      l.splice(j, 0, l.splice(i, 1)[0]);
    } else if (b.dataset.drop) list(b.dataset.g).splice(+b.dataset.drop, 1);
    else if (b.id === 'reset') sel = fromLive();
    else if (b.id === 'copy') {
      var text = $('#out').value, done = function () { b.textContent = 'Copied'; setTimeout(function () { b.textContent = 'Copy the list'; }, 2000); };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, function () { $('#out').select(); });
      else $('#out').select();
      return;
    } else return;
    save();
    render();
  });
  document.addEventListener('error', function (e) { if (e.target && e.target.tagName === 'IMG') e.target.style.visibility = 'hidden'; }, true);

  /* ---------- start ---------- */
  render();
  fetch('data/stock.json', { cache: 'no-cache' }).then(function (r) { return r.json(); }).then(function (s) {
    STOCK = s;
    var d = s.generatedAt ? new Date(s.generatedAt) : null;
    $('#stock-date').textContent = d ? d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : 'recently';
    render();
  }).catch(function () { $('#stock-date').textContent = 'not available'; });
})();
