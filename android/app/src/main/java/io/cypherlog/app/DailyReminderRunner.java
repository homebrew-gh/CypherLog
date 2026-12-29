package io.cypherlog.app;

import android.Manifest;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.Build;

import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.content.ContextCompat;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Calendar;
import java.util.Collections;
import java.util.Comparator;
import java.util.GregorianCalendar;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.TimeZone;
import java.util.concurrent.Callable;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

/**
 * Evaluates upcoming/overdue CypherLog items (trying the server first within 5 seconds and falling
 * back cleanly to the offline device cache) and posts a single expandable daily digest.
 */
final class DailyReminderRunner {
  static final String CHANNEL_ID = "cypherlog_daily_reminders";
  private static final int NOTIFICATION_ID = 1001;
  private static final int LAUNCH_REQUEST_CODE = 4102;

  private static final long SERVER_DEADLINE_MS = 5000L;
  private static final int CONNECT_TIMEOUT_MS = 3000;
  private static final int READ_TIMEOUT_MS = 3500;
  private static final int MAX_PAGES = 5;
  private static final int MAX_INBOX_LINES = 6;
  private static final double MS_PER_DAY = 86_400_000.0;

  private DailyReminderRunner() {}

  static final class Result {
    final int itemCount;
    final String source;
    final String error;
    final boolean posted;

    Result(int itemCount, String source, String error, boolean posted) {
      this.itemCount = itemCount;
      this.source = source;
      this.error = error == null ? "" : error;
      this.posted = posted;
    }
  }

  private static final class ReminderItem {
    final String id;
    final String category;
    final String title;
    final String subtitle;
    final String dueDate;
    final String verb;
    final String usageLabel;
    final String usageSeverity;

    Integer daysUntil;
    boolean overdue;
    String statusLabel;

    ReminderItem(
      String id,
      String category,
      String title,
      String subtitle,
      String dueDate,
      String verb,
      String usageLabel,
      String usageSeverity
    ) {
      this.id = id;
      this.category = category;
      this.title = title;
      this.subtitle = subtitle == null ? "" : subtitle;
      this.dueDate = dueDate;
      this.verb = (verb == null || verb.isEmpty()) ? "Due" : verb;
      this.usageLabel = usageLabel;
      this.usageSeverity = usageSeverity;
    }
  }

  private static final class HttpUnauthorizedException extends IOException {
    HttpUnauthorizedException() {
      super("Unauthorized");
    }
  }

  private static final class FetchOutcome {
    final List<ReminderItem> items;
    final String error;

    FetchOutcome(List<ReminderItem> items, String error) {
      this.items = items;
      this.error = error;
    }
  }

  static void ensureChannel(Context context) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
      return;
    }
    NotificationManager nm = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
    if (nm == null) {
      return;
    }
    NotificationChannel channel = new NotificationChannel(
      CHANNEL_ID,
      "Daily Reminders",
      NotificationManager.IMPORTANCE_DEFAULT
    );
    channel.setDescription("Daily summary of upcoming and overdue CypherLog items");
    channel.setLockscreenVisibility(Notification.VISIBILITY_PRIVATE);
    nm.createNotificationChannel(channel);
  }

  static void cancelNotification(Context context) {
    if (context == null) {
      return;
    }
    NotificationManagerCompat.from(context.getApplicationContext()).cancel(NOTIFICATION_ID);
  }

  static boolean canPostNotifications(Context context) {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
      if (ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS)
        != PackageManager.PERMISSION_GRANTED) {
        return false;
      }
    }
    return NotificationManagerCompat.from(context).areNotificationsEnabled();
  }

  static Result run(Context context, boolean isTest) {
    Context appContext = context.getApplicationContext();
    ensureChannel(appContext);

    long nowMs = System.currentTimeMillis();
    DailyReminderStore.Config config = DailyReminderStore.loadConfig(appContext);
    List<ReminderItem> cachedItems = parseCachedItems(DailyReminderStore.getCachedItemsJson(appContext));
    boolean hasCache = DailyReminderStore.getCacheUpdatedAt(appContext) > 0L;
    boolean hasCreds = DailyReminderStore.hasServerCredentials(appContext);

    List<ReminderItem> rawItems;
    String source;
    String error = "";

    if (!hasCreds && !hasCache) {
      rawItems = Collections.emptyList();
      source = "none";
      error = "Open CypherLog to sync your household items";
    } else if (config.refreshFromServer && hasCreds) {
      FetchOutcome outcome = fetchFromServer(appContext, config, cachedItems);
      if (outcome.items != null) {
        rawItems = outcome.items;
        source = "server";
      } else {
        rawItems = cachedItems;
        source = "cache";
        error = outcome.error;
      }
    } else {
      rawItems = cachedItems;
      source = "cache";
    }

    String today = todayYmd();
    List<ReminderItem> matching = filterAndSort(rawItems, config, today);
    boolean usedOfflineFallback = "cache".equals(source) && config.refreshFromServer && hasCreds;

    boolean posted = false;
    if (canPostNotifications(appContext) && (isTest || !matching.isEmpty())) {
      postNotification(appContext, matching, isTest, usedOfflineFallback);
      posted = true;
    }

    DailyReminderStore.recordLastRun(appContext, nowMs, source, matching.size(), error);
    return new Result(matching.size(), source, error, posted);
  }

  private static String todayYmd() {
    Calendar cal = Calendar.getInstance();
    return String.format(
      Locale.US,
      "%04d-%02d-%02d",
      cal.get(Calendar.YEAR),
      cal.get(Calendar.MONTH) + 1,
      cal.get(Calendar.DAY_OF_MONTH)
    );
  }

  private static Integer daysBetween(String fromYmd, String toYmd) {
    Long fromMs = parseUtcMidnight(fromYmd);
    Long toMs = parseUtcMidnight(toYmd);
    if (fromMs == null || toMs == null) {
      return null;
    }
    return (int) Math.round((toMs - fromMs) / MS_PER_DAY);
  }

  private static Long parseUtcMidnight(String ymd) {
    if (ymd == null) return null;
    String s = ymd.trim();
    if (s.length() >= 10) {
      s = s.substring(0, 10);
    }
    if (s.length() != 10 || s.charAt(4) != '-' || s.charAt(7) != '-') {
      return null;
    }
    try {
      int year = Integer.parseInt(s.substring(0, 4));
      int month = Integer.parseInt(s.substring(5, 7));
      int day = Integer.parseInt(s.substring(8, 10));
      GregorianCalendar cal = new GregorianCalendar(TimeZone.getTimeZone("UTC"));
      cal.setLenient(false);
      cal.clear();
      cal.set(year, month - 1, day, 0, 0, 0);
      return cal.getTimeInMillis();
    } catch (Exception ignored) {
      return null;
    }
  }

  private static String optStr(JSONObject obj, String key) {
    if (obj == null || obj.isNull(key)) {
      return "";
    }
    String val = obj.optString(key, "");
    return val == null ? "" : val.trim();
  }

  private static String optDate(JSONObject obj, String key) {
    String val = optStr(obj, key);
    return val.isEmpty() ? null : val;
  }

  private static List<ReminderItem> parseCachedItems(String json) {
    List<ReminderItem> out = new ArrayList<>();
    try {
      JSONArray arr = new JSONArray(json);
      for (int i = 0; i < arr.length(); i++) {
        JSONObject o = arr.optJSONObject(i);
        if (o == null) continue;
        String id = optStr(o, "id");
        String category = optStr(o, "category");
        String title = optStr(o, "title");
        if (id.isEmpty() || category.isEmpty() || title.isEmpty()) continue;
        String subtitle = optStr(o, "subtitle");
        String dueDate = optDate(o, "dueDate");
        String verb = optStr(o, "verb");
        String usageLabel = optDate(o, "usageLabel");
        String usageSeverity = optDate(o, "usageSeverity");
        out.add(new ReminderItem(id, category, title, subtitle, dueDate, verb, usageLabel, usageSeverity));
      }
    } catch (Exception ignored) {
      return Collections.emptyList();
    }
    return out;
  }

  private static FetchOutcome fetchFromServer(
    Context context,
    DailyReminderStore.Config config,
    List<ReminderItem> cachedItems
  ) {
    final String baseUrl = DailyReminderStore.getServerUrl(context);
    final String token = DailyReminderStore.getSessionToken(context);
    final String rawSlug = DailyReminderStore.getHouseholdSlug(context);
    final String slug;
    try {
      slug = URLEncoder.encode(rawSlug, "UTF-8").replace("+", "%20");
    } catch (Exception e) {
      return new FetchOutcome(null, "Server unreachable — used offline cache");
    }

    final int within = Math.min(config.windowDays + 1, 366);
    final Set<String> cats = config.categories;
    List<Callable<List<ReminderItem>>> tasks = new ArrayList<>();

    if (cats.contains(DailyReminderStore.CAT_MAINTENANCE) || cats.contains(DailyReminderStore.CAT_PETS)) {
      final boolean includeUsageCache = cats.contains(DailyReminderStore.CAT_MAINTENANCE);
      final List<ReminderItem> usageOnlyFromCache = new ArrayList<>();
      if (includeUsageCache) {
        for (ReminderItem item : cachedItems) {
          if (DailyReminderStore.CAT_MAINTENANCE.equals(item.category)
            && item.dueDate == null
            && item.usageLabel != null) {
            usageOnlyFromCache.add(item);
          }
        }
      }
      tasks.add(() -> {
        List<ReminderItem> items = fetchMaintenance(baseUrl, token, slug, within);
        items.addAll(usageOnlyFromCache);
        return items;
      });
    }
    if (cats.contains(DailyReminderStore.CAT_WARRANTIES)) {
      tasks.add(() -> fetchWarranties(baseUrl, token, slug, within));
    }
    if (cats.contains(DailyReminderStore.CAT_VEHICLES)) {
      tasks.add(() -> fetchVehicles(baseUrl, token, slug));
    }
    if (cats.contains(DailyReminderStore.CAT_PETS)) {
      tasks.add(() -> fetchPets(baseUrl, token, slug));
    }
    if (cats.contains(DailyReminderStore.CAT_PROJECTS)) {
      tasks.add(() -> fetchProjects(baseUrl, token, slug));
    }

    if (tasks.isEmpty()) {
      return new FetchOutcome(Collections.emptyList(), "");
    }

    ExecutorService pool = Executors.newFixedThreadPool(Math.min(4, tasks.size()));
    List<Future<List<ReminderItem>>> futures = new ArrayList<>();
    long deadlineNs = System.nanoTime() + TimeUnit.MILLISECONDS.toNanos(SERVER_DEADLINE_MS);
    try {
      for (Callable<List<ReminderItem>> task : tasks) {
        futures.add(pool.submit(task));
      }
      List<ReminderItem> merged = new ArrayList<>();
      for (Future<List<ReminderItem>> future : futures) {
        long remainingMs = TimeUnit.NANOSECONDS.toMillis(deadlineNs - System.nanoTime());
        if (remainingMs <= 0L) {
          cancelAll(futures);
          return new FetchOutcome(null, "Server unreachable — used offline cache");
        }
        merged.addAll(future.get(remainingMs, TimeUnit.MILLISECONDS));
      }
      return new FetchOutcome(merged, "");
    } catch (Exception e) {
      cancelAll(futures);
      Throwable cause = e.getCause() != null ? e.getCause() : e;
      if (cause instanceof HttpUnauthorizedException) {
        return new FetchOutcome(null, "Session expired — open app to sign in");
      }
      return new FetchOutcome(null, "Server unreachable — used offline cache");
    } finally {
      pool.shutdownNow();
    }
  }

  private static void cancelAll(List<Future<List<ReminderItem>>> futures) {
    for (Future<?> f : futures) {
      f.cancel(true);
    }
  }

  private static JSONObject httpGetJson(String fullUrl, String token) throws IOException {
    HttpURLConnection conn = null;
    try {
      URL url = new URL(fullUrl);
      conn = (HttpURLConnection) url.openConnection();
      conn.setRequestMethod("GET");
      conn.setConnectTimeout(CONNECT_TIMEOUT_MS);
      conn.setReadTimeout(READ_TIMEOUT_MS);
      conn.setUseCaches(false);
      conn.setRequestProperty("Accept", "application/json");
      conn.setRequestProperty("Authorization", "Bearer " + token);

      int code = conn.getResponseCode();
      if (code == HttpURLConnection.HTTP_UNAUTHORIZED) {
        throw new HttpUnauthorizedException();
      }
      if (code != HttpURLConnection.HTTP_OK) {
        throw new IOException("HTTP " + code);
      }

      InputStream stream = conn.getInputStream();
      StringBuilder body = new StringBuilder();
      try (BufferedReader reader = new BufferedReader(new InputStreamReader(stream, StandardCharsets.UTF_8))) {
        char[] buf = new char[4096];
        int n;
        while ((n = reader.read(buf)) != -1) {
          body.append(buf, 0, n);
        }
      }
      try {
        return new JSONObject(body.toString());
      } catch (Exception e) {
        throw new IOException("Invalid JSON", e);
      }
    } finally {
      if (conn != null) {
        conn.disconnect();
      }
    }
  }

  private static List<JSONObject> fetchPaginated(
    String baseUrl,
    String token,
    String pathWithQuery,
    String arrayKey
  ) throws IOException {
    List<JSONObject> all = new ArrayList<>();
    String cursor = "";
    for (int page = 0; page < MAX_PAGES; page++) {
      if (Thread.currentThread().isInterrupted()) {
        throw new IOException("Interrupted");
      }
      String sep = pathWithQuery.contains("?") ? "&" : "?";
      String url = baseUrl + pathWithQuery + sep + "limit=200";
      if (!cursor.isEmpty()) {
        url += "&cursor=" + URLEncoder.encode(cursor, "UTF-8").replace("+", "%20");
      }
      JSONObject json = httpGetJson(url, token);
      JSONArray arr = json.optJSONArray(arrayKey);
      if (arr != null) {
        for (int i = 0; i < arr.length(); i++) {
          JSONObject obj = arr.optJSONObject(i);
          if (obj != null) {
            all.add(obj);
          }
        }
      }
      String nextCursor = optStr(json, "next_cursor");
      if (nextCursor.isEmpty()) {
        break;
      }
      cursor = nextCursor;
    }
    return all;
  }

  private static List<ReminderItem> fetchMaintenance(
    String baseUrl,
    String token,
    String slug,
    int within
  ) throws IOException {
    String url = baseUrl + "/api/v1/households/" + slug + "/maintenance/due?within_days=" + within;
    JSONObject json = httpGetJson(url, token);
    JSONArray due = json.optJSONArray("due");
    List<ReminderItem> out = new ArrayList<>();
    if (due == null) return out;
    for (int i = 0; i < due.length(); i++) {
      JSONObject row = due.optJSONObject(i);
      if (row == null) continue;
      String id = optStr(row, "id");
      String description = optStr(row, "description");
      String nextDue = optDate(row, "next_due_date");
      if (id.isEmpty() || description.isEmpty() || nextDue == null) continue;
      JSONObject subject = row.optJSONObject("subject");
      String subjectRef = optStr(subject, "ref");
      String subjectTitle = optStr(subject, "title");
      String careType = optStr(row, "care_type");
      if (subjectRef.startsWith("cypherlog:pet:")) {
        String careLabel;
        if ("vaccine".equals(careType)) {
          careLabel = "Vaccine";
        } else if ("prescription".equals(careType)) {
          careLabel = "Prescription";
        } else if ("care".equals(careType)) {
          careLabel = "Care";
        } else {
          careLabel = "";
        }
        String subtitle = subjectTitle;
        if (!careLabel.isEmpty()) {
          subtitle = subtitle.isEmpty() ? careLabel : subtitle + " · " + careLabel;
        }
        out.add(new ReminderItem(
          "pet-care-" + id,
          DailyReminderStore.CAT_PETS,
          description,
          subtitle,
          nextDue,
          "Due",
          null,
          null
        ));
      } else {
        out.add(new ReminderItem(
          "maint-" + id,
          DailyReminderStore.CAT_MAINTENANCE,
          description,
          subjectTitle,
          nextDue,
          "Due",
          null,
          null
        ));
      }
    }
    return out;
  }

  private static List<ReminderItem> fetchWarranties(
    String baseUrl,
    String token,
    String slug,
    int within
  ) throws IOException {
    String url = baseUrl + "/api/v1/households/" + slug + "/warranties/expiring?within_days=" + within;
    JSONObject json = httpGetJson(url, token);
    JSONArray expiring = json.optJSONArray("expiring");
    List<ReminderItem> out = new ArrayList<>();
    if (expiring == null) return out;
    for (int i = 0; i < expiring.length(); i++) {
      JSONObject row = expiring.optJSONObject(i);
      if (row == null) continue;
      String id = optStr(row, "id");
      String name = optStr(row, "name");
      String endDate = optDate(row, "end_date");
      if (id.isEmpty() || name.isEmpty() || endDate == null) continue;
      String subtitle = "Warranty";
      JSONArray covers = row.optJSONArray("covers");
      if (covers != null && covers.length() > 0) {
        JSONObject first = covers.optJSONObject(0);
        String coverTitle = optStr(first, "title");
        if (!coverTitle.isEmpty()) {
          subtitle = coverTitle;
        }
      }
      out.add(new ReminderItem(
        "warranty-" + id,
        DailyReminderStore.CAT_WARRANTIES,
        name,
        subtitle,
        endDate,
        "Expires",
        null,
        null
      ));
    }
    return out;
  }

  private static List<ReminderItem> fetchVehicles(
    String baseUrl,
    String token,
    String slug
  ) throws IOException {
    List<JSONObject> vehicles = fetchPaginated(baseUrl, token, "/api/v1/households/" + slug + "/vehicles", "vehicles");
    List<ReminderItem> out = new ArrayList<>();
    for (JSONObject v : vehicles) {
      if (v.optBoolean("is_archived", false)) continue;
      String id = optStr(v, "id");
      String name = optStr(v, "name");
      if (id.isEmpty() || name.isEmpty()) continue;

      String regExpiry = optDate(v, "registration_expiry");
      if (regExpiry != null) {
        String plate = optStr(v, "license_plate");
        if (plate.isEmpty()) {
          plate = optStr(v, "registration_number");
        }
        String subtitle = plate.isEmpty() ? name : name + " · " + plate;
        out.add(new ReminderItem(
          "veh-reg-" + id,
          DailyReminderStore.CAT_VEHICLES,
          "Registration renewal",
          subtitle,
          regExpiry,
          "Expires",
          null,
          null
        ));
      }

      String warExpiry = optDate(v, "warranty_expiry");
      if (warExpiry != null) {
        out.add(new ReminderItem(
          "veh-war-" + id,
          DailyReminderStore.CAT_VEHICLES,
          "Vehicle warranty",
          name,
          warExpiry,
          "Expires",
          null,
          null
        ));
      }
    }
    return out;
  }

  private static List<ReminderItem> fetchPets(
    String baseUrl,
    String token,
    String slug
  ) throws IOException {
    List<JSONObject> pets = fetchPaginated(baseUrl, token, "/api/v1/households/" + slug + "/pets", "pets");
    Map<String, String> activePets = new HashMap<>();
    for (JSONObject p : pets) {
      if (p.optBoolean("is_archived", false)) continue;
      String id = optStr(p, "id");
      String name = optStr(p, "name");
      if (!id.isEmpty() && !name.isEmpty()) {
        activePets.put(id, name);
      }
    }
    if (activePets.isEmpty()) {
      return Collections.emptyList();
    }

    List<JSONObject> visits = fetchPaginated(baseUrl, token, "/api/v1/households/" + slug + "/vet-visits", "vet_visits");
    Map<String, List<String>> visitDatesByPet = new HashMap<>();
    for (JSONObject v : visits) {
      String petId = optStr(v, "pet_id");
      String visitDate = optDate(v, "visit_date");
      if (petId.isEmpty() || visitDate == null || !activePets.containsKey(petId)) continue;
      List<String> dates = visitDatesByPet.get(petId);
      if (dates == null) {
        dates = new ArrayList<>();
        visitDatesByPet.put(petId, dates);
      }
      dates.add(visitDate.length() >= 10 ? visitDate.substring(0, 10) : visitDate);
    }

    List<ReminderItem> out = new ArrayList<>();
    for (JSONObject v : visits) {
      String id = optStr(v, "id");
      String petId = optStr(v, "pet_id");
      String followUpDate = optDate(v, "follow_up_date");
      if (id.isEmpty() || petId.isEmpty() || followUpDate == null) continue;
      String petName = activePets.get(petId);
      if (petName == null) continue;

      String followUpYmd = followUpDate.length() >= 10 ? followUpDate.substring(0, 10) : followUpDate;
      String visitDate = optDate(v, "visit_date");
      String visitYmd = (visitDate != null && visitDate.length() >= 10) ? visitDate.substring(0, 10) : "";

      List<String> petDates = visitDatesByPet.get(petId);
      boolean alreadyFollowedUp = false;
      if (petDates != null) {
        for (String other : petDates) {
          if (other.compareTo(visitYmd) > 0 && other.compareTo(followUpYmd) >= 0) {
            alreadyFollowedUp = true;
            break;
          }
        }
      }
      if (alreadyFollowedUp) continue;

      String notes = optStr(v, "follow_up_notes");
      String title = notes.isEmpty() ? "Vet follow-up" : notes;
      String detail = optStr(v, "vet_clinic");
      if (detail.isEmpty()) {
        detail = optStr(v, "reason");
      }
      String subtitle = detail.isEmpty() ? petName : petName + " · " + detail;
      out.add(new ReminderItem(
        "pet-followup-" + id,
        DailyReminderStore.CAT_PETS,
        title,
        subtitle,
        followUpYmd,
        "Follow-up",
        null,
        null
      ));
    }
    return out;
  }

  private static List<ReminderItem> fetchProjects(
    String baseUrl,
    String token,
    String slug
  ) throws IOException {
    List<JSONObject> projects = fetchPaginated(baseUrl, token, "/api/v1/households/" + slug + "/projects", "projects");
    Map<String, String> activeProjects = new HashMap<>();
    List<ReminderItem> out = new ArrayList<>();
    for (JSONObject p : projects) {
      if (p.optBoolean("is_archived", false)) continue;
      String status = optStr(p, "status");
      if ("completed".equals(status)) continue;
      String id = optStr(p, "id");
      String name = optStr(p, "name");
      if (id.isEmpty() || name.isEmpty()) continue;
      activeProjects.put(id, name);

      String targetDate = optDate(p, "target_date");
      if (targetDate != null) {
        out.add(new ReminderItem(
          "project-target-" + id,
          DailyReminderStore.CAT_PROJECTS,
          name + " target date",
          "Project deadline",
          targetDate,
          "Due",
          null,
          null
        ));
      }
    }
    if (activeProjects.isEmpty()) {
      return out;
    }

    List<JSONObject> tasks = fetchPaginated(
      baseUrl,
      token,
      "/api/v1/households/" + slug + "/tasks?is_completed=false",
      "tasks"
    );
    for (JSONObject t : tasks) {
      String id = optStr(t, "id");
      String projectId = optStr(t, "project_id");
      String description = optStr(t, "description");
      String dueDate = optDate(t, "due_date");
      if (id.isEmpty() || projectId.isEmpty() || description.isEmpty() || dueDate == null) continue;
      String projectName = activeProjects.get(projectId);
      if (projectName == null) continue;
      out.add(new ReminderItem(
        "task-" + id,
        DailyReminderStore.CAT_PROJECTS,
        description,
        projectName,
        dueDate,
        "Due",
        null,
        null
      ));
    }
    return out;
  }

  private static List<ReminderItem> filterAndSort(
    List<ReminderItem> raw,
    DailyReminderStore.Config config,
    String today
  ) {
    List<ReminderItem> matched = new ArrayList<>();
    for (ReminderItem item : raw) {
      if (!config.categories.contains(item.category)) {
        continue;
      }
      if (item.dueDate != null) {
        Integer days = daysBetween(today, item.dueDate);
        if (days == null) continue;

        if (item.id.startsWith("warranty-")
          || item.id.startsWith("veh-war-")
          || item.id.startsWith("pet-followup-")) {
          if (days < -30) continue;
        } else if (item.id.startsWith("veh-reg-")) {
          if (days < -60) continue;
        }

        if (days < 0) {
          if (!config.includeOverdue) continue;
          item.overdue = true;
        } else {
          if (days > config.windowDays) continue;
          item.overdue = false;
        }
        item.daysUntil = days;
        item.statusLabel = formatRelativeDays(days, item.verb);
        matched.add(item);
      } else if (item.usageLabel != null && !item.usageLabel.isEmpty()) {
        boolean isOverdue = "overdue".equals(item.usageSeverity);
        if (isOverdue && !config.includeOverdue) continue;
        item.overdue = isOverdue;
        item.daysUntil = null;
        item.statusLabel = item.usageLabel;
        matched.add(item);
      }
    }

    Collections.sort(matched, new Comparator<ReminderItem>() {
      @Override
      public int compare(ReminderItem a, ReminderItem b) {
        if (a.overdue != b.overdue) {
          return a.overdue ? -1 : 1;
        }
        if (a.daysUntil != null && b.daysUntil != null) {
          int d = Integer.compare(a.daysUntil, b.daysUntil);
          if (d != 0) return d;
        } else if (a.daysUntil != null) {
          return -1;
        } else if (b.daysUntil != null) {
          return 1;
        }
        return a.title.compareToIgnoreCase(b.title);
      }
    });
    return matched;
  }

  private static String formatRelativeDays(int daysUntil, String verb) {
    if (daysUntil < 0) {
      int past = -daysUntil;
      return "Expires".equals(verb) ? "Expired " + past + "d ago" : "Overdue " + past + "d";
    }
    if (daysUntil == 0) return verb + " today";
    if (daysUntil == 1) return verb + " tomorrow";
    return verb + " in " + daysUntil + "d";
  }

  private static boolean isGenericTitle(String title) {
    return "Registration renewal".equals(title)
      || "Vehicle warranty".equals(title)
      || "Vet follow-up".equals(title);
  }

  private static PendingIntent buildLaunchIntent(Context context) {
    Intent intent = new Intent(context, MainActivity.class);
    intent.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
    int flags = PendingIntent.FLAG_UPDATE_CURRENT;
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
      flags |= PendingIntent.FLAG_IMMUTABLE;
    }
    return PendingIntent.getActivity(context, LAUNCH_REQUEST_CODE, intent, flags);
  }

  private static void postNotification(
    Context context,
    List<ReminderItem> items,
    boolean isTest,
    boolean offlineFallback
  ) {
    NotificationCompat.Builder builder = new NotificationCompat.Builder(context, CHANNEL_ID)
      .setSmallIcon(R.drawable.ic_stat_cypherlog)
      .setContentIntent(buildLaunchIntent(context))
      .setAutoCancel(true)
      .setPriority(NotificationCompat.PRIORITY_DEFAULT);

    if (items.isEmpty() && isTest) {
      builder
        .setContentTitle("CypherLog — All caught up")
        .setContentText("Daily reminders are working. Nothing is due in your current window.");
    } else if (items.size() == 1) {
      ReminderItem item = items.get(0);
      String text = item.subtitle.isEmpty()
        ? item.statusLabel
        : item.subtitle + " · " + item.statusLabel;
      builder
        .setContentTitle(item.title)
        .setContentText(text);
      if (offlineFallback) {
        builder.setSubText("Offline cache");
      }
    } else {
      int overdueCount = 0;
      for (ReminderItem item : items) {
        if (item.overdue) overdueCount++;
      }
      int upcomingCount = items.size() - overdueCount;

      String title;
      if (overdueCount > 0 && upcomingCount > 0) {
        title = "CypherLog — " + overdueCount + " overdue, " + upcomingCount + " upcoming";
      } else if (overdueCount > 0) {
        title = "CypherLog — " + overdueCount + " overdue items";
      } else {
        title = "CypherLog — " + upcomingCount + " items due soon";
      }

      String collapsed = items.get(0).title + ", " + items.get(1).title;
      if (items.size() > 2) {
        collapsed += ", +" + (items.size() - 2) + " more";
      }

      NotificationCompat.InboxStyle inbox = new NotificationCompat.InboxStyle()
        .setBigContentTitle(title);
      int limit = Math.min(items.size(), MAX_INBOX_LINES);
      for (int i = 0; i < limit; i++) {
        ReminderItem item = items.get(i);
        String lineTitle = (isGenericTitle(item.title) && !item.subtitle.isEmpty())
          ? item.title + " (" + item.subtitle + ")"
          : item.title;
        inbox.addLine(lineTitle + " — " + item.statusLabel);
      }

      if (items.size() > MAX_INBOX_LINES) {
        inbox.setSummaryText("+" + (items.size() - MAX_INBOX_LINES) + " more in CypherLog");
      } else if (offlineFallback) {
        inbox.setSummaryText("Offline cache · open app on Wi-Fi/VPN to sync");
      }

      builder
        .setContentTitle(title)
        .setContentText(collapsed)
        .setStyle(inbox);
      if (offlineFallback) {
        builder.setSubText("Offline cache");
      }
    }

    if (AppLockManager.isPinEnabled(context)) {
      String publicText;
      if (items.isEmpty()) {
        publicText = "Daily reminder";
      } else if (items.size() == 1) {
        publicText = "1 reminder needs attention";
      } else {
        publicText = items.size() + " reminders need attention";
      }
      NotificationCompat.Builder publicBuilder = new NotificationCompat.Builder(context, CHANNEL_ID)
        .setSmallIcon(R.drawable.ic_stat_cypherlog)
        .setContentTitle("Cypher Log")
        .setContentText(publicText)
        .setVisibility(NotificationCompat.VISIBILITY_PUBLIC);
      builder
        .setVisibility(NotificationCompat.VISIBILITY_PRIVATE)
        .setPublicVersion(publicBuilder.build());
    }

    try {
      NotificationManagerCompat.from(context).notify(NOTIFICATION_ID, builder.build());
    } catch (SecurityException ignored) {
      // Permission revoked between check and notify.
    }
  }
}
