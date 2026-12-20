package com.timeflow.mobile;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Intent;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import androidx.core.app.NotificationCompat;

public class TimeflowForegroundTimerService extends Service {
    public static final String CHANNEL_TIMER = "timeflow_live_timer";
    public static final String CHANNEL_ALARM = "timeflow_alarm_channel";
    public static final int NOTIF_ID = 7101;
    public static final int ALARM_NOTIF_ID = 7102;

    private final Handler handler = new Handler(Looper.getMainLooper());
    private boolean running = false;
    private String mode = "countdown";
    private String title = "TIMEFLOW Timer";
    private long targetEpochMs = 0L;
    private long startEpochMs = 0L;
    private boolean alarmFired = false;

    private final Runnable tickRunnable = new Runnable() {
        @Override
        public void run() {
            if (!running) return;
            updateLiveNotification();
            handler.postDelayed(this, 1000L);
        }
    };

    @Override
    public void onCreate() {
        super.onCreate();
        createNotificationChannels();
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent == null) {
            stopSelf();
            return START_NOT_STICKY;
        }
        String action = intent.getStringExtra("action");
        if ("stop".equals(action)) {
            running = false;
            handler.removeCallbacks(tickRunnable);
            stopForeground(true);
            stopSelf();
            return START_NOT_STICKY;
        }

        mode = intent.getStringExtra("mode") != null ? intent.getStringExtra("mode") : "countdown";
        title = intent.getStringExtra("title") != null ? intent.getStringExtra("title") : "TIMEFLOW Timer";
        targetEpochMs = intent.getLongExtra("targetEpochMs", 0L);
        startEpochMs = intent.getLongExtra("startEpochMs", System.currentTimeMillis());
        alarmFired = false;
        running = true;

        startForeground(NOTIF_ID, buildNotification("Starting timer..."));
        handler.removeCallbacks(tickRunnable);
        handler.post(tickRunnable);
        return START_STICKY;
    }

    @Override
    public void onDestroy() {
        running = false;
        handler.removeCallbacks(tickRunnable);
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    private void createNotificationChannels() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationManager manager = getSystemService(NotificationManager.class);
            if (manager == null) return;

            NotificationChannel liveChannel = new NotificationChannel(
                CHANNEL_TIMER,
                "TIMEFLOW Live Timer Bar",
                NotificationManager.IMPORTANCE_LOW
            );
            liveChannel.setDescription("Displays running countdown or stopwatch when minimized");
            liveChannel.setShowBadge(false);
            manager.createNotificationChannel(liveChannel);

            NotificationChannel alarmChannel = new NotificationChannel(
                CHANNEL_ALARM,
                "TIMEFLOW Time-Up Alarms",
                NotificationManager.IMPORTANCE_HIGH
            );
            alarmChannel.setDescription("Alerts when a timer or daily goal reaches 00:00");
            alarmChannel.enableVibration(true);
            Uri alarmSound = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM);
            if (alarmSound != null) {
                alarmChannel.setSound(alarmSound, null);
            }
            manager.createNotificationChannel(alarmChannel);
        }
    }

    private String formatDuration(long totalSeconds) {
        long abs = Math.max(0L, totalSeconds);
        long hrs = abs / 3600L;
        long mins = (abs % 3600L) / 60L;
        long secs = abs % 60L;
        if (hrs > 0L) {
            return String.format("%02d:%02d:%02d", hrs, mins, secs);
        }
        return String.format("%02d:%02d", mins, secs);
    }

    private Notification buildNotification(String statusLine) {
        Intent openIntent = new Intent(this, MainActivity.class);
        openIntent.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent pendingIntent = PendingIntent.getActivity(
            this,
            0,
            openIntent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        return new NotificationCompat.Builder(this, CHANNEL_TIMER)
            .setSmallIcon(R.mipmap.ic_launcher)
            .setContentTitle(title)
            .setContentText(statusLine)
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setContentIntent(pendingIntent)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .build();
    }

    private void updateLiveNotification() {
        long now = System.currentTimeMillis();
        String text;
        if ("stopwatch".equals(mode)) {
            long elapsedSec = Math.max(0L, (now - startEpochMs) / 1000L);
            text = "Stopwatch running · " + formatDuration(elapsedSec);
        } else {
            long diffMs = targetEpochMs - now;
            if (diffMs > 0L) {
                long remSec = (long) Math.ceil(diffMs / 1000.0);
                text = "Remaining: " + formatDuration(remSec);
            } else {
                long overSec = Math.abs(diffMs) / 1000L;
                text = "TIME UP (+" + formatDuration(overSec) + " extra)";
                if (!alarmFired) {
                    alarmFired = true;
                    fireAlarmNotification("TIME UP — " + title, "Your countdown timer has finished.");
                }
            }
        }
        NotificationManager manager = getSystemService(NotificationManager.class);
        if (manager != null) {
            manager.notify(NOTIF_ID, buildNotification(text));
        }
    }

    private void fireAlarmNotification(String alarmTitle, String alarmBody) {
        NotificationManager manager = getSystemService(NotificationManager.class);
        if (manager == null) return;
        Intent openIntent = new Intent(this, MainActivity.class);
        PendingIntent pendingIntent = PendingIntent.getActivity(
            this,
            1,
            openIntent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
        Notification alarmNotif = new NotificationCompat.Builder(this, CHANNEL_ALARM)
            .setSmallIcon(R.mipmap.ic_launcher)
            .setContentTitle(alarmTitle)
            .setContentText(alarmBody)
            .setAutoCancel(true)
            .setContentIntent(pendingIntent)
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .build();
        manager.notify(ALARM_NOTIF_ID, alarmNotif);
    }
}
