package com.isaac.ochagwuworldweather;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.widget.RemoteViews;
import org.json.JSONObject;

// Home-screen widget: place, temp, condition, H/L. Data pushed by the WebView
// bridge whenever a forecast renders; tap opens the app. Resizable 2x2..4x3.
public class WeatherWidgetProvider extends AppWidgetProvider {
    @Override public void onUpdate(Context c, AppWidgetManager mgr, int[] ids) {
        for (int id : ids) mgr.updateAppWidget(id, build(c));
    }
    static RemoteViews build(Context c) {
        SharedPreferences p = AlertEngine.prefs(c);
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_weather);
        v.setTextViewText(R.id.widget_place,
            p.getString("w_place", "OCHAGWU World Weather"));
        v.setTextViewText(R.id.widget_temp, p.getString("w_temp", "--"));
        v.setTextViewText(R.id.widget_icon, p.getString("w_icon", "\uD83C\uDF26\uFE0F"));
        v.setTextViewText(R.id.widget_cond,
            p.getString("w_condition", "Open the app once to load weather"));
        v.setTextViewText(R.id.widget_hilo, p.getString("w_hilo", ""));
        Intent open = new Intent(c, MainActivity.class)
            .setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        v.setOnClickPendingIntent(R.id.widget_root, PendingIntent.getActivity(
            c, 201, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
        return v;
    }
    static void saveAndRefresh(Context c, String json) {
        try {
            JSONObject o = new JSONObject(json);
            AlertEngine.prefs(c).edit()
                .putString("w_place", o.optString("place", "OCHAGWU World Weather"))
                .putString("w_temp", o.optString("temp", "--"))
                .putString("w_icon", o.optString("icon", ""))
                .putString("w_condition", o.optString("condition", ""))
                .putString("w_hilo", o.optString("hilo", ""))
                .apply();
        } catch (Exception ignored) { return; }
        AppWidgetManager mgr = AppWidgetManager.getInstance(c);
        int[] ids = mgr.getAppWidgetIds(new ComponentName(c, WeatherWidgetProvider.class));
        for (int id : ids) mgr.updateAppWidget(id, build(c));
    }
}
