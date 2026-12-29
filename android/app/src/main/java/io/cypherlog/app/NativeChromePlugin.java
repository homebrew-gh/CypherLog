package io.cypherlog.app;

import android.content.res.Configuration;
import android.graphics.Color;
import android.os.Build;
import android.view.View;
import android.view.Window;
import android.view.WindowManager;
import android.webkit.WebView;

import androidx.activity.OnBackPressedCallback;
import androidx.appcompat.app.AppCompatActivity;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Native Capacitor bridge for Android edge-to-edge safe-area insets, dynamic
 * status/navigation bar theming, and hardware/gesture back-button handling.
 */
@CapacitorPlugin(name = "NativeChrome")
public class NativeChromePlugin extends Plugin {
  private static final String DEFAULT_DARK_BG = "#0d141c";
  private static final String DEFAULT_DARK_BAR = "#141c24";
  private static final String DEFAULT_LIGHT_BG = "#e8ecee";
  private static final String DEFAULT_LIGHT_BAR = "#e3e7e8";

  private final Object insetsLock = new Object();
  private double lastTopDp = 0.0;
  private double lastRightDp = 0.0;
  private double lastBottomDp = 0.0;
  private double lastLeftDp = 0.0;
  private boolean lastImeVisible = false;
  private boolean hasInsets = false;

  private OnBackPressedCallback backPressedCallback;

  @Override
  public void load() {
    AppCompatActivity activity = getActivity();
    if (activity == null) {
      return;
    }

    activity.runOnUiThread(() -> {
      Window window = activity.getWindow();
      if (window != null) {
        WindowCompat.setDecorFitsSystemWindows(window, false);

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
          WindowManager.LayoutParams lp = window.getAttributes();
          lp.layoutInDisplayCutoutMode =
            WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
          window.setAttributes(lp);
        }

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
          window.setStatusBarContrastEnforced(false);
          window.setNavigationBarContrastEnforced(false);
        }

        int nightMode =
          activity.getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK;
        boolean isDark = nightMode == Configuration.UI_MODE_NIGHT_YES;
        applySystemBars(
          activity,
          isDark,
          isDark ? DEFAULT_DARK_BAR : DEFAULT_LIGHT_BAR,
          isDark ? DEFAULT_DARK_BAR : DEFAULT_LIGHT_BAR,
          isDark ? DEFAULT_DARK_BG : DEFAULT_LIGHT_BG
        );
      }

      View contentView = activity.findViewById(android.R.id.content);
      if (contentView != null) {
        ViewCompat.setOnApplyWindowInsetsListener(contentView, (view, windowInsets) -> {
          Insets sysBars = windowInsets.getInsets(
            WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout()
          );
          Insets ime = windowInsets.getInsets(WindowInsetsCompat.Type.ime());
          boolean imeVisible = windowInsets.isVisible(WindowInsetsCompat.Type.ime());

          // Keep edge-to-edge while lifting the WebView above the soft keyboard.
          view.setPadding(0, 0, 0, imeVisible ? Math.max(0, ime.bottom) : 0);
          AppLockManager.getInstance(activity).onSystemBarInsetsChanged(
            sysBars.top,
            sysBars.right,
            imeVisible ? 0 : sysBars.bottom,
            sysBars.left
          );

          float rawDensity = activity.getResources().getDisplayMetrics().density;
          float density = rawDensity <= 0f ? 1f : rawDensity;

          double topDp = roundToTenths(sysBars.top / density);
          double rightDp = roundToTenths(sysBars.right / density);
          double bottomDp = imeVisible ? 0.0 : roundToTenths(sysBars.bottom / density);
          double leftDp = roundToTenths(sysBars.left / density);

          boolean changed;
          JSObject payload;
          synchronized (insetsLock) {
            changed =
              !hasInsets ||
              Double.compare(topDp, lastTopDp) != 0 ||
              Double.compare(rightDp, lastRightDp) != 0 ||
              Double.compare(bottomDp, lastBottomDp) != 0 ||
              Double.compare(leftDp, lastLeftDp) != 0 ||
              imeVisible != lastImeVisible;

            lastTopDp = topDp;
            lastRightDp = rightDp;
            lastBottomDp = bottomDp;
            lastLeftDp = leftDp;
            lastImeVisible = imeVisible;
            hasInsets = true;
            payload = buildInsetsPayloadLocked();
          }

          if (changed) {
            notifyListeners("safeAreaInsetsChanged", payload);
          }

          return WindowInsetsCompat.CONSUMED;
        });
        ViewCompat.requestApplyInsets(contentView);
      }

      backPressedCallback = new OnBackPressedCallback(true) {
        @Override
        public void handleOnBackPressed() {
          if (AppLockManager.getInstance(activity).isLocked()) {
            activity.moveTaskToBack(true);
            return;
          }
          if (hasListeners("backButton")) {
            WebView webView = getBridge() != null ? getBridge().getWebView() : null;
            JSObject payload = new JSObject();
            payload.put("canGoBack", webView != null && webView.canGoBack());
            notifyListeners("backButton", payload);
            return;
          }

          setEnabled(false);
          try {
            activity.getOnBackPressedDispatcher().onBackPressed();
          } finally {
            setEnabled(true);
          }
        }
      };
      activity.getOnBackPressedDispatcher().addCallback(activity, backPressedCallback);
    });
  }

  @PluginMethod
  public void getSafeAreaInsets(PluginCall call) {
    JSObject payload;
    synchronized (insetsLock) {
      payload = buildInsetsPayloadLocked();
    }
    call.resolve(payload);
  }

  @PluginMethod
  public void setSystemBars(PluginCall call) {
    AppCompatActivity activity = getActivity();
    if (activity == null) {
      call.reject("missing_activity", "Activity is not available");
      return;
    }

    boolean isDark = Boolean.TRUE.equals(call.getBoolean("isDark", true));
    String statusBarColor = call.getString("statusBarColor");
    String navigationBarColor = call.getString("navigationBarColor");
    String backgroundColor = call.getString("backgroundColor");

    activity.runOnUiThread(() -> {
      applySystemBars(activity, isDark, statusBarColor, navigationBarColor, backgroundColor);
      JSObject result = new JSObject();
      result.put("ok", true);
      call.resolve(result);
    });
  }

  @PluginMethod
  public void minimizeApp(PluginCall call) {
    AppCompatActivity activity = getActivity();
    if (activity == null) {
      call.reject("missing_activity", "Activity is not available");
      return;
    }

    activity.runOnUiThread(() -> {
      activity.moveTaskToBack(true);
      JSObject result = new JSObject();
      result.put("ok", true);
      call.resolve(result);
    });
  }

  private void applySystemBars(
    AppCompatActivity activity,
    boolean isDark,
    String statusBarColor,
    String navigationBarColor,
    String backgroundColor
  ) {
    Window window = activity.getWindow();
    if (window == null) {
      return;
    }

    WindowInsetsControllerCompat controller =
      WindowCompat.getInsetsController(window, window.getDecorView());
    if (controller != null) {
      controller.setAppearanceLightStatusBars(!isDark);
      controller.setAppearanceLightNavigationBars(!isDark);
    }

    Integer bgInt = parseColorOrNull(backgroundColor);
    Integer statusInt = parseColorOrNull(statusBarColor);
    Integer navInt = parseColorOrNull(navigationBarColor);

    if (bgInt != null) {
      window.getDecorView().setBackgroundColor(bgInt);
      WebView webView = getBridge() != null ? getBridge().getWebView() : null;
      if (webView != null) {
        webView.setBackgroundColor(bgInt);
      }
    }

    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
      window.setStatusBarColor(Color.TRANSPARENT);
      window.setNavigationBarColor(Color.TRANSPARENT);
      window.setStatusBarContrastEnforced(false);
      window.setNavigationBarContrastEnforced(false);
    } else {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
        window.setStatusBarColor(statusInt != null ? statusInt : Color.TRANSPARENT);
      }
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        window.setNavigationBarColor(navInt != null ? navInt : Color.TRANSPARENT);
      }
    }
  }

  private JSObject buildInsetsPayloadLocked() {
    JSObject payload = new JSObject();
    payload.put("top", lastTopDp);
    payload.put("right", lastRightDp);
    payload.put("bottom", lastBottomDp);
    payload.put("left", lastLeftDp);
    payload.put("imeVisible", lastImeVisible);
    return payload;
  }

  private static double roundToTenths(float value) {
    if (Float.isNaN(value) || Float.isInfinite(value) || value < 0f) {
      return 0.0;
    }
    return Math.round(value * 10.0) / 10.0;
  }

  private static Integer parseColorOrNull(String hex) {
    if (hex == null || hex.trim().isEmpty()) {
      return null;
    }
    try {
      return Color.parseColor(hex.trim());
    } catch (IllegalArgumentException ignored) {
      return null;
    }
  }
}
