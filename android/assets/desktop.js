// Desktop (Windows/Neutralino) extras: floating widget mode + system tray.
// No-op in browsers and in the Android WebView (window.Neutralino absent).
(function () {
  'use strict';
  if (!window.Neutralino) return;
  var widget = false, last = null;
  window.ochagwuDesktop = { setWidget: function (s) { last = s; updateTray(); } };
  function updateTray() {
    try {
      Neutralino.os.setTray({
        icon: '/icons/trayIcon.png',
        menuItems: [
          { id: 'place', text: last ? (last.place + '  ' + last.temp) : 'OCHAGWU World Weather', isDisabled: true },
          { id: 'cond', text: last ? last.condition : 'Loading weather…', isDisabled: true },
          { text: '-' },
          { id: 'widget', text: widget ? 'Exit widget mode' : 'Widget mode (small, always on top)' },
          { id: 'show', text: 'Open full app' },
          { text: '-' },
          { id: 'quit', text: 'Quit' }
        ]
      });
    } catch (e) { /* tray unavailable */ }
  }
  function setWidget(on) {
    widget = on;
    try {
      if (on) {
        Neutralino.window.setSize({ width: 360, height: 480 });
        Neutralino.window.setAlwaysOnTop(true);
        Neutralino.window.move(40, 40);
      } else {
        Neutralino.window.setAlwaysOnTop(false);
        Neutralino.window.setSize({ width: 1100, height: 820 });
        Neutralino.window.center();
      }
    } catch (e) { /* window API unavailable */ }
    var b = document.getElementById('widgetBtn');
    if (b) b.textContent = on ? '🪟 Full window' : '📌 Widget';
    updateTray();
  }
  function init() {
    try { Neutralino.init(); } catch (e) { return; }
    var tools = document.querySelector('.tools');
    if (tools) {
      var b = document.createElement('button');
      b.id = 'widgetBtn'; b.className = 'pill';
      b.title = 'Small always-on-top floating widget window';
      b.textContent = '📌 Widget';
      b.addEventListener('click', function () { setWidget(!widget); });
      tools.appendChild(b);
    }
    try {
      Neutralino.events.on('trayMenuItemClicked', function (ev) {
        var id = ev.detail && ev.detail.id;
        if (id === 'quit') Neutralino.app.exit();
        else if (id === 'widget') { Neutralino.window.show(); setWidget(!widget); }
        else if (id === 'show') { Neutralino.window.show(); setWidget(false); }
      });
      Neutralino.events.on('windowClose', function () { Neutralino.app.exit(); });
    } catch (e) { /* events unavailable */ }
    updateTray();
    if (/[?&]widget=1/.test(location.search)) setWidget(true);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
