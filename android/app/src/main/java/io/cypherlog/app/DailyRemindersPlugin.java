package io.cypherlog.app;

import android.Manifest;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;

import androidx.core.app.NotificationManagerCompat;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

import java.util.LinkedHashSet;
import java.util.Locale;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Native Capacitor bridge for configuring, syncing, and testing Android daily reminders.
 */
@CapacitorPlugin(
  name = "DailyReminders",
  permissions = {
    @Permission(
      alias = "notifications",
      strings = { Manifest.permission.POST_NOTIFICATIONS }
    )
  }
)
public class DailyRemindersPlugin extends Plugin {
  private static final ExecutorService EXECUTOR = Executors.newSingleThreadExecutor();

  @Override
  public void load() {
    DailyReminderRunner.ensureChannel(getContext());
  }

  private String resolvePermissionState() {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) {
      return "granted";
    }
    PermissionState state = getPermissionState("notifications");
    if (state == null) {
      return "prompt";
    }
    return state.toString().toLowerCase(Locale.ROOT);
  }

  private boolean areNotificationsEnabled() {
    return NotificationManagerCompat.from(getContext()).areNotificationsEnabled();
  }

  private JSObject buildStateObject() {
    Context context = getContext();
    DailyReminderStore.Config config = DailyReminderStore.loadConfig(context);

    JSArray categoriesJson = new JSArray();
    for (String cat : config.categories) {
      categoriesJson.put(cat);
    }

    JSObject configJson = new JSObject();
    configJson.put("enabled", config.enabled);
    configJson.put("hour", config.hour);
    configJson.put("minute", config.minute);
    configJson.put("windowDays", config.windowDays);
    configJson.put("includeOverdue", config.includeOverdue);
    configJson.put("refreshFromServer", config.refreshFromServer);
    configJson.put("categories", categoriesJson);

    long nextTriggerAt = (config.enabled && DailyReminderStore.hasSessionOrCache(context))
      ? DailyReminderScheduler.computeNextTriggerMillis(config.hour, config.minute, System.currentTimeMillis())
      : 0L;

    JSObject ret = new JSObject();
    ret.put("config", configJson);
    ret.put("permission", resolvePermissionState());
    ret.put("notificationsEnabled", areNotificationsEnabled());
    ret.put("nextTriggerAt", nextTriggerAt);
    ret.put("lastRunAt", DailyReminderStore.getLastRunAt(context));
    ret.put("lastRunSource", DailyReminderStore.getLastRunSource(context));
    ret.put("lastRunItemCount", DailyReminderStore.getLastRunItemCount(context));
    ret.put("lastRunError", DailyReminderStore.getLastRunError(context));
    ret.put("cachedItemCount", DailyReminderStore.getCachedItemCount(context));
    return ret;
  }

  @PluginMethod
  public void getState(PluginCall call) {
    call.resolve(buildStateObject());
  }

  @PluginMethod
  public void requestNotificationPermission(PluginCall call) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU
      || getPermissionState("notifications") == PermissionState.GRANTED) {
      JSObject ret = new JSObject();
      ret.put("permission", "granted");
      ret.put("notificationsEnabled", areNotificationsEnabled());
      call.resolve(ret);
      return;
    }
    AppLockManager.getInstance(getContext()).suppressNextBackgroundLock();
    requestPermissionForAlias("notifications", call, "notificationPermissionCallback");
  }

  @PermissionCallback
  private void notificationPermissionCallback(PluginCall call) {
    JSObject ret = new JSObject();
    ret.put("permission", resolvePermissionState());
    ret.put("notificationsEnabled", areNotificationsEnabled());
    call.resolve(ret);
  }

  @PluginMethod
  public void saveConfig(PluginCall call) {
    Context context = getContext();
    DailyReminderStore.Config existing = DailyReminderStore.loadConfig(context);

    boolean enabled = Boolean.TRUE.equals(call.getBoolean("enabled", existing.enabled));
    int hour = call.getInt("hour", existing.hour);
    int minute = call.getInt("minute", existing.minute);
    int windowDays = call.getInt("windowDays", existing.windowDays);
    boolean includeOverdue = Boolean.TRUE.equals(call.getBoolean("includeOverdue", existing.includeOverdue));
    boolean refreshFromServer = Boolean.TRUE.equals(call.getBoolean("refreshFromServer", existing.refreshFromServer));

    Set<String> categories = existing.categories;
    JSArray categoriesArr = call.getArray("categories");
    if (categoriesArr != null) {
      Set<String> parsed = new LinkedHashSet<>();
      for (int i = 0; i < categoriesArr.length(); i++) {
        String cat = categoriesArr.optString(i, "");
        if (DailyReminderStore.ALL_CATEGORIES.contains(cat)) {
          parsed.add(cat);
        }
      }
      categories = parsed;
    }

    DailyReminderStore.Config updated = new DailyReminderStore.Config(
      enabled,
      hour,
      minute,
      windowDays,
      includeOverdue,
      refreshFromServer,
      categories
    );
    DailyReminderStore.saveConfig(context, updated);
    if (updated.enabled) {
      DailyReminderScheduler.scheduleNext(context);
    } else {
      DailyReminderStore.clearSession(context);
      DailyReminderScheduler.cancel(context);
      DailyReminderRunner.cancelNotification(context);
    }
    call.resolve(buildStateObject());
  }

  @PluginMethod
  public void syncState(PluginCall call) {
    Context context = getContext();
    DailyReminderStore.Config config = DailyReminderStore.loadConfig(context);
    if (!config.enabled) {
      DailyReminderStore.clearSession(context);
      DailyReminderScheduler.cancel(context);
      JSObject ret = new JSObject();
      ret.put("cachedItemCount", 0);
      ret.put("nextTriggerAt", 0L);
      call.resolve(ret);
      return;
    }

    String serverUrl = call.getString("serverUrl", "");
    String sessionToken = call.getString("sessionToken", "");
    String householdSlug = call.getString("householdSlug", "");
    JSArray itemsArr = call.getArray("items");
    String itemsJson = itemsArr != null ? itemsArr.toString() : "[]";

    DailyReminderStore.saveSyncState(
      context,
      serverUrl,
      sessionToken,
      householdSlug,
      itemsJson,
      System.currentTimeMillis()
    );

    long nextTriggerAt = DailyReminderScheduler.scheduleNext(context);

    JSObject ret = new JSObject();
    ret.put("cachedItemCount", itemsArr != null ? itemsArr.length() : 0);
    ret.put("nextTriggerAt", nextTriggerAt);
    call.resolve(ret);
  }

  @PluginMethod
  public void clearSession(PluginCall call) {
    Context context = getContext();
    DailyReminderStore.clearSession(context);
    DailyReminderScheduler.cancel(context);
    JSObject ret = new JSObject();
    ret.put("ok", true);
    call.resolve(ret);
  }

  @PluginMethod
  public void sendTestNotification(PluginCall call) {
    Context appContext = getContext().getApplicationContext();
    EXECUTOR.execute(() -> {
      DailyReminderRunner.Result result = DailyReminderRunner.run(appContext, true);
      JSObject ret = new JSObject();
      ret.put("itemCount", result.itemCount);
      ret.put("source", result.source);
      ret.put("error", result.error);
      ret.put("posted", result.posted);
      ret.put("permission", resolvePermissionState());
      ret.put("notificationsEnabled", areNotificationsEnabled());
      call.resolve(ret);
    });
  }

  @PluginMethod
  public void openNotificationSettings(PluginCall call) {
    Context context = getContext();
    Intent intent;
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      intent = new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS);
      intent.putExtra(Settings.EXTRA_APP_PACKAGE, context.getPackageName());
    } else {
      intent = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS);
      intent.setData(Uri.fromParts("package", context.getPackageName(), null));
    }
    intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
    context.startActivity(intent);
    JSObject ret = new JSObject();
    ret.put("ok", true);
    call.resolve(ret);
  }
}
