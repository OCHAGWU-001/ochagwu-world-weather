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
  var prefs = { x: 40, y: 40, w: 340, h: 430, top: true, opacity: 1 };
  try { prefs = Object.assign(prefs, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) {}
  function savePrefs() { try { localStorage.setItem(KEY, JSON.stringify(prefs)); } catch (e) {} }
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
    setWidgetMode: function (on) { setWidget(on); },
    hideToTray: function () { return hideToTray(); }
  };

  function trayOptions() {
    return { icon: '/icons/trayIcon.png', menuItems: [
      { id: 'place', text: last ? (last.place + '  ' + last.temp) : APP, isDisabled: true },
      { id: 'cond', text: last ? last.condition : 'Loading weather…', isDisabled: true },
      { text: '-' },
      { id: 'show', text: 'Open ' + APP },
      { id: 'widget', text: widget ? 'Exit widget mode' : 'Floating widget' },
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
      '<span>' + (s.updated ? 'Updated ' + esc(String(s.updated).slice(11,16)) : 'Auto-refresh on') + '</span></div>' +
      '<div class="dw-hint">Drag the top bar to move · resize edges · position remembered</div>';
    el.style.opacity = String(prefs.opacity || 1);
    Array.prototype.forEach.call(el.querySelectorAll('[data-dw]'), function (b) {
      b.addEventListener('click', function () {
        var a = b.getAttribute('data-dw');
        if (a === 'refresh') { var r = document.getElementById('refreshBtn'); if (r) r.click(); }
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
        Neutralino.window.move(prefs.x == null ? 40 : prefs.x, prefs.y == null ? 40 : prefs.y);
        renderWidget();
        clearInterval(refreshTimer);
        refreshTimer = setInterval(function () {
          var r = document.getElementById('refreshBtn'); if (r) r.click();
          rememberGeometry();
        }, 15 * 60 * 1000);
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
        else if (id === 'show') { showApp(); if (widget) setWidget(false); }
      });
      Neutralino.events.on('windowClose', function () { rememberGeometry(); Neutralino.app.exit(); });
    } catch (e) {}
    window.addEventListener('resize', function(){ if (widget) rememberGeometry(); });
    updateTray().catch(function () {});
    renderWidget();
    if (/[?&]widget=1/.test(location.search)) setWidget(true);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
