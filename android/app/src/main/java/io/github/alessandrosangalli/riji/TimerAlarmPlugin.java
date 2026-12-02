package io.github.alessandrosangalli.riji;

import android.app.AlarmManager;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Schedules and cancels the exact native Android alarm for the running focus timer.
 * Uses AlarmManager.setAlarmClock so Doze and OEM battery savers never delay it.
 */
@CapacitorPlugin(name = "TimerAlarm")
public class TimerAlarmPlugin extends Plugin {

    private static final int REQUEST_CODE = 2;

    @PluginMethod
    public void schedule(PluginCall call) {
        Long at = call.getLong("at");
        if (at == null) {
            call.reject("at is required");
            return;
        }
        String title = call.getString("title", "Riji");
        Context context = getContext();
        AlarmManager alarmManager = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (alarmManager == null) {
            call.reject("AlarmManager unavailable");
            return;
        }

        cancelExisting(context, alarmManager);

        PendingIntent operation = alarmPendingIntent(context, title, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        boolean canExact = Build.VERSION.SDK_INT < Build.VERSION_CODES.S || alarmManager.canScheduleExactAlarms();
        if (canExact) {
            Intent show = new Intent(context, MainActivity.class);
            show.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
            PendingIntent showIntent = PendingIntent.getActivity(
                context,
                REQUEST_CODE,
                show,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
            );
            alarmManager.setAlarmClock(new AlarmManager.AlarmClockInfo(at, showIntent), operation);
        } else {
            alarmManager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, operation);
        }
        call.resolve();
    }

    @PluginMethod
    public void cancel(PluginCall call) {
        Context context = getContext();
        AlarmManager alarmManager = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (alarmManager != null) {
            cancelExisting(context, alarmManager);
        }
        call.resolve();
    }

    private void cancelExisting(Context context, AlarmManager alarmManager) {
        PendingIntent existing = alarmPendingIntent(context, null, PendingIntent.FLAG_NO_CREATE | PendingIntent.FLAG_IMMUTABLE);
        if (existing != null) {
            alarmManager.cancel(existing);
            existing.cancel();
        }
        NotificationManager nm = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm != null) {
            nm.cancel(TimerAlarmReceiver.NOTIFICATION_ID);
        }
    }

    private PendingIntent alarmPendingIntent(Context context, String title, int flags) {
        Intent intent = new Intent(context, TimerAlarmReceiver.class);
        if (title != null) {
            intent.putExtra(TimerAlarmReceiver.EXTRA_TITLE, title);
        }
        return PendingIntent.getBroadcast(context, REQUEST_CODE, intent, flags);
    }
}
