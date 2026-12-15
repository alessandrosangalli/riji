package io.github.alessandrosangalli.riji;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.SystemClock;
import android.view.View;
import android.widget.RemoteViews;
import java.util.Calendar;
import java.util.Locale;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Compact 4x1 "Now" home screen widget for Riji.
 * Shows the live focus timer (with real-time Chronometer countdown and pause/finish controls),
 * or the next pending task for today (with one-tap start or check-off), or the day-complete seal.
 */
public class NowWidgetProvider extends AppWidgetProvider {

    static final String PREFS = "riji_widget";
    static final String KEY_SNAPSHOT = "snapshot";
    static final String KEY_ACTIONS = "pending_actions";
    static final String KEY_INTENT = "pending_intent";

    static final String EXTRA_WIDGET_ACTION = "widget_action";
    static final String LAUNCH_OPEN_FOCUS = "open_focus";
    static final String LAUNCH_OPEN_TODAY = "open_today";
    static final String LAUNCH_NEW_TASK = "new_task";

    private static final String ACTION_START_TIMER = "io.github.alessandrosangalli.riji.widget.START_TIMER";
    private static final String ACTION_COMPLETE_CHECK = "io.github.alessandrosangalli.riji.widget.COMPLETE_CHECK";
    private static final String ACTION_TOGGLE_PAUSE = "io.github.alessandrosangalli.riji.widget.TOGGLE_PAUSE";
    private static final String ACTION_FINISH_TIMER = "io.github.alessandrosangalli.riji.widget.FINISH_TIMER";
    private static final String ACTION_MIDNIGHT_REFRESH = "io.github.alessandrosangalli.riji.widget.MIDNIGHT_REFRESH";

    private static final String EXTRA_TASK_ID = "task_id";
    private static final String EXTRA_DATE = "date";
    private static final String EXTRA_TITLE = "title";
    private static final String EXTRA_MIN = "min";

    private static final int RC_OPEN_TODAY = 101;
    private static final int RC_OPEN_FOCUS = 102;
    private static final int RC_NEW_TASK = 103;
    private static final int RC_START_TIMER = 104;
    private static final int RC_COMPLETE_CHECK = 105;
    private static final int RC_TOGGLE_PAUSE = 106;
    private static final int RC_FINISH_TIMER = 107;
    private static final int RC_MIDNIGHT = 108;

    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        for (int widgetId : appWidgetIds) {
            updateWidget(context, appWidgetManager, widgetId);
        }
        scheduleMidnightRefresh(context);
    }

    @Override
    public void onEnabled(Context context) {
        scheduleMidnightRefresh(context);
    }

    @Override
    public void onDisabled(Context context) {
        cancelMidnightRefresh(context);
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        super.onReceive(context, intent);
        String action = intent.getAction();
        if (action == null) return;

        switch (action) {
            case ACTION_START_TIMER:
                handleStartTimer(
                    context,
                    intent.getStringExtra(EXTRA_TASK_ID),
                    intent.getStringExtra(EXTRA_DATE),
                    intent.getStringExtra(EXTRA_TITLE),
                    intent.getIntExtra(EXTRA_MIN, 25)
                );
                break;
            case ACTION_COMPLETE_CHECK:
                handleCompleteCheck(context, intent.getStringExtra(EXTRA_TASK_ID), intent.getStringExtra(EXTRA_DATE));
                break;
            case ACTION_TOGGLE_PAUSE:
                handleTogglePause(context);
                break;
            case ACTION_FINISH_TIMER:
                handleFinishTimer(context);
                break;
            case ACTION_MIDNIGHT_REFRESH:
                updateAll(context);
                scheduleMidnightRefresh(context);
                break;
            default:
                break;
        }
    }

    static void updateAll(Context context) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        if (manager == null) return;
        int[] ids = manager.getAppWidgetIds(new ComponentName(context, NowWidgetProvider.class));
        if (ids == null || ids.length == 0) return;
        for (int id : ids) {
            updateWidget(context, manager, id);
        }
        scheduleMidnightRefresh(context);
    }

    /** Called by TimerAlarmReceiver when the focus timer reaches zero in the background. */
    static void onTimerExpired(Context context) {
        JSONObject snapshot = loadSnapshot(context);
        if (snapshot == null) return;
        JSONObject run = snapshot.optJSONObject("run");
        if (run != null && !run.optBoolean("paused", false)) {
            long end = run.optLong("end", 0L);
            if (end <= System.currentTimeMillis() + 5000L) {
                String taskId = run.optString("taskId", "");
                String date = run.optString("date", todayKey());
                // a subtask's timer finishes only the subtask, not the task in the list
                if (!run.has("subId")) markTaskDoneInSnapshot(snapshot, taskId, date);
                snapshot.remove("run");
                saveSnapshot(context, snapshot);
                enqueueAction(context, actionJson("finish_timer", taskId, date));
            }
        }
        updateAll(context);
    }

    private static void updateWidget(Context context, AppWidgetManager manager, int widgetId) {
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_now);
        JSONObject snapshot = loadSnapshot(context);

        if (snapshot == null) {
            bindEmptySyncState(context, views);
            manager.updateAppWidget(widgetId, views);
            return;
        }

        // If a running timer already expired before this render, settle it optimistically.
        long now = System.currentTimeMillis();
        JSONObject run = snapshot.optJSONObject("run");
        if (run != null && !run.optBoolean("paused", false) && run.optLong("end", 0L) <= now) {
            String taskId = run.optString("taskId", "");
            String date = run.optString("date", todayKey());
            if (!run.has("subId")) markTaskDoneInSnapshot(snapshot, taskId, date);
            snapshot.remove("run");
            saveSnapshot(context, snapshot);
            enqueueAction(context, actionJson("finish_timer", taskId, date));
            run = null;
        }

        if (run != null) {
            bindRunningState(context, views, run, now);
        } else {
            String today = todayKey();
            JSONObject days = snapshot.optJSONObject("days");
            JSONObject dayObj = days != null ? days.optJSONObject(today) : null;
            JSONArray tasks = dayObj != null ? dayObj.optJSONArray("tasks") : null;
            boolean skipped = dayObj != null && dayObj.optBoolean("skipped", false);

            if (!skipped && tasks != null && tasks.length() > 0) {
                JSONObject next = tasks.optJSONObject(0);
                int done = dayObj.optInt("done", 0);
                int total = dayObj.optInt("total", tasks.length());
                if (next != null) {
                    bindNextTaskState(context, views, next, today, done, total);
                } else {
                    bindDoneState(context, views, done, total, false);
                }
            } else {
                int done = dayObj != null ? dayObj.optInt("done", 0) : 0;
                int total = dayObj != null ? dayObj.optInt("total", 0) : 0;
                bindDoneState(context, views, done, total, skipped);
            }
        }

        manager.updateAppWidget(widgetId, views);
    }

    private static void bindRunningState(Context context, RemoteViews views, JSONObject run, long now) {
        views.setInt(R.id.widget_root, "setBackgroundResource", R.drawable.widget_bg_live);
        views.setInt(R.id.widget_accent_bar, "setBackgroundResource", R.color.riji_seal);
        views.setViewVisibility(R.id.state_running, View.VISIBLE);
        views.setViewVisibility(R.id.state_next, View.GONE);
        views.setViewVisibility(R.id.state_done, View.GONE);

        boolean paused = run.optBoolean("paused", false);
        String title = run.optString("title", "Riji");
        long remMs = paused ? Math.max(0L, run.optLong("left", 0L)) : Math.max(0L, run.optLong("end", now) - now);

        views.setTextViewText(R.id.running_status, context.getString(paused ? R.string.widget_paused : R.string.widget_in_focus));
        views.setTextViewText(R.id.running_title, title);
        views.setTextViewText(R.id.btn_pause_resume, paused ? "▶" : "❚❚");

        if (paused) {
            views.setViewVisibility(R.id.running_chronometer, View.GONE);
            views.setChronometer(R.id.running_chronometer, SystemClock.elapsedRealtime(), null, false);
            views.setViewVisibility(R.id.running_paused_time, View.VISIBLE);
            views.setTextViewText(R.id.running_paused_time, formatMMSS(remMs));
        } else {
            views.setViewVisibility(R.id.running_paused_time, View.GONE);
            views.setViewVisibility(R.id.running_chronometer, View.VISIBLE);
            views.setChronometerCountDown(R.id.running_chronometer, true);
            views.setChronometer(R.id.running_chronometer, SystemClock.elapsedRealtime() + remMs, null, true);
        }

        views.setOnClickPendingIntent(R.id.widget_root, launchPendingIntent(context, LAUNCH_OPEN_FOCUS, RC_OPEN_FOCUS));
        views.setOnClickPendingIntent(R.id.btn_pause_resume, actionBroadcast(context, ACTION_TOGGLE_PAUSE, RC_TOGGLE_PAUSE));
        views.setOnClickPendingIntent(R.id.btn_finish_timer, actionBroadcast(context, ACTION_FINISH_TIMER, RC_FINISH_TIMER));
    }

    private static void bindNextTaskState(
        Context context,
        RemoteViews views,
        JSONObject task,
        String today,
        int done,
        int total
    ) {
        views.setInt(R.id.widget_root, "setBackgroundResource", R.drawable.widget_bg_paper);
        views.setInt(R.id.widget_accent_bar, "setBackgroundResource", R.color.riji_margin);
        views.setViewVisibility(R.id.state_running, View.GONE);
        views.setViewVisibility(R.id.state_next, View.VISIBLE);
        views.setViewVisibility(R.id.state_done, View.GONE);

        String id = task.optString("id", "");
        String title = task.optString("title", "");
        String mode = task.optString("mode", "check");
        String time = task.optString("time", "");
        int min = task.optInt("min", 25);
        boolean isTimer = "timer".equals(mode);

        String timeLabel = time.isEmpty() ? context.getString(R.string.widget_today) : time;
        String kindLabel = isTimer ? context.getString(R.string.widget_min_fmt, min) : context.getString(R.string.widget_task);
        views.setTextViewText(R.id.next_meta, timeLabel + " · " + kindLabel);
        // show the position of the task on screen (the 6th of 7), not how many are already done
        int position = Math.min(total, done + 1);
        views.setTextViewText(R.id.next_progress, position + "/" + total);
        views.setTextViewText(R.id.next_title, title);

        views.setOnClickPendingIntent(R.id.widget_root, launchPendingIntent(context, LAUNCH_OPEN_TODAY, RC_OPEN_TODAY));

        if (isTimer) {
            views.setViewVisibility(R.id.btn_start_timer, View.VISIBLE);
            views.setViewVisibility(R.id.btn_complete_check, View.GONE);
            Intent start = new Intent(context, NowWidgetProvider.class);
            start.setAction(ACTION_START_TIMER);
            start.putExtra(EXTRA_TASK_ID, id);
            start.putExtra(EXTRA_DATE, today);
            start.putExtra(EXTRA_TITLE, title);
            start.putExtra(EXTRA_MIN, min);
            PendingIntent pi = PendingIntent.getBroadcast(
                context,
                RC_START_TIMER,
                start,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
            );
            views.setOnClickPendingIntent(R.id.btn_start_timer, pi);
        } else {
            views.setViewVisibility(R.id.btn_start_timer, View.GONE);
            views.setViewVisibility(R.id.btn_complete_check, View.VISIBLE);
            Intent check = new Intent(context, NowWidgetProvider.class);
            check.setAction(ACTION_COMPLETE_CHECK);
            check.putExtra(EXTRA_TASK_ID, id);
            check.putExtra(EXTRA_DATE, today);
            PendingIntent pi = PendingIntent.getBroadcast(
                context,
                RC_COMPLETE_CHECK,
                check,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
            );
            views.setOnClickPendingIntent(R.id.btn_complete_check, pi);
        }
    }

    private static void bindDoneState(Context context, RemoteViews views, int done, int total, boolean skipped) {
        views.setInt(R.id.widget_root, "setBackgroundResource", R.drawable.widget_bg_paper);
        views.setInt(R.id.widget_accent_bar, "setBackgroundResource", R.color.riji_seal);
        views.setViewVisibility(R.id.state_running, View.GONE);
        views.setViewVisibility(R.id.state_next, View.GONE);
        views.setViewVisibility(R.id.state_done, View.VISIBLE);

        if (skipped) {
            views.setTextViewText(R.id.done_title, context.getString(R.string.widget_day_skipped));
            views.setTextViewText(R.id.done_subtitle, context.getString(R.string.widget_today));
        } else if (total > 0) {
            views.setTextViewText(R.id.done_title, context.getString(R.string.widget_day_done));
            views.setTextViewText(R.id.done_subtitle, context.getString(R.string.widget_done_count_fmt, done, total));
        } else {
            views.setTextViewText(R.id.done_title, context.getString(R.string.widget_day_empty));
            views.setTextViewText(R.id.done_subtitle, context.getString(R.string.widget_today));
        }

        views.setOnClickPendingIntent(R.id.widget_root, launchPendingIntent(context, LAUNCH_OPEN_TODAY, RC_OPEN_TODAY));
        views.setOnClickPendingIntent(R.id.btn_add_today, launchPendingIntent(context, LAUNCH_NEW_TASK, RC_NEW_TASK));
    }

    private static void bindEmptySyncState(Context context, RemoteViews views) {
        views.setInt(R.id.widget_root, "setBackgroundResource", R.drawable.widget_bg_paper);
        views.setInt(R.id.widget_accent_bar, "setBackgroundResource", R.color.riji_margin);
        views.setViewVisibility(R.id.state_running, View.GONE);
        views.setViewVisibility(R.id.state_next, View.GONE);
        views.setViewVisibility(R.id.state_done, View.VISIBLE);
        views.setTextViewText(R.id.done_title, context.getString(R.string.widget_open_to_sync));
        views.setTextViewText(R.id.done_subtitle, "Riji");
        views.setOnClickPendingIntent(R.id.widget_root, launchPendingIntent(context, LAUNCH_OPEN_TODAY, RC_OPEN_TODAY));
        views.setOnClickPendingIntent(R.id.btn_add_today, launchPendingIntent(context, LAUNCH_NEW_TASK, RC_NEW_TASK));
    }

    // ---------- Direct widget action handlers ----------

    private static void handleStartTimer(Context context, String taskId, String date, String title, int min) {
        if (taskId == null || taskId.isEmpty()) return;
        JSONObject snapshot = loadSnapshot(context);
        if (snapshot == null) return;
        String d = (date == null || date.isEmpty()) ? todayKey() : date;
        long totalMs = Math.max(1, min) * 60_000L;
        long now = System.currentTimeMillis();
        long end = now + totalMs;

        try {
            JSONObject run = new JSONObject();
            run.put("taskId", taskId);
            run.put("date", d);
            run.put("title", title != null ? title : "");
            run.put("total", totalMs);
            run.put("end", end);
            run.put("paused", false);
            run.put("left", totalMs);
            snapshot.put("run", run);
            saveSnapshot(context, snapshot);

            TimerAlarmPlugin.scheduleAlarm(context, end, title != null ? title : "Riji");

            JSONObject action = actionJson("start_timer", taskId, d);
            action.put("total", totalMs);
            action.put("end", end);
            enqueueAction(context, action);
        } catch (JSONException ignored) {}

        updateAll(context);
    }

    private static void handleCompleteCheck(Context context, String taskId, String date) {
        if (taskId == null || taskId.isEmpty()) return;
        JSONObject snapshot = loadSnapshot(context);
        if (snapshot == null) return;
        String d = (date == null || date.isEmpty()) ? todayKey() : date;

        markTaskDoneInSnapshot(snapshot, taskId, d);
        saveSnapshot(context, snapshot);
        enqueueAction(context, actionJson("complete_task", taskId, d));
        updateAll(context);
    }

    private static void handleTogglePause(Context context) {
        JSONObject snapshot = loadSnapshot(context);
        if (snapshot == null) return;
        JSONObject run = snapshot.optJSONObject("run");
        if (run == null) return;

        long now = System.currentTimeMillis();
        boolean wasPaused = run.optBoolean("paused", false);
        try {
            if (wasPaused) {
                long left = Math.max(1000L, run.optLong("left", 0L));
                long end = now + left;
                run.put("paused", false);
                run.put("end", end);
                TimerAlarmPlugin.scheduleAlarm(context, end, run.optString("title", "Riji"));
            } else {
                long left = Math.max(1000L, run.optLong("end", now) - now);
                run.put("paused", true);
                run.put("left", left);
                TimerAlarmPlugin.cancelAlarm(context);
            }
            snapshot.put("run", run);
            saveSnapshot(context, snapshot);

            JSONObject action = actionJson("toggle_pause", run.optString("taskId", ""), run.optString("date", todayKey()));
            action.put("paused", run.optBoolean("paused", false));
            action.put("end", run.optLong("end", now));
            action.put("left", run.optLong("left", 0L));
            enqueueAction(context, action);
        } catch (JSONException ignored) {}

        updateAll(context);
    }

    private static void handleFinishTimer(Context context) {
        JSONObject snapshot = loadSnapshot(context);
        if (snapshot == null) return;
        JSONObject run = snapshot.optJSONObject("run");
        if (run == null) return;

        String taskId = run.optString("taskId", "");
        String date = run.optString("date", todayKey());
        TimerAlarmPlugin.cancelAlarm(context);
        markTaskDoneInSnapshot(snapshot, taskId, date);
        snapshot.remove("run");
        saveSnapshot(context, snapshot);
        enqueueAction(context, actionJson("finish_timer", taskId, date));
        updateAll(context);
    }

    // ---------- Snapshot & queue helpers ----------

    private static void markTaskDoneInSnapshot(JSONObject snapshot, String taskId, String date) {
        JSONObject days = snapshot.optJSONObject("days");
        if (days == null) return;
        JSONObject dayObj = days.optJSONObject(date);
        if (dayObj == null) return;
        JSONArray tasks = dayObj.optJSONArray("tasks");
        if (tasks == null) return;

        JSONArray kept = new JSONArray();
        boolean removed = false;
        for (int i = 0; i < tasks.length(); i++) {
            JSONObject t = tasks.optJSONObject(i);
            if (t != null && taskId.equals(t.optString("id"))) {
                removed = true;
            } else if (t != null) {
                kept.put(t);
            }
        }
        try {
            dayObj.put("tasks", kept);
            if (removed) {
                int done = dayObj.optInt("done", 0);
                int total = dayObj.optInt("total", kept.length() + 1);
                dayObj.put("done", Math.min(total, done + 1));
            }
        } catch (JSONException ignored) {}
    }

    static JSONObject loadSnapshot(Context context) {
        SharedPreferences prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        String raw = prefs.getString(KEY_SNAPSHOT, null);
        if (raw == null || raw.isEmpty()) return null;
        try {
            return new JSONObject(raw);
        } catch (JSONException e) {
            return null;
        }
    }

    static void saveSnapshot(Context context, JSONObject snapshot) {
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            .edit()
            .putString(KEY_SNAPSHOT, snapshot.toString())
            .apply();
    }

    private static JSONObject actionJson(String type, String taskId, String date) {
        JSONObject obj = new JSONObject();
        try {
            obj.put("type", type);
            obj.put("taskId", taskId);
            obj.put("date", date);
            obj.put("at", System.currentTimeMillis());
        } catch (JSONException ignored) {}
        return obj;
    }

    private static void enqueueAction(Context context, JSONObject action) {
        SharedPreferences prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        String raw = prefs.getString(KEY_ACTIONS, "[]");
        JSONArray arr;
        try {
            arr = new JSONArray(raw);
        } catch (JSONException e) {
            arr = new JSONArray();
        }
        arr.put(action);
        prefs.edit().putString(KEY_ACTIONS, arr.toString()).apply();
    }

    private static PendingIntent launchPendingIntent(Context context, String widgetAction, int requestCode) {
        Intent intent = new Intent(context, MainActivity.class);
        intent.setAction("io.github.alessandrosangalli.riji.widget.LAUNCH_" + widgetAction);
        intent.putExtra(EXTRA_WIDGET_ACTION, widgetAction);
        intent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        return PendingIntent.getActivity(
            context,
            requestCode,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
    }

    private static PendingIntent actionBroadcast(Context context, String action, int requestCode) {
        Intent intent = new Intent(context, NowWidgetProvider.class);
        intent.setAction(action);
        return PendingIntent.getBroadcast(
            context,
            requestCode,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
    }

    private static void scheduleMidnightRefresh(Context context) {
        AlarmManager am = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        Calendar cal = Calendar.getInstance();
        cal.add(Calendar.DAY_OF_YEAR, 1);
        cal.set(Calendar.HOUR_OF_DAY, 0);
        cal.set(Calendar.MINUTE, 0);
        cal.set(Calendar.SECOND, 5);
        cal.set(Calendar.MILLISECOND, 0);
        PendingIntent pi = actionBroadcast(context, ACTION_MIDNIGHT_REFRESH, RC_MIDNIGHT);
        am.setAndAllowWhileIdle(AlarmManager.RTC, cal.getTimeInMillis(), pi);
    }

    private static void cancelMidnightRefresh(Context context) {
        AlarmManager am = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        Intent intent = new Intent(context, NowWidgetProvider.class);
        intent.setAction(ACTION_MIDNIGHT_REFRESH);
        PendingIntent pi = PendingIntent.getBroadcast(
            context,
            RC_MIDNIGHT,
            intent,
            PendingIntent.FLAG_NO_CREATE | PendingIntent.FLAG_IMMUTABLE
        );
        if (pi != null) {
            am.cancel(pi);
            pi.cancel();
        }
    }

    private static String todayKey() {
        Calendar c = Calendar.getInstance();
        return String.format(
            Locale.US,
            "%04d-%02d-%02d",
            c.get(Calendar.YEAR),
            c.get(Calendar.MONTH) + 1,
            c.get(Calendar.DAY_OF_MONTH)
        );
    }

    private static String formatMMSS(long ms) {
        long sec = Math.max(0L, (ms + 999L) / 1000L);
        long m = sec / 60L;
        long s = sec % 60L;
        return String.format(Locale.US, "%02d:%02d", m, s);
    }
}
