package com.timeflow.mobile;

import android.Manifest;
import android.app.Notification;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.Build;
import androidx.core.app.NotificationCompat;
import androidx.core.content.ContextCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

@CapacitorPlugin(
    name = "TimeflowNativeTimer",
    permissions = {
        @Permission(
            alias = "notifications",
            strings = { Manifest.permission.POST_NOTIFICATIONS }
        )
    }
)
public class TimeflowNativeTimerPlugin extends Plugin {
    @PluginMethod
    public void requestNotificationPermission(PluginCall call) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) {
            JSObject res = new JSObject();
            res.put("granted", true);
            call.resolve(res);
            return;
        }
        if (ContextCompat.checkSelfPermission(getContext(), Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED) {
            JSObject res = new JSObject();
            res.put("granted", true);
            call.resolve(res);
            return;
        }
        requestPermissionForAlias("notifications", call, "notificationPermissionCallback");
    }

    @PermissionCallback
    private void notificationPermissionCallback(PluginCall call) {
        JSObject res = new JSObject();
        res.put("granted", getPermissionState("notifications") == PermissionState.GRANTED);
        call.resolve(res);
    }

    @PluginMethod
    public void startTimer(PluginCall call) {
        String title = call.getString("title", "TIMEFLOW Timer");
        String mode = call.getString("mode", "countdown");
        long targetEpochMs = call.getLong("targetEpochMs", System.currentTimeMillis() + 60000L);
        long startEpochMs = call.getLong("startEpochMs", System.currentTimeMillis());

        Intent intent = new Intent(getContext(), TimeflowForegroundTimerService.class);
        intent.putExtra("action", "start");
        intent.putExtra("title", title);
        intent.putExtra("mode", mode);
        intent.putExtra("targetEpochMs", targetEpochMs);
        intent.putExtra("startEpochMs", startEpochMs);

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            getContext().startForegroundService(intent);
        } else {
            getContext().startService(intent);
        }
        call.resolve();
    }

    @PluginMethod
    public void stopTimer(PluginCall call) {
        Intent intent = new Intent(getContext(), TimeflowForegroundTimerService.class);
        intent.putExtra("action", "stop");
        getContext().startService(intent);
        call.resolve();
    }

    @PluginMethod
    public void triggerAlarm(PluginCall call) {
        String title = call.getString("title", "TIMEFLOW Alarm");
        String body = call.getString("body", "Timer completed.");
        NotificationManager manager = getContext().getSystemService(NotificationManager.class);
        if (manager != null) {
            Intent openIntent = new Intent(getContext(), MainActivity.class);
            PendingIntent pendingIntent = PendingIntent.getActivity(
                getContext(),
                2,
                openIntent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
            );
            Notification notif = new NotificationCompat.Builder(getContext(), TimeflowForegroundTimerService.CHANNEL_ALARM)
                .setSmallIcon(R.mipmap.ic_launcher)
                .setContentTitle(title)
                .setContentText(body)
                .setAutoCancel(true)
                .setContentIntent(pendingIntent)
                .setPriority(NotificationCompat.PRIORITY_HIGH)
                .build();
            manager.notify(TimeflowForegroundTimerService.ALARM_NOTIF_ID, notif);
        }
        call.resolve();
    }
}
