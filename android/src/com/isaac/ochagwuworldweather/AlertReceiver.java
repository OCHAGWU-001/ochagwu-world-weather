package com.isaac.ochagwuworldweather;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
public class AlertReceiver extends BroadcastReceiver {
    @Override public void onReceive(Context c, Intent i) {
        final String action = i.getAction() == null ? "" : i.getAction();
        final Context ctx = c.getApplicationContext();
        final PendingResult result = goAsync();
        new Thread(() -> {
            try {
                if (action.endsWith("SUNRISE")) AlertEngine.runSunrise(ctx);
                else if (action.endsWith("NIGHT")) AlertEngine.runNight(ctx);
                else if (action.endsWith("CHECK")) AlertEngine.runChecks(ctx);
                else AlertEngine.scheduleAll(ctx); // boot / app update
            } finally { result.finish(); }
        }).start();
    }
}
