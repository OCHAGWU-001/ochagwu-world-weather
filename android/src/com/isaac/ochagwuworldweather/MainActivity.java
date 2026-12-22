package com.isaac.ochagwuworldweather;
import android.Manifest;
import android.app.Activity;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Bundle;
import android.app.ActivityOptions;
import android.content.Intent;
import android.graphics.Rect;
import android.util.DisplayMetrics;
import android.webkit.JavascriptInterface;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.webkit.WebChromeClient;
import android.webkit.GeolocationPermissions;
public class MainActivity extends Activity {
    private WebView web;
    private String geoOrigin;
    private GeolocationPermissions.Callback geoCallback;
    public class Bridge {
        @JavascriptInterface public void setSettings(String json) {
            AlertEngine.saveSettings(MainActivity.this, json);
        }
        @JavascriptInterface public void setWidget(String json) {
            WeatherWidgetProvider.saveAndRefresh(MainActivity.this, json);
        }
        // User-enabled OPERABLE floating window: relaunch in freeform
        // multi-window mode (fully tappable, unlike PiP). Returns false
        // when the device does not support freeform, so the UI can say so.
        // Never triggered automatically (no PiP, no onUserLeaveHint).
        @JavascriptInterface public boolean floatWindow() {
            if (Build.VERSION.SDK_INT < 24) return false;
            if (!getPackageManager().hasSystemFeature(
                    PackageManager.FEATURE_FREEFORM_WINDOW_MANAGEMENT)) return false;
            runOnUiThread(() -> {
                try {
                    DisplayMetrics dm = getResources().getDisplayMetrics();
                    int w = (int) (dm.widthPixels * 0.82), h = (int) (dm.heightPixels * 0.72);
                    int left = (dm.widthPixels - w) / 2, top = (dm.heightPixels - h) / 3;
                    ActivityOptions opts = ActivityOptions.makeBasic();
                    // WINDOWING_MODE_FREEFORM=5; hidden API, set reflectively
                    try { ActivityOptions.class.getMethod("setLaunchWindowingMode", int.class)
                            .invoke(opts, 5); } catch (Exception ignored) {}
                    opts.setLaunchBounds(new Rect(left, top, left + w, top + h));
                    Intent i = new Intent(MainActivity.this, MainActivity.class);
                    i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK
                            | Intent.FLAG_ACTIVITY_MULTIPLE_TASK);
                    startActivity(i, opts.toBundle());
                } catch (Exception ignored) { /* UI already told it may fail */ }
            });
            return true;
        }
        @JavascriptInterface public void requestPermission() {
            runOnUiThread(() -> {
                if (Build.VERSION.SDK_INT >= 33
                        && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)
                           != PackageManager.PERMISSION_GRANTED) {
                    requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, 7);
                }
            });
        }
    }
    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        web = new WebView(this);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true); // offline forecast cache
        // Identifying User-Agent: MET Norway (second weather source) terms
        // require the app to name itself + a contact/URL on every request.
        s.setUserAgentString("OCHAGWUWorldWeather/1.5 "
            + "(+https://github.com/OCHAGWU-001/ochagwu-world-weather) "
            + s.getUserAgentString());
        s.setAllowFileAccess(true);
        s.setGeolocationEnabled(true);
        web.setWebChromeClient(new WebChromeClient() {
            @Override public void onGeolocationPermissionsShowPrompt(
                    String origin, GeolocationPermissions.Callback callback) {
                if (Build.VERSION.SDK_INT >= 23
                        && checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION)
                           != PackageManager.PERMISSION_GRANTED
                        && checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION)
                           != PackageManager.PERMISSION_GRANTED) {
                    geoOrigin = origin; geoCallback = callback;
                    requestPermissions(new String[]{
                        Manifest.permission.ACCESS_FINE_LOCATION,
                        Manifest.permission.ACCESS_COARSE_LOCATION}, 11);
                } else {
                    callback.invoke(origin, true, false);
                }
            }
        });
        web.addJavascriptInterface(new Bridge(), "OchagwuNative");
        web.setWebViewClient(new WebViewClient());
        setContentView(web);
        web.loadUrl("file:///android_asset/index.html");
        AlertEngine.scheduleAll(this);
    }
    // No auto-floating: minimizing/Home does nothing special. Floating
    // is user-enabled only via the in-app Float button (freeform window).
    @Override public void onRequestPermissionsResult(int requestCode,
            String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode == 11 && geoCallback != null) {
            boolean granted = false;
            for (int r : grantResults) if (r == PackageManager.PERMISSION_GRANTED) granted = true;
            geoCallback.invoke(geoOrigin, granted, false);
            geoCallback = null; geoOrigin = null;
        }
    }
    @Override public void onBackPressed() {
        if (web != null && web.canGoBack()) web.goBack(); else super.onBackPressed();
    }
}
