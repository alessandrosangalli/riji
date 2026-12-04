package io.github.alessandrosangalli.riji;

import android.app.AlarmManager;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;
import com.getcapacitor.JSArray;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Schedules and cancels exact native Android alarms for the running focus/interval timer.
 * Uses AlarmManager.setAlarmClock so Doze and OEM battery savers never delay round or break cues.
 */
@CapacitorPlugin(name = "TimerAlarm")
public class TimerAlarmPlugin extends Plugin {

    private static final int LEGACY_REQUEST_CODE = 2;
    private static final int REQUEST_CODE_BASE = 100;
    private static final int MAX_CUES = 200;
    private static final String PREFS = "riji_timer_alarm";
    private static final String KEY_COUNT = "count";

    @PluginMethod
    public void schedule(PluginCall call) {
        Long at = call.getLong("at");
        if (at == null) {
            call.reject("at is required");
            return;
        }
        String title = call.getString("title", "Riji");
        String body = call.getString("body", "Done. Time is up.");
        String sound = call.getString("sound", "chime");
        boolean isFinal = Boolean.TRUE.equals(call.getBoolean("isFinal", true));

        JSArray cues = new JSArray();
        try {
            JSONObject obj = new JSONObject();
            obj.put("at", at.longValue());
            obj.put("title", title);
            obj.put("body", body);
            obj.put("sound", sound);
            obj.put("isFinal", isFinal);
            cues.put(obj);
        } catch (JSONException e) {
            call.reject("Failed to build cue");
            return;
        }
        if (!scheduleCueArray(getContext(), cues)) {
            call.reject("AlarmManager unavailable");
            return;
        }
        call.resolve();
    }

    @PluginMethod
    public void scheduleMany(PluginCall call) {
        JSArray cues = call.getArray("cues");
        if (cues == null) {
            call.reject("cues is required");
            return;
        }
        if (!scheduleCueArray(getContext(), cues)) {
            call.reject("AlarmManager unavailable");
            return;
        }
        call.resolve();
    }

    @PluginMethod
    public void cancel(PluginCall call) {
        cancelAlarm(getContext());
        call.resolve();
    }

    static boolean scheduleAlarm(Context context, long at, String title) {
        JSArray cues = new JSArray();
        try {
            JSONObject obj = new JSONObject();
            obj.put("at", at);
            obj.put("title", title != null ? title : "Riji");
            obj.put("body", "Done. Time is up.");
            obj.put("sound", "chime");
            obj.put("isFinal", true);
            cues.put(obj);
        } catch (JSONException e) {
            return false;
        }
        return scheduleCueArray(context, cues);
    }

    static void cancelAlarm(Context context) {
        AlarmManager alarmManager = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (alarmManager != null) {
            cancelExisting(context, alarmManager);
        }
    }

    private static boolean scheduleCueArray(Context context, JSArray cues) {
        AlarmManager alarmManager = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (alarmManager == null) {
            return false;
        }

        cancelExisting(context, alarmManager);

        boolean canExact = Build.VERSION.SDK_INT < Build.VERSION_CODES.S || alarmManager.canScheduleExactAlarms();
        long now = System.currentTimeMillis();
        int scheduled = 0;

        for (int i = 0; i < cues.length() && scheduled < MAX_CUES; i++) {
            JSONObject item = cues.optJSONObject(i);
            if (item == null) continue;
            long at = item.optLong("at", 0L);
            if (at <= now) continue;

            String title = item.optString("title", "Riji");
            String body = item.optString("body", "Done. Time is up.");
            String sound = item.optString("sound", "chime");
            boolean isFinal = item.optBoolean("isFinal", false);

            int reqCode = REQUEST_CODE_BASE + scheduled;
            PendingIntent operation = alarmPendingIntent(
                context,
                reqCode,
                title,
                body,
                sound,
                isFinal,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
            );

            if (canExact) {
                Intent show = new Intent(context, MainActivity.class);
                show.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
                PendingIntent showIntent = PendingIntent.getActivity(
                    context,
                    reqCode,
                    show,
                    PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
                );
                alarmManager.setAlarmClock(new AlarmManager.AlarmClockInfo(at, showIntent), operation);
            } else {
                alarmManager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, operation);
            }
            scheduled++;
        }

        SharedPreferences prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        prefs.edit().putInt(KEY_COUNT, scheduled).apply();
        return true;
    }

    private static void cancelExisting(Context context, AlarmManager alarmManager) {
        // Cancel legacy single-alarm request code if present
        cancelOne(context, alarmManager, LEGACY_REQUEST_CODE);

        SharedPreferences prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        int count = prefs.getInt(KEY_COUNT, 0);
        for (int i = 0; i < count; i++) {
            cancelOne(context, alarmManager, REQUEST_CODE_BASE + i);
        }
        prefs.edit().putInt(KEY_COUNT, 0).apply();

        NotificationManager nm = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm != null) {
            nm.cancel(TimerAlarmReceiver.NOTIFICATION_ID);
        }
    }

    private static void cancelOne(Context context, AlarmManager alarmManager, int reqCode) {
        PendingIntent existing = alarmPendingIntent(
            context,
            reqCode,
            null,
            null,
            null,
            false,
            PendingIntent.FLAG_NO_CREATE | PendingIntent.FLAG_IMMUTABLE
        );
        if (existing != null) {
            alarmManager.cancel(existing);
            existing.cancel();
        }
    }

    private static PendingIntent alarmPendingIntent(
        Context context,
        int reqCode,
        String title,
        String body,
        String sound,
        boolean isFinal,
        int flags
    ) {
        Intent intent = new Intent(context, TimerAlarmReceiver.class);
        if (title != null) intent.putExtra(TimerAlarmReceiver.EXTRA_TITLE, title);
        if (body != null) intent.putExtra(TimerAlarmReceiver.EXTRA_BODY, body);
        if (sound != null) intent.putExtra(TimerAlarmReceiver.EXTRA_SOUND, sound);
        intent.putExtra(TimerAlarmReceiver.EXTRA_FINAL, isFinal);
        return PendingIntent.getBroadcast(context, reqCode, intent, flags);
    }
}
