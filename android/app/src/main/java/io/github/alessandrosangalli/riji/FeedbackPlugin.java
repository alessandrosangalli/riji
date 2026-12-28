package io.github.alessandrosangalli.riji;

import android.content.Context;
import android.media.AudioManager;
import android.os.Build;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.os.VibratorManager;
import android.view.HapticFeedbackConstants;
import android.view.View;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Completion feedback: a light system "confirm" haptic for each checked task, a soft thud
 * when the day is sealed, and the ringer mode so completion sounds stay quiet on vibrate/silent.
 */
@CapacitorPlugin(name = "Feedback")
public class FeedbackPlugin extends Plugin {

    @PluginMethod
    public void haptic(PluginCall call) {
        String kind = call.getString("kind", "tick");
        if ("seal".equals(kind)) {
            seal();
        } else {
            getBridge().executeOnMainThread(this::tick);
        }
        call.resolve();
    }

    @PluginMethod
    public void ringer(PluginCall call) {
        AudioManager am = (AudioManager) getContext().getSystemService(Context.AUDIO_SERVICE);
        JSObject ret = new JSObject();
        ret.put("normal", am == null || am.getRingerMode() == AudioManager.RINGER_MODE_NORMAL);
        call.resolve(ret);
    }

    /** Uses the view's haptics, which follow the user's system "touch feedback" setting. */
    private void tick() {
        try {
            View view = getBridge().getWebView();
            int constant = Build.VERSION.SDK_INT >= Build.VERSION_CODES.R ? HapticFeedbackConstants.CONFIRM : HapticFeedbackConstants.VIRTUAL_KEY;
            view.performHapticFeedback(constant);
        } catch (Exception ignored) {}
    }

    @SuppressWarnings("deprecation")
    private void seal() {
        try {
            Vibrator vibrator;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                VibratorManager vm = (VibratorManager) getContext().getSystemService(Context.VIBRATOR_MANAGER_SERVICE);
                vibrator = vm != null ? vm.getDefaultVibrator() : null;
            } else {
                vibrator = (Vibrator) getContext().getSystemService(Context.VIBRATOR_SERVICE);
            }
            if (vibrator == null || !vibrator.hasVibrator()) return;

            if (
                Build.VERSION.SDK_INT >= Build.VERSION_CODES.S &&
                vibrator.areAllPrimitivesSupported(VibrationEffect.Composition.PRIMITIVE_THUD)
            ) {
                vibrator.vibrate(
                    VibrationEffect.startComposition().addPrimitive(VibrationEffect.Composition.PRIMITIVE_THUD, 0.7f).compose()
                );
            } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                vibrator.vibrate(VibrationEffect.createPredefined(VibrationEffect.EFFECT_HEAVY_CLICK));
            } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                vibrator.vibrate(VibrationEffect.createOneShot(30, VibrationEffect.DEFAULT_AMPLITUDE));
            } else {
                vibrator.vibrate(30);
            }
        } catch (Exception ignored) {}
    }
}
