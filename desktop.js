// Desktop (Windows/Neutralino) extras: real floating widget + tray + native
// Windows toast notifications. Identical in Naija Weather and OCHAGWU World
// Weather. No-op in browsers/Android WebView (placeholder neutralino.js).
// NOTE: this is a custom floating desktop widget. It is NOT a Windows 11
// Widgets Board provider (that needs a native COM/MSIX extension).
(function () {
  'use strict';
  if (!window.Neutralino || !Neutralino.window || !Neutralino.os) return;
  var APP = (document.title || 'Weather').split('—')[0]
    .replace(/[^\x00-\x7F]/g, '').trim() || 'Weather';
  var KEY = 'ochagwu-widget-' + APP.replace(/\s+/g, '-').toLowerCase();
  var widget = false, last = null, hidden = false, refreshTimer = null;
  // Desktop-gadget defaults (old Windows gadgets / Bible-verse card):
  // pinned top-right of the desktop, always on top, position remembered.
  var prefs = { x: null, y: null, w: 340, h: 430, top: true, opacity: 1,
                corner: 'top-right', startInWidget: false };
  try { prefs = Object.assign(prefs, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) {}
  // Persistent storage: Neutralino serves on a localhost origin whose
  // port used to change every launch, wiping localStorage (widget prefs,
  // location permission state, saved place) and re-prompting. Fixed port
  // in neutralino.config.json + Neutralino.storage (file-backed,
  // origin-independent) make permission/prefs asked ONCE and remembered.
  function storeGet(key) {
    try {
      if (Neutralino.storage && Neutralino.storage.getData)
        return Promise.resolve(Neutralino.storage.getData(key))
          .then(function (v) { return v == null ? null : v; }, function () { return null; });
    } catch (e) {}
    return Promise.resolve(null);
  }
  function storeSet(key, val) {
    try {
      if (Neutralino.storage && Neutralino.storage.setData)
        return Promise.resolve(Neutralino.storage.setData(key, val))
          .then(function(){ return true; }, function(){ return false; });
    } catch (e) {}
    return Promise.resolve(false);
  }
  function savePrefs() {
    try { localStorage.setItem(KEY, JSON.stringify(prefs)); } catch (e) {}
    storeSet(KEY, JSON.stringify(prefs));
  }
  function esc(s){return String(s==null?'':s).replace(/[&<>"]/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c];});}

  function notify(title, body) {
    // Native Windows toast via Neutralino — the web Notification API has
    // no permission prompt inside Neutralino/WebView2, which is why
    // "Enable notifications" appeared to do nothing on Windows.
    try {
      var r = Neutralino.os.showNotification(String(title || APP), String(body || ''));
      return Promise.resolve(r).then(function(){ return true; }, function(){ return false; });
    } catch (e) { return Promise.resolve(false); }
  }
  window.ochagwuDesktop = {
    isDesktop: true,
    notify: notify,
    testNotification: function () {
      return notify(APP + ' notifications are working ✅',
        'This is a test Windows notification from ' + APP + '. Weather alerts you switch on will arrive like this, even in widget or tray mode.');
    },
    setWidget: function (s) { last = s; renderWidget(); updateTray(); },
    setSyncState: function (meta) {
      last = Object.assign({}, last || {}, { stale: !!(meta && meta.stale),
        syncing: !!(meta && meta.syncing), syncLabel: meta && meta.label,
        fetchedAt: meta && meta.fetchedAt });
      renderWidget(); updateTray();
    },
    setWidgetMode: function (on) { setWidget(on); },
    pinTopRight: function () { showApp(); setWidget(true); snap('top-right'); },
    setStartInWidget: function (on) { prefs.startInWidget = !!on; savePrefs(); },
    getPrefs: function () { return Object.assign({}, prefs); },
    openStartupSettings: openStartupSettings,
    getLocationState: function () {
      return storeGet(KEY + '-location').then(function (v) {
        try { return v ? JSON.parse(v) : null; } catch (e) { return null; }
      });
    },
    setLocationState: function (st) {
      return storeSet(KEY + '-location', JSON.stringify(st || {}));
    },
    createDesktopShortcut: createDesktopShortcut,
    hideToTray: function () { return hideToTray(); }
  };

  function trayOptions() {
    return { icon: '/icons/trayIcon.png', menuItems: [
      { id: 'place', text: last ? (last.place + '  ' + last.temp) : APP, isDisabled: true },
      { id: 'cond', text: last ? (last.condition + (last.stale ? ' · ⚠ stale' : last.syncing ? ' · syncing…' : '')) : 'Loading weather…', isDisabled: true },
      { text: '-' },
      { id: 'show', text: 'Open ' + APP },
      { id: 'widget', text: widget ? 'Exit widget mode' : 'Floating widget' },
      { id: 'gadget', text: 'Pin widget top-right (gadget)' },
      { id: 'test', text: 'Send test notification' },
      { id: 'hide', text: 'Hide to tray' },
      { text: '-' },
      { id: 'quit', text: 'Quit ' + APP }
    ]};
  }
  function updateTray() {
    try { return Promise.resolve(Neutralino.os.setTray(trayOptions())); }
    catch (e) { return Promise.reject(e); }
  }
  function hideToTray() {
    return updateTray().then(function () {
      hidden = true; return Neutralino.window.hide();
    }).then(function () {
      notify(APP + ' is in the tray',
        'Still running — alerts keep working. Click the tray icon to reopen, right-click for widget/quit.');
    }).catch(function () {
      hidden = false;
      try { Neutralino.os.showMessageBox(APP,
        'The system tray icon could not be created, so ' + APP + ' has stayed open instead of hiding.',
        'OK', 'WARNING'); } catch (e) {}
    });
  }
  function showApp() {
    hidden = false;
    try {
      Neutralino.window.show();
      if (Neutralino.window.unminimize) Neutralino.window.unminimize();
      if (Neutralino.window.focus) Neutralino.window.focus();
    } catch (e) {}
    updateTray().catch(function () {});
    try { window.dispatchEvent(new Event('ochagwu:show')); } catch (e) {}
  }
  function rememberGeometry() {
    if (!widget) return;
    var done = function () { savePrefs(); };
    try {
      Promise.all([
        Neutralino.window.getPosition ? Neutralino.window.getPosition() : null,
        Neutralino.window.getSize ? Neutralino.window.getSize() : null
      ]).then(function (r) {
        if (r[0] && typeof r[0].x === 'number') { prefs.x = r[0].x; prefs.y = r[0].y; }
        if (r[1] && r[1].width) { prefs.w = r[1].width; prefs.h = r[1].height; }
        done();
      }).catch(done);
    } catch (e) { done(); }
  }
  function snap(corner) {
    prefs.corner = corner;
    var apply = function (dw, dh) {
      var w = prefs.w || 340, h = prefs.h || 430, m = 16;
      prefs.x = corner.indexOf('right') >= 0 ? Math.max(m, dw - w - m) : m;
      prefs.y = corner.indexOf('bottom') >= 0 ? Math.max(m, dh - h - 56) : m;
      try { Neutralino.window.move(prefs.x, prefs.y); } catch (e) {}
      savePrefs();
    };
    try {
      if (Neutralino.computer && Neutralino.computer.getDisplays) {
        Neutralino.computer.getDisplays().then(function (d) {
          var r = (d && d[0] && (d[0].resolution || d[0])) || {};
          apply(r.width || screen.availWidth || 1280, r.height || screen.availHeight || 800);
        }).catch(function(){ apply(screen.availWidth||1280, screen.availHeight||800); });
      } else apply(screen.availWidth || 1280, screen.availHeight || 800);
    } catch (e) { apply(1280, 800); }
  }
  function renderWidget() {
    var el = document.getElementById('desktopWidget');
    if (!el) return;
    var s = last || { place: APP, temp: '--', condition: 'Loading weather…', hilo: '', icon: '🌦️', hours: [] };
    var hours = (s.hours || []).map(function (h) {
      return '<div class="dw-hour"><span>' + esc(h.t) + '</span><b>' + esc(h.icon) + '</b>' +
        '<span>' + esc(h.temp) + '</span><small>💧' + esc(h.rain) + '</small></div>';
    }).join('');
    el.innerHTML =
      '<div class="dw-head" id="dwDrag"><span class="dw-app">🌦️ ' + esc(APP) + '</span>' +
      '<span class="dw-btns">' +
      '<button data-dw="refresh" title="Refresh weather">↻</button>' +
      '<button data-dw="pin" title="Always on top on/off">' + (prefs.top ? '📌' : '📍') + '</button>' +
      '<button data-dw="snap" title="Snap to corner (cycles)">⛶</button>' +
      '<button data-dw="full" title="Open full app">🪟</button>' +
      '<button data-dw="tray" title="Minimise to tray">—</button>' +
      '<button data-dw="quit" title="Quit">✕</button></span></div>' +
      '<div class="dw-place">' + esc(s.place) + '</div>' +
      '<div class="dw-main"><span class="dw-temp">' + esc(s.temp) + '</span>' +
      '<span class="dw-icon">' + esc(s.icon || '') + '</span></div>' +
      '<div class="dw-cond">' + esc(s.condition) + '</div>' +
      '<div class="dw-hilo">' + esc(s.hilo || '') + '</div>' +
      (hours ? '<div class="dw-hours">' + hours + '</div>' : '') +
      '<div class="dw-foot"><label>Opacity <input type="range" id="dwOpacity" min="55" max="100" value="' +
      Math.round((prefs.opacity || 1) * 100) + '"></label>' +
      '<span class="dw-sync' + (s.stale ? ' stale' : '') + '">' +
      esc(s.syncLabel || (s.updated ? 'Updated ' + String(s.updated).slice(11,16) : 'Auto-sync every 10 min')) +
      '</span></div>' +
      '<div class="dw-hint">Desktop gadget: drag top bar · ⛶ snaps corners (top-right default) · position remembered</div>';
    el.style.opacity = String(prefs.opacity || 1);
    Array.prototype.forEach.call(el.querySelectorAll('[data-dw]'), function (b) {
      b.addEventListener('click', function () {
        var a = b.getAttribute('data-dw');
        if (a === 'refresh') { if (window.ochagwuSyncWeather) window.ochagwuSyncWeather('manual'); else { var r = document.getElementById('refreshBtn'); if (r) r.click(); } }
        else if (a === 'full') setWidget(false);
        else if (a === 'tray') hideToTray();
        else if (a === 'quit') Neutralino.app.exit();
        else if (a === 'pin') { prefs.top = !prefs.top; savePrefs();
          try { Neutralino.window.setAlwaysOnTop(prefs.top); } catch (e) {} renderWidget(); }
        else if (a === 'snap') {
          var corners = ['top-right','bottom-right','bottom-left','top-left'];
          prefs.corner = corners[((corners.indexOf(prefs.corner) + 1) % 4 + 4) % 4];
          snap(prefs.corner);
        }
      });
    });
    var op = document.getElementById('dwOpacity');
    if (op) op.addEventListener('input', function () {
      prefs.opacity = Math.max(0.55, Math.min(1, op.value / 100));
      el.style.opacity = String(prefs.opacity); savePrefs();
    });
    try {
      if (Neutralino.window.setDraggableRegion)
        Neutralino.window.setDraggableRegion('dwDrag');
    } catch (e) {}
  }
  function setWidget(on) {
    if (on === widget && document.body.classList.contains('widget-mode') === on) { /* still re-apply below */ }
    widget = on;
    document.body.classList.toggle('widget-mode', on);
    try {
      if (on) {
        if (Neutralino.window.setBorderless) Neutralino.window.setBorderless(true);
        Neutralino.window.setSize({ width: prefs.w || 340, height: prefs.h || 430 });
        Neutralino.window.setAlwaysOnTop(prefs.top !== false);
        if (prefs.x == null || prefs.y == null) snap(prefs.corner || 'top-right');
        else Neutralino.window.move(prefs.x, prefs.y);
        renderWidget();
        clearInterval(refreshTimer);
        // Central sync in app.js runs every 10 min in every mode; this
        // widget timer is a backstop if timers were throttled while hidden.
        refreshTimer = setInterval(function () {
          if (window.ochagwuSyncWeather) window.ochagwuSyncWeather('periodic');
          rememberGeometry();
        }, 10 * 60 * 1000);
        if (window.ochagwuSyncWeather) window.ochagwuSyncWeather('widget');
      } else {
        rememberGeometry();
        clearInterval(refreshTimer);
        if (Neutralino.window.setBorderless) Neutralino.window.setBorderless(false);
        Neutralino.window.setAlwaysOnTop(false);
        Neutralino.window.setSize({ width: 1100, height: 820 });
        Neutralino.window.center();
      }
    } catch (e) {}
    var b = document.getElementById('widgetBtn');
    if (b) b.textContent = on ? '🪟 Full window' : '📌 Widget';
    updateTray().catch(function () {});
  }

  // Launch-with-Windows: the MSIX manifest declares a windows.startupTask
  // (Enabled=false, opt-in). Packaged apps cannot flip it themselves and a
  // registry Run key would be virtualised inside MSIX, so the honest route
  // is Windows Settings > Apps > Startup. Combined with "Start in widget
  // mode" the gadget appears top-right at sign-in, like the old gadgets.
  function openStartupSettings() {
    try {
      if (Neutralino.os.execCommand)
        return Promise.resolve(Neutralino.os.execCommand('start ms-settings:startupapps'))
          .then(function(){ return true; }, function(){ return false; });
    } catch (e) {}
    return Promise.resolve(false);
  }
  function createDesktopShortcut() {
    // User-clicked only. Creates "<App> Widget.lnk" on the Desktop that
    // launches the exe with --widget (gadget mode straight away).
    var done = function (ok) { return ok; };
    try {
      var cfgP = (Neutralino.app.getConfig ? Neutralino.app.getConfig() : Promise.resolve({}));
      return Promise.resolve(cfgP).then(function (cfg) {
        var bin = (cfg && cfg.cli && cfg.cli.binaryName) || APP.replace(/\s+/g, '');
        var dir = (window.NL_PATH || '').replace(/\/+$/, '');
        if (!dir) return done(false);
        var exe = dir + '\\' + bin + '.exe';
        var ps = "$s=(New-Object -ComObject WScript.Shell).CreateShortcut(" +
          "[Environment]::GetFolderPath('Desktop')+'\\" + APP + " Widget.lnk');" +
          "$s.TargetPath='" + exe.replace(/'/g, "''") + "';" +
          "$s.Arguments='--widget';$s.WorkingDirectory='" + dir.replace(/'/g, "''") + "';$s.Save()";
        return Promise.resolve(Neutralino.os.execCommand(
          'powershell -NoProfile -ExecutionPolicy Bypass -Command "' + ps.replace(/"/g, '\\"') + '"'))
          .then(function(){ return true; }, function(){ return false; });
      }).catch(function(){ return false; });
    } catch (e) { return Promise.resolve(false); }
  }
  function gadgetPanel() {
    try {
      var host = document.querySelector('.settings') || document.querySelector('.tools');
      if (!host || !host.appendChild || document.getElementById('gadgetPanel')) return;
      var sec = document.createElement('section');
      sec.id = 'gadgetPanel'; sec.className = 'card settings';
      sec.innerHTML = '<h3>📌 Desktop gadget <small class="muted">(like the old Windows gadgets)</small></h3>' +
        '<p class="muted">Pin the compact weather card at the <b>top-right of your desktop</b>, always visible. Drag it anywhere — position is remembered.</p>' +
        '<label><input type="checkbox" id="gadgetStart"' + (prefs.startInWidget ? ' checked' : '') +
        '> Start in widget mode (gadget opens top-right)</label><br>' +
        '<button id="gadgetPin" class="primary">Pin widget top-right now</button> ' +
        '<button id="gadgetStartup">Launch with Windows…</button> ' +
        '<button id="gadgetShortcut">Add widget shortcut to Desktop</button>' +
        '<p class="muted" id="gadgetStatus">Launch with Windows: turn ' + esc(APP) +
        ' ON in the Startup settings that open, and tick “Start in widget mode” above — the gadget will be waiting top-right when you sign in.</p>';
      if (host.parentNode && host.parentNode.insertBefore && host.nextSibling)
        host.parentNode.insertBefore(sec, host.nextSibling);
      else host.appendChild(sec);
      var chk = document.getElementById('gadgetStart');
      if (chk) chk.addEventListener('change', function () {
        prefs.startInWidget = !!chk.checked; savePrefs();
        var st = document.getElementById('gadgetStatus');
        if (st) st.textContent = chk.checked
          ? '✅ Next launch opens straight as the top-right gadget.'
          : 'Start-in-widget off — next launch opens the full app.';
      });
      var pin = document.getElementById('gadgetPin');
      if (pin) pin.addEventListener('click', function () { setWidget(true); snap('top-right'); });
      var su = document.getElementById('gadgetStartup');
      if (su) su.addEventListener('click', function () { openStartupSettings(); });
      var sc = document.getElementById('gadgetShortcut');
      if (sc) sc.addEventListener('click', function () {
        createDesktopShortcut().then(function (ok) {
          var st = document.getElementById('gadgetStatus');
          if (st) st.textContent = ok
            ? '✅ “' + APP + ' Widget” shortcut added to your Desktop.'
            : 'Could not create the shortcut here — right-click the app in Start and choose Pin to taskbar instead.';
        });
      });
    } catch (e) {}
  }
  function init() {
    try { Neutralino.init(); } catch (e) { return; }
    var panel = document.createElement('section');
    panel.id = 'desktopWidget'; panel.setAttribute('aria-label', APP + ' floating widget');
    document.body.appendChild(panel);
    var tools = document.querySelector('.tools');
    if (tools) {
      var b = document.createElement('button');
      b.id = 'widgetBtn'; b.className = 'pill';
      b.title = 'Compact floating widget: drag, pin on top, snap to corner, auto-refresh';
      b.textContent = '📌 Widget';
      b.addEventListener('click', function () { setWidget(!widget); });
      tools.appendChild(b);
      var t = document.createElement('button');
      t.id = 'trayBtn'; t.className = 'pill';
      t.title = 'Hide to the system tray (alerts keep working)';
      t.textContent = '⬇ Hide to tray';
      t.addEventListener('click', function () { hideToTray(); });
      tools.appendChild(t);
    }
    try {
      Neutralino.events.on('trayMenuItemClicked', function (ev) {
        var id = ev.detail && ev.detail.id;
        if (id === 'quit') Neutralino.app.exit();
        else if (id === 'hide') hideToTray();
        else if (id === 'test') window.ochagwuDesktop.testNotification();
        else if (id === 'widget') { showApp(); setWidget(!widget); }
        else if (id === 'gadget') { showApp(); setWidget(true); snap('top-right'); }
        else if (id === 'show') { showApp(); if (widget) setWidget(false); } // showApp fires ochagwu:show -> server sync
      });
      Neutralino.events.on('windowClose', function () { rememberGeometry(); Neutralino.app.exit(); });
    } catch (e) {}
    window.addEventListener('resize', function(){ if (widget) rememberGeometry(); });
    updateTray().catch(function () {});
    renderWidget();
    gadgetPanel();
    storeGet(KEY).then(function (v) {
      if (!v) return;
      try {
        var saved = JSON.parse(v);
        var wasWidget = widget;
        prefs = Object.assign(prefs, saved);
        if (prefs.startInWidget && !wasWidget) setWidget(true);
        else if (widget) setWidget(true); // re-apply remembered geometry
      } catch (e) {}
    });
    var args = (window.NL_ARGS || []).join(' ');
    if (/[?&]widget=1/.test(location.search) || /--widget|--gadget/.test(args) || prefs.startInWidget)
      setWidget(true);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
