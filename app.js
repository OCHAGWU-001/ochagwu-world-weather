// OCHAGWU World Weather UI — worldwide search (Open-Meteo geocoding) +
// country -> major cities browse, live forecast, offline cache, opt-in alerts.
(function () {
  'use strict';
  var W = window.WeatherCore;
  var $ = function (id) { return document.getElementById(id); };
  var unit = localStorage.getItem('ow-unit') || 'C';
  var place = null;
  try { place = JSON.parse(localStorage.getItem('ow-place') || 'null'); } catch (e) { place = null; }
  var hadSavedPlace = !!(place && place.name);
  if (!place || !place.name || typeof place.lat !== 'number') {
    place = W.citiesOf('Nigeria').filter(function (c) { return c.name === 'Lagos'; })[0] || W.allCities()[0];
  }
  var openCountry = place.country || 'Nigeria';
  var manualOverride = false; // user picked a place this session: late GPS must not yank it away
  var forecast = null;
  // Second source (MET Norway) + air quality: optional extras that must
  // never block or break the main Open-Meteo forecast.
  var second = { status: 'idle', data: null, key: '' }; // idle|loading|ok|unavailable
  var air = null;
  var loadSeq = 0;
  // Live server sync: open/focus/restore/location/online + every 10 min.
  // Cache is fallback only and is always labelled stale when used.
  var syncing = false, lastSyncAt = 0, syncFailures = 0, nextRetryAt = 0;
  var retryTimer = null, currentSyncMeta = null, lastPlaceKey = '';
  var favourites = [];
  try { favourites = JSON.parse(localStorage.getItem('ow-favourites') || '[]'); } catch (e) { favourites = []; }
  if (!Array.isArray(favourites)) favourites = [];
  var settings = { morning: false, night: false, extreme: false, quake: false, storm: false };
  try { settings = Object.assign(settings, JSON.parse(localStorage.getItem('ow-settings') || '{}')); } catch (e) { /* defaults */ }

  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  // ---- Landmark imagery (Wikipedia/Wikimedia, cached, signboard fallback) ----
  var LM = window.Landmarks;
  var lmCache = {};
  try { lmCache = JSON.parse(localStorage.getItem('ow-landmark-cache') || '{}'); } catch (e) { lmCache = {}; }
  function lmSave() { try { localStorage.setItem('ow-landmark-cache', JSON.stringify(lmCache)); } catch (e) {} }
  function fetchImages(titles, size) {
    var missing = titles.filter(function (t) { return !(t in lmCache); });
    if (!missing.length) return Promise.resolve(lmCache);
    var chunks = [];
    for (var i = 0; i < missing.length; i += 20) chunks.push(missing.slice(i, i + 20));
    return Promise.all(chunks.map(function (chunk) {
      return fetch(LM.buildWikiUrl(chunk, size)).then(function (r) { return r.json(); })
        .then(function (data) {
          var imgs = LM.parseWikiImages(data);
          chunk.forEach(function (t) { lmCache[t] = imgs[t] || null; });
        }).catch(function () { /* offline: leave uncached, retry next time */ });
    })).then(function () { lmSave(); return lmCache; });
  }
  function bannerHtml(img, placeForSign) {
    if (img) {
      return '<figure class="landmark"><img src="' + esc(img.url) + '" alt="' + esc(img.label) +
        '" loading="lazy" onerror="this.parentNode.classList.add(\'imgfail\')">' +
        '<figcaption><a href="' + esc(LM.articleUrl(img.title)) + '" target="_blank" rel="noopener">' +
        esc(LM.attribution(img)) + '</a></figcaption></figure>';
    }
    var s = LM.signboard(placeForSign);
    return '<div class="signboard" role="img" aria-label="Welcome to ' + esc(s.main) + '">' +
      '<div class="sign-sky"><div class="sign-board"><div class="sign-top">' + esc(s.top) + '</div>' +
      '<div class="sign-main">' + esc(s.main) + '</div><div class="sign-sub">' + esc(s.sub) + '</div></div>' +
      '<div class="sign-posts"><i></i><i></i></div><div class="sign-road"></div></div>' +
      '<p class="sign-note">' + esc(s.note) + '</p></div>';
  }
  function showBanner(elId, candidates, placeForSign) {
    var el = $(elId); if (!el) return;
    el.innerHTML = '<div class="landmark loading">📸 Finding a beautiful picture…</div>';
    fetchImages(candidates.map(function (c) { return c.title; }), 800).then(function (imgs) {
      el.innerHTML = bannerHtml(LM.pickImage(candidates, imgs), placeForSign);
    });
  }
  // Thumbnails inside picker lists (lazy, one batched request per list).
  function addThumbs(container, items) {
    // items: [{el, candidates}]
    if (!items.length) return;
    var titles = [];
    items.forEach(function (it) { it.candidates.slice(0, 2).forEach(function (c) { titles.push(c.title); }); });
    fetchImages(titles, 200).then(function (imgs) {
      items.forEach(function (it) {
        var img = LM.pickImage(it.candidates.slice(0, 2), imgs);
        if (!img || !it.el.isConnected) return;
        var im = document.createElement('img');
        im.className = 'thumb'; im.loading = 'lazy'; im.alt = '';
        im.src = img.url;
        im.onerror = function () { im.remove(); };
        it.el.insertBefore(im, it.el.firstChild);
        it.el.classList.add('has-thumb');
      });
    });
  }
  function cacheKey(c) { return 'ow-cache-' + c.lat.toFixed(3) + ',' + c.lon.toFixed(3); }
  function timeOf(iso) { return iso ? iso.slice(11, 16) : '—'; }
  function dayName(dateIso, idx) {
    if (idx === 0) return 'Today';
    if (idx === 1) return 'Tomorrow';
    return new Date(dateIso + 'T12:00:00').toLocaleDateString('en-GB', { weekday: 'long' });
  }
  function dateLabel(dateIso) {
    return new Date(dateIso + 'T12:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  }

  function selectPlace(p, source) {
    if (source !== 'gps') manualOverride = true;
    place = p; if (p.country) openCountry = p.country;
    localStorage.setItem('ow-place', JSON.stringify(p));
    renderPicker(); renderFavourites(); syncNative(); load('location'); if (typeof renderPremium === 'function') { renderPremium(); loadPremiumData(); }
  }

  function renderFavourites() {
    var box = $('favBox');
    box.hidden = !favourites.length;
    $('favourites').innerHTML = favourites.map(function (p, i) {
      var active = W.isFavourite([place], p);
      return '<button class="lga' + (active ? ' active' : '') + '" data-fav="' + i + '">' +
        esc((p.emoji ? p.emoji + ' ' : '⭐ ') + p.name) +
        (p.country ? ' <small>' + esc(p.country) + '</small>' : '') + '</button>';
    }).join('');
    Array.prototype.forEach.call($('favourites').querySelectorAll('[data-fav]'), function (el) {
      el.addEventListener('click', function () { selectPlace(favourites[+el.getAttribute('data-fav')]); });
    });
    updateFavBtn();
  }
  function updateFavBtn() {
    var btn = $('favBtn'); if (!btn) return;
    var fav = W.isFavourite(favourites, place);
    btn.textContent = fav ? '★ Favourite — tap to remove' : '☆ Save favourite';
  }

  function renderPicker() {
    var list = W.countries();
    // Selected country first so it is visible without scrolling 244 chips.
    list = list.slice().sort(function (a, b) {
      if (a.name === openCountry) return -1;
      if (b.name === openCountry) return 1;
      return a.name < b.name ? -1 : 1;
    });
    $('states').innerHTML = list.map(function (c) {
      return '<button class="chip' + (c.name === openCountry ? ' active' : '') + '" data-country="' + esc(c.name) + '">' +
        esc(c.emoji + ' ' + c.name) + '<small>' + c.cities.length + ' cities</small></button>';
    }).join('');
    Array.prototype.forEach.call($('states').querySelectorAll('.chip'), function (el) {
      el.addEventListener('click', function () { openCountry = el.getAttribute('data-country'); renderPicker(); });
    });
    showBanner('regionBanner', LM.countryCandidates(openCountry), { name: openCountry, country: openCountry });
    var cities = W.citiesOf(openCountry);
    var country = W.countries().filter(function (c) { return c.name === openCountry; })[0];
    $('lgaBox').hidden = false;
    $('lgaTitle').textContent = (country ? country.emoji + ' ' : '') + openCountry +
      ' — major cities, tap yours (or search any town above):';
    $('lgas').innerHTML = cities.map(function (c, i) {
      var active = place.name === c.name && place.country === c.country;
      return '<button class="lga' + (active ? ' active' : '') + '" data-i="' + i + '">' + esc(c.name) + '</button>';
    }).join('');
    var thumbItems = [];
    Array.prototype.forEach.call($('lgas').querySelectorAll('.lga'), function (el) {
      var cp = cities[+el.getAttribute('data-i')];
      if (cp) thumbItems.push({ el: el, candidates: LM.candidatesFor(cp) });
      el.addEventListener('click', function () { selectPlace(cp); });
    });
    addThumbs($('lgas'), thumbItems);
  }

  // Worldwide search: bundled cities instantly + Open-Meteo geocoding for
  // every other city/town/local area on Earth (debounced).
  var searchTimer = null, searchSeq = 0;
  function renderSearch() {
    var q = $('search').value.trim();
    var box = $('searchResults');
    if (q.length < 2) { box.innerHTML = ''; return; }
    var bundled = W.searchBundled(q, 12);
    box.innerHTML = bundled.map(function (c, i) {
      return '<button class="lga" data-kind="bundled" data-i="' + i + '">' +
        esc(c.emoji + ' ' + c.name) + ' <small>' + esc(c.country) + '</small></button>';
    }).join('') + '<span class="muted" id="geoStatus">Searching every place on Earth…</span>';
    Array.prototype.forEach.call(box.querySelectorAll('[data-kind="bundled"]'), function (el) {
      el.addEventListener('click', function () { $('search').value = ''; box.innerHTML = ''; selectPlace(bundled[+el.getAttribute('data-i')]); });
    });
    var seq = ++searchSeq;
    clearTimeout(searchTimer);
    searchTimer = setTimeout(function () {
      fetch(W.buildGeocodeUrl(q, 10)).then(function (r) { return r.json(); }).then(function (data) {
        if (seq !== searchSeq) return;
        var hits = W.parseGeocode(data);
        var st = $('geoStatus');
        if (!hits.length) { if (st) st.textContent = bundled.length ? '' : 'No place matches — check the spelling.'; return; }
        if (st) st.outerHTML = hits.map(function (c, i) {
          return '<button class="lga" data-kind="geo" data-i="' + i + '">' +
            esc(W.placeLabel(c)) + (c.admin2 && c.admin2 !== c.name ? ' <small>' + esc(c.admin2) + '</small>' : '') + '</button>';
        }).join('');
        Array.prototype.forEach.call(box.querySelectorAll('[data-kind="geo"]'), function (el) {
          el.addEventListener('click', function () { $('search').value = ''; box.innerHTML = ''; selectPlace(hits[+el.getAttribute('data-i')]); });
        });
      }).catch(function () {
        if (seq !== searchSeq) return;
        var st = $('geoStatus');
        if (st) st.textContent = bundled.length ? '(online place search unavailable — bundled cities above)' : 'Online place search unavailable — check your connection.';
      });
    }, 350);
  }

  function render(f, note, warn, meta) {
    forecast = f;
    currentSyncMeta = meta || W.syncState(f, { syncing: syncing });
    if (f && f.fetchedAt && !currentSyncMeta.stale && !currentSyncMeta.failed)
      lastSyncAt = Date.parse(f.fetchedAt) || lastSyncAt;
    var c = f.current, d = W.describe(c.code, c.isDay), today = f.daily[0];
    document.body.classList.toggle('night', c.isDay === 0);
    $('hero').hidden = $('hourlyCard').hidden = $('dailyCard').hidden = false;
    $('empty').hidden = true;
    $('cityName').textContent = W.placeLabel(f.city);
    $('updated').innerHTML = esc('Local time ' + timeOf(c.time) + ' · ' + dateLabel(c.time.slice(0, 10)) +
      (f.timezone ? ' · ' + f.timezone : '')) +
      ' <span class="sync-badge' + (currentSyncMeta.stale ? ' stale' : currentSyncMeta.syncing ? ' syncing' : '') + '">' +
      esc((currentSyncMeta.stale ? '⚠ ' : currentSyncMeta.syncing ? '↻ ' : '✓ ') + currentSyncMeta.label) + '</span>';
    $('temp').textContent = W.fmtTemp(c.temp, unit);
    $('condIcon').textContent = d.icon;
    $('cond').textContent = d.label + ' · feels like ' + W.fmtTemp(c.feelsLike, unit);
    $('hilo').textContent = 'H ' + W.fmtTemp(today.max, unit) + ' · L ' + W.fmtTemp(today.min, unit) +
      ' · Rain chance ' + (today.rainChance == null ? '—' : today.rainChance + '%');
    $('advice').innerHTML = W.advice(f).map(function (a) { return '<li>' + esc(a) + '</li>'; }).join('');
    updateFavBtn();
    renderAlerts(f);
    renderCompare(f);
    var moon = W.moonPhase(new Date());
    var daylight = W.fmtDaylight(today.daylightSec);
    var details = [
      ['🤔 Feels like', W.fmtTemp(c.feelsLike, unit)],
      ['💧 Humidity', c.humidity == null ? '—' : Math.round(c.humidity) + '%'],
      ['💨 Wind', Math.round(c.windKph) + ' km/h ' + W.compass(c.windDir)],
      ['🌬️ Gusts', c.gustKph == null ? '—' : Math.round(c.gustKph) + ' km/h'],
      ['🌡️ Pressure', c.pressure == null ? '—' : Math.round(c.pressure) + ' hPa'],
      ['💦 Dew point', c.dewPoint == null ? '—' : W.fmtTemp(c.dewPoint, unit) +
        (W.dewPointLabel(c.dewPoint) ? ' · ' + W.dewPointLabel(c.dewPoint) : '')],
      ['👀 Visibility', c.visibilityM == null ? '—' :
        (c.visibilityM >= 1000 ? (c.visibilityM / 1000).toFixed(c.visibilityM >= 10000 ? 0 : 1) + ' km' : Math.round(c.visibilityM) + ' m') +
        ' · ' + W.visibilityLabel(c.visibilityM)],
      ['☁️ Cloud cover', c.cloudCover == null ? '—' : Math.round(c.cloudCover) + '%'],
      ['🌧️ Rain now', c.precipMm == null ? '—' : c.precipMm.toFixed(1) + ' mm' +
        (c.precipChance == null ? '' : ' · ' + c.precipChance + '% chance')],
      ['☀️ UV max today', today.uvMax == null ? '—' : today.uvMax.toFixed(1) + ' ' + W.uvLabel(today.uvMax)],
      ['🌅 Sunrise', timeOf(today.sunrise)],
      ['🌇 Sunset', timeOf(today.sunset) + (daylight ? ' · day ' + daylight : '')],
      [moon.icon + ' Moon (calculated)', moon.name + ' · ' + Math.round(moon.illumination * 100) + '% lit']
    ];
    $('details').innerHTML = details.map(function (x) {
      return '<div class="detail"><div class="k">' + x[0] + '</div><div class="v">' + esc(x[1]) + '</div></div>';
    }).join('');
    renderAir();
    renderRain(f);
    renderGraph(f);
    $('hourly').innerHTML = f.hourly.map(function (h, i) {
      var hd = W.describe(h.code, h.isDay);
      return '<div class="hour"><div class="t">' + (i === 0 ? 'Now' : timeOf(h.time)) +
        '</div><div class="i" title="' + hd.label + '">' + hd.icon + '</div><div class="temp">' +
        W.fmtTemp(h.temp, unit) + '</div>' +
        (h.feelsLike == null ? '' : '<div class="mm">feels ' + W.fmtTemp(h.feelsLike, unit) + '</div>') +
        '<div class="rain">💧 ' + (h.rainChance == null ? '—' : h.rainChance + '%') + '</div>' +
        (h.precipMm == null ? '' : '<div class="mm">' + h.precipMm.toFixed(1) + ' mm</div>') +
        (h.gustKph == null ? '' : '<div class="mm">gust ' + Math.round(h.gustKph) + ' km/h</div>') +
        '</div>';
    }).join('');
    var lo = Math.min.apply(null, f.daily.map(function (x) { return x.min; }));
    var hi = Math.max.apply(null, f.daily.map(function (x) { return x.max; }));
    var span = Math.max(hi - lo, 1);
    $('daily').innerHTML = f.daily.map(function (x, i) {
      var xd = W.describe(x.code, 1);
      var left = ((x.min - lo) / span * 100).toFixed(1);
      var width = Math.max((x.max - x.min) / span * 100, 6).toFixed(1);
      var extra = [];
      if (x.feelsMax != null && x.feelsMin != null) extra.push('feels ' + W.fmtTemp(x.feelsMin, unit) + '–' + W.fmtTemp(x.feelsMax, unit));
      if (x.precipSumMm != null) extra.push('rain ' + x.precipSumMm.toFixed(1) + ' mm');
      if (x.gustMaxKph != null) extra.push('gusts to ' + Math.round(x.gustMaxKph) + ' km/h');
      if (x.uvMax != null) extra.push('UV ' + x.uvMax.toFixed(0) + ' ' + W.uvLabel(x.uvMax).toLowerCase());
      return '<div class="day"><div class="d">' + dayName(x.date, i) + '<small>' + dateLabel(x.date) +
        ' · ' + xd.label + '</small>' +
        (extra.length ? '<span class="extra">' + esc(extra.join(' · ')) + '</span>' : '') +
        '</div><div class="i">' + xd.icon + '</div>' +
        '<div class="range"><span>' + W.fmtTemp(x.min, unit) + '</span><div class="bar"><i style="left:' +
        left + '%;width:' + width + '%"></i></div><span>' + W.fmtTemp(x.max, unit) + '</span></div>' +
        '<div class="rain">💧 ' + (x.rainChance == null ? '—' : x.rainChance + '%') + '</div></div>';
    }).join('');
    setStatus(note || '', warn);
    pushWidget(f, currentSyncMeta);
  }
  // In-app severe-weather banner (same thresholds as opt-in alerts).
  function renderAlerts(f) {
    var box = $('alertsBox');
    var alerts = [];
    try { alerts = W.extremeAlerts(f, air); } catch (e) { alerts = []; }
    box.hidden = !alerts.length;
    box.innerHTML = alerts.map(function (a) {
      return '<div class="alert"><strong>' + esc(a.title) + '</strong><br>' + esc(a.body) + '</div>';
    }).join('');
    // Deliver opted-in extreme alerts as real notifications too (Windows
    // toast / Android / web), once per alert per day — including while
    // the app sits in widget or tray mode.
    if (settings.extreme && alerts.length && !(currentSyncMeta && currentSyncMeta.stale) && typeof notifyUser === 'function') {
      var day = new Date().toISOString().slice(0, 10);
      alerts.forEach(function (a) {
        var k = 'ochagwu-alert-sent-' + day + '-' + a.title;
        try {
          if (localStorage.getItem(k)) return;
          localStorage.setItem(k, '1');
        } catch (e) {}
        notifyUser(a.title, a.body);
      });
    }
  }
  // Two-source temperature check: Open-Meteo vs MET Norway.
  function renderCompare(f) {
    var box = $('sourceCompare'); if (!box) return;
    var omTemp = f && f.current ? f.current.temp : null;
    if (second.status === 'ok' && second.data) {
      var cmp = W.compareSources(omTemp, second.data.temp);
      var metTime = second.data.validTime ? second.data.validTime.slice(11, 16) + ' UTC' : '';
      var upd = second.data.updatedAt ? second.data.updatedAt.slice(0, 10) + ' ' +
        second.data.updatedAt.slice(11, 16) + ' UTC' : '';
      box.innerHTML = '<h4>🌡️ Two-source temperature check</h4><div class="compare-grid">' +
        '<div class="cell"><div class="k">Open-Meteo</div><div class="v">' + W.fmtTemp1(cmp.first, unit) + '</div></div>' +
        '<div class="cell"><div class="k">MET Norway</div><div class="v">' + W.fmtTemp1(cmp.second, unit) + '</div></div>' +
        '<div class="cell"><div class="k">Difference</div><div class="v">' + W.fmtDiff(cmp.diff, unit) + '</div></div>' +
        '<div class="cell avg"><div class="k">Average of both</div><div class="v">' + W.fmtTemp1(cmp.average, unit) + '</div></div>' +
        '</div><p class="note">Two independent free forecasts for the same place — small differences (1–3°) are normal between weather models. ' +
        'MET Norway value for ' + esc(metTime) + (upd ? ', model updated ' + esc(upd) : '') +
        '. Data from <a href="https://api.met.no" target="_blank" rel="noopener">MET Norway</a> (CC BY 4.0); main forecast by Open-Meteo.</p>';
    } else if (second.status === 'loading') {
      box.innerHTML = '<h4>🌡️ Two-source temperature check</h4><p class="note">Open-Meteo: <strong>' +
        W.fmtTemp1(omTemp, unit) + '</strong> · checking second source (MET Norway)…</p>';
    } else if (second.status === 'unavailable') {
      box.innerHTML = '<h4>🌡️ Two-source temperature check</h4><p class="note">Open-Meteo: <strong>' +
        W.fmtTemp1(omTemp, unit) + '</strong> · second source unavailable right now — showing Open-Meteo only. ' +
        'Data from MET Norway (CC BY 4.0) when reachable.</p>';
    } else {
      box.innerHTML = '';
    }
  }
  function renderAir() {
    var box = $('airBox'); if (!box) return;
    if (!air) { box.innerHTML = ''; return; }
    var cells = [];
    if (air.euAqi != null) cells.push(['🍃 Air quality (EU AQI)', Math.round(air.euAqi) + ' · ' + W.aqiLabelEU(air.euAqi)]);
    if (air.usAqi != null) cells.push(['🇺🇸 US AQI', Math.round(air.usAqi) + ' · ' + W.aqiLabelUS(air.usAqi)]);
    if (air.pm25 != null) cells.push(['😷 PM2.5', air.pm25.toFixed(1) + ' µg/m³']);
    if (air.pm10 != null) cells.push(['🌫️ PM10', air.pm10.toFixed(1) + ' µg/m³']);
    if (air.dust != null) cells.push(['🏜️ Dust', air.dust.toFixed(1) + ' µg/m³']);
    if (!cells.length) { box.innerHTML = ''; return; }
    box.innerHTML = '<div class="air-head">🍃 Air quality <small class="muted">(modelled estimate, Open-Meteo/CAMS — not a street sensor)</small></div>' +
      '<div class="details" style="margin-top:0">' + cells.map(function (x) {
        return '<div class="detail"><div class="k">' + x[0] + '</div><div class="v">' + esc(x[1]) + '</div></div>';
      }).join('') + '</div>';
  }
  function renderRain(f) {
    var card = $('rainCard');
    var outlook = W.rainOutlook(f.minutely, f.current.time);
    if (!outlook) { card.hidden = true; return; }
    card.hidden = false;
    $('rainText').textContent = outlook.text +
      (outlook.totalMm > 0 ? ' Total next 4h ≈ ' + outlook.totalMm.toFixed(1) + ' mm.' : '');
    var peak = Math.max(outlook.peakMm, 0.5);
    $('rainBars').innerHTML = outlook.entries.map(function (m, i) {
      var v = typeof m.precipMm === 'number' ? m.precipMm : 0;
      var h = Math.max(3, Math.round(v / peak * 62));
      var label = i % 4 === 0 ? timeOf(m.time) : '';
      return '<div class="rb' + (v < 0.1 ? ' dry' : '') + '" title="' + timeOf(m.time) + ' · ' +
        v.toFixed(2) + ' mm"><i style="height:' + h + 'px"></i><span>' + label + '</span></div>';
    }).join('');
  }
  function renderGraph(f) {
    var box = $('hourlyGraph');
    var g = W.hourlyGraphPoints(f.hourly, 720, 150, 26);
    if (!g) { box.innerHTML = ''; return; }
    var area = g.points[0].x + ',138 ' + g.polyline + ' ' +
      g.points[g.points.length - 1].x + ',138';
    var labels = g.points.map(function (p, i) {
      if (i % 3 !== 0 && i !== g.points.length - 1) return '';
      return '<text x="' + p.x + '" y="' + Math.max(12, p.y - 8) +
        '" text-anchor="middle" font-size="13" font-weight="700" fill="currentColor">' +
        W.fmtTemp(p.temp, unit) + '</text>';
    }).join('');
    box.innerHTML = '<svg viewBox="0 0 720 150" role="img" aria-label="Hourly temperature graph, ' +
      W.fmtTemp(g.min, unit) + ' to ' + W.fmtTemp(g.max, unit) + '">' +
      '<polygon points="' + area + '" fill="rgba(55,182,255,.22)"></polygon>' +
      '<polyline points="' + g.polyline + '" fill="none" stroke="#f5a623" stroke-width="3" ' +
      'stroke-linejoin="round" stroke-linecap="round"></polyline>' + labels + '</svg>' +
      '<p class="muted small">Temperature next 24h: ' + W.fmtTemp(g.min, unit) + ' – ' +
      W.fmtTemp(g.max, unit) + ' (Open-Meteo)</p>';
  }
  function pushWidget(f, meta) {
    try {
      var s = W.widgetSummary(f, unit, meta || currentSyncMeta);
      if (window.OchagwuNative && window.OchagwuNative.setWidget) {
        window.OchagwuNative.setWidget(JSON.stringify(s));
      }
      if (window.ochagwuDesktop && window.ochagwuDesktop.setWidget) {
        window.ochagwuDesktop.setWidget(s);
      }
    } catch (e) { /* widget bridge absent on plain web */ }
  }
  function applyLayout() {
    document.body.dataset.layout = W.layoutMode(window.innerWidth, window.innerHeight);
  }
  window.addEventListener('resize', applyLayout);
  window.addEventListener('orientationchange', applyLayout);
  applyLayout();

  function setStatus(msg, warn) {
    $('status').textContent = msg;
    $('status').className = 'status' + (warn ? ' warn' : '');
  }

  function fetchWithTimeout(url, ms) {
    var opts = { cache: 'no-store' }; // always ask the server, never HTTP cache
    if (typeof AbortController === 'undefined') return fetch(url, opts);
    var ctrl = new AbortController();
    var timer = setTimeout(function () { ctrl.abort(); }, ms || 9000);
    opts.signal = ctrl.signal;
    return fetch(url, opts).then(function (r) {
      clearTimeout(timer); return r;
    }, function (e) { clearTimeout(timer); throw e; });
  }
  function readCache(c) {
    try {
      var raw = JSON.parse(localStorage.getItem(cacheKey(c)) || 'null');
      if (!raw) return null;
      var f = raw.forecast || raw; // migrate legacy raw-forecast cache
      if (raw.fetchedAt && !f.fetchedAt) f.fetchedAt = raw.fetchedAt;
      return f && f.current && f.daily ? f : null;
    } catch (e) { return null; }
  }
  function setSyncUi(meta, msg, warn) {
    currentSyncMeta = meta;
    if (msg) setStatus(msg, warn);
    var btn = $('refreshBtn');
    if (btn) { btn.disabled = !!meta.syncing; btn.textContent = meta.syncing ? '↻ Syncing…' : '↻ Refresh'; }
    if (forecast) pushWidget(forecast, meta);
    if (window.ochagwuDesktop && window.ochagwuDesktop.setSyncState)
      window.ochagwuDesktop.setSyncState(meta);
  }
  function scheduleRetry() {
    clearTimeout(retryTimer);
    var wait = Math.max(1000, nextRetryAt - Date.now());
    retryTimer = setTimeout(function () { load('retry'); }, wait);
  }
  // Second source: cached per place (MET terms: do not poll before expiry;
  // 30 min minimum here, longer if the Expires header says so).
  function loadSecond(c, seq) {
    var key = 'ow-met-' + c.lat.toFixed(3) + ',' + c.lon.toFixed(3);
    second = { status: 'loading', data: null, key: key };
    if (forecast) renderCompare(forecast);
    var cached = null;
    try { cached = JSON.parse(localStorage.getItem(key) || 'null'); } catch (e) { cached = null; }
    if (cached && cached.data && cached.expiresAt > Date.now()) {
      second = { status: 'ok', data: cached.data, key: key };
      if (forecast && seq === loadSeq) renderCompare(forecast);
      return;
    }
    fetchWithTimeout(W.buildMetUrl(c), 9000).then(function (r) {
      if (!r.ok) throw new Error('MET Norway HTTP ' + r.status);
      var expires = Date.parse(r.headers.get('expires') || '');
      return r.json().then(function (data) { return { data: data, expires: expires }; });
    }).then(function (res) {
      var parsed = W.parseMet(res.data);
      var until = Math.max(isNaN(res.expires) ? 0 : res.expires, Date.now() + 30 * 60000);
      try { localStorage.setItem(key, JSON.stringify({ data: parsed, expiresAt: until })); } catch (e) { /* full */ }
      if (seq !== loadSeq) return;
      second = { status: 'ok', data: parsed, key: key };
      if (forecast) renderCompare(forecast);
    }).catch(function () {
      if (seq !== loadSeq) return;
      // Graceful failure: app keeps working on Open-Meteo alone. A stale
      // cached MET value is better than none, and is labelled by its time.
      second = cached && cached.data
        ? { status: 'ok', data: cached.data, key: key }
        : { status: 'unavailable', data: null, key: key };
      if (forecast) renderCompare(forecast);
    });
  }
  function loadAir(c, seq) {
    air = null;
    fetchWithTimeout(W.buildAirUrl(c), 9000).then(function (r) {
      if (!r.ok) throw new Error('air HTTP ' + r.status);
      return r.json();
    }).then(function (data) {
      if (seq !== loadSeq) return;
      air = W.parseAir(data);
      if (forecast) { renderAir(); renderAlerts(forecast); }
    }).catch(function () {
      if (seq !== loadSeq) return;
      air = null; // air panel simply stays hidden; forecast unaffected
      if (forecast) renderAir();
    });
  }

  function load(reason) {
    reason = reason || 'open';
    var c = place;
    var placeKey = c.lat.toFixed(3) + ',' + c.lon.toFixed(3);
    if (syncing && placeKey === lastPlaceKey) return; // one sync at a time
    lastPlaceKey = placeKey;
    var seq = ++loadSeq;
    syncing = true;
    $('hero').hidden = false;
    showBanner('heroBanner', LM.candidatesFor(c), c);
    // Show cache immediately ONLY as labelled stale fallback while the
    // server sync runs; fresh data replaces it in both app and widget.
    var cachedFirst = readCache(c);
    var sameForecast = forecast && forecast.city &&
      Math.abs(forecast.city.lat - c.lat) < 0.001 && Math.abs(forecast.city.lon - c.lon) < 0.001;
    if (cachedFirst && !sameForecast) {
      var cm = W.syncState(cachedFirst, { syncing: true, failed: true });
      render(cachedFirst, '↻ Syncing with server for ' + W.placeLabel(c) +
        '… showing saved data meanwhile (stale until sync finishes).', true, cm);
    } else if (forecast && sameForecast) {
      setSyncUi(W.syncState(forecast, { syncing: true }),
        '↻ Syncing with server for ' + W.placeLabel(c) + '…');
    } else {
      setSyncUi({ syncing: true, stale: true, label: 'Syncing with server…' },
        '↻ Syncing with server for ' + W.placeLabel(c) + '…');
    }
    loadSecond(c, seq);
    loadAir(c, seq);
    fetchWithTimeout(W.buildUrl(c), 12000).then(function (r) {
      if (!r.ok) {
        var err = new Error('weather server HTTP ' + r.status);
        err.status = r.status;
        err.retryAfter = Number(r.headers && r.headers.get('retry-after')) || 0;
        throw err;
      }
      return r.json();
    }).then(function (data) {
      if (seq !== loadSeq) return;
      var f = W.parseForecast(data, c);
      f.fetchedAt = new Date().toISOString();
      syncing = false; syncFailures = 0; nextRetryAt = 0;
      clearTimeout(retryTimer);
      lastSyncAt = Date.parse(f.fetchedAt);
      try { localStorage.setItem(cacheKey(c), JSON.stringify(f)); } catch (e) { /* full */ }
      var meta = W.syncState(f);
      render(f, '✅ Synced with server for ' + c.name + ' at ' +
        f.fetchedAt.slice(11, 16) + ' UTC · auto-sync every 10 minutes.', false, meta);
      setSyncUi(meta);
      syncNative();
    }).catch(function (err) {
      if (seq !== loadSeq) return;
      syncing = false;
      syncFailures++;
      var backoff = W.syncBackoffMs(syncFailures, err.retryAfter);
      nextRetryAt = Date.now() + backoff;
      scheduleRetry();
      var cached = readCache(c);
      var retryMsg = ' Retrying automatically in ' + Math.round(backoff / 60000) + ' min.';
      if (cached) {
        var meta2 = W.syncState(cached, { failed: true });
        render(cached, '⚠ Stale saved data — server sync failed (' + err.message +
          '). This is NOT current weather.' + retryMsg, true, meta2);
        setSyncUi(meta2);
      } else {
        $('hourlyCard').hidden = $('dailyCard').hidden = $('rainCard').hidden = true;
        $('empty').hidden = false;
        $('emptyMsg').textContent = 'We could not reach the weather server for ' + c.name +
          ' (' + err.message + '). Check your connection — sync retries automatically.' + retryMsg;
        setSyncUi({ syncing: false, stale: true, failed: true, label: 'Stale — no saved data' },
          '⚠️ No forecast for ' + c.name + ' yet.' + retryMsg, true);
      }
    });
  }
  function syncWeather(reason) {
    reason = reason || 'periodic';
    if (syncing) return;
    if (reason !== 'manual' && reason !== 'location' && reason !== 'online' &&
        Date.now() < nextRetryAt) return; // respect API backoff / Retry-After
    if (reason === 'online') { syncFailures = 0; nextRetryAt = 0; }
    if (!W.shouldSync(lastSyncAt, Date.now(), reason)) return;
    load(reason);
  }
  window.ochagwuSyncWeather = syncWeather;

  function syncNative() {
    var payload = JSON.stringify({ settings: settings, place: place });
    if (window.OchagwuNative && window.OchagwuNative.setSettings) {
      try { window.OchagwuNative.setSettings(payload); } catch (e) { /* bridge absent */ }
    }
  }
  function saveSettings() {
    localStorage.setItem('ow-settings', JSON.stringify(settings));
    syncNative();
    var on = Object.keys(settings).filter(function (k) { return settings[k]; });
    $('setStatus').textContent = on.length
      ? 'On: ' + on.join(', ') + ' for ' + place.name + '. Tap “Enable notifications” once to allow permission.'
      : 'All notifications off.';
  }
  [['setMorning', 'morning'], ['setNight', 'night'], ['setExtreme', 'extreme'], ['setQuake', 'quake'], ['setStorm', 'storm']]
    .forEach(function (pair) {
      var el = $(pair[0]);
      el.checked = !!settings[pair[1]];
      el.addEventListener('change', function () { settings[pair[1]] = el.checked; saveSettings(); });
    });
  // One notification route for every platform: Windows desktop uses a
  // native toast (web Notification has no prompt in Neutralino), Android
  // uses its bridge, browsers use the web Notification API.
  function notifyUser(title, body) {
    if (window.ochagwuDesktop && window.ochagwuDesktop.notify)
      return window.ochagwuDesktop.notify(title, body);
    if ('Notification' in window && Notification.permission === 'granted') {
      try { new Notification(title, { body: body }); return Promise.resolve(true); }
      catch (e) { return Promise.resolve(false); }
    }
    return Promise.resolve(false);
  }
  $('enableBtn').addEventListener('click', function () {
    if (window.ochagwuDesktop && window.ochagwuDesktop.notify) {
      // Windows: no web permission prompt exists — enable = native toast.
      // Send a real test toast so Isaac can see it working immediately.
      window.ochagwuDesktop.testNotification().then(function (ok) {
        $('setStatus').textContent = ok
          ? '✅ Windows notifications ON — a test notification was just sent. Alerts you switch on above will arrive as Windows notifications, even in widget/tray mode. If you did not see it, check Windows Settings → System → Notifications (and Focus/Do not disturb).'
          : '⚠️ Windows notification could not be sent — check Windows Settings → System → Notifications for this app, then tap Enable again.';
      });
    } else if (window.OchagwuNative && window.OchagwuNative.requestPermission) {
      window.OchagwuNative.requestPermission();
      $('setStatus').textContent = 'Permission requested — allow notifications so alerts can reach you.';
    } else if ('Notification' in window) {
      Notification.requestPermission().then(function (p) {
        $('setStatus').textContent = p === 'granted'
          ? '✅ Notifications allowed in this browser. In the Android app they also work in the background.'
          : 'Notifications not allowed (' + p + ') — enable them in browser/app settings to get alerts.';
        if (p === 'granted' && forecast && settings.night && !settings.morning) {
          var m = W.nightSummary(forecast);
          notifyUser(m.title, m.body);
        } else if (p === 'granted' && forecast && settings.morning) {
          var m = W.morningSummary(forecast);
          notifyUser(m.title, m.body);
        }
      });
    } else {
      $('setStatus').textContent = 'This browser does not support notifications — use the Android app for background alerts.';
    }
    saveSettings();
  });

  var testBtn = $('testNotifyBtn');
  if (testBtn) testBtn.addEventListener('click', function () {
    if (window.ochagwuDesktop && window.ochagwuDesktop.testNotification) {
      window.ochagwuDesktop.testNotification().then(function (ok) {
        $('setStatus').textContent = ok
          ? '✅ Test notification sent — check the Windows notification area (bottom-right / bell).'
          : '⚠️ Test notification could not be sent — check Windows Settings → System → Notifications.';
      });
    } else if ('Notification' in window) {
      Notification.requestPermission().then(function (perm) {
        if (perm === 'granted') { notifyUser(document.title.split('—')[0].trim(), 'Test notification — alerts are working.'); $('setStatus').textContent = '✅ Test notification sent.'; }
        else $('setStatus').textContent = 'Notifications not allowed (' + perm + ') — enable them in browser/app settings.';
      });
    } else if (window.OchagwuNative && window.OchagwuNative.requestPermission) {
      window.OchagwuNative.requestPermission();
      $('setStatus').textContent = 'Permission requested — allow notifications so alerts can reach you.';
    } else {
      $('setStatus').textContent = 'Notifications are not supported here.';
    }
  });
  $('search').addEventListener('input', renderSearch);
  $('refreshBtn').addEventListener('click', function () { load('manual'); });
  // Float: user-enabled operable floating window (Android freeform).
  // Only shown in the Android app; never auto-enters on minimize.
  if (window.OchagwuNative && window.OchagwuNative.floatWindow) {
    $('floatBtn').hidden = false;
    $('floatBtn').addEventListener('click', function () {
      var ok = false;
      try { ok = window.OchagwuNative.floatWindow(); } catch (e) { ok = false; }
      if (!ok) $('status').textContent = 'Floating window is not supported on this device — split-screen still works from Recents.';
    });
  }
  $('retryBtn').addEventListener('click', function () { load('manual'); });
  $('unitBtn').textContent = '°' + unit;
  $('unitBtn').addEventListener('click', function () {
    unit = unit === 'C' ? 'F' : 'C';
    localStorage.setItem('ow-unit', unit);
    $('unitBtn').textContent = '°' + unit;
    if (forecast) render(forecast, $('status').textContent, $('status').className.indexOf('warn') !== -1, currentSyncMeta);
  });

  $('favBtn').addEventListener('click', function () {
    favourites = W.toggleFavourite(favourites, place, 12);
    try { localStorage.setItem('ow-favourites', JSON.stringify(favourites)); } catch (e) { /* full */ }
    renderFavourites();
  });


  // ---- Location: GPS auto-pickup on every opening (once allowed) ----
  // Isaac, 25 Dec 2026: pick up the device GPS automatically — do not
  // blindly reuse the previous/manual place. Manual search/browse and
  // favourites still work and win for the rest of the session; if GPS
  // is denied/unavailable we fall back to the saved/manual place.
  function locationStatus(msg) { var el = $('status'); if (el) el.textContent = msg; }
  // Permission asked ONCE, remembered persistently (Neutralino.storage on
  // Windows survives restarts/origin changes; localStorage elsewhere).
  var rememberedGps = null;
  try { rememberedGps = JSON.parse(localStorage.getItem('ow-last-gps') || 'null'); } catch (e) {}
  function locStateSet(state, coords) {
    try { localStorage.setItem('ow-location-asked', state); } catch (e) {}
    if (coords) {
      rememberedGps = coords;
      try { localStorage.setItem('ow-last-gps', JSON.stringify(coords)); } catch (e) {}
    }
    if (window.ochagwuDesktop && window.ochagwuDesktop.setLocationState)
      window.ochagwuDesktop.setLocationState({ state: state, coords: rememberedGps });
  }
  function useMyLocation(done, opts) {
    opts = opts || {};
    function fallback(msg) {
      locationStatus(msg);
      if (opts.loadFallback) load('open'); // saved/manual place, never a blank app
      if (done) done(false);
    }
    if (!navigator.geolocation) {
      fallback('Location is not available on this device — showing your saved place. Search any city or town, or tap your country below.');
      return;
    }
    locationStatus('📍 Picking up your device location (GPS)… allow location access if asked.');
    navigator.geolocation.getCurrentPosition(function (pos) {
      var lat = pos.coords.latitude, lon = pos.coords.longitude;
      var near = W.nearestPlace(lat, lon);
      locStateSet('granted', { lat: lat, lon: lon });
      if (opts.auto && manualOverride) { if (done) done(false); return; }
      if (near && near.place) {
        // Far from every listed city (e.g. Bauchi): forecast the exact
        // GPS coordinates, never a distant city's weather.
        var tz = near.place.timezone;
        try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || tz; } catch (e) {}
        selectPlace({ name: 'My location', admin1: 'near ' + near.place.name,
          country: near.place.country, emoji: '📍', lat: lat, lon: lon, timezone: tz }, 'gps');
        locationStatus('📍 Precise GPS location picked up automatically — showing weather for exactly where you are (nearest listed place: ' +
          near.place.name + ', ' + Math.round(near.distanceKm) + ' km away).');
        if (done) done(true);
      } else {
        fallback('Could not match your GPS location — showing your saved place. Please choose below if needed.');
      }
    }, function (err) {
      if (opts.auto && rememberedGps && rememberedGps.lat != null) {
        // No prompt loop, never fake a fresh fix: last exact GPS place,
        // clearly labelled, until a fresh fix succeeds.
        var near2 = W.nearestPlace(rememberedGps.lat, rememberedGps.lon);
        selectPlace({ name: 'My location', admin1: near2 && near2.place ? 'near ' + near2.place.name : '',
          country: near2 && near2.place ? near2.place.country : '', emoji: '📍',
          lat: rememberedGps.lat, lon: rememberedGps.lon,
          timezone: Intl.DateTimeFormat().resolvedOptions().timeZone }, 'gps-remembered');
        locationStatus('📍 Showing your remembered exact location — fresh GPS was unavailable this opening (check Windows Settings → Privacy → Location is ON for this app). Tap “Use my location” to retry.');
        if (done) done(true);
        return;
      }
      if (err && err.code === 1) { // permission denied: remember, manual still works
        locStateSet('denied');
        fallback('Location access was not allowed — showing your saved place. Search any city or town, tap your country, or tap “Use my location” to try again.');
        if (!opts.auto) { var s = $('search'); if (s) { s.scrollIntoView({ behavior: 'smooth', block: 'center' }); s.focus(); } }
      } else { // timeout/unavailable: keep permission, retry next opening
        fallback('GPS could not get a fix right now — showing your saved place. Tap “Use my location” to retry, or choose manually below.');
      }
    }, { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 });
  }


  // ---- Premium: $1.99 ONE-TIME (Isaac, 25 Dec 2026 — never a subscription) ----
  function isPremium() {
    try {
      if (localStorage.getItem('ow-premium') === 'yes') return true;
      var trial = +localStorage.getItem('ow-premium-trial') || 0;
      return trial && (Date.now() - trial) < 7 * 24 * 3600 * 1000;
    } catch (e) { return false; }
  }
  function premiumCard(title, body) {
    return '<div style="background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.18);border-radius:16px;padding:16px;margin:10px 0"><h4 style="margin:0 0 8px">' + title + '</h4>' + body + '</div>';
  }
  function renderPremium() {
    if ($('premiumBox')) $('premiumBox').remove();
    var box = document.createElement('section');
    box.id = 'premiumBox'; box.className = 'card';
    box.style.cssText = 'margin:16px 0;padding:20px;border-radius:22px;background:linear-gradient(160deg,#1e1b4b,#312e81 55%,#7c2d12);color:#fff';
    var premium = isPremium();
    var head = '<h3 style="margin:0">👑 OCHAGWU Premium</h3><p style="line-height:1.55">' +
      (premium ? 'Premium is active — enjoy every feature below. Thank you for supporting Isaac Ochagwu Ijachi 💛'
               : 'Go beyond basic weather: plan trips 16 days ahead, compare your favourite places live, get a personal best-day planner, premium themes and a shareable weather report.') + '</p>';
    if (!premium) {
      box.innerHTML = head +
        premiumCard('🔒 16-day extended outlook', 'See more than double the free forecast — plan travel, events and farming weeks ahead.') +
        premiumCard('🔒 Compare favourite places live', 'Your saved places side by side: temperature, rain chance and conditions at a glance.') +
        premiumCard('🔒 Best-day planner', 'We score the next 16 days and tell you the best day for your outing, trip or event.') +
        premiumCard('🔒 Premium themes + weather report', 'Sunset, Ocean and Midnight themes, plus a beautiful shareable report for family and friends.') +
        '<button id="trialBtn" style="width:100%;padding:15px;border:0;border-radius:14px;background:#f5a623;font-weight:900;font-size:16px;cursor:pointer">Start 7-day FREE Premium trial</button>' +
        '<p style="font-size:13px;opacity:.9">After the trial, Premium is <b>$1.99 one-time</b> via Microsoft Store — pay once, yours forever. No subscription, ever.</p>';
      var hero = $('hero'); hero.parentNode.insertBefore(box, hero.nextSibling);
      $('trialBtn').addEventListener('click', function () {
        try { localStorage.setItem('ow-premium-trial', String(Date.now())); } catch (e) {}
        renderPremium(); loadPremiumData();
      });
      return;
    }
    box.innerHTML = head +
      '<div id="prem16">' + premiumCard('📅 16-day extended outlook', 'Loading…') + '</div>' +
      '<div id="premCompare">' + premiumCard('🌍 Compare favourite places live', 'Loading…') + '</div>' +
      '<div id="premBest">' + premiumCard('🏆 Best-day planner', 'Loading…') + '</div>' +
      premiumCard('🎨 Premium themes',
        '<button data-theme="sunset" class="premTheme" style="padding:10px 14px;margin:4px;border:0;border-radius:999px;font-weight:800;cursor:pointer">🌅 Sunset</button>' +
        '<button data-theme="ocean" class="premTheme" style="padding:10px 14px;margin:4px;border:0;border-radius:999px;font-weight:800;cursor:pointer">🌊 Ocean</button>' +
        '<button data-theme="midnight" class="premTheme" style="padding:10px 14px;margin:4px;border:0;border-radius:999px;font-weight:800;cursor:pointer">🌙 Midnight</button>' +
        '<button data-theme="" class="premTheme" style="padding:10px 14px;margin:4px;border:0;border-radius:999px;font-weight:800;cursor:pointer">↩ Default</button>') +
      '<button id="shareReport" style="width:100%;padding:14px;border:0;border-radius:14px;background:#f5a623;font-weight:900;cursor:pointer">📤 Share my weather report</button>';
    var hero2 = $('hero'); hero2.parentNode.insertBefore(box, hero2.nextSibling);
    Array.prototype.forEach.call(box.querySelectorAll('.premTheme'), function (b) {
      b.addEventListener('click', function () {
        var t = b.getAttribute('data-theme');
        document.body.style.background = t === 'sunset' ? 'linear-gradient(180deg,#431407,#9a3412,#f59e0b)'
          : t === 'ocean' ? 'linear-gradient(180deg,#082f49,#0369a1,#38bdf8)'
          : t === 'midnight' ? 'linear-gradient(180deg,#020617,#1e293b,#334155)' : '';
        try { localStorage.setItem('ow-theme', t); } catch (e) {}
      });
    });
    $('shareReport').addEventListener('click', function () {
      var text = '👑 OCHAGWU World Weather report\n' + (forecast ? W.placeLabel(forecast.city) + ': ' +
        W.fmtTemp(forecast.current.temp, unit) + ', ' + W.describe(forecast.current.code, forecast.current.isDay).label +
        '\nToday H ' + W.fmtTemp(forecast.daily[0].max, unit) + ' · L ' + W.fmtTemp(forecast.daily[0].min, unit) +
        ' · Rain ' + (forecast.daily[0].rainChance == null ? '—' : forecast.daily[0].rainChance + '%') : place.name) +
        '\nAlways check your weather before you step out! — Isaac Ochagwu Ijachi';
      if (navigator.share) navigator.share({ title: 'OCHAGWU World Weather', text: text }).catch(function () {});
      else if (navigator.clipboard) { navigator.clipboard.writeText(text); locationStatus('📋 Weather report copied — paste it anywhere to share.'); }
    });
  }
  function loadPremiumData() {
    if (!isPremium() || !$('prem16')) return;
    var url = 'https://api.open-meteo.com/v1/forecast?latitude=' + place.lat + '&longitude=' + place.lon +
      '&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,wind_gusts_10m_max&timezone=auto&forecast_days=16';
    fetch(url).then(function (r) { return r.json(); }).then(function (d) {
      if (!$('prem16') || !d.daily) return;
      var rows = d.daily.time.map(function (date, i) {
        return '<div style="display:flex;justify-content:space-between;padding:6px 0;border-bottom:1px solid rgba(255,255,255,.12)"><span>' +
          dateLabel(date) + '</span><span>' + W.describe(d.daily.weather_code[i], 1).icon + ' ' +
          W.fmtTemp(d.daily.temperature_2m_min[i], unit) + ' – ' + W.fmtTemp(d.daily.temperature_2m_max[i], unit) +
          ' · 💧' + (d.daily.precipitation_probability_max[i] == null ? '—' : d.daily.precipitation_probability_max[i] + '%') + '</span></div>';
      }).join('');
      $('prem16').innerHTML = premiumCard('📅 16-day extended outlook — ' + esc(place.name), rows);
      var best = 0, bestScore = -1e9;
      d.daily.time.forEach(function (date, i) {
        var score = 100 - (d.daily.precipitation_probability_max[i] || 0) - Math.abs(27 - d.daily.temperature_2m_max[i]) * 2 - Math.max(0, (d.daily.wind_gusts_10m_max[i] || 0) - 35);
        if (score > bestScore) { bestScore = score; best = i; }
      });
      $('premBest').innerHTML = premiumCard('🏆 Best-day planner',
        '<p style="line-height:1.55">Best day in the next 16 for an outing in <b>' + esc(place.name) + '</b>: <b>' +
        dayName(d.daily.time[best], best) + ' ' + dateLabel(d.daily.time[best]) + '</b> — ' +
        W.describe(d.daily.weather_code[best], 1).label + ', up to ' + W.fmtTemp(d.daily.temperature_2m_max[best], unit) +
        ', rain chance ' + (d.daily.precipitation_probability_max[best] == null ? '—' : d.daily.precipitation_probability_max[best] + '%') +
        '. Plan it, dress right, enjoy! 🎉</p>');
    }).catch(function () { if ($('prem16')) $('prem16').innerHTML = premiumCard('📅 16-day extended outlook', 'Could not load — check connection and refresh.'); });
    var favs = favourites.slice(0, 5);
    if (!favs.length) { $('premCompare').innerHTML = premiumCard('🌍 Compare favourite places live', 'Save favourite places with ☆ and they will appear here side by side.'); return; }
    Promise.all(favs.map(function (f) {
      return fetch('https://api.open-meteo.com/v1/forecast?latitude=' + f.lat + '&longitude=' + f.lon +
        '&current=temperature_2m,weather_code&daily=precipitation_probability_max&timezone=auto&forecast_days=1')
        .then(function (r) { return r.json(); }).then(function (d) { return { f: f, d: d }; }).catch(function () { return { f: f, d: null }; });
    })).then(function (res) {
      if (!$('premCompare')) return;
      $('premCompare').innerHTML = premiumCard('🌍 Compare favourite places live', res.map(function (x) {
        return '<div style="display:flex;justify-content:space-between;padding:6px 0;border-bottom:1px solid rgba(255,255,255,.12)"><span>' +
          esc(x.f.name) + '</span><span>' + (x.d && x.d.current ? W.describe(x.d.current.weather_code, 1).icon + ' ' +
          W.fmtTemp(x.d.current.temperature_2m, unit) + ' · 💧' + (x.d.daily.precipitation_probability_max[0] == null ? '—' : x.d.daily.precipitation_probability_max[0] + '%') : 'unavailable') + '</span></div>';
      }).join(''));
    });
  }
  function showWelcomeBanner() {
    if ($('welcomeBanner')) return;
    var h = new Date().getHours();
    var greet = h < 12 ? 'Good morning' : (h < 17 ? 'Good afternoon' : 'Good evening');
    var lines = [
      'Always check your weather before you step out — a prepared day is a beautiful day.',
      'Rain or sunshine, we have got you covered. Enjoy your day!',
      'Plan smart, dress right, and let the sky never surprise you.',
      'Thank you for starting your day with us. Stay safe and stay shining!'
    ];
    var line = lines[new Date().getDate() % lines.length];
    var card = document.createElement('div');
    card.id = 'welcomeBanner';
    card.style.cssText = 'margin:14px 0;padding:18px 20px;border-radius:20px;background:linear-gradient(135deg,#f5a623,#ff7a59);color:#111827;box-shadow:0 12px 30px rgba(245,166,35,.35)';
    card.innerHTML = '<div style="font-size:20px;font-weight:900">👋 ' + greet + ', welcome to OCHAGWU World Weather!</div>' +
      '<div style="margin-top:6px;line-height:1.55">We are glad you are here. This is your trusted weather companion, anywhere on Earth. ' + line + '</div>' +
      '<div style="margin-top:8px;font-size:13px;font-weight:700">With love, Isaac Ochagwu Ijachi 💛</div>';
    var search = $('search');
    if (search && search.parentNode) search.parentNode.insertBefore(card, search);
    else document.body.insertBefore(card, document.body.firstChild);
  }
  function startLocation() {
    var asked = null; try { asked = localStorage.getItem('ow-location-asked'); } catch (e) {}
    // "Use my location" button beside search, always available (manual retry).
    var search = $('search');
    if (search && !$('locBtn')) {
      var btn = document.createElement('button');
      btn.id = 'locBtn'; btn.type = 'button'; btn.textContent = '📍 Use my location';
      btn.style.cssText = 'margin:10px 0;padding:12px 18px;border:0;border-radius:999px;background:#f5a623;color:#111827;font-weight:800;cursor:pointer;font-size:15px';
      btn.addEventListener('click', function () { useMyLocation(); });
      search.parentNode.insertBefore(btn, search.nextSibling);
    }
    // GPS auto-pickup: permission already granted (remembered, or the
    // browser Permissions API says so) -> fresh GPS fix on EVERY opening,
    // not the blind previous/manual place. Saved place loads only as
    // fallback if GPS fails. Denied/manual choice is respected (no nag
    // prompt) and the button above can retry any time.
    if (window.ochagwuDesktop && window.ochagwuDesktop.getLocationState) {
      window.ochagwuDesktop.getLocationState().then(function (st) {
        if (st && st.coords) rememberedGps = st.coords;
        if (st && st.state === 'granted') useMyLocation(null, { auto: true, loadFallback: true });
        else if (st && (st.state === 'denied' || st.state === 'manual')) load('open'); // never re-prompt
        else if (asked === 'granted') useMyLocation(null, { auto: true, loadFallback: true });
        else if (asked === 'denied' || asked === 'manual') load('open');
        else if (!hadSavedPlace) showLocationPrompt(); // first run only
        else load('open');
      }).catch(function () { load('open'); });
      return;
    }
    if (asked === 'granted') { useMyLocation(null, { auto: true, loadFallback: true }); return; }
    if (navigator.permissions && navigator.permissions.query) {
      navigator.permissions.query({ name: 'geolocation' }).then(function (st) {
        if (st.state === 'granted') useMyLocation(null, { auto: true, loadFallback: true });
        else if (st.state === 'prompt' && !asked && !hadSavedPlace) showLocationPrompt();
        else load('open');
      }).catch(function () {
        if (!asked && !hadSavedPlace) showLocationPrompt(); else load('open');
      });
      return;
    }
    if (!asked && !hadSavedPlace) { showLocationPrompt(); return; }
    load('open'); // denied/manual/saved: fallback place, button retries GPS
  }
  function showLocationPrompt() {
    var overlay = document.createElement('div');
    overlay.id = 'locPrompt';
    overlay.style.cssText = 'position:fixed;inset:0;background:rgba(5,10,25,.72);display:flex;align-items:center;justify-content:center;z-index:9999;padding:20px';
    overlay.innerHTML = '<div style="background:#e8f0f6;color:#111827;max-width:420px;width:100%;border-radius:22px;padding:28px;text-align:center;box-shadow:0 24px 60px rgba(0,0,0,.4)">' +
      '<div style="font-size:44px">📍</div><h2 style="margin:10px 0">Welcome to OCHAGWU World Weather!</h2>' +
      '<p style="line-height:1.55">We are so glad you are here — enjoy your day, and always check your weather before you step out! Allow location access and we will automatically show the weather where you are, no need to search. Your location is only used to find your nearest forecast place.</p>' +
      '<button id="locAllow" style="width:100%;padding:15px;border:0;border-radius:14px;background:#f5a623;font-weight:900;font-size:16px;cursor:pointer">Allow location access</button>' +
      '<button id="locManual" style="width:100%;padding:13px;margin-top:10px;border:1px solid #c3d2de;border-radius:14px;background:#eef4f8;font-weight:700;cursor:pointer">Choose my location myself</button>' +
      '<p style="color:#6b7280;font-size:13px">Developed by Isaac Ochagwu Ijachi</p></div>';
    document.body.appendChild(overlay);
    $('locAllow').addEventListener('click', function () { overlay.remove(); useMyLocation(null, { loadFallback: true }); });
    $('locManual').addEventListener('click', function () {
      locStateSet('manual');
      manualOverride = true;
      overlay.remove();
      load('open');
      locationStatus('Please select your location below. Search any city or town, or tap your country.');
      var s2 = $('search'); if (s2) { s2.scrollIntoView({behavior:'smooth', block:'center'}); s2.focus(); }
    });
  }

  // ---- Christmas seasonal theme: Dec 1-27 only, auto-off Dec 28 ----
  // Decoration only (banner + falling snow + festive colours via
  // body.christmas); forecast data, alerts and settings are untouched.
  // Re-checked hourly so an app left open switches itself off on 28 Dec.
  function applyChristmasTheme() {
    var theme = W.christmasTheme(new Date());
    var banner = $('christmasBanner');
    var snow = $('christmasSnow');
    if (!theme.active) {
      document.body.classList.remove('christmas');
      if (banner) banner.remove();
      if (snow) snow.remove();
      return;
    }
    document.body.classList.add('christmas');
    if (!banner) {
      banner = document.createElement('div');
      banner.id = 'christmasBanner';
      banner.className = 'christmas-banner';
      banner.setAttribute('role', 'status');
      var header = document.querySelector('header');
      if (header && header.parentNode) header.parentNode.insertBefore(banner, header.nextSibling);
      else document.body.appendChild(banner);
    }
    banner.textContent = theme.message;
    var reduced = window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!snow && !reduced) {
      snow = document.createElement('div');
      snow.id = 'christmasSnow';
      snow.className = 'christmas-snow';
      snow.setAttribute('aria-hidden', 'true');
      for (var i = 0; i < 60; i++) {
        var flake = document.createElement('span');
        flake.textContent = '❄';
        flake.style.left = (Math.random() * 100) + '%';
        flake.style.fontSize = (10 + Math.random() * 14) + 'px';
        flake.style.animationDuration = (7 + Math.random() * 9) + 's';
        flake.style.animationDelay = (-Math.random() * 12) + 's';
        flake.style.opacity = String(0.45 + Math.random() * 0.55);
        snow.appendChild(flake);
      }
      document.body.appendChild(snow);
    }
  }
  applyChristmasTheme();
  setInterval(applyChristmasTheme, 60 * 60 * 1000);

  // Automatic server sync triggers (full app + widget share this data).
  window.addEventListener('focus', function () { syncWeather('focus'); });
  window.addEventListener('pageshow', function () { syncWeather('show'); });
  window.addEventListener('online', function () { syncWeather('online'); });
  window.addEventListener('ochagwu:show', function () { syncWeather('show'); });
  document.addEventListener('visibilitychange', function () {
    if (!document.hidden) syncWeather('show');
  });
  setInterval(function () {
    syncWeather('periodic'); // due-check every minute; fetches every 10 min
    if (forecast && !syncing) {
      var meta = W.syncState(forecast, { failed: !!(currentSyncMeta && currentSyncMeta.failed) });
      if (meta.stale !== !!(currentSyncMeta && currentSyncMeta.stale))
        setSyncUi(meta); // stale badge ages honestly between syncs
    }
  }, 60 * 1000);

  renderPicker();
  renderFavourites();
  showWelcomeBanner();
  renderPremium();
  loadPremiumData();
  saveSettings();
  startLocation(); // GPS auto-pickup first; saved/manual place is fallback

  // Web good-night: while this page stays open, fire once at 21:00 browser-local
  // time (Android app does this in the background in the place's timezone).
  setInterval(function () {
    if (!settings.night || !forecast) return;
    if (!(window.ochagwuDesktop && window.ochagwuDesktop.notify) &&
        !('Notification' in window && Notification.permission === 'granted')) return;
    var now = new Date();
    if (now.getHours() !== 21 || now.getMinutes() > 4) return;
    var key = 'ow-night-sent-' + now.toISOString().slice(0, 10);
    if (localStorage.getItem(key)) return;
    localStorage.setItem(key, '1');
    var m = W.nightSummary(forecast);
    notifyUser(m.title, m.body);
  }, 60000);
})();
