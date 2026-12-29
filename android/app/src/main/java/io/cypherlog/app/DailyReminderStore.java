package io.cypherlog.app;

import android.content.Context;
import android.content.SharedPreferences;

import org.json.JSONArray;

import java.util.Arrays;
import java.util.Collections;
import java.util.LinkedHashSet;
import java.util.Set;

/**
 * SharedPreferences storage for native Android daily reminder settings, session info,
 * cached upcoming items, and last-run telemetry.
 */
final class DailyReminderStore {
  private static final String PREFS_NAME = "cypherlog_daily_reminders";

  static final String CAT_MAINTENANCE = "maintenance";
  static final String CAT_WARRANTIES = "warranties";
  static final String CAT_VEHICLES = "vehicles";
  static final String CAT_PETS = "pets";
  static final String CAT_PROJECTS = "projects";

  static final Set<String> ALL_CATEGORIES = Collections.unmodifiableSet(
    new LinkedHashSet<>(Arrays.asList(
      CAT_MAINTENANCE,
      CAT_WARRANTIES,
      CAT_VEHICLES,
      CAT_PETS,
      CAT_PROJECTS
    ))
  );

  private static final String KEY_ENABLED = "enabled";
  private static final String KEY_HOUR = "hour";
  private static final String KEY_MINUTE = "minute";
  private static final String KEY_WINDOW_DAYS = "window_days";
  private static final String KEY_INCLUDE_OVERDUE = "include_overdue";
  private static final String KEY_REFRESH_FROM_SERVER = "refresh_from_server";
  private static final String KEY_CATEGORIES_CSV = "categories_csv";

  private static final String KEY_SERVER_URL = "server_url";
  private static final String KEY_SESSION_TOKEN = "session_token";
  private static final String KEY_HOUSEHOLD_SLUG = "household_slug";
  private static final String KEY_CACHED_ITEMS_JSON = "cached_items_json";
  private static final String KEY_CACHE_UPDATED_AT = "cache_updated_at";

  private static final String KEY_LAST_RUN_AT = "last_run_at";
  private static final String KEY_LAST_RUN_SOURCE = "last_run_source";
  private static final String KEY_LAST_RUN_ITEM_COUNT = "last_run_item_count";
  private static final String KEY_LAST_RUN_ERROR = "last_run_error";

  private DailyReminderStore() {}

  static final class Config {
    final boolean enabled;
    final int hour;
    final int minute;
    final int windowDays;
    final boolean includeOverdue;
    final boolean refreshFromServer;
    final Set<String> categories;

    Config(
      boolean enabled,
      int hour,
      int minute,
      int windowDays,
      boolean includeOverdue,
      boolean refreshFromServer,
      Set<String> categories
    ) {
      this.enabled = enabled;
      this.hour = clamp(hour, 0, 23);
      this.minute = clamp(minute, 0, 59);
      this.windowDays = clamp(windowDays, 0, 60);
      this.includeOverdue = includeOverdue;
      this.refreshFromServer = refreshFromServer;
      Set<String> filtered = new LinkedHashSet<>();
      if (categories != null) {
        for (String c : categories) {
          if (c != null && ALL_CATEGORIES.contains(c)) {
            filtered.add(c);
          }
        }
      }
      this.categories = Collections.unmodifiableSet(filtered);
    }
  }

  private static int clamp(int value, int min, int max) {
    return Math.max(min, Math.min(max, value));
  }

  private static SharedPreferences prefs(Context context) {
    return context.getApplicationContext().getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
  }

  private static String trimTrailingSlashes(String url) {
    if (url == null) return "";
    String trimmed = url.trim();
    while (trimmed.endsWith("/")) {
      trimmed = trimmed.substring(0, trimmed.length() - 1);
    }
    return trimmed;
  }

  static Config loadConfig(Context context) {
    SharedPreferences sp = prefs(context);
    boolean enabled = sp.getBoolean(KEY_ENABLED, false);
    int hour = sp.getInt(KEY_HOUR, 8);
    int minute = sp.getInt(KEY_MINUTE, 0);
    int windowDays = sp.getInt(KEY_WINDOW_DAYS, 7);
    boolean includeOverdue = sp.getBoolean(KEY_INCLUDE_OVERDUE, true);
    boolean refreshFromServer = sp.getBoolean(KEY_REFRESH_FROM_SERVER, true);

    Set<String> categories;
    if (!sp.contains(KEY_CATEGORIES_CSV)) {
      categories = ALL_CATEGORIES;
    } else {
      String csv = sp.getString(KEY_CATEGORIES_CSV, "");
      Set<String> parsed = new LinkedHashSet<>();
      if (csv != null && !csv.isEmpty()) {
        for (String part : csv.split(",")) {
          String trimmed = part.trim();
          if (ALL_CATEGORIES.contains(trimmed)) {
            parsed.add(trimmed);
          }
        }
      }
      categories = parsed;
    }

    return new Config(enabled, hour, minute, windowDays, includeOverdue, refreshFromServer, categories);
  }

  static void saveConfig(Context context, Config config) {
    StringBuilder csv = new StringBuilder();
    for (String cat : config.categories) {
      if (csv.length() > 0) csv.append(',');
      csv.append(cat);
    }
    prefs(context)
      .edit()
      .putBoolean(KEY_ENABLED, config.enabled)
      .putInt(KEY_HOUR, config.hour)
      .putInt(KEY_MINUTE, config.minute)
      .putInt(KEY_WINDOW_DAYS, config.windowDays)
      .putBoolean(KEY_INCLUDE_OVERDUE, config.includeOverdue)
      .putBoolean(KEY_REFRESH_FROM_SERVER, config.refreshFromServer)
      .putString(KEY_CATEGORIES_CSV, csv.toString())
      .apply();
  }

  private static final String AAD_REMINDER_PREFIX = "cypherlog:reminders:v1:";

  static void saveSyncState(
    Context context,
    String serverUrl,
    String sessionToken,
    String householdSlug,
    String itemsJson,
    long updatedAtMs
  ) {
    String cleanUrl = trimTrailingSlashes(serverUrl);
    String cleanToken = sessionToken == null ? "" : sessionToken.trim();
    String cleanSlug = householdSlug == null ? "" : householdSlug.trim();
    String cleanItems = (itemsJson == null || itemsJson.isEmpty()) ? "[]" : itemsJson;

    prefs(context)
      .edit()
      .putString(KEY_SERVER_URL, encryptField(context, KEY_SERVER_URL, cleanUrl))
      .putString(KEY_SESSION_TOKEN, encryptField(context, KEY_SESSION_TOKEN, cleanToken))
      .putString(KEY_HOUSEHOLD_SLUG, encryptField(context, KEY_HOUSEHOLD_SLUG, cleanSlug))
      .putString(KEY_CACHED_ITEMS_JSON, encryptField(context, KEY_CACHED_ITEMS_JSON, cleanItems))
      .putLong(KEY_CACHE_UPDATED_AT, updatedAtMs)
      .apply();
  }

  private static String encryptField(Context context, String key, String value) {
    if (value == null || value.isEmpty()) {
      return "";
    }
    return DeviceKeystoreCrypto.encryptString(context, value, AAD_REMINDER_PREFIX + key);
  }

  private static String readSecretField(Context context, String key, String fallback) {
    SharedPreferences sp = prefs(context);
    String raw = sp.getString(key, null);
    if (raw == null || raw.isEmpty()) {
      return fallback;
    }
    String aad = AAD_REMINDER_PREFIX + key;
    if (DeviceKeystoreCrypto.isEncryptedValue(raw)) {
      String decrypted = DeviceKeystoreCrypto.decryptString(context, raw, aad);
      if (decrypted == null) {
        sp.edit().remove(key).apply();
        return fallback;
      }
      return decrypted;
    }
    // Transparently migrate legacy plaintext value to device-Keystore-encrypted storage.
    try {
      String encrypted = DeviceKeystoreCrypto.encryptString(context, raw, aad);
      sp.edit().putString(key, encrypted).apply();
    } catch (Exception ignored) {
      // Best-effort migration; still return value for this call.
    }
    return raw;
  }

  static String getServerUrl(Context context) {
    return trimTrailingSlashes(readSecretField(context, KEY_SERVER_URL, ""));
  }

  static String getSessionToken(Context context) {
    return readSecretField(context, KEY_SESSION_TOKEN, "");
  }

  static String getHouseholdSlug(Context context) {
    return readSecretField(context, KEY_HOUSEHOLD_SLUG, "");
  }

  static String getCachedItemsJson(Context context) {
    String v = readSecretField(context, KEY_CACHED_ITEMS_JSON, "[]");
    return v == null || v.isEmpty() ? "[]" : v;
  }

  static long getCacheUpdatedAt(Context context) {
    return prefs(context).getLong(KEY_CACHE_UPDATED_AT, 0L);
  }

  static int getCachedItemCount(Context context) {
    try {
      return new JSONArray(getCachedItemsJson(context)).length();
    } catch (Exception ignored) {
      return 0;
    }
  }

  static boolean hasServerCredentials(Context context) {
    return !getServerUrl(context).isEmpty()
      && !getSessionToken(context).isEmpty()
      && !getHouseholdSlug(context).isEmpty();
  }

  static boolean hasSessionOrCache(Context context) {
    return hasServerCredentials(context) || getCacheUpdatedAt(context) > 0L;
  }

  static void clearSession(Context context) {
    prefs(context)
      .edit()
      .remove(KEY_SERVER_URL)
      .remove(KEY_SESSION_TOKEN)
      .remove(KEY_HOUSEHOLD_SLUG)
      .remove(KEY_CACHED_ITEMS_JSON)
      .remove(KEY_CACHE_UPDATED_AT)
      .remove(KEY_LAST_RUN_AT)
      .remove(KEY_LAST_RUN_SOURCE)
      .remove(KEY_LAST_RUN_ITEM_COUNT)
      .remove(KEY_LAST_RUN_ERROR)
      .apply();
  }

  static void recordLastRun(Context context, long timestampMs, String source, int itemCount, String error) {
    prefs(context)
      .edit()
      .putLong(KEY_LAST_RUN_AT, timestampMs)
      .putString(KEY_LAST_RUN_SOURCE, source == null ? "none" : source)
      .putInt(KEY_LAST_RUN_ITEM_COUNT, Math.max(0, itemCount))
      .putString(KEY_LAST_RUN_ERROR, error == null ? "" : error)
      .apply();
  }

  static long getLastRunAt(Context context) {
    return prefs(context).getLong(KEY_LAST_RUN_AT, 0L);
  }

  static String getLastRunSource(Context context) {
    String v = prefs(context).getString(KEY_LAST_RUN_SOURCE, "");
    return v == null ? "" : v;
  }

  static int getLastRunItemCount(Context context) {
    return prefs(context).getInt(KEY_LAST_RUN_ITEM_COUNT, 0);
  }

  static String getLastRunError(Context context) {
    String v = prefs(context).getString(KEY_LAST_RUN_ERROR, "");
    return v == null ? "" : v;
  }
}
