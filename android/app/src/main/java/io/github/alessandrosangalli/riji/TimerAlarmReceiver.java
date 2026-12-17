package io.github.alessandrosangalli.riji;

import android.Manifest;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.res.AssetFileDescriptor;
import android.media.AudioAttributes;
import android.media.MediaPlayer;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.PowerManager;
import android.os.VibrationAttributes;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.os.VibratorManager;
import androidx.core.app.NotificationCompat;
import androidx.core.content.ContextCompat;
import java.util.concurrent.atomic.AtomicBoolean;

/**
 * Fires on each timer cue (round start/end, warning, pomodoro break, or completion):
 * plays the matching res/raw/*.wav directly on the Android ALARM audio stream (so it rings
 * even on vibrate/silent, with the screen locked, or with the app in the foreground),
 * vibrates, and posts a silent heads-up notification.
 */
public class TimerAlarmReceiver extends BroadcastReceiver {

    static final String EXTRA_TITLE = "title";
    static final String EXTRA_BODY = "body";
    static final String EXTRA_SOUND = "sound";
    static final String EXTRA_FINAL = "isFinal";
    static final String CHANNEL_ID = "timer_alert";
    static final int NOTIFICATION_ID = 2;

    // Final cue: a gentle swell felt before the soft chime starts (chime.wav opens with 0.3 s of silence).
    private static final long[] VIBRATION_FINAL = { 0, 120, 220, 180 };
    private static final long[] VIBRATION_FINAL_SWELL_TIMINGS = { 60, 60, 60, 60, 160, 60, 60, 60, 60, 60 };
    private static final int[] VIBRATION_FINAL_SWELL_AMPS = { 30, 60, 90, 60, 0, 40, 80, 120, 80, 30 };
    private static final long[] VIBRATION_CUE = { 0, 180, 90, 180 };

    @Override
    public void onReceive(Context context, Intent intent) {
        String title = intent.getStringExtra(EXTRA_TITLE);
        if (title == null || title.isEmpty()) {
            title = "Riji";
        }
        String body = intent.getStringExtra(EXTRA_BODY);
        if (body == null || body.isEmpty()) {
            body = "Done. Time is up.";
        }
        String sound = intent.getStringExtra(EXTRA_SOUND);
        boolean isFinal = intent.getBooleanExtra(EXTRA_FINAL, true);

        PendingResult pending = goAsync();
        PowerManager pm = (PowerManager) context.getSystemService(Context.POWER_SERVICE);
        PowerManager.WakeLock wakeLock = pm != null ? pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "riji:timer_alarm") : null;
        if (wakeLock != null) {
            wakeLock.acquire(5000L);
        }

        AudioAttributes alarmAttrs = new AudioAttributes.Builder()
            .setUsage(AudioAttributes.USAGE_ALARM)
            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
            .build();

        vibrate(context, alarmAttrs, isFinal);
        postSilentNotification(context, title, body);
        if (isFinal) {
            NowWidgetProvider.onTimerExpired(context);
        }
        playSound(context, soundResId(sound), alarmAttrs, wakeLock, pending);
    }

    private int soundResId(String sound) {
        if (sound == null) return R.raw.chime;
        switch (sound) {
            case "bell_start":
                return R.raw.bell_start;
            case "bell_rest":
                return R.raw.bell_rest;
            case "bell_end":
                return R.raw.bell_end;
            case "clapper":
                return R.raw.clapper;
            case "countdown":
                return R.raw.countdown;
            case "pomo_rest":
                return R.raw.pomo_rest;
            case "pomo_work":
                return R.raw.pomo_work;
            default:
                return R.raw.chime;
        }
    }

    private void playSound(Context context, int resId, AudioAttributes attrs, PowerManager.WakeLock wakeLock, PendingResult pending) {
        AtomicBoolean done = new AtomicBoolean(false);
        MediaPlayer player = new MediaPlayer();
        Runnable finish = () -> {
            if (!done.compareAndSet(false, true)) return;
            try {
                player.release();
            } catch (Exception ignored) {}
            if (wakeLock != null && wakeLock.isHeld()) {
                try {
                    wakeLock.release();
                } catch (Exception ignored) {}
            }
            pending.finish();
        };

        try (AssetFileDescriptor afd = context.getResources().openRawResourceFd(resId)) {
            if (afd == null) {
                finish.run();
                return;
            }
            player.setAudioAttributes(attrs);
            player.setDataSource(afd.getFileDescriptor(), afd.getStartOffset(), afd.getLength());
            player.setOnCompletionListener((mp) -> finish.run());
            player.setOnErrorListener((mp, what, extra) -> {
                finish.run();
                return true;
            });
            player.prepare();
            player.start();
            // Safety net in case OnCompletionListener never fires
            new Handler(Looper.getMainLooper()).postDelayed(finish, 4000L);
        } catch (Exception e) {
            finish.run();
        }
    }

    @SuppressWarnings("deprecation")
    private void vibrate(Context context, AudioAttributes attrs, boolean isFinal) {
        try {
            Vibrator vibrator;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                VibratorManager vm = (VibratorManager) context.getSystemService(Context.VIBRATOR_MANAGER_SERVICE);
                vibrator = vm != null ? vm.getDefaultVibrator() : null;
            } else {
                vibrator = (Vibrator) context.getSystemService(Context.VIBRATOR_SERVICE);
            }
            if (vibrator == null || !vibrator.hasVibrator()) return;

            long[] pattern = isFinal ? VIBRATION_FINAL : VIBRATION_CUE;
            if (isFinal && Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                VibrationEffect soft = gentleFinalEffect(vibrator);
                if (soft != null) {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                        vibrator.vibrate(soft, VibrationAttributes.createForUsage(VibrationAttributes.USAGE_ALARM));
                    } else {
                        vibrator.vibrate(soft, attrs);
                    }
                    return;
                }
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                VibrationEffect effect = VibrationEffect.createWaveform(pattern, -1);
                vibrator.vibrate(effect, VibrationAttributes.createForUsage(VibrationAttributes.USAGE_ALARM));
            } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                VibrationEffect effect = VibrationEffect.createWaveform(pattern, -1);
                vibrator.vibrate(effect, attrs);
            } else {
                vibrator.vibrate(pattern, -1, attrs);
            }
        } catch (Exception ignored) {}
    }

    /**
     * Soft "done" haptic: two slow rises (rich haptics, Android 11+ when the motor supports them),
     * else two amplitude swells. Null on phones without amplitude control (falls back to short taps).
     */
    private VibrationEffect gentleFinalEffect(Vibrator vibrator) {
        if (
            Build.VERSION.SDK_INT >= Build.VERSION_CODES.R &&
            vibrator.areAllPrimitivesSupported(VibrationEffect.Composition.PRIMITIVE_SLOW_RISE)
        ) {
            return VibrationEffect.startComposition()
                .addPrimitive(VibrationEffect.Composition.PRIMITIVE_SLOW_RISE, 0.5f)
                .addPrimitive(VibrationEffect.Composition.PRIMITIVE_SLOW_RISE, 0.8f, 120)
                .compose();
        }
        if (vibrator.hasAmplitudeControl()) {
            return VibrationEffect.createWaveform(VIBRATION_FINAL_SWELL_TIMINGS, VIBRATION_FINAL_SWELL_AMPS, -1);
        }
        return null;
    }

    private void postSilentNotification(Context context, String title, String body) {
        if (
            Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
            ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
        ) {
            return;
        }
        NotificationManager nm = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel channel = new NotificationChannel(CHANNEL_ID, "Timer", NotificationManager.IMPORTANCE_HIGH);
            channel.setDescription("When a focus or interval timer changes phase or ends");
            channel.setSound(null, null);
            channel.enableVibration(false);
            channel.setLockscreenVisibility(NotificationCompat.VISIBILITY_PUBLIC);
            nm.createNotificationChannel(channel);
        }

        Intent launch = new Intent(context, MainActivity.class);
        launch.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent contentIntent = PendingIntent.getActivity(
            context,
            NOTIFICATION_ID,
            launch,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        NotificationCompat.Builder builder = new NotificationCompat.Builder(context, CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_stat_riji)
            .setContentTitle(title)
            .setContentText(body)
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setCategory(NotificationCompat.CATEGORY_ALARM)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setAutoCancel(true)
            .setSilent(true)
            .setContentIntent(contentIntent);

        nm.notify(NOTIFICATION_ID, builder.build());
    }
}
