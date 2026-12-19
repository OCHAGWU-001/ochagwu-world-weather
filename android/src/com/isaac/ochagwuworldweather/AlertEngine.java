package com.isaac.ochagwuworldweather;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;
import org.json.JSONArray;
import org.json.JSONObject;
import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.text.SimpleDateFormat;
import java.util.Calendar;
import java.util.Date;
import java.util.Locale;
import java.util.TimeZone;

// Opt-in alerts only. Settings + selected place arrive from the WebView bridge.
// Sunrise good-morning (daily, rescheduled from Open-Meteo sunrise),
// extreme weather + USGS earthquakes + GDACS storms/volcanoes every 3 hours.
// Dedupe per day/type/event so the user is never spammed.
public class AlertEngine {
    static final String PREFS = "ochagwu_world_weather";
    static final String CHANNEL = "ochagwu_alerts";
    static final int REQ_SUNRISE = 101, REQ_CHECK = 102, REQ_NIGHT = 103;

    static SharedPreferences prefs(Context c) { return c.getSharedPreferences(PREFS, Context.MODE_PRIVATE); }

    static void saveSettings(Context c, String json) {
        try {
            JSONObject o = new JSONObject(json);
            JSONObject s = o.optJSONObject("settings");
            JSONObject p = o.optJSONObject("place");
            SharedPreferences.Editor e = prefs(c).edit();
            if (s != null) {
                e.putBoolean("morning", s.optBoolean("morning"));
                e.putBoolean("night", s.optBoolean("night"));
                e.putBoolean("extreme", s.optBoolean("extreme"));
                e.putBoolean("quake", s.optBoolean("quake"));
                e.putBoolean("storm", s.optBoolean("storm"));
            }
            if (p != null) {
                e.putString("placeName", p.optString("name", "Lagos"));
                e.putString("placeCountry", p.optString("country", "Nigeria"));
                e.putString("placeTz", p.optString("timezone", "Africa/Lagos"));
                e.putFloat("lat", (float) p.optDouble("lat", 6.5244));
                e.putFloat("lon", (float) p.optDouble("lon", 3.3792));
            }
            e.apply();
        } catch (Exception ignored) { }
        scheduleAll(c);
    }

    static boolean anyOn(Context c) {
        SharedPreferences p = prefs(c);
        return p.getBoolean("morning", false) || p.getBoolean("night", false) || p.getBoolean("extreme", false)
            || p.getBoolean("quake", false) || p.getBoolean("storm", false);
    }

    static PendingIntent pending(Context c, int req, String action) {
        Intent i = new Intent(c, AlertReceiver.class).setAction(action);
        return PendingIntent.getBroadcast(c, req, i,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    static void scheduleAll(Context c) {
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        SharedPreferences p = prefs(c);
        // 3-hourly checks (extreme / quake / storm)
        if (p.getBoolean("extreme", false) || p.getBoolean("quake", false) || p.getBoolean("storm", false)) {
            am.setInexactRepeating(AlarmManager.RTC_WAKEUP,
                System.currentTimeMillis() + 60_000, 3L * 60 * 60 * 1000,
                pending(c, REQ_CHECK, "com.isaac.ochagwuworldweather.CHECK"));
        } else {
            am.cancel(pending(c, REQ_CHECK, "com.isaac.ochagwuworldweather.CHECK"));
        }
        // Sunrise: use stored next-sunrise if future, else tomorrow 06:30 local as a
        // placeholder; the receiver re-fetches the real sunrise and reschedules daily.
        if (p.getBoolean("morning", false)) {
            long next = p.getLong("nextSunrise", 0);
            if (next <= System.currentTimeMillis()) {
                Calendar cal = Calendar.getInstance();
                cal.add(Calendar.DAY_OF_YEAR, 1);
                cal.set(Calendar.HOUR_OF_DAY, 6); cal.set(Calendar.MINUTE, 30);
                cal.set(Calendar.SECOND, 0);
                next = cal.getTimeInMillis();
            }
            try {
                am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, next,
                    pending(c, REQ_SUNRISE, "com.isaac.ochagwuworldweather.SUNRISE"));
            } catch (SecurityException se) {
                am.set(AlarmManager.RTC_WAKEUP, next, pending(c, REQ_SUNRISE, "com.isaac.ochagwuworldweather.SUNRISE"));
            }
        } else {
            am.cancel(pending(c, REQ_SUNRISE, "com.isaac.ochagwuworldweather.SUNRISE"));
        }

        // 🌙 Good night: 21:00 local time for the selected place, rescheduled
        // daily by the receiver (and restored on boot via scheduleAll).
        if (p.getBoolean("night", false)) {
            long at = nextNinePm(c);
            try {
                am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at,
                    pending(c, REQ_NIGHT, "com.isaac.ochagwuworldweather.NIGHT"));
            } catch (SecurityException se) {
                am.set(AlarmManager.RTC_WAKEUP, at, pending(c, REQ_NIGHT, "com.isaac.ochagwuworldweather.NIGHT"));
            }
        } else {
            am.cancel(pending(c, REQ_NIGHT, "com.isaac.ochagwuworldweather.NIGHT"));
        }
    }

    static String get(String url) throws Exception {
        HttpURLConnection con = (HttpURLConnection) new URL(url).openConnection();
        con.setConnectTimeout(15000); con.setReadTimeout(20000);
        con.setRequestProperty("User-Agent", "WorldWeather/1.1 (Isaac Ochagwu Ijachi)");
        BufferedReader r = new BufferedReader(new InputStreamReader(con.getInputStream(), "UTF-8"));
        StringBuilder sb = new StringBuilder(); String line;
        while ((line = r.readLine()) != null) sb.append(line).append('\n');
        r.close();
        return sb.toString();
    }

    static void notify(Context c, String key, String title, String body) {
        SharedPreferences p = prefs(c);
        String today = new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date());
        String dedupe = "sent_" + today + "_" + key;
        if (p.getBoolean(dedupe, false)) return;
        p.edit().putBoolean(dedupe, true).apply();
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;
        if (Build.VERSION.SDK_INT >= 26) {
            nm.createNotificationChannel(new NotificationChannel(CHANNEL,
                "Weather & safety alerts", NotificationManager.IMPORTANCE_DEFAULT));
        }
        Intent open = new Intent(c, MainActivity.class);
        PendingIntent pi = PendingIntent.getActivity(c, key.hashCode(), open,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        Notification.Builder b = Build.VERSION.SDK_INT >= 26
            ? new Notification.Builder(c, CHANNEL) : new Notification.Builder(c);
        b.setSmallIcon(android.R.drawable.ic_dialog_info)
         .setContentTitle(title)
         .setContentText(body)
         .setStyle(new Notification.BigTextStyle().bigText(body))
         .setContentIntent(pi).setAutoCancel(true);
        try { nm.notify(key.hashCode(), b.build()); } catch (SecurityException ignored) { }
    }

    static JSONObject forecast(Context c) throws Exception {
        SharedPreferences p = prefs(c);
        String url = "https://api.open-meteo.com/v1/forecast?latitude=" + p.getFloat("lat", 6.5244f)
            + "&longitude=" + p.getFloat("lon", 3.3792f)
            + "&current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m"
            + "&hourly=temperature_2m,weather_code,precipitation_probability"
            + "&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,sunrise,sunset,uv_index_max"
            + "&timezone=auto&forecast_days=2";
        return new JSONObject(get(url));
    }

    // Sunrise good-morning + reschedule tomorrow at the real sunrise.
    static void runSunrise(Context c) {
        SharedPreferences p = prefs(c);
        if (!p.getBoolean("morning", false)) return;
        String name = p.getString("placeName", "your place");
        try {
            JSONObject f = forecast(c);
            JSONObject daily = f.getJSONObject("daily");
            String sunrise = daily.getJSONArray("sunrise").getString(0);
            // Schedule tomorrow's sunrise (daily[1]) in the place's own timezone.
            if (daily.getJSONArray("sunrise").length() > 1) {
                String tomorrow = daily.getJSONArray("sunrise").getString(1);
                SimpleDateFormat fmt = new SimpleDateFormat("yyyy-MM-dd'T'HH:mm", Locale.US);
                fmt.setTimeZone(TimeZone.getTimeZone(p.getString("placeTz", "Africa/Lagos")));
                long at = fmt.parse(tomorrow).getTime();
                p.edit().putLong("nextSunrise", at).apply();
            }
            int code = daily.getJSONArray("weather_code").getInt(0);
            double max = daily.getJSONArray("temperature_2m_max").getDouble(0);
            double min = daily.getJSONArray("temperature_2m_min").getDouble(0);
            int rain = daily.getJSONArray("precipitation_probability_max").optInt(0, -1);
            String prep = code >= 95 ? "Thunderstorm expected — plan indoor, avoid open fields."
                : code >= 51 || rain >= 60 ? "Pack an umbrella, expect slow traffic."
                : max >= 35 ? "Serious heat — carry water, rest in shade."
                : rain >= 30 ? "Some rain possible — an umbrella is a good idea."
                : "Fine day to be out and about.";
            notify(c, "morning", "🌅 Good morning, " + name + "!",
                Math.round(min) + "–" + Math.round(max) + "°C today, rain chance "
                + (rain < 0 ? "—" : rain + "%") + ", sunrise "
                + (sunrise.length() >= 16 ? sunrise.substring(11, 16) : sunrise) + ". " + prep);
        } catch (Exception e) {
            notify(c, "morning", "🌅 Good morning, " + name + "!",
                "Open OCHAGWU World Weather for today's forecast and preparation tips.");
        }
        scheduleAll(c);
    }


    // Place timezone (from bundled/geocoded place, refreshed from forecast);
    // falls back to device timezone if unknown/invalid.
    static TimeZone placeTz(Context c) {
        String id = prefs(c).getString("placeTz", "");
        if (id != null && !id.isEmpty()) {
            for (String known : TimeZone.getAvailableIDs()) {
                if (known.equals(id)) return TimeZone.getTimeZone(id);
            }
        }
        return TimeZone.getDefault();
    }

    static long nextNinePm(Context c) {
        Calendar cal = Calendar.getInstance(placeTz(c));
        cal.set(Calendar.HOUR_OF_DAY, 21); cal.set(Calendar.MINUTE, 0);
        cal.set(Calendar.SECOND, 0); cal.set(Calendar.MILLISECOND, 0);
        if (cal.getTimeInMillis() <= System.currentTimeMillis()) {
            cal.add(Calendar.DAY_OF_YEAR, 1);
        }
        return cal.getTimeInMillis();
    }

    // 🌙 Good-night (21:00 place-local): overnight outlook + preparation tips.
    // Cold -> cover up / heater; hot -> AC or fan; rain/storm/dust/humidity/
    // wind -> practical home tips. Mirrors nightSummary() in weather-core.js.
    static void runNight(Context c) {
        SharedPreferences p = prefs(c);
        if (!p.getBoolean("night", false)) return;
        String name = p.getString("placeName", "your place");
        double lat = p.getFloat("lat", 6.5244f), lon = p.getFloat("lon", 3.3792f);
        try {
            JSONObject f = forecast(c);
            String ftz = f.optString("timezone", "");
            if (!ftz.isEmpty()) p.edit().putString("placeTz", ftz).apply();
            JSONObject cur = f.getJSONObject("current");
            JSONObject daily = f.getJSONObject("daily");
            JSONObject hourly = f.optJSONObject("hourly");
            double curTemp = cur.getDouble("temperature_2m");
            double hum = cur.optDouble("relative_humidity_2m", -1);
            double wind = cur.optDouble("wind_speed_10m", 0);
            int curCode = cur.getInt("weather_code");
            int tmr = daily.getJSONArray("weather_code").length() > 1 ? 1 : 0;
            double low = daily.getJSONArray("temperature_2m_min").getDouble(tmr);
            double high = daily.getJSONArray("temperature_2m_max").getDouble(tmr);
            int rain = daily.getJSONArray("precipitation_probability_max").optInt(tmr, -1);
            int tmrCode = daily.getJSONArray("weather_code").getInt(tmr);
            boolean storm = curCode >= 95 || tmrCode >= 95;
            boolean snowy = (tmrCode >= 71 && tmrCode <= 77) || tmrCode == 85 || tmrCode == 86;
            boolean rainy = tmrCode >= 51;
            if (hourly != null) {
                JSONArray times = hourly.getJSONArray("time");
                JSONArray temps = hourly.getJSONArray("temperature_2m");
                JSONArray codes = hourly.getJSONArray("weather_code");
                JSONArray chances = hourly.optJSONArray("precipitation_probability");
                boolean first = true; int seen = 0;
                for (int i = 0; i < times.length() && seen < 12; i++) {
                    String ts = times.getString(i);
                    if (ts.length() < 13) continue;
                    int hr = Integer.parseInt(ts.substring(11, 13));
                    if (hr < 21 && hr >= 6) continue;
                    double tv = temps.getDouble(i);
                    if (first || tv < low) low = tv;
                    first = false; seen++;
                    int code = codes.getInt(i);
                    if (code >= 95) storm = true;
                    if ((code >= 71 && code <= 77) || code == 85 || code == 86) snowy = true;
                    if (code >= 51) rainy = true;
                    if (chances != null && !chances.isNull(i)) {
                        rain = Math.max(rain, chances.getInt(i));
                    }
                }
            }
            double dust = -1, pm10 = -1;
            try {
                JSONObject air = new JSONObject(get(
                    "https://air-quality-api.open-meteo.com/v1/air-quality?latitude=" + lat
                    + "&longitude=" + lon + "&current=pm10,dust&timezone=auto"));
                JSONObject ac = air.optJSONObject("current");
                if (ac != null) { dust = ac.optDouble("dust", -1); pm10 = ac.optDouble("pm10", -1); }
            } catch (Exception ignored) { }
            StringBuilder tips = new StringBuilder();
            if (storm) tips.append("⛈️ Thunderstorm tonight — stay indoors, unplug sensitive electronics, keep away from windows. ");
            if (snowy || low <= 5) tips.append("🥶 Very cold night (" + Math.round(low) + "°C) — cover up properly with warm clothing and a thick blanket, and use a heater if you have one. Keep windows shut against the cold. ");
            else if (low <= 12) tips.append("🧥 Cold night (" + Math.round(low) + "°C) — cover up properly, warm clothing and blanket; a heater will help if you have one. ");
            else if (low <= 18) tips.append("🧣 Cool night (" + Math.round(low) + "°C) — a blanket and light jacket for early morning will keep you comfortable. ");
            if (low >= 27 || curTemp >= 32) tips.append("🥵 Hot night ahead — switch on the AC or a fan to cool off, wear light clothing and keep drinking water before bed. ");
            if (!storm && (rainy || rain >= 60)) tips.append("🌧️ Rain tonight (" + (rain < 0 ? "—" : rain + "%") + " chance) — close windows, bring in or secure items outside, and keep an umbrella ready for the morning. ");
            else if (!storm && rain >= 30) tips.append("🌦️ Some rain possible overnight (" + rain + "%) — close windows just in case and keep an umbrella handy for morning. ");
            if (dust >= 150 || pm10 >= 250) tips.append("🌫️ Dusty air tonight — keep windows closed, and mask up if you must go out early tomorrow. ");
            if (hum >= 85 && (curTemp >= 27 || low >= 24)) tips.append("💦 Humid night (" + Math.round(hum) + "%) — a fan or AC on dry mode will help you sleep; light bedding is best. ");
            if (wind >= 40) tips.append("💨 Strong wind tonight (" + Math.round(wind) + " km/h) — secure loose items outside and shut windows firmly. ");
            if (tips.length() == 0) tips.append("😴 A calm, comfortable night ahead — open a window for fresh air if you like, and rest well. ");
            notify(c, "night", "🌙 Good night, " + name + "!",
                "Overnight low " + Math.round(low) + "°C, tomorrow up to " + Math.round(high)
                + "°C, rain chance " + (rain < 0 ? "—" : rain + "%") + ". "
                + tips.toString().trim() + " Sleep well! 🌙");
        } catch (Exception e) {
            notify(c, "night", "🌙 Good night, " + name + "!",
                "Open OCHAGWU World Weather for tonight's outlook and preparation tips. Sleep well! 🌙");
        }
        scheduleAll(c);
    }

    static double haversineKm(double lat1, double lon1, double lat2, double lon2) {
        double R = 6371, pr = Math.PI / 180;
        double a = Math.pow(Math.sin((lat2 - lat1) * pr / 2), 2)
            + Math.cos(lat1 * pr) * Math.cos(lat2 * pr)
            * Math.pow(Math.sin((lon2 - lon1) * pr / 2), 2);
        return 2 * R * Math.asin(Math.sqrt(a));
    }

    // 3-hourly: extreme weather, earthquakes, storms/volcanoes.
    static void runChecks(Context c) {
        SharedPreferences p = prefs(c);
        String name = p.getString("placeName", "your place");
        double lat = p.getFloat("lat", 6.5244f), lon = p.getFloat("lon", 3.3792f);
        if (p.getBoolean("extreme", false)) {
            try {
                JSONObject f = forecast(c);
                JSONObject cur = f.getJSONObject("current");
                JSONObject daily = f.getJSONObject("daily");
                int code = cur.getInt("weather_code");
                double temp = cur.getDouble("temperature_2m");
                double feels = cur.optDouble("apparent_temperature", temp);
                double hum = cur.optDouble("relative_humidity_2m", -1);
                double wind = cur.optDouble("wind_speed_10m", 0);
                double uv = daily.getJSONArray("uv_index_max").optDouble(0, 0);
                if (code >= 95) notify(c, "thunderstorm", "⛈️ Thunderstorm in " + name,
                    "Thunderstorm now. Stay indoors if you can, avoid open fields and tall trees.");
                else if (code >= 65 || code == 82) notify(c, "heavy-rain", "🌧️ Heavy rain in " + name,
                    "Heavy rain now — expect flooding on low roads and slow traffic.");
                if (temp >= 38 || feels >= 42) notify(c, "heat", "🥵 Extreme heat in " + name,
                    Math.round(temp) + "°C (feels " + Math.round(feels) + "°C). Drink water often, rest in shade.");
                if (hum >= 92 && temp >= 30) notify(c, "humidity", "💦 Very humid in " + name,
                    "Humidity " + Math.round(hum) + "% at " + Math.round(temp) + "°C — take it easy, stay hydrated.");
                if (wind >= 50) notify(c, "wind", "💨 Dangerous wind in " + name,
                    Math.round(wind) + " km/h wind — secure loose items, be careful on the road.");
                if (code == 75) notify(c, "heavy-snow", "❄️ Heavy snow in " + name,
                    "Heavy snow now — avoid non-essential travel, watch for ice.");
                if (temp <= -10) notify(c, "cold", "🧊 Extreme cold in " + name,
                    Math.round(temp) + "°C — limit time outdoors, cover skin, watch for ice.");
                if (uv >= 11) notify(c, "uv", "☀️ Extreme UV in " + name,
                    "UV index " + uv + " today — sunscreen, cap and shade 11am–3pm.");
                try {
                    JSONObject air = new JSONObject(get(
                        "https://air-quality-api.open-meteo.com/v1/air-quality?latitude=" + lat
                        + "&longitude=" + lon + "&current=pm10,dust&timezone=auto"));
                    JSONObject ac = air.optJSONObject("current");
                    if (ac != null) {
                        double dust = ac.optDouble("dust", -1), pm10 = ac.optDouble("pm10", -1);
                        if (dust >= 150) notify(c, "dust", "🌫️ Heavy dust in " + name,
                            "Dust " + Math.round(dust) + " µg/m³ (harmattan) — mask up, protect eyes, drive slowly.");
                        else if (pm10 >= 250) notify(c, "dust", "🌫️ Poor air in " + name,
                            "PM10 " + Math.round(pm10) + " µg/m³ — limit long outdoor exercise.");
                    }
                } catch (Exception ignored) { }
            } catch (Exception ignored) { }
        }
        if (p.getBoolean("quake", false)) {
            try {
                JSONObject feed = new JSONObject(get(
                    "https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/4.5_day.geojson"));
                JSONArray feats = feed.getJSONArray("features");
                for (int i = 0; i < feats.length(); i++) {
                    JSONObject ft = feats.getJSONObject(i);
                    JSONObject pr = ft.getJSONObject("properties");
                    JSONArray coords = ft.getJSONObject("geometry").getJSONArray("coordinates");
                    double mag = pr.optDouble("mag", 0);
                    double dist = haversineKm(lat, lon, coords.getDouble(1), coords.getDouble(0));
                    if (dist <= 1000 || mag >= 7) {
                        notify(c, "quake_" + ft.optString("id", pr.optString("place")),
                            "🌍 Earthquake M" + mag + " — " + pr.optString("place"),
                            Math.round(dist) + " km from " + name
                            + ". Source: USGS. Follow local safety guidance.");
                    }
                }
            } catch (Exception ignored) { }
        }
        if (p.getBoolean("storm", false)) {
            try {
                String rss = get("https://www.gdacs.org/xml/rss.xml");
                String[] items = rss.split("<item>");
                for (int i = 1; i < items.length; i++) {
                    String it = items[i];
                    String type = tag(it, "gdacs:eventtype");
                    if (!"TC".equals(type) && !"VO".equals(type)) continue;
                    String level = tag(it, "gdacs:alertlevel");
                    String title = tag(it, "title");
                    String country = tag(it, "gdacs:country");
                    double elat = parseD(tag(it, "geo:lat")), elon = parseD(tag(it, "geo:long"));
                    double dist = (elat == 999) ? -1 : haversineKm(lat, lon, elat, elon);
                    boolean major = "Orange".equals(level) || "Red".equals(level);
                    if (!major && (dist < 0 || dist > 1500)) continue;
                    String kind = "TC".equals(type) ? "🌀 Tropical storm / hurricane" : "🌋 Volcano";
                    notify(c, "gdacs_" + title.hashCode(),
                        kind + " alert — " + country,
                        title + (dist < 0 ? "" : " (" + Math.round(dist) + " km from " + name + ")")
                        + ". Source: GDACS. Follow local safety guidance.");
                }
            } catch (Exception ignored) { }
        }
    }

    static String tag(String xml, String name) {
        String open = "<" + name + ">", close = "</" + name + ">";
        int a = xml.indexOf(open), b = xml.indexOf(close);
        if (a < 0 || b < 0) return "";
        return xml.substring(a + open.length(), b).trim();
    }
    static double parseD(String s) {
        try { return Double.parseDouble(s); } catch (Exception e) { return 999; }
    }
}
