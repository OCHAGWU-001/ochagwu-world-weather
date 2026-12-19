// Landmark imagery — Wikipedia/Wikimedia Commons page images (free, no key).
// Curated overrides make the RIGHT monument show for major places; anything
// else falls back to the place's own Wikipedia image, then a labelled
// state/country landmark, then a generated "Welcome to ..." signboard
// graphic (never a wrong place's photo, never a scraped Google Maps photo).
(function (root) {
  'use strict';

  // Country -> most recognised monument/site (Wikipedia article titles,
  // each verified to resolve to a page image, Dec 2026).
  var COUNTRY = {
    'Nigeria': 'Zuma Rock', 'France': 'Eiffel Tower', 'Egypt': 'Great Pyramid of Giza',
    'United States': 'Statue of Liberty', 'United Kingdom': 'Big Ben',
    'United Arab Emirates': 'Burj Khalifa', 'India': 'Taj Mahal',
    'Brazil': 'Christ the Redeemer (statue)', 'Australia': 'Sydney Opera House',
    'Japan': 'Mount Fuji', 'China': 'Great Wall of China', 'Italy': 'Colosseum',
    'Spain': 'Sagrada Família', 'South Africa': 'Table Mountain', 'Canada': 'CN Tower',
    'Germany': 'Brandenburg Gate', 'Russia': 'Saint Basil\'s Cathedral',
    'Greece': 'Acropolis of Athens', 'Turkey': 'Hagia Sophia',
    'Malaysia': 'Petronas Towers', 'Singapore': 'Marina Bay Sands',
    'Thailand': 'Wat Arun', 'Cambodia': 'Angkor Wat', 'Myanmar': 'Shwedagon Pagoda',
    'Indonesia': 'Borobudur', 'Vietnam': 'Ha Long Bay', 'South Korea': 'Gyeongbokgung',
    'Taiwan': 'Taipei 101', 'Pakistan': 'Faisal Mosque', 'Nepal': 'Boudhanath',
    'Sri Lanka': 'Sigiriya', 'Bhutan': 'Paro Taktsang', 'Bangladesh': 'Cox\'s Bazar',
    'Tanzania': 'Mount Kilimanjaro', 'Zambia': 'Victoria Falls', 'Zimbabwe': 'Victoria Falls',
    'Morocco': 'Djemaa el-Fna', 'Kenya': 'Mount Kenya', 'Ethiopia': 'Rock-Hewn Churches, Lalibela',
    'Mali': 'Great Mosque of Djenné', 'Namibia': 'Sossusvlei', 'Botswana': 'Okavango Delta',
    'Madagascar': 'Avenue of the Baobabs', 'Jordan': 'Petra', 'Qatar': 'Doha',
    'Saudi Arabia': 'Al-Ula', 'Kuwait': 'Kuwait Towers', 'Oman': 'Sultan Qaboos Grand Mosque',
    'Lebanon': 'Baalbek', 'Israel': 'Western Wall', 'Iran': 'Persepolis',
    'Netherlands': 'Amsterdam', 'Belgium': 'Atomium', 'Ireland': 'Cliffs of Moher',
    'Portugal': 'Belém Tower', 'Switzerland': 'Matterhorn', 'Austria': 'Schönbrunn Palace',
    'Czechia': 'Charles Bridge', 'Hungary': 'Hungarian Parliament Building',
    'Croatia': 'Dubrovnik', 'Denmark': 'Nyhavn', 'Norway': 'Geirangerfjord',
    'Ukraine': 'Saint Sophia Cathedral, Kyiv', 'Georgia': 'Mount Kazbek',
    'Azerbaijan': 'Flame Towers', 'Uzbekistan': 'Registan', 'Kyrgyzstan': 'Issyk-Kul',
    'Mongolia': 'Gobi Desert', 'Mexico': 'Chichen Itza', 'Peru': 'Machu Picchu',
    'Argentina': 'Perito Moreno Glacier', 'Chile': 'Torres del Paine',
    'Bolivia': 'Salar de Uyuni', 'Ecuador': 'Galápagos Islands',
    'Colombia': 'Cartagena, Colombia', 'Cuba': 'Old Havana', 'Panama': 'Panama Canal',
    'Costa Rica': 'Arenal Volcano', 'Guatemala': 'Tikal', 'Jamaica': 'Blue Mountains (Jamaica)',
    'New Zealand': 'Milford Sound', 'Fiji': 'Suva', 'Ghana': 'Accra',
    'Cameroon': 'Mount Cameroon', 'Uganda': 'Kampala', 'Rwanda': 'Kigali',
    'Angola': 'Luanda', 'Senegal': 'Dakar', 'Algeria': 'Algiers', 'Tunisia': 'Tunis',
    'Sudan': 'Khartoum', 'Somalia': 'Mogadishu',
    'Philippines': 'Manila', 'Hong Kong': 'Victoria Harbour'
  };

  // Nigerian state -> recognisable place (verified titles; missing states
  // fall back to the state article image, then Zuma Rock labelled Nigeria).
  var NG_STATE = {
    'Lagos': 'Lekki-Ikoyi Link Bridge', 'Federal Capital Territory': 'Zuma Rock',
    'FCT': 'Zuma Rock', 'Benue': 'Makurdi', 'Kano': 'Kano State',
    'Oyo': 'Ibadan', 'Rivers': 'Port Harcourt', 'Edo': 'Benin City',
    'Plateau': 'Jos', 'Kaduna': 'Kaduna', 'Enugu': 'Enugu State',
    'Borno': 'Maiduguri', 'Cross River': 'Calabar', 'Kwara': 'Ilorin',
    'Ogun': 'Olumo Rock', 'Delta': 'Warri', 'Sokoto': 'Sokoto State',
    'Anambra': 'Onitsha', 'Abia': 'Aba, Nigeria', 'Imo': 'Owerri',
    'Akwa Ibom': 'Uyo', 'Ondo': 'Akure', 'Bauchi': 'Bauchi State',
    'Adamawa': 'Yola, Nigeria', 'Niger': 'Minna', 'Kogi': 'Lokoja',
    'Anambra ': 'Onitsha', 'Ebonyi': 'Abakaliki', 'Ekiti': 'Ado Ekiti',
    'Jigawa': 'Dutse', 'Kebbi': 'Birnin Kebbi', 'Zamfara': 'Gusau',
    'Nasarawa': 'Lafia', 'Taraba': 'Jalingo', 'Yobe': 'Damaturu',
    'Gombe': 'Gombe, Nigeria', 'Osun': 'Ilesa', 'Bayelsa': 'Yenagoa',
    'Katsina': 'Katsina', 'Oyo ': 'Ibadan'
  };

  // City/place -> landmark (verified titles).
  var CITY = {
    'Lagos': 'Lekki-Ikoyi Link Bridge', 'Abuja': 'Zuma Rock', 'Kano': 'Kano State',
    'Makurdi': 'Makurdi', 'Paris': 'Eiffel Tower', 'Cairo': 'Great Pyramid of Giza',
    'New York': 'Statue of Liberty', 'London': 'Big Ben', 'Dubai': 'Burj Khalifa',
    'Agra': 'Taj Mahal', 'Rio de Janeiro': 'Christ the Redeemer (statue)',
    'Sydney': 'Sydney Opera House', 'Tokyo': 'Mount Fuji', 'Beijing': 'Great Wall of China',
    'Rome': 'Colosseum', 'Barcelona': 'Sagrada Família', 'Cape Town': 'Table Mountain',
    'Toronto': 'CN Tower', 'Berlin': 'Brandenburg Gate', 'Athens': 'Acropolis of Athens',
    'Istanbul': 'Hagia Sophia', 'Kuala Lumpur': 'Petronas Towers',
    'Bangkok': 'Wat Arun', 'Delhi': 'India Gate', 'Mumbai': 'Gateway of India',
    'Jaipur': 'Hawa Mahal', 'Hyderabad': 'Charminar', 'Lahore': 'Badshahi Mosque',
    'Islamabad': 'Faisal Mosque', 'Kathmandu': 'Boudhanath', 'Nairobi': 'Nairobi',
    'Accra': 'Accra', 'Abeokuta': 'Olumo Rock', 'Ibadan': 'Ibadan',
    'Port Harcourt': 'Port Harcourt', 'Benin City': 'Benin City', 'Jos': 'Jos',
    'Kaduna': 'Kaduna', 'Maiduguri': 'Maiduguri', 'Calabar': 'Calabar',
    'Ilorin': 'Ilorin', 'Warri': 'Warri', 'Onitsha': 'Onitsha', 'Owerri': 'Owerri',
    'Uyo': 'Uyo', 'Akure': 'Akure', 'Minna': 'Minna', 'Lokoja': 'Lokoja',
    'Awka': 'Awka', 'Asaba': 'Asaba', 'Zaria': 'Zaria', 'Ikeja': 'Ikeja',
    'Badagry': 'Badagry', 'Ikorodu': 'Ikorodu', 'Epe': 'Epe, Lagos State',
    'Surulere': 'Surulere', 'Alimosho': 'Alimosho', 'Eti-Osa': 'Eti-Osa',
    'Agege': 'Agege', 'Apapa': 'Apapa', 'Lagos Island': 'Lagos Island',
    'Ibeju-Lekki': 'Ibeju-Lekki', 'Oshodi-Isolo': 'Oshodi-Isolo',
    'Ajeromi-Ifelodun': 'Ajeromi-Ifelodun', 'Amuwo-Odofin': 'Amuwo-Odofin',
    'Kosofe': 'Kosofe', 'Somolu': 'Somolu', 'Ogbomosho': 'Ogbomosho',
    'Ilesa': 'Ilesa', 'Saki': 'Saki', 'Bida': 'Bida', 'Ikot Ekpene': 'Ikot Ekpene',
    'Umuahia': 'Umuahia', 'Abakaliki': 'Abakaliki', 'Ado Ekiti': 'Ado Ekiti',
    'Damaturu': 'Damaturu', 'Dutse': 'Dutse', 'Birnin Kebbi': 'Birnin Kebbi',
    'Gusau': 'Gusau', 'Lafia': 'Lafia', 'Jalingo': 'Jalingo'
  };

  function clean(s) { return String(s || '').trim(); }

  // Ordered candidate article titles for a place. Each: {title, label, kind}
  // kind: landmark | place | region (labelled fallback) — never mislabelled.
  function candidatesFor(place) {
    var out = [], seen = {};
    function add(title, label, kind) {
      title = clean(title); if (!title || seen[title]) return;
      seen[title] = 1; out.push({ title: title, label: label, kind: kind });
    }
    if (!place) return out;
    var name = clean(place.name), state = clean(place.state || place.admin1),
        country = clean(place.country);
    if (CITY[name]) add(CITY[name], CITY[name] === name ? name : CITY[name] + ', ' + name, 'landmark');
    add(name, name, 'place');
    if (state && name) add(name + ', ' + state, name, 'place');
    if (country && name) add(name + ', ' + country, name, 'place');
    if (state && NG_STATE[state]) add(NG_STATE[state], NG_STATE[state] + ' (' + state + ' State)', 'region');
    if (state) add(state + ' State', state + ' State', 'region');
    if (state) add(state, state, 'region');
    if (country && COUNTRY[country]) add(COUNTRY[country], COUNTRY[country] + ' (' + country + ')', 'region');
    if (country) add(country, country, 'region');
    if (!country && state) add('Zuma Rock', 'Zuma Rock (Nigeria)', 'region');
    return out;
  }
  function countryCandidates(country) {
    var out = [];
    if (COUNTRY[country]) out.push({ title: COUNTRY[country], label: COUNTRY[country] + ' (' + country + ')', kind: 'landmark' });
    out.push({ title: country, label: country, kind: 'place' });
    return out;
  }
  function stateCandidates(state) {
    var out = [];
    if (NG_STATE[state]) out.push({ title: NG_STATE[state], label: NG_STATE[state] + ' (' + state + ')', kind: 'landmark' });
    out.push({ title: state + ' State', label: state + ' State', kind: 'place' });
    out.push({ title: state, label: state, kind: 'place' });
    out.push({ title: 'Zuma Rock', label: 'Zuma Rock (Nigeria)', kind: 'region' });
    return out;
  }

  function buildWikiUrl(titles, size) {
    return 'https://en.wikipedia.org/w/api.php?action=query&format=json&origin=*' +
      '&prop=pageimages&piprop=thumbnail&pithumbsize=' + (size || 800) +
      '&redirects=1&titles=' + titles.map(encodeURIComponent).join('|');
  }
  // API JSON -> {articleTitle: imageUrl}; follows redirects/normalisation.
  function parseWikiImages(data) {
    var map = {};
    if (!data || !data.query) return map;
    var pages = data.query.pages || {};
    Object.keys(pages).forEach(function (id) {
      var p = pages[id];
      if (p && p.title && p.thumbnail && p.thumbnail.source) map[p.title] = p.thumbnail.source;
    });
    (data.query.redirects || []).forEach(function (r) {
      if (map[r.to]) map[r.from] = map[r.to];
    });
    (data.query.normalized || []).forEach(function (r) {
      if (map[r.to]) map[r.from] = map[r.to];
    });
    return map;
  }
  function pickImage(candidates, images) {
    for (var i = 0; i < candidates.length; i++) {
      var c = candidates[i];
      if (images[c.title]) return { url: images[c.title], title: c.title, label: c.label, kind: c.kind };
    }
    return null;
  }
  function attribution(img) {
    if (!img) return '';
    return '📸 ' + img.label + ' — image: Wikipedia / Wikimedia Commons (free licence; tap to view article)';
  }
  function articleUrl(title) {
    return 'https://en.wikipedia.org/wiki/' + encodeURIComponent(String(title).replace(/ /g, '_'));
  }
  // Signboard fallback text (generated graphic, clearly not a photo).
  function signboard(place) {
    var name = clean(place && place.name) || 'your town';
    var region = clean(place && (place.state || place.country));
    var isLga = !!(place && place.state);
    return {
      top: 'WELCOME TO',
      main: name.toUpperCase(),
      sub: isLga ? 'Local Government Area' + (region ? ' · ' + region + ' State' : '')
                 : (region && region !== name ? region : 'Have a beautiful day ☀️'),
      note: 'Signboard graphic — no free photo of ' + name + ' found yet'
    };
  }

  var api = { COUNTRY: COUNTRY, NG_STATE: NG_STATE, CITY: CITY,
    candidatesFor: candidatesFor, countryCandidates: countryCandidates,
    stateCandidates: stateCandidates, buildWikiUrl: buildWikiUrl,
    parseWikiImages: parseWikiImages, pickImage: pickImage,
    attribution: attribution, articleUrl: articleUrl, signboard: signboard };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.Landmarks = api;
})(typeof window !== 'undefined' ? window : globalThis);
