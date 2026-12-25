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

// ---- v1.5 second source (MET Norway) + AccuWeather-inspired generic features ----
const metFixture = { type: 'Feature', properties: {
  meta: { updated_at: '2026-12-20T09:29:29Z', units: { air_temperature: 'celsius' } },
  timeseries: [
    { time: '2026-12-20T10:00:00Z', data: { instant: { details: {
      air_temperature: 30.4, relative_humidity: 71.0, wind_speed: 3.1,
      wind_from_direction: 210.0, air_pressure_at_sea_level: 1011.2 } },
      next_1_hours: { summary: { symbol_code: 'partlycloudy_day' },
        details: { precipitation_amount: 0.0 } } } },
    { time: '2026-12-20T11:00:00Z', data: { instant: { details: {
      air_temperature: 31.2, relative_humidity: 68.0, wind_speed: 3.6,
      wind_from_direction: 220.0, air_pressure_at_sea_level: 1010.8 } },
      next_1_hours: { summary: { symbol_code: 'fair_day' },
        details: { precipitation_amount: 0.2 } } } }
  ] } };
t('MET Norway URL: compact, coords rounded to 4 decimals, no key', () => {
  const u = W.buildMetUrl({ lat: 6.524379, lon: 3.379206 });
  assert.strictEqual(u, 'https://api.met.no/weatherapi/locationforecast/2.0/compact?lat=6.5244&lon=3.3792');
  assert.ok(!/apikey|api_key/i.test(u));
  assert.ok(/OCHAGWUWorldWeather\/1\.5/.test(W.MET_USER_AGENT));
  assert.ok(W.MET_USER_AGENT.includes('github.com/OCHAGWU-001/ochagwu-world-weather'));
});
t('parseMet picks nearest hour, symbol, updated time', () => {
  const m = W.parseMet(metFixture, Date.parse('2026-12-20T10:40:00Z'));
  assert.strictEqual(m.temp, 31.2);
  assert.strictEqual(m.symbol, 'fair_day');
  assert.strictEqual(m.validTime, '2026-12-20T11:00:00Z');
  assert.strictEqual(m.updatedAt, '2026-12-20T09:29:29Z');
  assert.strictEqual(m.precipNextHourMm, 0.2);
  const early = W.parseMet(metFixture, Date.parse('2026-12-20T09:50:00Z'));
  assert.strictEqual(early.temp, 30.4);
});
t('parseMet failure: empty/malformed throws (UI shows unavailable)', () => {
  assert.throws(() => W.parseMet(null));
  assert.throws(() => W.parseMet({ properties: { timeseries: [] } }));
  assert.throws(() => W.parseMet({ properties: { timeseries: [
    { time: '2026-12-20T10:00:00Z', data: { instant: { details: {} } } }] } }));
});
t('compareSources: difference, average, missing side never faked', () => {
  const c = W.compareSources(32.0, 30.0); // Isaac's ~2C case
  assert.strictEqual(c.diff, -2.0);
  assert.strictEqual(c.average, 31.0);
  assert.strictEqual(W.fmtDiff(c.diff, 'C'), '-2.0°C');
  assert.strictEqual(W.fmtDiff(1.5, 'C'), '+1.5°C');
  assert.strictEqual(W.fmtDiff(2, 'F'), '+3.6°F'); // scale only, no offset
  assert.strictEqual(W.fmtTemp1(31.04, 'C'), '31.0°C');
  const missing = W.compareSources(32.0, null);
  assert.strictEqual(missing.diff, null);
  assert.strictEqual(missing.average, null);
  assert.strictEqual(missing.first, 32.0);
  assert.strictEqual(W.compareSources(null, null).average, null);
});
t('expanded forecast fields parse; old cache shape still safe', () => {
  const data = JSON.parse(JSON.stringify(fixture));
  data.current.wind_gusts_10m = 28.5; data.current.dew_point_2m = 24.1;
  data.current.visibility = 9000; data.current.cloud_cover = 40;
  data.current.precipitation = 0.1; data.current.precipitation_probability = 20;
  data.hourly.apparent_temperature = data.hourly.temperature_2m.map(v => v + 2);
  data.hourly.precipitation = data.hourly.temperature_2m.map(() => 0.3);
  data.hourly.wind_gusts_10m = data.hourly.temperature_2m.map(() => 30);
  data.daily.precipitation_sum = data.daily.time.map(() => 1.2);
  data.daily.wind_gusts_10m_max = data.daily.time.map(() => 44);
  data.daily.apparent_temperature_max = data.daily.temperature_2m_max.map(v => v + 3);
  data.daily.apparent_temperature_min = data.daily.temperature_2m_min.map(v => v + 1);
  data.daily.daylight_duration = data.daily.time.map(() => 43200);
  data.minutely_15 = { time: ['2026-12-20T11:00', '2026-12-20T11:15'],
    precipitation: [0, 0.4], weather_code: [2, 61] };
  const f = W.parseForecast(data, tokyo);
  assert.strictEqual(f.current.gustKph, 28.5);
  assert.strictEqual(f.current.dewPoint, 24.1);
  assert.strictEqual(f.current.visibilityM, 9000);
  assert.strictEqual(f.hourly[0].precipMm, 0.3);
  assert.strictEqual(f.daily[0].precipSumMm, 1.2);
  assert.strictEqual(f.daily[0].gustMaxKph, 44);
  assert.strictEqual(f.minutely.length, 2);
  const old = W.parseForecast(JSON.parse(JSON.stringify(fixture)), tokyo);
  assert.strictEqual(old.current.gustKph, null);
  assert.deepStrictEqual(old.minutely, []);
  const u = W.buildUrl(tokyo);
  ['wind_gusts_10m', 'dew_point_2m', 'visibility', 'minutely_15=precipitation'].forEach(
    s => assert.ok(u.includes(s), s));
});
t('air quality parse + EU/US AQI labels, failure is null', () => {
  const air = W.parseAir({ current: { time: '2026-12-20T11:00', european_aqi: 55,
    us_aqi: 130, pm2_5: 42.5, pm10: 80.1, dust: 12.0 } });
  assert.strictEqual(air.euAqi, 55); assert.strictEqual(air.pm25, 42.5);
  assert.strictEqual(W.aqiLabelEU(55), 'Moderate');
  assert.strictEqual(W.aqiLabelEU(15), 'Good');
  assert.strictEqual(W.aqiLabelUS(130), 'Unhealthy for sensitive groups');
  assert.strictEqual(W.aqiLabelUS(40), 'Good');
  assert.strictEqual(W.parseAir(null), null);
  assert.strictEqual(W.parseAir({ current: {} }), null);
  assert.ok(W.buildAirUrl(tokyo).includes('european_aqi,us_aqi,pm2_5,pm10,dust'));
});
t('moon phase calculated: known new/full moons', () => {
  const nm = W.moonPhase(new Date(Date.UTC(2000, 0, 6, 18, 14)));
  assert.strictEqual(nm.name, 'New moon');
  assert.ok(nm.illumination < 0.02);
  const fm = W.moonPhase(new Date(Date.UTC(2000, 0, 21, 4, 40))); // ~full
  assert.ok(fm.illumination > 0.95, String(fm.illumination));
});
t('rain outlook: totals, first wet slot, dry case, empty null', () => {
  const mins = Array.from({ length: 20 }, (_, i) => ({
    time: '2026-12-20T' + String(11 + Math.floor(i / 4)).padStart(2, '0') + ':' +
      String((i % 4) * 15).padStart(2, '0'),
    precipMm: i === 6 ? 0.5 : 0 }));
  const o = W.rainOutlook(mins, '2026-12-20T11:00');
  assert.strictEqual(o.entries.length, 16);
  assert.strictEqual(o.totalMm, 0.5);
  assert.strictEqual(o.firstWetIndex, 6);
  assert.ok(o.text.includes('12:30'));
  const dry = W.rainOutlook(mins.map(m => ({ ...m, precipMm: 0 })), '2026-12-20T11:00');
  assert.ok(/No rain/.test(dry.text));
  assert.strictEqual(W.rainOutlook([], '2026-12-20T11:00'), null);
  assert.strictEqual(W.rainOutlook(null), null);
});
t('hourly graph points scale within box; favourites toggle', () => {
  const g = W.hourlyGraphPoints([{ temp: 20 }, { temp: 30 }, { temp: 25 }], 720, 150, 26);
  assert.strictEqual(g.min, 20); assert.strictEqual(g.max, 30);
  assert.strictEqual(g.points[1].y, 26); // hottest at top padding
  assert.ok(g.polyline.split(' ').length === 3);
  assert.strictEqual(W.hourlyGraphPoints([{ temp: 20 }], 720, 150, 26), null);
  const lagos = { name: 'Lagos', country: 'Nigeria', lat: 6.5244, lon: 3.3792 };
  let favs = W.toggleFavourite([], lagos);
  assert.ok(W.isFavourite(favs, lagos));
  favs = W.toggleFavourite(favs, lagos);
  assert.strictEqual(favs.length, 0);
  assert.strictEqual(W.visibilityLabel(25000), 'Excellent');
  assert.strictEqual(W.visibilityLabel(500), 'Very poor');
  assert.strictEqual(W.dewPointLabel(25), 'very humid / muggy');
});
t('christmas theme: Dec 1-27 on, auto-off Dec 28, off rest of year', () => {
  const at = (m, d) => W.christmasTheme(new Date(2026, m, d, 12));
  assert.strictEqual(at(10, 30).active, false); // Nov 30
  assert.strictEqual(at(11, 1).active, true);
  assert.strictEqual(at(11, 1).daysToChristmas, 24);
  assert.strictEqual(at(11, 22).daysToChristmas, 3);
  assert.strictEqual(at(11, 24).phase, 'christmas-eve');
  assert.strictEqual(at(11, 25).phase, 'christmas-day');
  assert.ok(/Merry Christmas/.test(at(11, 25).message));
  assert.strictEqual(at(11, 26).phase, 'boxing-day');
  assert.strictEqual(at(11, 27).active, true);
  assert.strictEqual(at(11, 28).active, false); // auto-off, 3 days after Christmas
  assert.strictEqual(at(11, 31).active, false);
  assert.strictEqual(at(0, 1).active, false); // Jan 1
  assert.strictEqual(at(6, 25).active, false); // Jul 25
  assert.strictEqual(W.christmasTheme(new Date('nonsense')).active, false);
  // Same window every year, incl. leap years and day boundaries
  assert.strictEqual(W.christmasTheme(new Date(2028, 11, 1, 0, 1)).active, true);
  assert.strictEqual(W.christmasTheme(new Date(2028, 11, 27, 23, 59)).active, true);
  assert.strictEqual(W.christmasTheme(new Date(2028, 11, 28, 0, 1)).active, false);
});
console.log(`\n${n} tests passed`);

// ---- Edge-case boundaries (23 Dec 2026): advice/compass/moon/daylight/season ----
const adv = (cur, today) => W.advice({
  current: Object.assign({ code: 0, temp: 24, windKph: 5 }, cur),
  daily: [Object.assign({ rainChance: 0, uvMax: 0 }, today)] }).join(' ');
t('advice thresholds: rain chance, heat/cold, UV, wind exact boundaries', () => {
  assert.ok(/Fine weather/.test(adv({}, { rainChance: 29 })));
  assert.ok(/Some rain possible today \(30%\)/.test(adv({}, { rainChance: 30 })));
  assert.ok(/Some rain possible/.test(adv({}, { rainChance: 59 })));
  assert.ok(/High chance of rain today \(60%\)/.test(adv({}, { rainChance: 60 })));
  assert.ok(/Hot day/.test(adv({ temp: 32 })) && !/Extreme heat/.test(adv({ temp: 37.9 })));
  assert.ok(/Extreme heat/.test(adv({ temp: 38 })));
  assert.ok(!/jacket|Freezing/.test(adv({ temp: 18.1 })));
  assert.ok(/light jacket/.test(adv({ temp: 18 })) && /light jacket/.test(adv({ temp: 10.1 })));
  assert.ok(/warm jacket/.test(adv({ temp: 10 })) && /warm jacket/.test(adv({ temp: 0.1 })));
  assert.ok(/Freezing/.test(adv({ temp: 0 })));
  assert.ok(!/sunscreen/.test(adv({}, { uvMax: 7.9 })));
  assert.ok(/UV is very high/.test(adv({}, { uvMax: 8 })));
  assert.ok(/UV is extreme/.test(adv({}, { uvMax: 11 })));
  assert.ok(!/wind/.test(adv({ windKph: 39.9 })));
  assert.ok(/Strong wind \(40 km\/h\)/.test(adv({ windKph: 40 })));
  assert.ok(/Strong wind/.test(adv({ windKph: 49.9 })));
  assert.ok(/Dangerous wind \(50 km\/h\)/.test(adv({ windKph: 50 })));
});
t('advice priority + missing readings never invent tips', () => {
  // Storm outranks rain-chance; falling snow/rain outrank the forecast chance.
  assert.ok(/Thunderstorm/.test(adv({ code: 95 }, { rainChance: 90 })));
  assert.ok(!/High chance/.test(adv({ code: 95 }, { rainChance: 90 })));
  assert.ok(/Snow falling/.test(adv({ code: 73 }, { rainChance: 90 })));
  assert.ok(/Rain is falling/.test(adv({ code: 63 }, { rainChance: 90 })));
  // Regression: null temp used to satisfy temp <= 0 and report "Freezing".
  assert.ok(/Fine weather/.test(adv({ temp: null })));
  assert.ok(/Fine weather/.test(adv({ temp: undefined, windKph: null })));
  assert.ok(/Fine weather/.test(adv({ temp: NaN, windKph: Infinity })));
  assert.ok(/Fine weather/.test(adv({}, { rainChance: null, uvMax: null })));
});
t('compass sector boundaries, wrap, negative and invalid headings', () => {
  assert.strictEqual(W.compass(0), 'N');
  assert.strictEqual(W.compass(22.49), 'N');
  assert.strictEqual(W.compass(22.5), 'NE');   // sector edge rounds to next point
  assert.strictEqual(W.compass(67.5), 'E');
  assert.strictEqual(W.compass(337.49), 'NW');
  assert.strictEqual(W.compass(337.5), 'N');
  assert.strictEqual(W.compass(360), 'N');
  assert.strictEqual(W.compass(720 + 90), 'E');
  assert.strictEqual(W.compass(-45), 'NW');
  assert.strictEqual(W.compass(-22.5), 'N');
  assert.strictEqual(W.compass(-23), 'NW');
  assert.strictEqual(W.compass(-360), 'N');
  [null, undefined, NaN, Infinity, -Infinity].forEach(
    v => assert.strictEqual(W.compass(v), '—', String(v)));
});
t('moon phase boundaries: quarter/full, name edges, wrap, invalid date', () => {
  const knownNew = Date.UTC(2000, 0, 6, 18, 14);
  const atAge = days => W.moonPhase(new Date(knownNew + days * 86400000));
  const quarter = atAge(29.530588853 / 4);
  assert.strictEqual(quarter.name, 'First quarter');
  assert.ok(Math.abs(quarter.illumination - 0.5) < 0.01, String(quarter.illumination));
  const full = atAge(29.530588853 / 2);
  assert.strictEqual(full.name, 'Full moon');
  assert.ok(full.illumination > 0.99, String(full.illumination));
  assert.strictEqual(atAge(1.84566 - 0.01).name, 'New moon');
  assert.strictEqual(atAge(1.84566 + 0.01).name, 'Waxing crescent');
  assert.strictEqual(atAge(29.530588853 + 0.5).name, 'New moon'); // wraps to next cycle
  assert.strictEqual(atAge(-3).name, 'Waning crescent');          // before the epoch
  assert.ok(atAge(-3).ageDays >= 0 && atAge(-3).ageDays < 29.530588853);
  const bad = W.moonPhase(new Date('nonsense')); // regression: used to return NaN fields
  assert.ok(isFinite(bad.ageDays) && isFinite(bad.illumination));
  assert.ok(bad.illumination >= 0 && bad.illumination <= 1);
});
t('daylight formatting + parsing boundaries (polar day/night, 60m rollover)', () => {
  assert.strictEqual(W.fmtDaylight(0), '0h 0m');        // polar night is real, not missing
  assert.strictEqual(W.fmtDaylight(86400), '24h 0m');   // polar day
  assert.strictEqual(W.fmtDaylight(43200), '12h 0m');
  assert.strictEqual(W.fmtDaylight(43180), '12h 0m');   // 11h59m40s, never "11h 60m"
  assert.strictEqual(W.fmtDaylight(3599), '1h 0m');
  assert.strictEqual(W.fmtDaylight(3660), '1h 1m');
  [null, undefined, NaN, Infinity, -1, '43200'].forEach(
    v => assert.strictEqual(W.fmtDaylight(v), null, String(v)));
  const data = JSON.parse(JSON.stringify(fixture));
  data.daily.daylight_duration = [0, 86400];
  const f = W.parseForecast(data, tokyo);
  assert.strictEqual(f.daily[0].daylightSec, 0);
  assert.strictEqual(f.daily[1].daylightSec, 86400);
  const missing = W.parseForecast(JSON.parse(JSON.stringify(fixture)), tokyo);
  assert.strictEqual(missing.daily[0].daylightSec, null);
});
t('christmas gate exact instants: Dec 23 countdown, Dec 27 on, Dec 28 00:00 off', () => {
  const today = W.christmasTheme(new Date(2026, 11, 23, 12)); // 23 Dec 2026
  assert.strictEqual(today.active, true);
  assert.strictEqual(today.phase, 'countdown');
  assert.strictEqual(today.daysToChristmas, 2);
  assert.ok(/2 days to Christmas/.test(today.message));
  assert.strictEqual(W.christmasTheme(new Date(2026, 10, 30, 23, 59, 59)).active, false);
  assert.strictEqual(W.christmasTheme(new Date(2026, 11, 1, 0, 0, 0)).active, true);
  const last = W.christmasTheme(new Date(2026, 11, 27, 23, 59, 59));
  assert.strictEqual(last.active, true);
  assert.strictEqual(last.phase, 'season');
  const off = W.christmasTheme(new Date(2026, 11, 28, 0, 0, 0)); // auto-off, 3 days after Christmas
  assert.strictEqual(off.active, false);
  assert.strictEqual(off.phase, 'off');
  assert.strictEqual(off.daysToChristmas, null);
  assert.strictEqual(off.message, '');
});
t('missing/invalid GPS coords never resolve to a wrong nearest city', () => {
  // Regression: null coords coerced to 0,0 (Gulf of Guinea) and returned
  // a plausible-looking but wrong nearest place instead of no result.
  [null, undefined, NaN, Infinity, '35.7'].forEach(v => {
    assert.strictEqual(W.nearestPlace(v, 139.7), null, String(v));
    assert.strictEqual(W.nearestPlace(35.7, v), null, String(v));
    assert.ok(isNaN(W.haversineKm(v, 139.7, 35.7, 139.7)), String(v));
  });
  assert.strictEqual(W.nearestPlace(91, 139.7), null);   // latitude out of range
  assert.strictEqual(W.nearestPlace(35.7, 181), null);   // longitude out of range
  const tokyo = W.nearestPlace(35.6762, 139.6503);
  assert.ok(tokyo && tokyo.place.country === 'Japan' && tokyo.distanceKm < 10);
  assert.strictEqual(W.haversineKm(9, 8, 9, 8), 0);
  assert.ok(Math.abs(W.haversineKm(0, 0, 0, 180) - 20015) < 1); // antipodal, no NaN
});
t('negative UV/visibility and missing favourite place are not faked', () => {
  assert.strictEqual(W.uvLabel(-1), '—');        // used to read 'Low'
  assert.strictEqual(W.uvLabel(Infinity), '—');  // used to read 'Extreme'
  assert.strictEqual(W.uvLabel(0), 'Low');
  assert.strictEqual(W.visibilityLabel(-5), '—'); // used to read 'Very poor'
  assert.strictEqual(W.visibilityLabel(0), 'Very poor');
  const saved = [{ name: 'Tokyo', lat: 35.68, lon: 139.69 }];
  assert.deepStrictEqual(W.toggleFavourite(saved, null), saved); // used to save null
  assert.deepStrictEqual(W.toggleFavourite([], undefined), []);
});
t('snow showers are snowy, not rainy', () => {
  [71, 73, 75, 77, 85, 86].forEach(c => {
    assert.strictEqual(W.isRainy(c), false, 'code ' + c);
    assert.strictEqual(W.isSnowy(c), true, 'code ' + c);
  });
  [51, 61, 67, 80, 81, 82, 95, 96, 99].forEach(c =>
    assert.strictEqual(W.isRainy(c), true, 'code ' + c));
  [0, 3, 45, 48].forEach(c => assert.strictEqual(W.isRainy(c), false, 'code ' + c));
});
console.log(`\n${n} tests passed`);
