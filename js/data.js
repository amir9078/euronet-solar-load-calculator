/*
 * Euronet Solar Load Calculator - data
 *
 * Product figures come from the published Euronet CMS records and datasheets
 * (euronetworld.com). Anything marked "approx" is derived, not published.
 * To add a product, add one object to the matching list below. No other file changes.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.EURONET_DATA = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  var SITE = 'https://www.euronetworld.com';
  var MEDIA = 'https://heahnqdtjwoqfbbfwvrn.storage.supabase.co/storage/v1/object/public/media/';
  function media(file) { return MEDIA + encodeURI(file); }

  /* ---------- Appliances ----------
   * w      running watts
   * surge  starting multiplier (motors and compressors draw more for a moment)
   * duty   share of time the appliance really draws w while it is on
   * hrs    typical hours of use per day (drives daily energy and solar size)
   * heavy  shown under "Heavy" filter
   */
  var CATEGORIES = [
    { id: 'lights', label: 'Lights' },
    { id: 'cooling', label: 'Fans and cooling' },
    { id: 'kitchen', label: 'Kitchen' },
    { id: 'home', label: 'Home appliances' },
    { id: 'it', label: 'TV, Wi-Fi and computers' },
    { id: 'motors', label: 'Pumps and motors' },
    { id: 'shop', label: 'Shop and office' }
  ];

  var APPLIANCES = [
    { id: 'led9', cat: 'lights', name: 'LED bulb', note: '9 W', w: 9, surge: 1, duty: 1, hrs: 6 },
    { id: 'tube', cat: 'lights', name: 'LED tube light', note: '20 W', w: 20, surge: 1, duty: 1, hrs: 5 },
    { id: 'deco', cat: 'lights', name: 'Decorative or chandelier light', note: '60 W', w: 60, surge: 1, duty: 1, hrs: 4 },
    { id: 'flood', cat: 'lights', name: 'Outdoor flood light', note: '30 W', w: 30, surge: 1, duty: 1, hrs: 8 },

    { id: 'fan', cat: 'cooling', name: 'Ceiling fan', note: '75 W', w: 75, surge: 2, duty: 1, hrs: 10 },
    { id: 'tfan', cat: 'cooling', name: 'Table or pedestal fan', note: '50 W', w: 50, surge: 2, duty: 1, hrs: 8 },
    { id: 'exh', cat: 'cooling', name: 'Exhaust fan', note: '40 W', w: 40, surge: 2, duty: 1, hrs: 4 },
    { id: 'cooler', cat: 'cooling', name: 'Air cooler', note: '200 W', w: 200, surge: 2, duty: 1, hrs: 8 },
    { id: 'ac1', cat: 'cooling', name: 'Split AC 1 ton', note: '1,100 W', w: 1100, surge: 2.5, duty: 0.7, hrs: 8, heavy: true },
    { id: 'ac15', cat: 'cooling', name: 'Split AC 1.5 ton', note: '1,600 W', w: 1600, surge: 2.5, duty: 0.7, hrs: 8, heavy: true },
    { id: 'ac2', cat: 'cooling', name: 'Split AC 2 ton', note: '2,200 W', w: 2200, surge: 2.5, duty: 0.7, hrs: 8, heavy: true },

    { id: 'fridge', cat: 'kitchen', name: 'Refrigerator', note: 'double door', w: 200, surge: 3, duty: 0.4, hrs: 24 },
    { id: 'freezer', cat: 'kitchen', name: 'Deep freezer', note: '', w: 180, surge: 3, duty: 0.5, hrs: 24 },
    { id: 'micro', cat: 'kitchen', name: 'Microwave oven', note: '', w: 1200, surge: 1, duty: 1, hrs: 0.5, heavy: true },
    { id: 'kettle', cat: 'kitchen', name: 'Electric kettle', note: '', w: 1500, surge: 1, duty: 1, hrs: 0.4, heavy: true },
    { id: 'induct', cat: 'kitchen', name: 'Induction cooktop', note: '', w: 1800, surge: 1, duty: 0.7, hrs: 1.5, heavy: true },
    { id: 'mixer', cat: 'kitchen', name: 'Mixer or blender', note: '', w: 500, surge: 2, duty: 1, hrs: 0.3 },

    { id: 'wm', cat: 'home', name: 'Washing machine', note: '', w: 500, surge: 2, duty: 1, hrs: 1, heavy: true },
    { id: 'iron', cat: 'home', name: 'Clothes iron', note: '', w: 1000, surge: 1, duty: 1, hrs: 0.5, heavy: true },
    { id: 'vac', cat: 'home', name: 'Vacuum cleaner', note: '', w: 800, surge: 2, duty: 1, hrs: 0.4, heavy: true },
    { id: 'geyser', cat: 'home', name: 'Water heater (geyser)', note: '', w: 2000, surge: 1, duty: 0.5, hrs: 2, heavy: true },

    { id: 'tv', cat: 'it', name: 'LED TV', note: '', w: 100, surge: 1, duty: 1, hrs: 5 },
    { id: 'router', cat: 'it', name: 'Wi-Fi router', note: '', w: 15, surge: 1, duty: 1, hrs: 24 },
    { id: 'laptop', cat: 'it', name: 'Laptop', note: '', w: 65, surge: 1, duty: 1, hrs: 6 },
    { id: 'pc', cat: 'it', name: 'Desktop PC with monitor', note: '', w: 250, surge: 1, duty: 1, hrs: 6 },
    { id: 'printer', cat: 'it', name: 'Printer or scanner', note: '', w: 300, surge: 1, duty: 1, hrs: 0.5 },
    { id: 'cctv', cat: 'it', name: 'CCTV recorder with 4 cameras', note: '', w: 60, surge: 1, duty: 1, hrs: 24 },

    { id: 'pump05', cat: 'motors', name: 'Water pump 0.5 HP', note: '', w: 400, surge: 3, duty: 1, hrs: 1, heavy: true },
    { id: 'pump1', cat: 'motors', name: 'Water pump 1 HP', note: '', w: 750, surge: 3, duty: 1, hrs: 1, heavy: true },
    { id: 'subm', cat: 'motors', name: 'Submersible pump 1 HP', note: '', w: 1100, surge: 3, duty: 1, hrs: 1, heavy: true },

    { id: 'chiller', cat: 'shop', name: 'Display chiller or showcase fridge', note: '', w: 350, surge: 3, duty: 0.5, hrs: 24 },
    { id: 'pos', cat: 'shop', name: 'POS terminal with scanner', note: '', w: 50, surge: 1, duty: 1, hrs: 10 },
    { id: 'sign', cat: 'shop', name: 'LED signboard', note: '', w: 100, surge: 1, duty: 1, hrs: 10 }
  ];

  // extra words people type when they search
  var KEYWORDS = {
    ac1: 'air conditioner aircon', ac15: 'air conditioner aircon', ac2: 'air conditioner aircon',
    fridge: 'refrigerator', freezer: 'fridge', geyser: 'boiler', kettle: 'water boiler',
    induct: 'stove cooker hob', micro: 'oven', laptop: 'computer notebook', pc: 'computer desktop',
    tv: 'television', router: 'internet wifi', cctv: 'camera security', mixer: 'grinder',
    pump05: 'motor', pump1: 'motor', subm: 'motor borehole', wm: 'laundry', vac: 'hoover',
    chiller: 'refrigerator display', led9: 'light lamp', tube: 'light lamp', deco: 'light lamp', flood: 'light lamp'
  };
  APPLIANCES.forEach(function (a) { a.kw = KEYWORDS[a.id] || ''; });

  var PRESETS = [
    { id: 'p1', label: '1 BHK', hint: 'Small flat', qty: { led9: 4, tube: 1, fan: 2, fridge: 1, tv: 1, router: 1, laptop: 1 } },
    { id: 'p2', label: '2 BHK', hint: 'Flat with 1 AC', qty: { led9: 6, tube: 2, fan: 3, ac1: 1, fridge: 1, wm: 1, tv: 1, router: 1, laptop: 1 } },
    { id: 'p3', label: '3 BHK', hint: 'Family home', qty: { led9: 10, tube: 3, fan: 5, ac1: 2, fridge: 1, wm: 1, micro: 1, tv: 2, router: 1, laptop: 2, pump05: 1, cctv: 1 } },
    { id: 'p4', label: 'Villa', hint: '4 BHK and above', qty: { led9: 14, tube: 4, deco: 2, flood: 2, fan: 6, ac15: 3, ac1: 1, fridge: 1, freezer: 1, wm: 1, micro: 1, kettle: 1, tv: 3, router: 2, laptop: 2, pc: 1, pump1: 1, cctv: 1 } },
    { id: 'p5', label: 'Shop or office', hint: 'Small business', qty: { led9: 4, tube: 6, fan: 3, ac15: 1, chiller: 1, pos: 2, pc: 1, printer: 1, router: 1, cctv: 1, sign: 1 } },
    { id: 'p0', label: 'Start from zero', hint: 'Pick everything yourself', qty: {} }
  ];

  /* ---------- Countries: office contact and planning sunshine ----------
   * psh = peak sun hours per day on a tilted panel. Planning values, editable on screen.
   * Office numbers are the public ones listed on euronetworld.com.
   */
  // every country, with its average hours of full sun a day (yearly average, used to size the panels).
  // Three have their own EURONET office; the rest are served from Dubai.
  var OFFICES = {
    ae: { phone: '+971 55 552 7791', wa: '971555527791', office: 'Dubai' },
    sa: { phone: '+966 58 133 0529', wa: '966581330529', office: 'Riyadh' },
    ng: { phone: '+234 916 304 1000', wa: '2349163041000', office: 'Lagos' }
  };
  var REGIONS = "af|Afghanistan|5.3;al|Albania|4.2;dz|Algeria|5.6;ad|Andorra|4.3;ao|Angola|5.3;ag|Antigua and Barbuda|5.6;ar|Argentina|4.8;am|Armenia|4.4;au|Australia|5.6;at|Austria|3.3;az|Azerbaijan|4.1;bs|Bahamas|5.3;bh|Bahrain|5.7;bd|Bangladesh|4.5;bb|Barbados|5.7;by|Belarus|2.9;be|Belgium|2.9;bz|Belize|4.9;bj|Benin|5.2;bt|Bhutan|4.4;bo|Bolivia|5.8;ba|Bosnia and Herzegovina|3.6;bw|Botswana|6.1;br|Brazil|5.0;bn|Brunei|4.7;bg|Bulgaria|3.8;bf|Burkina Faso|5.8;bi|Burundi|5.0;cv|Cabo Verde|5.9;kh|Cambodia|5.0;cm|Cameroon|4.9;ca|Canada|3.4;cf|Central African Republic|5.4;td|Chad|6.2;cl|Chile|5.5;cn|China|4.1;co|Colombia|4.5;km|Comoros|5.2;cg|Congo (Brazzaville)|4.5;cd|Congo (Kinshasa)|4.8;cr|Costa Rica|4.7;ci|Cote d'Ivoire|4.9;hr|Croatia|3.8;cu|Cuba|5.2;cy|Cyprus|5.3;cz|Czechia|3.0;dk|Denmark|2.8;dj|Djibouti|6.0;dm|Dominica|5.2;do|Dominican Republic|5.3;ec|Ecuador|4.3;eg|Egypt|6.2;sv|El Salvador|5.5;gq|Equatorial Guinea|4.2;er|Eritrea|6.0;ee|Estonia|2.7;sz|Eswatini|5.0;et|Ethiopia|5.7;fj|Fiji|5.0;fi|Finland|2.6;fr|France|3.6;ga|Gabon|4.3;gm|Gambia|5.7;ge|Georgia|3.9;de|Germany|2.9;gh|Ghana|4.9;gr|Greece|4.5;gd|Grenada|5.6;gt|Guatemala|5.1;gn|Guinea|5.3;gw|Guinea-Bissau|5.5;gy|Guyana|4.9;ht|Haiti|5.5;hn|Honduras|5.1;hu|Hungary|3.5;is|Iceland|2.2;in|India|5.1;id|Indonesia|4.7;ir|Iran|5.5;iq|Iraq|5.4;ie|Ireland|2.6;il|Israel|5.6;it|Italy|4.1;jm|Jamaica|5.3;jp|Japan|3.7;jo|Jordan|5.9;kz|Kazakhstan|3.9;ke|Kenya|5.6;ki|Kiribati|5.8;kw|Kuwait|5.6;kg|Kyrgyzstan|4.4;la|Laos|4.6;lv|Latvia|2.8;lb|Lebanon|5.3;ls|Lesotho|5.5;lr|Liberia|4.7;ly|Libya|6.0;li|Liechtenstein|3.3;lt|Lithuania|2.8;lu|Luxembourg|3.0;mg|Madagascar|5.5;mw|Malawi|5.5;my|Malaysia|4.6;mv|Maldives|5.4;ml|Mali|6.0;mt|Malta|5.0;mh|Marshall Islands|5.4;mr|Mauritania|6.1;mu|Mauritius|5.2;mx|Mexico|5.6;fm|Micronesia|4.9;md|Moldova|3.6;mc|Monaco|4.3;mn|Mongolia|4.3;me|Montenegro|4.0;ma|Morocco|5.5;mz|Mozambique|5.4;mm|Myanmar|4.9;na|Namibia|6.4;nr|Nauru|5.7;np|Nepal|4.7;nl|Netherlands|2.9;nz|New Zealand|3.9;ni|Nicaragua|5.2;ne|Niger|6.2;ng|Nigeria|4.8;kp|North Korea|3.9;mk|North Macedonia|4.1;no|Norway|2.5;om|Oman|6.0;pk|Pakistan|5.3;pw|Palau|4.9;ps|Palestine|5.6;pa|Panama|4.6;pg|Papua New Guinea|4.6;py|Paraguay|4.9;pe|Peru|5.3;ph|Philippines|4.8;pl|Poland|2.9;pt|Portugal|4.6;qa|Qatar|5.8;ro|Romania|3.7;ru|Russia|3.0;rw|Rwanda|4.9;kn|Saint Kitts and Nevis|5.6;lc|Saint Lucia|5.5;vc|Saint Vincent and the Grenadines|5.5;ws|Samoa|5.1;sm|San Marino|3.9;st|Sao Tome and Principe|4.2;sa|Saudi Arabia|5.8;sn|Senegal|5.8;rs|Serbia|3.8;sc|Seychelles|5.5;sl|Sierra Leone|4.9;sg|Singapore|4.4;sk|Slovakia|3.2;si|Slovenia|3.5;sb|Solomon Islands|4.8;so|Somalia|6.0;za|South Africa|5.6;kr|South Korea|3.9;ss|South Sudan|5.8;es|Spain|4.6;lk|Sri Lanka|5.0;sd|Sudan|6.4;sr|Suriname|4.9;se|Sweden|2.7;ch|Switzerland|3.4;sy|Syria|5.3;tw|Taiwan|3.9;tj|Tajikistan|4.6;tz|Tanzania|5.4;th|Thailand|4.9;tl|Timor-Leste|5.4;tg|Togo|5.0;to|Tonga|4.9;tt|Trinidad and Tobago|5.2;tn|Tunisia|5.1;tr|Turkey|4.5;tm|Turkmenistan|4.7;tv|Tuvalu|5.4;ug|Uganda|5.3;ua|Ukraine|3.3;ae|United Arab Emirates|5.5;gb|United Kingdom|2.7;us|United States|4.6;uy|Uruguay|4.6;uz|Uzbekistan|4.6;vu|Vanuatu|4.9;ve|Venezuela|5.3;vn|Vietnam|4.3;ye|Yemen|6.2;zm|Zambia|5.7;zw|Zimbabwe|5.8;xx|Another country|5.0".split(';').map(function (row) {
    var p = row.split('|'), o = OFFICES[p[0]] || OFFICES.ae;
    return { id: p[0], stock: OFFICES[p[0]] ? p[0] : 'ae', label: p[1], psh: +p[2], phone: o.phone, wa: o.wa, office: o.office };
  });

  /* ---------- What the customer wants ---------- */
  var GOALS = [
    { id: 'backup', label: 'Power backup with solar', hint: 'Keeps the lights on in a power cut and trims the bill' },
    { id: 'grid', label: 'Cut my electricity bill', hint: 'Panels feed your home, no battery' },
    { id: 'off', label: 'No grid at all', hint: 'Solar and batteries run everything' },
    { id: 'pump', label: 'Solar water pump', hint: 'The pump runs from the sun, no battery' },
    { id: 'biz', label: 'Business, factory or project', hint: 'Three-phase plants, storage cabinets, any size' }
  ];

  var DURATIONS = [
    { id: 'short', label: 'A few hours', hint: 'Short power cuts', hours: 3, coverage: 0.4 },
    { id: 'evening', label: 'The whole evening', hint: 'Cuts that last hours', hours: 8, coverage: 0.7 },
    { id: 'night', label: 'All night and more', hint: 'Long outages or no grid', hours: 14, coverage: 1 }
  ];

  var PUMPS = [
    { hp: 0.5, kw: 0.37 }, { hp: 1, kw: 0.75 }, { hp: 2, kw: 1.5 }, { hp: 3, kw: 2.2 }, { hp: 5, kw: 3.7 }, { hp: 7.5, kw: 5.5 },
    { hp: 10, kw: 7.5 }, { hp: 15, kw: 11 }, { hp: 20, kw: 15 }, { hp: 25, kw: 18.5 }, { hp: 30, kw: 22 }, { hp: 40, kw: 30 }
  ];

  return {
    SITE: SITE,
    CATEGORIES: CATEGORIES,
    APPLIANCES: APPLIANCES,
    PRESETS: PRESETS,
    REGIONS: REGIONS,
    GOALS: GOALS,
    DURATIONS: DURATIONS,
    PUMPS: PUMPS,
    ASSUMPTIONS: {
      invEff: 0.92,        // battery to AC conversion efficiency
      perfRatio: 0.75,     // PV system performance ratio (heat, dust, wiring, conversion)
      panelSpacing: 1.15,  // roof area allowance on top of panel area
      maxConnectedW: 40000, // above this we ask for an engineer
      gridDcAc: 1.2,        // target solar to inverter ratio for grid-tied systems
      pumpArrayRatio: 1.5,  // solar array watts per pump kW
      panelsPerString: 4,   // typical, used only to estimate connectors and combiner boxes
      stockCap: 50,         // published stock is capped here
      bizAvgShare: 0.6,     // business backup energy uses 60% of the highest load on average
      bizStartAllowance: 1.25, // motor starts on top of the highest load
      directStartAllowance: 2.5, // a typed-in load with a motor: the biggest motor could be the whole load, and starts at 2.5 times
      directStartMaxW: 3300,     // but the extra is no more than a 2 ton AC starting
      offGridPvMargin: 1.2,      // with no grid the array is 20% bigger, for battery losses and a weaker day
      directDailyHours: 7        // a typed-in load with no bill figure: a day uses about 7 hours of it
    }
  };
});
