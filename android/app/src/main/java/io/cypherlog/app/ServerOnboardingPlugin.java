package io.cypherlog.app;

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.provider.Settings;

import androidx.activity.result.ActivityResult;

import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

import javax.net.ssl.HttpsURLConnection;

/**
 * Native Android onboarding helpers: local CameraX/ZXing QR scanning, TLS-strict health probing
 * with exact error classification, and launching Android security settings for root CA install.
 */
@CapacitorPlugin(
  name = "ServerOnboarding",
  permissions = {
    @Permission(alias = "camera", strings = { Manifest.permission.CAMERA })
  }
)
public class ServerOnboardingPlugin extends Plugin {
  private static final int CONNECT_TIMEOUT_MS = 10_000;
  private static final int READ_TIMEOUT_MS = 10_000;
  private static final int MAX_BODY_CHARS = 8_192;

  private final ExecutorService executor = Executors.newSingleThreadExecutor();

  @PluginMethod
  public void scanQrCode(PluginCall call) {
    if (getPermissionState("camera") != PermissionState.GRANTED) {
      AppLockManager.getInstance(getContext()).suppressNextBackgroundLock();
      requestPermissionForAlias("camera", call, "cameraPermissionCallback");
      return;
    }
    launchScanner(call);
  }

  @PermissionCallback
  private void cameraPermissionCallback(PluginCall call) {
    if (getPermissionState("camera") != PermissionState.GRANTED) {
      JSObject ret = new JSObject();
      ret.put("status", "denied");
      call.resolve(ret);
      return;
    }
    launchScanner(call);
  }

  private void launchScanner(PluginCall call) {
    AppLockManager.getInstance(getContext()).suppressNextBackgroundLock();
    Intent intent = new Intent(getContext(), QrScannerActivity.class);
    startActivityForResult(call, intent, "scanQrResult");
  }

  @ActivityCallback
  private void scanQrResult(PluginCall call, ActivityResult result) {
    if (call == null) {
      return;
    }
    JSObject ret = new JSObject();
    if (result.getResultCode() != Activity.RESULT_OK || result.getData() == null) {
      ret.put("status", QrScannerActivity.STATUS_CANCELLED);
      call.resolve(ret);
      return;
    }
    Intent data = result.getData();
    String status = data.getStringExtra(QrScannerActivity.EXTRA_STATUS);
    if (QrScannerActivity.STATUS_WIREGUARD.equals(status)) {
      ret.put("status", QrScannerActivity.STATUS_WIREGUARD);
      call.resolve(ret);
      return;
    }
    if (QrScannerActivity.STATUS_OK.equals(status)) {
      String value = data.getStringExtra(QrScannerActivity.EXTRA_VALUE);
      ret.put("status", QrScannerActivity.STATUS_OK);
      ret.put("value", value != null ? value : "");
      call.resolve(ret);
      return;
    }
    ret.put("status", QrScannerActivity.STATUS_CANCELLED);
    call.resolve(ret);
  }

  @PluginMethod
  public void probeHealth(PluginCall call) {
    String rawUrl = call.getString("url", "");
    String healthUrl = ServerHealthProbe.buildHealthUrl(rawUrl);
    if (healthUrl == null) {
      JSObject ret = new JSObject();
      ret.put("status", ServerHealthProbe.STATUS_NOT_FOUND);
      call.resolve(ret);
      return;
    }

    executor.execute(() -> {
      JSObject ret = new JSObject();
      HttpsURLConnection conn = null;
      try {
        URL url = new URL(healthUrl);
        HttpURLConnection rawConn = (HttpURLConnection) url.openConnection();
        if (!(rawConn instanceof HttpsURLConnection)) {
          ret.put("status", ServerHealthProbe.STATUS_WRONG_APP);
          call.resolve(ret);
          return;
        }
        conn = (HttpsURLConnection) rawConn;
        conn.setRequestMethod("GET");
        conn.setConnectTimeout(CONNECT_TIMEOUT_MS);
        conn.setReadTimeout(READ_TIMEOUT_MS);
        conn.setInstanceFollowRedirects(false);
        conn.setUseCaches(false);
        conn.setRequestProperty("Accept", "application/json");
        conn.connect();

        int code = conn.getResponseCode();
        if (code != HttpURLConnection.HTTP_OK) {
          ret.put("status", ServerHealthProbe.STATUS_WRONG_APP);
          call.resolve(ret);
          return;
        }

        String body = readStreamLimited(conn.getInputStream());
        JSONObject json = new JSONObject(body);
        String app = json.optString("app", "");
        String version = json.optString("version", "");
        if ("cypherlog".equals(app)) {
          ret.put("status", ServerHealthProbe.STATUS_OK);
          ret.put("app", app);
          if (!version.isEmpty()) {
            ret.put("version", version);
          }
        } else {
          ret.put("status", ServerHealthProbe.STATUS_WRONG_APP);
        }
        call.resolve(ret);
      } catch (Exception e) {
        if (e instanceof org.json.JSONException) {
          ret.put("status", ServerHealthProbe.STATUS_WRONG_APP);
        } else {
          ret.put("status", ServerHealthProbe.classifyException(e));
        }
        call.resolve(ret);
      } finally {
        if (conn != null) {
          conn.disconnect();
        }
      }
    });
  }

  private static String readStreamLimited(InputStream inputStream) throws Exception {
    if (inputStream == null) {
      return "";
    }
    StringBuilder sb = new StringBuilder();
    try (BufferedReader reader = new BufferedReader(new InputStreamReader(inputStream, StandardCharsets.UTF_8))) {
      char[] buf = new char[1024];
      int n;
      while ((n = reader.read(buf)) != -1 && sb.length() < MAX_BODY_CHARS) {
        sb.append(buf, 0, Math.min(n, MAX_BODY_CHARS - sb.length()));
      }
    }
    return sb.toString();
  }

  @PluginMethod
  public void openSecuritySettings(PluginCall call) {
    Activity activity = getActivity();
    if (activity == null) {
      call.reject("missing_activity", "Activity is not available.");
      return;
    }
    AppLockManager.getInstance(getContext()).suppressNextBackgroundLock();
    try {
      Intent intent = new Intent(Settings.ACTION_SECURITY_SETTINGS);
      intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
      activity.startActivity(intent);
    } catch (Exception ignored) {
      Intent fallback = new Intent(Settings.ACTION_SETTINGS);
      fallback.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
      activity.startActivity(fallback);
    }
    JSObject ret = new JSObject();
    ret.put("ok", true);
    call.resolve(ret);
  }

  @Override
  protected void handleOnDestroy() {
    executor.shutdownNow();
    super.handleOnDestroy();
  }
}
