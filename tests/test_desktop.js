// Tray/widget logic tests for desktop.js with a mocked Neutralino bridge.
// Regression: "Hide to tray" must hide only after the tray icon exists,
// the tray menu must restore the window, and Quit must exit the app.
'use strict';
const fs = require('fs'), path = require('path'), assert = require('assert');
const src = fs.readFileSync(path.join(__dirname, '..', 'desktop.js'), 'utf8');
let passed = 0;
function ok(name, cond) { assert(cond, name); passed++; console.log('ok -', name); }
const tick = () => new Promise(r => setImmediate(r));

function load(trayFails) {
  const calls = [];
  const buttons = {};
  const tools = { children: [], appendChild(b) { this.children.push(b); buttons[b.id] = b; } };
  const handlers = {};
  const Neutralino = {
    init() { calls.push('init'); },
    window: {
      hide: () => { calls.push('hide'); return Promise.resolve(); },
      show: () => { calls.push('show'); return Promise.resolve(); },
      unminimize: () => calls.push('unminimize'),
      focus: () => calls.push('focus'),
      setSize: s => calls.push('setSize:' + s.width + 'x' + s.height),
      setAlwaysOnTop: v => calls.push('alwaysOnTop:' + v),
      move: (x,y) => calls.push('move:'+x+','+y), center: () => calls.push('center'),
      setBorderless: v => calls.push('borderless:'+v),
      setDraggableRegion: id => calls.push('drag:'+id),
      getPosition: () => Promise.resolve({x:40,y:40}),
      getSize: () => Promise.resolve({width:340,height:430}),
    },
    os: {
      setTray: o => { calls.push('setTray'); Neutralino._tray = o;
        return trayFails ? Promise.reject(new Error('no tray')) : Promise.resolve(); },
      showNotification: (t, c) => { calls.push('notify'); calls.push('notify:'+t); return Promise.resolve(); },
      showMessageBox: () => calls.push('messageBox'),
    },
    app: { exit: () => calls.push('exit') },
    events: { on: (name, fn) => { handlers[name] = fn; } },
  };
  const panel = { id:'desktopWidget', style:{}, setAttribute(){}, querySelectorAll: () => [] };
  const classes = new Set();
  const document = {
    title: 'Naija Weather 🇳🇬 — every Nigerian LGA forecast',
    readyState: 'complete',
    body: { classList: { toggle:(c,on)=>{ on?classes.add(c):classes.delete(c); }, contains:c=>classes.has(c) },
            appendChild(el){ if(el.id) buttons[el.id]=el; } },
    querySelector: () => tools,
    getElementById: id => id==='desktopWidget' ? panel : (buttons[id] || null),
    createElement: () => ({ style:{}, setAttribute(){}, querySelectorAll: () => [],
      addEventListener(ev, fn) { this._click = fn; } }),
    addEventListener() {},
  };
  const window = { Neutralino };
  const location = { search: '' };
  const store={}; const localStorage={getItem:k=>store[k]||null,setItem:(k,v)=>{store[k]=v;}};
  const screen={availWidth:1280,availHeight:800};
  window.addEventListener=()=>{};
  new Function('window','document','location','Neutralino','localStorage','screen',src)(window,document,location,Neutralino,localStorage,screen);
  return { calls, buttons, handlers, window, Neutralino, panel, classes };
}

(async () => {
  let env = load(false);
  await tick();
  ok('widget + hide-to-tray buttons are added on desktop', env.buttons.widgetBtn && env.buttons.trayBtn);
  ok('tray icon created at startup', env.calls.includes('setTray'));
  const ids = env.Neutralino._tray.menuItems.map(i => i.id).filter(Boolean);
  ok('tray menu has open/widget/test/hide/quit', ['show','widget','test','hide','quit'].every(i => ids.includes(i)));

  env.window.ochagwuDesktop.setWidget({ place: 'Ikeja, Lagos', temp: '32°C', condition: 'Partly cloudy' });
  ok('tray menu shows live place/temp', env.Neutralino._tray.menuItems[0].text.includes('Ikeja'));

  env.calls.length = 0;
  env.buttons.trayBtn._click();
  await tick(); await tick();
  ok('Hide to tray creates tray first, then hides (not closes)',
     env.calls.indexOf('setTray') !== -1 && env.calls.indexOf('setTray') < env.calls.indexOf('hide')
     && !env.calls.includes('exit'));
  ok('user is told the app is in the tray', env.calls.includes('notify'));

  env.calls.length = 0;
  env.handlers.trayMenuItemClicked({ detail: { id: 'show' } });
  ok('tray Open restores + focuses window', env.calls.includes('show') && env.calls.includes('focus'));

  env.calls.length = 0;
  env.buttons.widgetBtn._click();
  ok('widget is dedicated compact view, borderless + on top (not minimize)', env.calls.includes('setSize:340x430') && env.calls.includes('alwaysOnTop:true') && env.calls.includes('borderless:true') && env.classes.has('widget-mode') && env.panel.innerHTML.includes('dw-temp'));
  ok('widget panel shows place/temp/hours controls', env.panel.innerHTML.includes('Ikeja') && env.panel.innerHTML.includes('dwOpacity'));
  env.buttons.widgetBtn._click();
  ok('full window restores size + drops always-on-top', env.calls.includes('setSize:1100x820') && env.calls.includes('alwaysOnTop:false'));

  env.calls.length = 0;
  const notified = await env.window.ochagwuDesktop.testNotification();
  ok('test notification uses native Windows toast', notified === true && env.calls.some(c => c.startsWith('notify:') && c.includes('notifications are working')));

  env.calls.length = 0;
  env.handlers.trayMenuItemClicked({ detail: { id: 'quit' } });
  ok('tray Quit exits the app', env.calls.includes('exit'));
  env.calls.length = 0;
  env.handlers.windowClose();
  ok('window X closes the app', env.calls.includes('exit'));

  // Tray failure: window must stay visible, never vanish.
  env = load(true);
  await tick();
  env.calls.length = 0;
  env.buttons.trayBtn._click();
  await tick(); await tick();
  ok('tray failure keeps window open + explains', !env.calls.includes('hide') && env.calls.includes('messageBox'));

  console.log('\n' + passed + ' desktop tests passed');
})().catch(e => { console.error(e); process.exit(1); });
