package com.isaac.ochagwuworldweather;
import android.Manifest;
import android.app.Activity;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Bundle;
import android.app.PictureInPictureParams;
import android.util.Rational;
import android.webkit.JavascriptInterface;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
public class MainActivity extends Activity {
    private WebView web;
    public class Bridge {
        @JavascriptInterface public void setSettings(String json) {
            AlertEngine.saveSettings(MainActivity.this, json);
        }
        @JavascriptInterface public void setWidget(String json) {
            WeatherWidgetProvider.saveAndRefresh(MainActivity.this, json);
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
        s.setAllowFileAccess(true);
        web.addJavascriptInterface(new Bridge(), "OchagwuNative");
        web.setWebViewClient(new WebViewClient());
        setContentView(web);
        web.loadUrl("file:///android_asset/index.html");
        AlertEngine.scheduleAll(this);
    }
    // Floating window: leaving the app (Home / Recents) shrinks it into
    // picture-in-picture on Android 8+; split-screen is handled by
    // resizeableActivity + configChanges (no restart, CSS adapts).
    @Override public void onUserLeaveHint() {
        super.onUserLeaveHint();
        if (Build.VERSION.SDK_INT >= 26 && !isInPictureInPictureMode()) {
            try {
                enterPictureInPictureMode(new PictureInPictureParams.Builder()
                    .setAspectRatio(new Rational(3, 4)).build());
            } catch (Exception ignored) { /* device/launcher may refuse PiP */ }
        }
    }
    @Override public void onBackPressed() {
        if (web != null && web.canGoBack()) web.goBack(); else super.onBackPressed();
    }
}
