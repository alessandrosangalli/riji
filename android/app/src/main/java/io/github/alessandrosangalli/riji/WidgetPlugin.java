package io.github.alessandrosangalli.riji;

import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import org.json.JSONException;

/**
 * Bridges Riji's web store with the Android home screen widget:
 * persists the 7-day task/timer snapshot, triggers widget redraws, and drains
 * direct widget actions (check-off, start/pause/finish timer) plus launch intents.
 */
@CapacitorPlugin(name = "RijiWidget")
public class WidgetPlugin extends Plugin {

    @PluginMethod
    public void updateSnapshot(PluginCall call) {
        String snapshot = call.getString("snapshot");
        if (snapshot == null) {
            call.reject("snapshot is required");
            return;
        }
        Context context = getContext();
        context.getSharedPreferences(NowWidgetProvider.PREFS, Context.MODE_PRIVATE)
            .edit()
            .putString(NowWidgetProvider.KEY_SNAPSHOT, snapshot)
            .apply();
        NowWidgetProvider.updateAll(context);
        call.resolve();
    }

    @PluginMethod
    public void drainActions(PluginCall call) {
        SharedPreferences prefs = getContext().getSharedPreferences(NowWidgetProvider.PREFS, Context.MODE_PRIVATE);
        String rawActions = prefs.getString(NowWidgetProvider.KEY_ACTIONS, "[]");
        String pendingIntent = prefs.getString(NowWidgetProvider.KEY_INTENT, null);
        prefs.edit().remove(NowWidgetProvider.KEY_ACTIONS).remove(NowWidgetProvider.KEY_INTENT).apply();

        JSObject ret = new JSObject();
        try {
            ret.put("actions", new JSArray(rawActions));
        } catch (JSONException e) {
            ret.put("actions", new JSArray());
        }
        if (pendingIntent != null) {
            ret.put("intent", pendingIntent);
        }
        call.resolve(ret);
    }

    /** Records a launch intent coming from a widget tap so JS can navigate on resume/startup. */
    static void recordLaunchIntent(Context context, Intent intent) {
        if (intent == null) return;
        String action = intent.getStringExtra(NowWidgetProvider.EXTRA_WIDGET_ACTION);
        if (action == null || action.isEmpty()) return;
        context.getSharedPreferences(NowWidgetProvider.PREFS, Context.MODE_PRIVATE)
            .edit()
            .putString(NowWidgetProvider.KEY_INTENT, action)
            .apply();
        intent.removeExtra(NowWidgetProvider.EXTRA_WIDGET_ACTION);
    }
}
