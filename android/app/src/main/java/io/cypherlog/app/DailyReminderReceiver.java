package io.cypherlog.app;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Handles scheduled daily alarm triggers and re-registers alarms after boot, update, or clock changes.
 */
public class DailyReminderReceiver extends BroadcastReceiver {
  private static final ExecutorService EXECUTOR = Executors.newSingleThreadExecutor();

  @Override
  public void onReceive(Context context, Intent intent) {
    if (context == null || intent == null) {
      return;
    }
    String action = intent.getAction();
    if (action == null) {
      return;
    }

    Context appContext = context.getApplicationContext();
    if (Intent.ACTION_BOOT_COMPLETED.equals(action)
      || Intent.ACTION_MY_PACKAGE_REPLACED.equals(action)
      || Intent.ACTION_TIME_CHANGED.equals(action)
      || Intent.ACTION_TIMEZONE_CHANGED.equals(action)) {
      DailyReminderScheduler.scheduleNext(appContext);
      return;
    }

    if (DailyReminderScheduler.ACTION_DAILY_REMINDER.equals(action)) {
      DailyReminderScheduler.scheduleNext(appContext);
      final PendingResult pending = goAsync();
      EXECUTOR.execute(() -> {
        try {
          DailyReminderRunner.run(appContext, false);
        } finally {
          pending.finish();
        }
      });
    }
  }
}
