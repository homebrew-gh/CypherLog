package io.cypherlog.app;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.os.Build;

import java.util.Calendar;

/**
 * Schedules and cancels the daily AlarmManager trigger without requiring exact-alarm privileges.
 */
final class DailyReminderScheduler {
  static final String ACTION_DAILY_REMINDER = "io.cypherlog.app.ACTION_DAILY_REMINDER";
  private static final int REQUEST_CODE = 4101;

  private DailyReminderScheduler() {}

  private static PendingIntent buildPendingIntent(Context context) {
    Intent intent = new Intent(context.getApplicationContext(), DailyReminderReceiver.class);
    intent.setAction(ACTION_DAILY_REMINDER);
    int flags = PendingIntent.FLAG_UPDATE_CURRENT;
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
      flags |= PendingIntent.FLAG_IMMUTABLE;
    }
    return PendingIntent.getBroadcast(context.getApplicationContext(), REQUEST_CODE, intent, flags);
  }

  static long computeNextTriggerMillis(int hour, int minute, long nowMillis) {
    Calendar cal = Calendar.getInstance();
    cal.setTimeInMillis(nowMillis);
    cal.set(Calendar.HOUR_OF_DAY, hour);
    cal.set(Calendar.MINUTE, minute);
    cal.set(Calendar.SECOND, 0);
    cal.set(Calendar.MILLISECOND, 0);
    if (cal.getTimeInMillis() <= nowMillis + 1000L) {
      cal.add(Calendar.DAY_OF_YEAR, 1);
    }
    return cal.getTimeInMillis();
  }

  static long scheduleNext(Context context) {
    Context appContext = context.getApplicationContext();
    DailyReminderStore.Config config = DailyReminderStore.loadConfig(appContext);
    if (!config.enabled || !DailyReminderStore.hasSessionOrCache(appContext)) {
      cancel(appContext);
      return 0L;
    }

    AlarmManager alarmManager = (AlarmManager) appContext.getSystemService(Context.ALARM_SERVICE);
    if (alarmManager == null) {
      return 0L;
    }

    long nextMillis = computeNextTriggerMillis(config.hour, config.minute, System.currentTimeMillis());
    PendingIntent pendingIntent = buildPendingIntent(appContext);
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
      alarmManager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, nextMillis, pendingIntent);
    } else {
      alarmManager.set(AlarmManager.RTC_WAKEUP, nextMillis, pendingIntent);
    }
    return nextMillis;
  }

  static void cancel(Context context) {
    Context appContext = context.getApplicationContext();
    AlarmManager alarmManager = (AlarmManager) appContext.getSystemService(Context.ALARM_SERVICE);
    if (alarmManager == null) {
      return;
    }
    alarmManager.cancel(buildPendingIntent(appContext));
  }
}
