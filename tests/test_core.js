// Node tests for weather-core.js — run: node tests/test_core.js
const assert = require('assert');
const W = require('../weather-core.js');
let n = 0; const t = (name, fn) => { fn(); n++; console.log('ok -', name); };

t('bundled dataset: 244 countries, 2567 major cities', () => {
  assert.strictEqual(W.countries().length, 244);
  assert.strictEqual(W.allCities().length, 2567);
  W.allCities().forEach(c => {
    assert.ok(c.lat >= -90 && c.lat <= 90 && c.lon >= -180 && c.lon <= 180, c.name);
    assert.ok(c.timezone && c.timezone.includes('/'), c.name);
  });
});
t('country -> cities, capital first', () => {
  const ng = W.citiesOf('Nigeria');
  assert.strictEqual(ng[0].name, 'Abuja');
  assert.ok(ng.some(c => c.name === 'Lagos'));
  assert.strictEqual(W.citiesOf('Japan')[0].name, 'Tokyo');
  assert.strictEqual(W.citiesOf('United Kingdom')[0].name, 'London');
  assert.deepStrictEqual(W.citiesOf('Atlantis'), []);
});
t('bundled search ranks by population', () => {
  const hits = W.searchBundled('lagos');
  assert.strictEqual(hits[0].name, 'Lagos');
  assert.strictEqual(hits[0].country, 'Nigeria');
  assert.ok(W.searchBundled('united').length > 0);
  assert.deepStrictEqual(W.searchBundled(''), []);
});
t('geocoding URL: Open-Meteo, no key, encoded', () => {
  const u = W.buildGeocodeUrl('San José', 10);
  assert.ok(u.startsWith('https://geocoding-api.open-meteo.com/v1/search?name=San%20Jos%C3%A9'));
  assert.ok(u.includes('count=10') && u.includes('format=json'));
  assert.ok(!/apikey|api_key/i.test(u));
});
t('parseGeocode fixture (real Makurdi response shape)', () => {
  const hits = W.parseGeocode({ results: [{ id: 2331140, name: 'Makurdi',
    latitude: 7.73375, longitude: 8.52139, country_code: 'NG',
    timezone: 'Africa/Lagos', population: 390000, country: 'Nigeria',
    admin1: 'Benue State', admin2: 'Markurdi' }] });
  assert.strictEqual(hits.length, 1);
  assert.strictEqual(hits[0].name, 'Makurdi');
  assert.strictEqual(hits[0].admin1, 'Benue State');
  assert.strictEqual(hits[0].timezone, 'Africa/Lagos');
  assert.strictEqual(hits[0].emoji, '🇳🇬');
  assert.deepStrictEqual(W.parseGeocode({}), []);
  assert.deepStrictEqual(W.parseGeocode(null), []);
});
t('flagEmoji', () => {
  assert.strictEqual(W.flagEmoji('NG'), '🇳🇬');
  assert.strictEqual(W.flagEmoji('us'), '🇺🇸');
  assert.strictEqual(W.flagEmoji(''), '🌍');
});
t('forecast URL uses timezone=auto, no key', () => {
  const u = W.buildUrl({ name: 'Tokyo', lat: 35.68, lon: 139.69 });
  assert.ok(u.startsWith('https://api.open-meteo.com/v1/forecast?'));
  assert.ok(u.includes('timezone=auto'));
  assert.ok(!/apikey|api_key/i.test(u));
});
const tokyo = W.citiesOf('Japan')[0];
const fixture = {
  timezone: 'Asia/Tokyo',
  current: { time: '2026-12-19T20:00', temperature_2m: 8.2, apparent_temperature: 5.1,
    relative_humidity_2m: 55, is_day: 0, weather_code: 1, wind_speed_10m: 12,
    wind_direction_10m: 315, surface_pressure: 1020 },
  hourly: { time: ['2026-12-19T19:00','2026-12-19T20:00','2026-12-19T21:00'],
    temperature_2m: [9,8.2,7], weather_code: [1,1,0],
    precipitation_probability: [0,0,0], is_day: [0,0,0] },
  daily: { time: ['2026-12-19','2026-12-20'], weather_code: [1,0],
    temperature_2m_max: [13,14], temperature_2m_min: [4,5],
    precipitation_probability_max: [10,0],
    sunrise: ['2026-12-19T06:47','2026-12-20T06:48'],
    sunset: ['2026-12-19T16:32','2026-12-20T16:32'], uv_index_max: [3,3.5] }
};
t('parseForecast keeps place timezone, hourly from now', () => {
  const f = W.parseForecast(fixture, tokyo);
  assert.strictEqual(f.timezone, 'Asia/Tokyo');
  assert.strictEqual(f.hourly.length, 2);
  assert.strictEqual(f.current.temp, 8.2);
  assert.throws(() => W.parseForecast({ error: true, reason: 'limit exceeded' }, tokyo), /limit/);
});
t('WMO codes, units, compass, UV', () => {
  assert.strictEqual(W.describe(0, 0).icon, '🌙');
  assert.strictEqual(W.describe(75, 1).label, 'Heavy snow');
  assert.strictEqual(W.fmtTemp(30, 'F'), '86°F');
  assert.strictEqual(W.compass(315), 'NW');
  assert.strictEqual(W.uvLabel(11.5), 'Extreme');
  assert.ok(W.isSnowy(73) && !W.isRainy(73) && W.isRainy(65));
});
t('advice: cold, snow, heat, rain', () => {
  const cold = JSON.parse(JSON.stringify(fixture));
  cold.current.temperature_2m = -3; cold.current.weather_code = 73;
  const tips = W.advice(W.parseForecast(cold, tokyo)).join(' ');
  assert.ok(/Snow/i.test(tips)); assert.ok(/Freezing|warm/i.test(tips));
});
t('extremeAlerts thresholds: storm, heat, cold, snow, dust, none when calm', () => {
  const calm = W.parseForecast(fixture, tokyo);
  assert.deepStrictEqual(W.extremeAlerts(calm, { dust: 10, pm10: 20 }), []);
  const hot = JSON.parse(JSON.stringify(fixture));
  hot.current.temperature_2m = 40; hot.current.apparent_temperature = 45;
  hot.current.weather_code = 95; hot.current.wind_speed_10m = 60;
  hot.daily.uv_index_max = [12, 12];
  const types = W.extremeAlerts(W.parseForecast(hot, tokyo), { dust: 200 }).map(a => a.type);
  ['thunderstorm','heat','wind','uv','dust'].forEach(x => assert.ok(types.includes(x), x));
  const freezing = JSON.parse(JSON.stringify(fixture));
  freezing.current.temperature_2m = -15; freezing.current.weather_code = 75;
  const t2 = W.extremeAlerts(W.parseForecast(freezing, tokyo), null).map(a => a.type);
  assert.ok(t2.includes('cold') && t2.includes('heavy-snow'));
});
t('morningSummary includes place, range, sunrise, timezone', () => {
  const m = W.morningSummary(W.parseForecast(fixture, tokyo));
  assert.ok(m.title.includes('Good morning, Tokyo'));
  assert.ok(m.body.includes('4°C–13°C'));
  assert.ok(m.body.includes('06:47'));
  assert.ok(m.body.includes('Asia/Tokyo'));
});
t('quakeAlert relevance: near or M7+, else null', () => {
  const near = { id: 'x1', properties: { mag: 5.2, place: 'near Tokyo' },
    geometry: { coordinates: [140.0, 35.9, 40] } };
  assert.ok(W.quakeAlert(near, tokyo));
  const farSmall = { id: 'x2', properties: { mag: 4.8, place: 'far away' },
    geometry: { coordinates: [-70, -30, 10] } };
  assert.strictEqual(W.quakeAlert(farSmall, tokyo), null);
  const farMajor = { id: 'x3', properties: { mag: 7.4, place: 'far away' },
    geometry: { coordinates: [-70, -30, 10] } };
  assert.ok(W.quakeAlert(farMajor, tokyo));
});
t('gdacsAlert relevance: TC/VO only, near or Orange/Red', () => {
  const typhoon = { type: 'TC', title: 'Typhoon X', country: 'Japan',
    lat: 33, lon: 138, alertLevel: 'Green' };
  assert.ok(W.gdacsAlert(typhoon, tokyo));
  const farVolcano = { type: 'VO', title: 'Volcano Y', country: 'Iceland',
    lat: 64, lon: -19, alertLevel: 'Green' };
  assert.strictEqual(W.gdacsAlert(farVolcano, tokyo), null);
  farVolcano.alertLevel = 'Red';
  assert.ok(W.gdacsAlert(farVolcano, tokyo));
  assert.strictEqual(W.gdacsAlert({ type: 'FL', title: 'Flood', lat: 35, lon: 139 }, tokyo), null);
});
t('haversine sanity: Lagos to Abuja ~530km', () => {
  const d = W.haversineKm(6.5244, 3.3792, 9.0765, 7.3986);
  assert.ok(d > 500 && d < 560, String(d));
});
t('night summary: extreme cold -> cover up + heater', () => {
  const f = W.parseForecast(JSON.parse(JSON.stringify(fixture)), tokyo);
  f.hourly = [{ time: '2026-12-19T22:00', temp: 2, code: 0, rainChance: 0, isDay: 0 },
              { time: '2026-12-20T03:00', temp: -1, code: 0, rainChance: 0, isDay: 0 }];
  f.current.temp = 4; f.current.code = 0; f.current.humidity = 50; f.current.windKph = 5;
  f.daily[1].code = 0; f.daily[1].rainChance = 0;
  const m = W.nightSummary(f);
  assert.ok(/Good night/.test(m.title));
  assert.ok(/cover up properly/i.test(m.body)); assert.ok(/heater/i.test(m.body));
  assert.ok(/-1°C/.test(m.body));
});
t('night summary: hot night -> AC or fan', () => {
  const f = W.parseForecast(JSON.parse(JSON.stringify(fixture)), tokyo);
  f.hourly = [{ time: '2026-12-19T22:00', temp: 30, code: 0, rainChance: 0, isDay: 0 },
              { time: '2026-12-20T03:00', temp: 28, code: 0, rainChance: 0, isDay: 0 }];
  f.current.temp = 33; f.current.code = 0; f.current.humidity = 55; f.current.windKph = 5;
  f.daily[1].code = 0; f.daily[1].rainChance = 0;
  const m = W.nightSummary(f);
  assert.ok(/Hot night/.test(m.body)); assert.ok(/AC or a fan/.test(m.body));
});
t('night summary: rain/storm overnight -> windows + umbrella', () => {
  const f = W.parseForecast(JSON.parse(JSON.stringify(fixture)), tokyo);
  f.hourly = [{ time: '2026-12-19T22:00', temp: 24, code: 95, rainChance: 90, isDay: 0 }];
  f.current.temp = 25; f.current.code = 95; f.current.humidity = 80; f.current.windKph = 20;
  const m = W.nightSummary(f);
  assert.ok(/Thunderstorm tonight/.test(m.body));
  const g = W.parseForecast(JSON.parse(JSON.stringify(fixture)), tokyo);
  g.hourly = [{ time: '2026-12-19T23:00', temp: 23, code: 63, rainChance: 80, isDay: 0 }];
  g.current.temp = 24; g.current.code = 63; g.current.humidity = 70; g.current.windKph = 8;
  g.daily[1].code = 63;
  const m2 = W.nightSummary(g);
  assert.ok(/close windows/i.test(m2.body)); assert.ok(/umbrella/i.test(m2.body));
});
t('night summary: calm night + dust/humidity tips', () => {
  const f = W.parseForecast(JSON.parse(JSON.stringify(fixture)), tokyo);
  f.hourly = [{ time: '2026-12-19T22:00', temp: 22, code: 0, rainChance: 0, isDay: 0 }];
  f.current.temp = 24; f.current.code = 0; f.current.humidity = 50; f.current.windKph = 5;
  f.daily[1].code = 0; f.daily[1].rainChance = 0;
  assert.ok(/calm, comfortable/.test(W.nightSummary(f).body));
  assert.ok(/Dusty air/.test(W.nightSummary(f, { dust: 300 }).body));
  f.current.humidity = 95; f.current.temp = 29;
  assert.ok(/Humid night/.test(W.nightSummary(f).body));
});
console.log('\n' + n + ' tests passed');

// ---- Landmark imagery ----
const LM = require('../landmarks.js');
t('curated country landmarks resolve to right monument', () => {
  assert.strictEqual(LM.countryCandidates('France')[0].title, 'Eiffel Tower');
  assert.strictEqual(LM.countryCandidates('Egypt')[0].title, 'Great Pyramid of Giza');
  assert.strictEqual(LM.countryCandidates('Nigeria')[0].title, 'Zuma Rock');
  assert.strictEqual(LM.countryCandidates('United Arab Emirates')[0].title, 'Burj Khalifa');
  assert.ok(Object.keys(LM.COUNTRY).length >= 60);
});
t('curated city/state landmarks', () => {
  assert.strictEqual(LM.candidatesFor({ name: 'Lagos', state: 'Lagos' })[0].title, 'Lekki-Ikoyi Link Bridge');
  assert.strictEqual(LM.candidatesFor({ name: 'Makurdi', state: 'Benue' })[0].title, 'Makurdi');
  assert.strictEqual(LM.stateCandidates('Benue')[0].title, 'Makurdi');
  assert.strictEqual(LM.stateCandidates('Lagos')[0].title, 'Lekki-Ikoyi Link Bridge');
});
t('wiki url building + parse + pick with fallback chain', () => {
  const u = LM.buildWikiUrl(['Eiffel Tower', 'Zuma Rock'], 800);
  assert.ok(u.includes('en.wikipedia.org/w/api.php'));
  assert.ok(u.includes('Eiffel%20Tower'));
  const data = { query: { redirects: [{ from: 'Old Name', to: 'New Name' }],
    pages: { '1': { title: 'New Name', thumbnail: { source: 'https://x/img.jpg' } },
             '2': { title: 'No Pic' } } } };
  const imgs = LM.parseWikiImages(data);
  assert.strictEqual(imgs['Old Name'], 'https://x/img.jpg');
  const cands = [{ title: 'No Pic', label: 'No Pic', kind: 'place' },
                 { title: 'Old Name', label: 'Old Name (Region)', kind: 'region' }];
  const picked = LM.pickImage(cands, imgs);
  assert.strictEqual(picked.kind, 'region');
  assert.ok(LM.attribution(picked).includes('Wikimedia Commons'));
  assert.strictEqual(LM.pickImage(cands, {}), null);
});
t('unknown LGA falls back to labelled region then signboard', () => {
  const cands = LM.candidatesFor({ name: 'Obscureville', state: 'Benue' });
  assert.ok(cands.some(c => c.kind === 'region' && /Benue/.test(c.label)));
  const s = LM.signboard({ name: 'Obscureville', state: 'Benue' });
  assert.strictEqual(s.top, 'WELCOME TO');
  assert.strictEqual(s.main, 'OBSCUREVILLE');
  assert.ok(s.sub.includes('Local Government'));
  assert.ok(s.note.includes('no free photo'));
  const w = LM.signboard({ name: 'Smalltown', country: 'France' });
  assert.strictEqual(w.main, 'SMALLTOWN');
});
console.log(`\n${n} tests passed`);

// ---- v1.3 widget + responsive layout ----
t('widget summary: place, temp, condition, hilo; safe fallback', () => {
  const f = W.parseForecast(JSON.parse(JSON.stringify(fixture)), tokyo);
  const s = W.widgetSummary(f, 'C');
  assert.ok(s.place.includes('Tokyo')); assert.ok(/°C$/.test(s.temp));
  assert.ok(s.condition.length > 3); assert.ok(/^H .*L /.test(s.hilo));
  assert.ok(/°F$/.test(W.widgetSummary(f, 'F').temp));
  const empty = W.widgetSummary(null, 'C');
  assert.strictEqual(empty.temp, '--'); assert.ok(/OCHAGWU/.test(empty.place));
});
t('layout mode: mini floating, phone, foldable, tablet, desktop', () => {
  assert.strictEqual(W.layoutMode(280, 500), 'mini');       // PiP / narrow split half
  assert.strictEqual(W.layoutMode(390, 844), 'phone');
  assert.strictEqual(W.layoutMode(800, 600), 'foldable');   // unfolded flip/fold landscape-ish
  assert.strictEqual(W.layoutMode(768, 1024), 'tablet-portrait');
  assert.strictEqual(W.layoutMode(1180, 820), 'tablet');
  assert.strictEqual(W.layoutMode(1600, 900), 'desktop');
});
console.log(`\n${n} tests passed`);
