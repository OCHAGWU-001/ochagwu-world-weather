// OCHAGWU World Weather core — pure logic shared by web UI, Android app and tests.
// Weather + geocoding: Open-Meteo (free, no API key) https://open-meteo.com
// Bundled countries/major cities: world-data.js (dr5hn ODbL + GeoNames CC BY 4.0).
(function (root) {
  'use strict';

  var CODES = {
    0: ['Clear sky', '☀️', '🌙'], 1: ['Mainly clear', '🌤️', '🌙'],
    2: ['Partly cloudy', '⛅', '☁️'], 3: ['Overcast', '☁️', '☁️'],
    45: ['Fog', '🌫️', '🌫️'], 48: ['Rime fog', '🌫️', '🌫️'],
    51: ['Light drizzle', '🌦️', '🌦️'], 53: ['Drizzle', '🌦️', '🌦️'],
    55: ['Dense drizzle', '🌧️', '🌧️'], 56: ['Freezing drizzle', '🌧️', '🌧️'],
    57: ['Freezing drizzle', '🌧️', '🌧️'], 61: ['Light rain', '🌦️', '🌧️'],
    63: ['Rain', '🌧️', '🌧️'], 65: ['Heavy rain', '🌧️', '🌧️'],
    66: ['Freezing rain', '🌧️', '🌧️'], 67: ['Freezing rain', '🌧️', '🌧️'],
    71: ['Light snow', '🌨️', '🌨️'], 73: ['Snow', '🌨️', '🌨️'],
    75: ['Heavy snow', '❄️', '❄️'], 77: ['Snow grains', '🌨️', '🌨️'],
    80: ['Light showers', '🌦️', '🌧️'], 81: ['Showers', '🌧️', '🌧️'],
    82: ['Violent showers', '⛈️', '⛈️'], 85: ['Snow showers', '🌨️', '🌨️'],
    86: ['Snow showers', '🌨️', '🌨️'], 95: ['Thunderstorm', '⛈️', '⛈️'],
    96: ['Thunderstorm, hail', '⛈️', '⛈️'], 99: ['Thunderstorm, hail', '⛈️', '⛈️']
  };
  function describe(code, isDay) {
    var c = CODES[code] || ['Unknown', '🌡️', '🌡️'];
    return { label: c[0], icon: isDay === 0 ? c[2] : c[1] };
  }
  function isRainy(code) { return code >= 51 && code < 71 || code >= 80; }
  function isSnowy(code) { return code >= 71 && code <= 77 || code === 85 || code === 86; }
  function toUnit(celsius, unit) {
    if (celsius === null || celsius === undefined || isNaN(celsius)) return null;
    return unit === 'F' ? celsius * 9 / 5 + 32 : celsius;
  }
  function fmtTemp(celsius, unit) {
    var v = toUnit(celsius, unit);
    return v === null ? '—' : Math.round(v) + '°' + (unit === 'F' ? 'F' : 'C');
  }

  // ---- Places: bundled countries -> major cities (world-data.js) ----
  function placesData() {
    if (typeof WorldPlaces !== 'undefined') return WorldPlaces.COUNTRIES;
    if (root.WorldPlaces) return root.WorldPlaces.COUNTRIES;
    try { return require('./world-data.js').COUNTRIES; } catch (e) { return []; }
  }
  function countries() { return placesData(); }
  function citiesOf(countryName) {
    var c = placesData().filter(function (x) { return x.name === countryName; })[0];
    if (!c) return [];
    return c.cities.map(function (x) {
      return { name: x[0], country: c.name, iso2: c.iso2, emoji: c.emoji,
        lat: x[1], lon: x[2], timezone: x[3], population: x[4] };
    });
  }
  function allCities() {
    var out = [];
    placesData().forEach(function (c) { out = out.concat(citiesOf(c.name)); });
    return out;
  }
  function searchBundled(query, limit) {
    var q = (query || '').trim().toLowerCase();
    if (!q) return [];
    return allCities().filter(function (c) {
      return c.name.toLowerCase().indexOf(q) !== -1 ||
        c.country.toLowerCase().indexOf(q) !== -1;
    }).sort(function (a, b) { return (b.population || 0) - (a.population || 0); })
      .slice(0, limit || 30);
  }
  function placeLabel(p) {
    return p.name + (p.admin1 ? ', ' + p.admin1 : '') +
      (p.country ? ', ' + p.country : '') + (p.emoji ? ' ' + p.emoji : '');
  }

  // ---- Open-Meteo geocoding: any city/town/local area on Earth ----
  function buildGeocodeUrl(query, count) {
    return 'https://geocoding-api.open-meteo.com/v1/search?name=' +
      encodeURIComponent(query) + '&count=' + (count || 10) +
      '&language=en&format=json';
  }
  function parseGeocode(data) {
    if (!data || !data.results) return [];
    return data.results.map(function (r) {
      return { name: r.name, country: r.country || '', iso2: r.country_code || '',
        admin1: r.admin1 || '', admin2: r.admin2 || '',
        lat: r.latitude, lon: r.longitude, timezone: r.timezone || '',
        population: r.population || null, emoji: flagEmoji(r.country_code) };
    }).filter(function (p) { return typeof p.lat === 'number' && typeof p.lon === 'number'; });
  }
  function flagEmoji(iso2) {
    if (!iso2 || iso2.length !== 2) return '🌍';
    return String.fromCodePoint.apply(null, iso2.toUpperCase().split('').map(function (ch) {
      return 127397 + ch.charCodeAt(0);
    }));
  }

  function buildUrl(place) {
    var q = [
      'latitude=' + place.lat, 'longitude=' + place.lon,
      'current=temperature_2m,relative_humidity_2m,apparent_temperature,is_day,weather_code,wind_speed_10m,wind_direction_10m,surface_pressure',
      'hourly=temperature_2m,weather_code,precipitation_probability,is_day',
      'daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,sunrise,sunset,uv_index_max',
      'timezone=auto', 'forecast_days=7'
    ];
    return 'https://api.open-meteo.com/v1/forecast?' + q.join('&');
  }
  function parseForecast(data, place) {
    if (!data || data.error) throw new Error((data && data.reason) || 'Weather service error');
    if (!data.current || !data.hourly || !data.daily) throw new Error('Incomplete forecast');
    var nowIso = data.current.time;
    var hourly = [];
    for (var i = 0; i < data.hourly.time.length && hourly.length < 24; i++) {
      if (data.hourly.time[i] >= nowIso) {
        hourly.push({ time: data.hourly.time[i], temp: data.hourly.temperature_2m[i],
          code: data.hourly.weather_code[i],
          rainChance: data.hourly.precipitation_probability[i],
          isDay: data.hourly.is_day ? data.hourly.is_day[i] : 1 });
      }
    }
    var daily = data.daily.time.map(function (date, i) {
      return { date: date, code: data.daily.weather_code[i],
        max: data.daily.temperature_2m_max[i], min: data.daily.temperature_2m_min[i],
        rainChance: data.daily.precipitation_probability_max[i],
        sunrise: data.daily.sunrise[i], sunset: data.daily.sunset[i],
        uvMax: data.daily.uv_index_max ? data.daily.uv_index_max[i] : null };
    });
    return { city: place, timezone: data.timezone || place.timezone || '',
      fetchedAt: new Date().toISOString(),
      current: { time: data.current.time, temp: data.current.temperature_2m,
        feelsLike: data.current.apparent_temperature,
        humidity: data.current.relative_humidity_2m, isDay: data.current.is_day,
        code: data.current.weather_code, windKph: data.current.wind_speed_10m,
        windDir: data.current.wind_direction_10m, pressure: data.current.surface_pressure },
      hourly: hourly, daily: daily };
  }
  function compass(deg) {
    if (deg === null || deg === undefined || isNaN(deg)) return '—';
    var dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
    return dirs[Math.round(((deg % 360) + 360) % 360 / 45) % 8];
  }
  function uvLabel(uv) {
    if (uv === null || uv === undefined || isNaN(uv)) return '—';
    if (uv < 3) return 'Low'; if (uv < 6) return 'Moderate';
    if (uv < 8) return 'High'; if (uv < 11) return 'Very high';
    return 'Extreme';
  }
  function advice(f) {
    var c = f.current, today = f.daily[0] || {}, tips = [];
    if (c.code >= 95) tips.push('⛈️ Thunderstorm about — stay indoors if you can, avoid open fields and tall trees.');
    else if (isSnowy(c.code)) tips.push('❄️ Snow falling — warm layers, careful on icy roads and pavements.');
    else if (isRainy(c.code)) tips.push('☔ Rain is falling — carry an umbrella and expect slow traffic / flooded spots.');
    else if ((today.rainChance || 0) >= 60) tips.push('☔ High chance of rain today (' + today.rainChance + '%) — pack an umbrella.');
    else if ((today.rainChance || 0) >= 30) tips.push('🌦️ Some rain possible today (' + today.rainChance + '%) — an umbrella is a good idea.');
    if (c.temp >= 38) tips.push('🥵 Extreme heat — drink water often, rest in shade, avoid midday sun.');
    else if (c.temp >= 32) tips.push('☀️ Hot day — stay hydrated and use shade where you can.');
    if (c.temp <= 0) tips.push('🧊 Freezing — heavy coat, gloves and hat; watch for ice.');
    else if (c.temp <= 10) tips.push('🧥 Cold — a warm jacket will help.');
    else if (c.temp <= 18) tips.push('🧥 Cool — a light jacket will help.');
    if ((today.uvMax || 0) >= 8) tips.push('🧴 UV is ' + uvLabel(today.uvMax).toLowerCase() + ' today — sunscreen, cap and shade between 11am–3pm.');
    if (c.windKph >= 50) tips.push('💨 Dangerous wind (' + Math.round(c.windKph) + ' km/h) — secure loose items, be careful travelling.');
    else if (c.windKph >= 40) tips.push('💨 Strong wind (' + Math.round(c.windKph) + ' km/h) — secure loose items outdoors.');
    if (!tips.length) tips.push('✅ Fine weather — good day to be out and about.');
    return tips;
  }

  // ---- Alerts (opt-in notifications; same thresholds as Naija Weather v2) ----
  function buildAirUrl(place) {
    return 'https://air-quality-api.open-meteo.com/v1/air-quality?latitude=' + place.lat +
      '&longitude=' + place.lon + '&current=pm10,dust&timezone=auto';
  }
  function extremeAlerts(f, air) {
    var c = f.current, today = f.daily[0] || {}, out = [], where = f.city.name;
    if (c.code >= 95) out.push({ type: 'thunderstorm', title: '⛈️ Thunderstorm in ' + where, body: 'Thunderstorm now. Stay indoors if you can, avoid open fields and tall trees.' });
    else if (c.code === 65 || c.code === 66 || c.code === 67 || c.code === 82) out.push({ type: 'heavy-rain', title: '🌧️ Heavy rain in ' + where, body: 'Heavy rain now — expect flooding on low roads and slow traffic.' });
    if (c.code === 75) out.push({ type: 'heavy-snow', title: '❄️ Heavy snow in ' + where, body: 'Heavy snow now — avoid non-essential travel, watch for ice.' });
    if (c.temp >= 38 || (c.feelsLike || 0) >= 42) out.push({ type: 'heat', title: '🥵 Extreme heat in ' + where, body: Math.round(c.temp) + '°C (feels ' + Math.round(c.feelsLike) + '°C). Drink water often, rest in shade.' });
    if (c.temp <= -10) out.push({ type: 'cold', title: '🧊 Extreme cold in ' + where, body: Math.round(c.temp) + '°C — limit time outdoors, cover skin, watch for ice.' });
    if (c.humidity !== null && c.humidity >= 92 && c.temp >= 30) out.push({ type: 'humidity', title: '💦 Very humid in ' + where, body: 'Humidity ' + Math.round(c.humidity) + '% at ' + Math.round(c.temp) + '°C — take it easy outdoors, stay hydrated.' });
    if (c.windKph >= 50) out.push({ type: 'wind', title: '💨 Dangerous wind in ' + where, body: Math.round(c.windKph) + ' km/h wind — secure loose items, be careful on the road.' });
    if ((today.uvMax || 0) >= 11) out.push({ type: 'uv', title: '☀️ Extreme UV in ' + where, body: 'UV index ' + today.uvMax.toFixed(1) + ' today — sunscreen, cap and shade 11am–3pm.' });
    if (air && air.dust !== null && air.dust !== undefined && air.dust >= 150) out.push({ type: 'dust', title: '🌫️ Heavy dust in ' + where, body: 'Dust level ' + Math.round(air.dust) + ' µg/m³ — mask up, protect eyes, drive slowly.' });
    else if (air && air.pm10 !== null && air.pm10 !== undefined && air.pm10 >= 250) out.push({ type: 'dust', title: '🌫️ Poor air in ' + where, body: 'PM10 ' + Math.round(air.pm10) + ' µg/m³ — limit long outdoor exercise.' });
    return out;
  }
  function morningSummary(f) {
    var c = f.current, today = f.daily[0] || {}, d = describe(today.code, 1);
    var prep = advice(f).slice(0, 2).join(' ');
    return { title: '🌅 Good morning, ' + f.city.name + '!',
      body: d.icon + ' ' + d.label + ' today, ' + fmtTemp(today.min, 'C') + '–' + fmtTemp(today.max, 'C') +
        ', rain chance ' + (today.rainChance == null ? '—' : today.rainChance + '%') +
        '. Sunrise ' + (today.sunrise ? today.sunrise.slice(11, 16) : '—') +
        (f.timezone ? ' (' + f.timezone + ')' : '') + '. ' + prep };
  }
// 🌙 Good-night summary: overnight outlook + interactive preparation tips.
  // Cold -> cover up / heater; hot night -> AC or fan; rain/storm/dust/
  // humidity/wind -> practical home tips. Sent ~21:00 local (opt-in).
  function nightSummary(f, air) {
    var c = f.current || {}, today = f.daily[0] || {}, tomorrow = f.daily[1] || today;
    var night = (f.hourly || []).filter(function (h) {
      var hr = +String(h.time).slice(11, 13); return hr >= 21 || hr < 6;
    }).slice(0, 12);
    var temps = night.map(function (h) { return h.temp; })
      .filter(function (v) { return v !== null && v !== undefined && !isNaN(v); });
    var low = temps.length ? Math.min.apply(null, temps) : tomorrow.min;
    var chances = night.map(function (h) { return h.rainChance; })
      .filter(function (v) { return v !== null && v !== undefined && !isNaN(v); });
    var rain = chances.length ? Math.max.apply(null, chances) : tomorrow.rainChance;
    var codes = night.map(function (h) { return h.code; });
    var storm = codes.some(function (x) { return x >= 95; }) || c.code >= 95 || tomorrow.code >= 95;
    var snowy = codes.some(function (x) { return (x >= 71 && x <= 77) || x === 85 || x === 86; });
    var rainy = codes.some(isRainy) || isRainy(tomorrow.code || 0);
    var tips = [];
    if (storm) tips.push('⛈️ Thunderstorm tonight — stay indoors, unplug sensitive electronics, keep away from windows.');
    if (snowy || (low !== null && low !== undefined && low <= 5))
      tips.push('🥶 Very cold night (' + fmtTemp(low, 'C') + ') — cover up properly with warm clothing and a thick blanket, and use a heater if you have one. Keep windows shut against the cold.');
    else if (low !== null && low !== undefined && low <= 12)
      tips.push('🧥 Cold night (' + fmtTemp(low, 'C') + ') — cover up properly, warm clothing and blanket; a heater will help if you have one.');
    else if (low !== null && low !== undefined && low <= 18)
      tips.push('🧣 Cool night (' + fmtTemp(low, 'C') + ') — a blanket and light jacket for early morning will keep you comfortable.');
    if ((low !== null && low !== undefined && low >= 27) || c.temp >= 32)
      tips.push('🥵 Hot night ahead — switch on the AC or a fan to cool off, wear light clothing and keep drinking water before bed.');
    if (!storm && (rainy || (rain || 0) >= 60))
      tips.push('🌧️ Rain tonight (' + (rain == null ? '—' : rain + '%') + ' chance) — close windows, bring in or secure items outside, and keep an umbrella ready for the morning.');
    else if (!storm && (rain || 0) >= 30)
      tips.push('🌦️ Some rain possible overnight (' + rain + '%) — close windows just in case and keep an umbrella handy for morning.');
    if (air && ((air.dust != null && air.dust >= 150) || (air.pm10 != null && air.pm10 >= 250)))
      tips.push('🌫️ Dusty air tonight — keep windows closed, and mask up if you must go out early tomorrow.');
    if (c.humidity !== null && c.humidity !== undefined && c.humidity >= 85 && (c.temp >= 27 || (low || 0) >= 24))
      tips.push('💦 Humid night (' + Math.round(c.humidity) + '%) — a fan or AC on dry mode will help you sleep; light bedding is best.');
    if (c.windKph >= 40)
      tips.push('💨 Strong wind tonight (' + Math.round(c.windKph) + ' km/h) — secure loose items outside and shut windows firmly.');
    if (!tips.length)
      tips.push('😴 A calm, comfortable night ahead — open a window for fresh air if you like, and rest well.');
    return {
      title: '🌙 Good night, ' + f.city.name + '!',
      body: 'Overnight low ' + fmtTemp(low, 'C') + ', tomorrow up to ' + fmtTemp(tomorrow.max, 'C') +
        ', rain chance ' + (rain == null ? '—' : rain + '%') + '. ' +
        tips.slice(0, 3).join(' ') + ' Sleep well! 🌙'
    };
  }
  function haversineKm(lat1, lon1, lat2, lon2) {
    var R = 6371, p = Math.PI / 180;
    var a = Math.sin((lat2 - lat1) * p / 2) * Math.sin((lat2 - lat1) * p / 2) +
      Math.cos(lat1 * p) * Math.cos(lat2 * p) *
      Math.sin((lon2 - lon1) * p / 2) * Math.sin((lon2 - lon1) * p / 2);
    return 2 * R * Math.asin(Math.sqrt(a));
  }
  function quakeAlert(feature, place) {
    var pr = feature.properties || {}, g = (feature.geometry || {}).coordinates || [];
    if (pr.mag === null || pr.mag === undefined || g.length < 2) return null;
    var dist = haversineKm(place.lat, place.lon, g[1], g[0]);
    if (dist > 1000 && pr.mag < 7) return null;
    return { type: 'earthquake', id: feature.id || pr.code || pr.place,
      title: '🌍 Earthquake M' + pr.mag.toFixed(1) + ' — ' + pr.place,
      body: Math.round(dist) + ' km from ' + place.name + '. Source: USGS. Follow local safety guidance.' };
  }
  function gdacsAlert(ev, place) {
    if (ev.type !== 'TC' && ev.type !== 'VO') return null;
    var dist = (ev.lat === null || ev.lat === undefined) ? null
      : haversineKm(place.lat, place.lon, ev.lat, ev.lon);
    var major = ev.alertLevel === 'Orange' || ev.alertLevel === 'Red';
    if (!major && (dist === null || dist > 1500)) return null;
    var icon = ev.type === 'TC' ? '🌀' : '🌋';
    var kind = ev.type === 'TC' ? 'Tropical storm / hurricane / typhoon' : 'Volcano';
    return { type: ev.type === 'TC' ? 'storm' : 'volcano', id: ev.id || ev.title,
      title: icon + ' ' + kind + ' alert — ' + (ev.country || ''),
      body: ev.title + (dist === null ? '' : ' (' + Math.round(dist) + ' km from ' + place.name + ')') +
        '. Source: GDACS. Follow local safety guidance.' };
  }

  // Compact summary for home-screen / desktop widgets.
  function widgetSummary(f, unit) {
    if (!f || !f.current || !f.city) return { place: 'OCHAGWU World Weather', temp: '--', condition: 'Tap to open', hilo: '', icon: '\u{1F326}\uFE0F' };
    var c = f.current, d = describe(c.code, c.isDay), today = (f.daily || [])[0] || {};
    return { place: placeLabel(f.city), temp: fmtTemp(c.temp, unit), icon: d.icon,
      condition: d.label + ' \u00B7 feels ' + fmtTemp(c.feelsLike, unit),
      hilo: 'H ' + fmtTemp(today.max, unit) + '  L ' + fmtTemp(today.min, unit) +
        (today.rainChance == null ? '' : '  Rain ' + today.rainChance + '%'),
      updated: c.time || '' };
  }
  // Responsive mode for phones, split-screen halves, foldables, tablets, desktop.
  function layoutMode(width, height) {
    var w = Number(width) || 0, h = Number(height) || 0;
    if (w > 0 && w <= 340) return 'mini';        // floating / PiP / narrow split half
    if (w <= 600) return 'phone';
    if (w <= 900) return h > w ? 'tablet-portrait' : 'foldable'; // unfolded flip/fold, small tablet
    if (w <= 1280) return 'tablet';
    return 'desktop';
  }

  var api = { describe: describe, isRainy: isRainy, isSnowy: isSnowy, toUnit: toUnit,
    fmtTemp: fmtTemp, buildUrl: buildUrl, parseForecast: parseForecast, compass: compass,
    uvLabel: uvLabel, advice: advice, placesData: placesData, countries: countries,
    citiesOf: citiesOf, allCities: allCities, searchBundled: searchBundled,
    placeLabel: placeLabel, buildGeocodeUrl: buildGeocodeUrl, parseGeocode: parseGeocode,
    flagEmoji: flagEmoji, buildAirUrl: buildAirUrl, extremeAlerts: extremeAlerts,
    morningSummary: morningSummary, nightSummary: nightSummary, haversineKm: haversineKm, quakeAlert: quakeAlert,
    gdacsAlert: gdacsAlert, widgetSummary: widgetSummary, layoutMode: layoutMode };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.WeatherCore = api;
})(typeof window !== 'undefined' ? window : globalThis);
