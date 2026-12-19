// OCHAGWU World Weather UI — worldwide search (Open-Meteo geocoding) +
// country -> major cities browse, live forecast, offline cache, opt-in alerts.
(function () {
  'use strict';
  var W = window.WeatherCore;
  var $ = function (id) { return document.getElementById(id); };
  var unit = localStorage.getItem('ow-unit') || 'C';
  var place = null;
  try { place = JSON.parse(localStorage.getItem('ow-place') || 'null'); } catch (e) { place = null; }
  if (!place || !place.name || typeof place.lat !== 'number') {
    place = W.citiesOf('Nigeria').filter(function (c) { return c.name === 'Lagos'; })[0] || W.allCities()[0];
  }
  var openCountry = place.country || 'Nigeria';
  var forecast = null;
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

  function selectPlace(p) {
    place = p; if (p.country) openCountry = p.country;
    localStorage.setItem('ow-place', JSON.stringify(p));
    renderPicker(); syncNative(); load();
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

  function render(f, note, warn) {
    forecast = f;
    var c = f.current, d = W.describe(c.code, c.isDay), today = f.daily[0];
    document.body.classList.toggle('night', c.isDay === 0);
    $('hero').hidden = $('hourlyCard').hidden = $('dailyCard').hidden = false;
    $('empty').hidden = true;
    $('cityName').textContent = W.placeLabel(f.city);
    $('updated').textContent = 'Local time ' + timeOf(c.time) + ' · ' + dateLabel(c.time.slice(0, 10)) +
      (f.timezone ? ' · ' + f.timezone : '');
    $('temp').textContent = W.fmtTemp(c.temp, unit);
    $('condIcon').textContent = d.icon;
    $('cond').textContent = d.label + ' · feels like ' + W.fmtTemp(c.feelsLike, unit);
    $('hilo').textContent = 'H ' + W.fmtTemp(today.max, unit) + ' · L ' + W.fmtTemp(today.min, unit) +
      ' · Rain chance ' + (today.rainChance == null ? '—' : today.rainChance + '%');
    $('advice').innerHTML = W.advice(f).map(function (a) { return '<li>' + esc(a) + '</li>'; }).join('');
    var details = [
      ['💧 Humidity', c.humidity == null ? '—' : Math.round(c.humidity) + '%'],
      ['💨 Wind', Math.round(c.windKph) + ' km/h ' + W.compass(c.windDir)],
      ['🌡️ Pressure', c.pressure == null ? '—' : Math.round(c.pressure) + ' hPa'],
      ['☀️ UV max', today.uvMax == null ? '—' : today.uvMax.toFixed(1) + ' ' + W.uvLabel(today.uvMax)],
      ['🌅 Sunrise', timeOf(today.sunrise)],
      ['🌇 Sunset', timeOf(today.sunset)]
    ];
    $('details').innerHTML = details.map(function (x) {
      return '<div class="detail"><div class="k">' + x[0] + '</div><div class="v">' + x[1] + '</div></div>';
    }).join('');
    $('hourly').innerHTML = f.hourly.map(function (h, i) {
      var hd = W.describe(h.code, h.isDay);
      return '<div class="hour"><div class="t">' + (i === 0 ? 'Now' : timeOf(h.time)) +
        '</div><div class="i" title="' + hd.label + '">' + hd.icon + '</div><div class="temp">' +
        W.fmtTemp(h.temp, unit) + '</div><div class="rain">💧 ' +
        (h.rainChance == null ? '—' : h.rainChance + '%') + '</div></div>';
    }).join('');
    var lo = Math.min.apply(null, f.daily.map(function (x) { return x.min; }));
    var hi = Math.max.apply(null, f.daily.map(function (x) { return x.max; }));
    var span = Math.max(hi - lo, 1);
    $('daily').innerHTML = f.daily.map(function (x, i) {
      var xd = W.describe(x.code, 1);
      var left = ((x.min - lo) / span * 100).toFixed(1);
      var width = Math.max((x.max - x.min) / span * 100, 6).toFixed(1);
      return '<div class="day"><div class="d">' + dayName(x.date, i) + '<small>' + dateLabel(x.date) +
        ' · ' + xd.label + '</small></div><div class="i">' + xd.icon + '</div>' +
        '<div class="range"><span>' + W.fmtTemp(x.min, unit) + '</span><div class="bar"><i style="left:' +
        left + '%;width:' + width + '%"></i></div><span>' + W.fmtTemp(x.max, unit) + '</span></div>' +
        '<div class="rain">💧 ' + (x.rainChance == null ? '—' : x.rainChance + '%') + '</div></div>';
    }).join('');
    setStatus(note || '', warn);
    pushWidget(f);
  }
  function pushWidget(f) {
    try {
      var s = W.widgetSummary(f, unit);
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

  function load() {
    var c = place;
    $('hero').hidden = false;
    showBanner('heroBanner', LM.candidatesFor(c), c);
    setStatus('Fetching live weather for ' + W.placeLabel(c) + '…');
    fetch(W.buildUrl(c)).then(function (r) { return r.json(); }).then(function (data) {
      var f = W.parseForecast(data, c);
      try { localStorage.setItem(cacheKey(c), JSON.stringify(f)); } catch (e) { /* full */ }
      render(f, '✅ Live forecast for ' + c.name + ' (Open-Meteo, local timezone).');
      syncNative();
    }).catch(function (err) {
      var cached = null;
      try { cached = JSON.parse(localStorage.getItem(cacheKey(c)) || 'null'); } catch (e) { cached = null; }
      if (cached) {
        render(cached, '📴 Live update unavailable (' + err.message + ') — showing your last saved ' +
          c.name + ' forecast.', true);
      } else {
        $('hourlyCard').hidden = $('dailyCard').hidden = true;
        $('empty').hidden = false;
        $('emptyMsg').textContent = 'We could not reach the weather service for ' + c.name +
          ' (' + err.message + '). Check your connection and tap Try again — once a forecast loads, ' +
          'it is kept on this device for offline use.';
        setStatus('⚠️ No forecast for ' + c.name + ' yet.', true);
      }
    });
  }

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
  $('enableBtn').addEventListener('click', function () {
    if (window.OchagwuNative && window.OchagwuNative.requestPermission) {
      window.OchagwuNative.requestPermission();
      $('setStatus').textContent = 'Permission requested — allow notifications so alerts can reach you.';
    } else if ('Notification' in window) {
      Notification.requestPermission().then(function (p) {
        $('setStatus').textContent = p === 'granted'
          ? '✅ Notifications allowed in this browser. In the Android app they also work in the background.'
          : 'Notifications not allowed (' + p + ') — enable them in browser/app settings to get alerts.';
        if (p === 'granted' && forecast && settings.night && !settings.morning) {
          var m = W.nightSummary(forecast);
          new Notification(m.title, { body: m.body });
        } else if (p === 'granted' && forecast && settings.morning) {
          var m = W.morningSummary(forecast);
          new Notification(m.title, { body: m.body });
        }
      });
    } else {
      $('setStatus').textContent = 'This browser does not support notifications — use the Android app for background alerts.';
    }
    saveSettings();
  });

  $('search').addEventListener('input', renderSearch);
  $('refreshBtn').addEventListener('click', load);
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
  $('retryBtn').addEventListener('click', load);
  $('unitBtn').textContent = '°' + unit;
  $('unitBtn').addEventListener('click', function () {
    unit = unit === 'C' ? 'F' : 'C';
    localStorage.setItem('ow-unit', unit);
    $('unitBtn').textContent = '°' + unit;
    if (forecast) render(forecast, $('status').textContent, $('status').className.indexOf('warn') !== -1);
  });

  renderPicker();
  saveSettings();
  load();

  // Web good-night: while this page stays open, fire once at 21:00 browser-local
  // time (Android app does this in the background in the place's timezone).
  setInterval(function () {
    if (!settings.night || !forecast || !('Notification' in window) ||
        Notification.permission !== 'granted') return;
    var now = new Date();
    if (now.getHours() !== 21 || now.getMinutes() > 4) return;
    var key = 'ow-night-sent-' + now.toISOString().slice(0, 10);
    if (localStorage.getItem(key)) return;
    localStorage.setItem(key, '1');
    var m = W.nightSummary(forecast);
    new Notification(m.title, { body: m.body });
  }, 60000);
})();
