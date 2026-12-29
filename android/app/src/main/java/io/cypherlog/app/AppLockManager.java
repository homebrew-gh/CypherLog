package io.cypherlog.app;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.res.Configuration;
import android.hardware.biometrics.BiometricPrompt;
import android.net.Uri;
import android.os.Build;
import android.os.CancellationSignal;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.provider.MediaStore;
import android.provider.Settings;
import android.security.keystore.KeyPermanentlyInvalidatedException;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import android.view.WindowManager;
import android.webkit.CookieManager;
import android.webkit.WebStorage;
import android.webkit.WebView;
import android.widget.FrameLayout;

import androidx.core.view.ViewCompat;

import com.getcapacitor.Bridge;
import com.getcapacitor.BridgeActivity;

import java.lang.ref.WeakReference;
import java.util.Collections;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

import javax.crypto.Cipher;

/**
 * Process-wide coordinator for Android encrypted vault lifecycle, native PIN lock overlay,
 * biometric unlock prompts, FLAG_SECURE enforcement, and full local wipe recovery.
 */
final class AppLockManager {
  interface EventListener {
    void onVaultLocked();

    void onVaultUnlocked();

    void onVaultWiped(boolean triggeredByFailedAttempts);
  }

  private static final String THEME_PREFS = "cypherlog_ui_theme";
  private static final String KEY_IS_DARK = "is_dark";
  private static final long SUPPRESS_WINDOW_MS = 120_000L;

  private static volatile AppLockManager instance;

  private final Context appContext;
  private final EncryptedVaultStore store;
  private final ExecutorService cryptoExecutor = Executors.newSingleThreadExecutor();
  private final Handler mainHandler = new Handler(Looper.getMainLooper());

  private volatile boolean isDark;
  private volatile boolean uiLocked;
  private volatile EventListener eventListener;

  private WeakReference<Activity> activityRef = new WeakReference<>(null);
  private AppLockOverlayView overlayView;
  private CancellationSignal activeBiometricSignal;
  private boolean biometricPromptedThisLock = false;
  private long backgroundedAtElapsed = 0L;
  private long suppressLockUntilElapsed = 0L;

  private int lastInsetTop = 0;
  private int lastInsetRight = 0;
  private int lastInsetBottom = 0;
  private int lastInsetLeft = 0;

  static AppLockManager getInstance(Context context) {
    if (instance == null) {
      synchronized (AppLockManager.class) {
        if (instance == null) {
          instance = new AppLockManager(context.getApplicationContext());
        }
      }
    }
    return instance;
  }

  static boolean isPinEnabled(Context context) {
    if (context == null) {
      return false;
    }
    return EncryptedVaultStore.isPinEnabledFast(context.getApplicationContext().getFilesDir());
  }

  private AppLockManager(Context appContext) {
    this.appContext = appContext;
    EncryptedVaultStore.Clock clock = new EncryptedVaultStore.Clock() {
      @Override
      public long nowWallMs() {
        return System.currentTimeMillis();
      }

      @Override
      public long nowElapsedMs() {
        return SystemClock.elapsedRealtime();
      }

      @Override
      public int bootCount() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
          try {
            return Settings.Global.getInt(appContext.getContentResolver(), Settings.Global.BOOT_COUNT, -1);
          } catch (Exception ignored) {
            return -1;
          }
        }
        return -1;
      }
    };
    this.store = new EncryptedVaultStore(
      appContext.getFilesDir(),
      new DeviceKeystoreCrypto(appContext),
      clock,
      VaultCrypto.DEFAULT_PBKDF2_ITERATIONS
    );

    SharedPreferences sp = appContext.getSharedPreferences(THEME_PREFS, Context.MODE_PRIVATE);
    if (sp.contains(KEY_IS_DARK)) {
      this.isDark = sp.getBoolean(KEY_IS_DARK, true);
    } else {
      int nightMode = appContext.getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK;
      this.isDark = nightMode == Configuration.UI_MODE_NIGHT_YES;
    }
    this.uiLocked = EncryptedVaultStore.isPinEnabledFast(appContext.getFilesDir());
  }

  EncryptedVaultStore getStore() {
    return store;
  }

  void executeCrypto(Runnable task) {
    cryptoExecutor.execute(task);
  }

  void setEventListener(EventListener listener) {
    this.eventListener = listener;
  }

  boolean isLocked() {
    return uiLocked;
  }

  boolean isDarkTheme() {
    return isDark;
  }

  void syncTheme(boolean dark) {
    this.isDark = dark;
    appContext.getSharedPreferences(THEME_PREFS, Context.MODE_PRIVATE).edit().putBoolean(KEY_IS_DARK, dark).apply();
    mainHandler.post(() -> {
      if (overlayView != null) {
        overlayView.applyTheme(dark);
      }
    });
  }

  void suppressNextBackgroundLock() {
    suppressLockUntilElapsed = SystemClock.elapsedRealtime() + SUPPRESS_WINDOW_MS;
  }

  void suppressNextBackgroundLockIfChooser(Intent intent) {
    if (intent == null) {
      return;
    }
    String action = intent.getAction();
    Uri data = intent.getData();
    if (Intent.ACTION_OPEN_DOCUMENT.equals(action)
      || Intent.ACTION_GET_CONTENT.equals(action)
      || Intent.ACTION_CHOOSER.equals(action)
      || MediaStore.ACTION_IMAGE_CAPTURE.equals(action)
      || (data != null && "nostrsigner".equalsIgnoreCase(data.getScheme()))) {
      suppressNextBackgroundLock();
    }
  }

  void onActivityCreated(Activity activity) {
    activityRef = new WeakReference<>(activity);
    ReceiptPickerPlugin.cleanStaleReceiptCache(appContext);
    applyScreenPrivacy(activity);

    if (EncryptedVaultStore.isPinEnabledFast(appContext.getFilesDir()) && !store.isUnlocked()) {
      uiLocked = true;
      biometricPromptedThisLock = false;
      showOverlayOnUi(activity);
    } else {
      uiLocked = false;
      cryptoExecutor.execute(store::ensureDeviceUnlocked);
    }
  }

  void onActivityStarted(Activity activity) {
    activityRef = new WeakReference<>(activity);
    applyScreenPrivacy(activity);

    long now = SystemClock.elapsedRealtime();
    boolean suppressed = suppressLockUntilElapsed > now;
    if (suppressed) {
      suppressLockUntilElapsed = 0L;
      backgroundedAtElapsed = 0L;
      return;
    }

    if (backgroundedAtElapsed > 0L && store.isPinEnabled()) {
      int timeoutSeconds = store.getLockTimeoutSeconds();
      long elapsedSinceStop = now - backgroundedAtElapsed;
      if (elapsedSinceStop >= timeoutSeconds * 1000L) {
        lockNow(activity);
      }
    }
    backgroundedAtElapsed = 0L;
  }

  void onActivityResumed(Activity activity) {
    activityRef = new WeakReference<>(activity);
    if (uiLocked || (store.isPinEnabled() && !store.isUnlocked())) {
      uiLocked = true;
      showOverlayOnUi(activity);
      if (!biometricPromptedThisLock && canUseBiometricUnlock()) {
        biometricPromptedThisLock = true;
        promptBiometricUnlock(activity);
      }
    } else {
      hideOverlayOnUi(activity);
    }
  }

  void onActivityStopped(Activity activity) {
    if (activity.isChangingConfigurations()) {
      return;
    }
    long now = SystemClock.elapsedRealtime();
    backgroundedAtElapsed = now;
    cancelActiveBiometric();

    boolean suppressed = suppressLockUntilElapsed > now;
    if (store.isPinEnabled() && store.getLockTimeoutSeconds() == 0 && !suppressed) {
      lockNow(activity);
    }
  }

  void onActivityDestroyed(Activity activity) {
    cancelActiveBiometric();
    Activity current = activityRef.get();
    if (current == activity) {
      activityRef = new WeakReference<>(null);
      if (overlayView != null) {
        ViewGroup parent = overlayView.getParent() instanceof ViewGroup ? (ViewGroup) overlayView.getParent() : null;
        if (parent != null) {
          parent.removeView(overlayView);
        }
        overlayView.destroy();
        overlayView = null;
      }
    }
  }

  void onSystemBarInsetsChanged(int top, int right, int bottom, int left) {
    lastInsetTop = top;
    lastInsetRight = right;
    lastInsetBottom = bottom;
    lastInsetLeft = left;
    mainHandler.post(() -> {
      if (overlayView != null) {
        overlayView.applyInsets(top, right, bottom, left);
      }
    });
  }

  void applyScreenPrivacy(Activity activity) {
    if (activity == null) {
      return;
    }
    boolean secure = store.isScreenPrivacyEnabled();
    mainHandler.post(() -> {
      Window window = activity.getWindow();
      if (window == null) {
        return;
      }
      if (secure) {
        window.addFlags(WindowManager.LayoutParams.FLAG_SECURE);
      } else {
        window.clearFlags(WindowManager.LayoutParams.FLAG_SECURE);
      }
    });
  }

  void lockNow(Activity fallbackActivity) {
    if (!store.isPinEnabled()) {
      return;
    }
    cancelActiveBiometric();
    uiLocked = true;
    biometricPromptedThisLock = false;

    // Queue lock behind any pending putEntries write so activeDek is never zeroized mid-flush.
    cryptoExecutor.execute(() -> {
      store.lock();
      ReceiptPickerPlugin.clearAllReceiptCache(appContext);
    });

    Activity activity = resolveActivity(fallbackActivity);
    mainHandler.post(() -> {
      if (activity != null) {
        showOverlayOnUi(activity);
      }
      EventListener listener = eventListener;
      if (listener != null) {
        listener.onVaultLocked();
      }
    });
  }

  void clearSessionArtifacts(Activity fallbackActivity, String preserveServerUrl) {
    cryptoExecutor.execute(() -> {
      if (!store.isPinEnabled()) {
        store.ensureDeviceUnlocked();
      }
      if (store.isUnlocked()) {
        if (preserveServerUrl != null && !preserveServerUrl.isEmpty()) {
          store.clearEntries(Collections.singletonMap("cypherlog:server-url", preserveServerUrl));
        } else {
          store.clearEntries(null);
        }
      }
      DailyReminderStore.clearSession(appContext);
      DailyReminderScheduler.cancel(appContext);
      DailyReminderRunner.cancelNotification(appContext);
      ReceiptPickerPlugin.clearAllReceiptCache(appContext);
    });

    Activity activity = resolveActivity(fallbackActivity);
    mainHandler.post(() -> {
      WebView webView = getWebView(activity);
      if (webView != null) {
        webView.clearCache(true);
      }
    });
  }

  void performFullDeviceWipe(Activity fallbackActivity, boolean triggeredByFailedAttempts) {
    cancelActiveBiometric();
    cryptoExecutor.execute(() -> {
      store.wipeAll(triggeredByFailedAttempts);
      BiometricHelper.deleteBiometricKey();
      DailyReminderStore.clearSession(appContext);
      DailyReminderScheduler.cancel(appContext);
      DailyReminderRunner.cancelNotification(appContext);
      ReceiptPickerPlugin.clearAllReceiptCache(appContext);

      uiLocked = false;
      biometricPromptedThisLock = false;

      mainHandler.post(() -> {
        Activity activity = resolveActivity(fallbackActivity);
        WebView webView = null;
        if (activity != null) {
          Window window = activity.getWindow();
          if (window != null) {
            window.clearFlags(WindowManager.LayoutParams.FLAG_SECURE);
          }
          WebStorage.getInstance().deleteAllData();
          CookieManager.getInstance().removeAllCookies(null);
          webView = getWebView(activity);
          if (webView != null) {
            webView.clearCache(true);
            webView.clearFormData();
          }
          hideOverlayOnUi(activity);
          if (webView != null) {
            String rootUrl = getLocalRootUrl(activity);
            if (rootUrl != null && !rootUrl.isEmpty()) {
              webView.loadUrl(rootUrl);
            } else {
              webView.reload();
            }
          }
        }
        if (webView == null) {
          EventListener listener = eventListener;
          if (listener != null) {
            listener.onVaultWiped(triggeredByFailedAttempts);
          }
        }
      });
    });
  }

  private boolean canUseBiometricUnlock() {
    return store.isBiometricEnabled()
      && BiometricHelper.isAvailable(appContext)
      && store.getCooldownRemainingMs() <= 0L
      && store.getBioWrappedIv() != null
      && store.getBioWrappedDek() != null;
  }

  private void showOverlayOnUi(Activity activity) {
    Runnable r = () -> {
      if (activity.isFinishing() || activity.isDestroyed()) {
        return;
      }
      ViewGroup contentView = activity.findViewById(android.R.id.content);
      if (contentView == null) {
        return;
      }
      if (overlayView == null) {
        overlayView = new AppLockOverlayView(activity, isDark, new AppLockOverlayView.Listener() {
          @Override
          public void onSubmitPin(char[] pin) {
            handlePinSubmit(activity, pin);
          }

          @Override
          public void onRequestBiometric() {
            promptBiometricUnlock(activity);
          }

          @Override
          public void onConfirmForgotPin() {
            performFullDeviceWipe(activity, false);
          }
        });
      }
      overlayView.applyTheme(isDark);
      overlayView.applyInsets(lastInsetTop, lastInsetRight, lastInsetBottom, lastInsetLeft);
      overlayView.setBiometricAvailable(canUseBiometricUnlock());

      long cooldown = store.getCooldownRemainingMs();
      if (cooldown > 0L) {
        overlayView.startCooldown(cooldown);
      }

      if (overlayView.getParent() != contentView) {
        ViewGroup prevParent = overlayView.getParent() instanceof ViewGroup ? (ViewGroup) overlayView.getParent() : null;
        if (prevParent != null) {
          prevParent.removeView(overlayView);
        }
        FrameLayout.LayoutParams lp = new FrameLayout.LayoutParams(
          ViewGroup.LayoutParams.MATCH_PARENT,
          ViewGroup.LayoutParams.MATCH_PARENT
        );
        contentView.addView(overlayView, lp);
      }
      ViewCompat.setElevation(overlayView, 100f);
      overlayView.bringToFront();
      overlayView.setVisibility(View.VISIBLE);

      WebView webView = getWebView(activity);
      if (webView != null) {
        webView.setVisibility(View.INVISIBLE);
      }
    };

    if (Looper.myLooper() == Looper.getMainLooper()) {
      r.run();
    } else {
      mainHandler.post(r);
    }
  }

  private void hideOverlayOnUi(Activity activity) {
    Runnable r = () -> {
      if (overlayView != null) {
        overlayView.setVerifying(false);
        overlayView.clearPin();
        overlayView.clearStatus();
        overlayView.setVisibility(View.GONE);
        ViewGroup parent = overlayView.getParent() instanceof ViewGroup ? (ViewGroup) overlayView.getParent() : null;
        if (parent != null) {
          parent.removeView(overlayView);
        }
      }
      WebView webView = getWebView(activity);
      if (webView != null) {
        webView.setVisibility(View.VISIBLE);
      }
    };

    if (Looper.myLooper() == Looper.getMainLooper()) {
      r.run();
    } else {
      mainHandler.post(r);
    }
  }

  private void handlePinSubmit(Activity activity, char[] pin) {
    mainHandler.post(() -> {
      if (overlayView != null) {
        overlayView.setVerifying(true);
      }
    });

    cryptoExecutor.execute(() -> {
      EncryptedVaultStore.UnlockResult result = store.unlockWithPin(pin);
      mainHandler.post(() -> {
        if (overlayView != null) {
          overlayView.setVerifying(false);
        }
        switch (result.status) {
          case SUCCESS:
            uiLocked = false;
            biometricPromptedThisLock = false;
            hideOverlayOnUi(activity);
            EventListener listener = eventListener;
            if (listener != null) {
              listener.onVaultUnlocked();
            }
            break;
          case WIPED:
            handlePostStoreWipe(activity);
            break;
          case COOLDOWN:
            if (overlayView != null) {
              overlayView.startCooldown(result.cooldownRemainingMs);
            }
            break;
          case WRONG_PIN:
            if (overlayView != null) {
              if (result.cooldownRemainingMs > 0L) {
                overlayView.startCooldown(result.cooldownRemainingMs);
              } else {
                String msg = "Incorrect PIN.";
                if (result.remainingBeforeWipe > 0 && result.remainingBeforeWipe <= 5) {
                  msg += " " + result.remainingBeforeWipe + " attempt"
                    + (result.remainingBeforeWipe == 1 ? "" : "s")
                    + " left before local wipe.";
                }
                overlayView.showError(msg, true);
              }
            }
            break;
          case ERROR:
          default:
            if (overlayView != null) {
              overlayView.showError(
                result.errorMessage != null ? result.errorMessage : "Could not unlock vault.",
                false
              );
            }
            break;
        }
      });
    });
  }

  private void handlePostStoreWipe(Activity activity) {
    cancelActiveBiometric();
    cryptoExecutor.execute(() -> {
      BiometricHelper.deleteBiometricKey();
      DailyReminderStore.clearSession(appContext);
      DailyReminderScheduler.cancel(appContext);
      DailyReminderRunner.cancelNotification(appContext);
      ReceiptPickerPlugin.clearAllReceiptCache(appContext);
      uiLocked = false;
      biometricPromptedThisLock = false;

      mainHandler.post(() -> {
        Window window = activity.getWindow();
        if (window != null) {
          window.clearFlags(WindowManager.LayoutParams.FLAG_SECURE);
        }
        WebStorage.getInstance().deleteAllData();
        CookieManager.getInstance().removeAllCookies(null);
        WebView webView = getWebView(activity);
        if (webView != null) {
          webView.clearCache(true);
          webView.clearFormData();
        }
        hideOverlayOnUi(activity);
        if (webView != null) {
          String rootUrl = getLocalRootUrl(activity);
          if (rootUrl != null && !rootUrl.isEmpty()) {
            webView.loadUrl(rootUrl);
          } else {
            webView.reload();
          }
        } else {
          EventListener listener = eventListener;
          if (listener != null) {
            listener.onVaultWiped(true);
          }
        }
      });
    });
  }

  private void promptBiometricUnlock(Activity activity) {
    if (!canUseBiometricUnlock()) {
      return;
    }
    byte[] bioIv = store.getBioWrappedIv();
    byte[] bioWrappedDek = store.getBioWrappedDek();
    if (bioIv == null || bioWrappedDek == null) {
      return;
    }

    Cipher decryptCipher;
    try {
      decryptCipher = BiometricHelper.createDecryptCipher(bioIv);
    } catch (KeyPermanentlyInvalidatedException e) {
      store.disableBiometric();
      mainHandler.post(() -> {
        if (overlayView != null) {
          overlayView.setBiometricAvailable(false);
          overlayView.showError("Biometrics changed on this device. Unlock with your PIN.", false);
        }
      });
      return;
    } catch (Exception e) {
      mainHandler.post(() -> {
        if (overlayView != null) {
          overlayView.showError("Biometric unlock unavailable. Enter your PIN.", false);
        }
      });
      return;
    }

    cancelActiveBiometric();
    activeBiometricSignal = BiometricHelper.authenticate(
      activity,
      decryptCipher,
      "Unlock Cypher Log",
      "Verify with fingerprint or face",
      new BiometricHelper.AuthCallback() {
        @Override
        public void onSucceeded(Cipher authenticatedCipher) {
          activeBiometricSignal = null;
          cryptoExecutor.execute(() -> {
            byte[] unwrapped = null;
            try {
              unwrapped = authenticatedCipher.doFinal(bioWrappedDek);
              EncryptedVaultStore.UnlockResult result = store.unlockWithBiometricDek(unwrapped);
              unwrapped = null; // Zeroized inside store.
              mainHandler.post(() -> {
                if (result.status == EncryptedVaultStore.UnlockResult.Status.SUCCESS) {
                  uiLocked = false;
                  biometricPromptedThisLock = false;
                  hideOverlayOnUi(activity);
                  EventListener listener = eventListener;
                  if (listener != null) {
                    listener.onVaultUnlocked();
                  }
                } else if (result.status == EncryptedVaultStore.UnlockResult.Status.COOLDOWN && overlayView != null) {
                  overlayView.startCooldown(result.cooldownRemainingMs);
                } else if (overlayView != null) {
                  overlayView.showError("Could not unlock with biometrics. Enter your PIN.", false);
                }
              });
            } catch (Exception e) {
              VaultCrypto.zeroize(unwrapped);
              mainHandler.post(() -> {
                if (overlayView != null) {
                  overlayView.showError("Biometric unlock failed. Enter your PIN.", false);
                }
              });
            }
          });
        }

        @Override
        public void onNegativeButton() {
          activeBiometricSignal = null;
        }

        @Override
        public void onFailedAttempt() {
          // System BiometricPrompt displays feedback automatically.
        }

        @Override
        public void onError(int errorCode, String message) {
          activeBiometricSignal = null;
          if (errorCode != BiometricPrompt.BIOMETRIC_ERROR_USER_CANCELED
            && errorCode != BiometricPrompt.BIOMETRIC_ERROR_CANCELED
            && message != null
            && !message.isEmpty()) {
            mainHandler.post(() -> {
              if (overlayView != null) {
                overlayView.showError(message, false);
              }
            });
          }
        }
      }
    );
  }

  private void cancelActiveBiometric() {
    CancellationSignal signal = activeBiometricSignal;
    activeBiometricSignal = null;
    if (signal != null) {
      try {
        signal.cancel();
      } catch (Exception ignored) {
        // Ignore cancellation races.
      }
    }
  }

  private Activity resolveActivity(Activity fallback) {
    if (fallback != null && !fallback.isDestroyed()) {
      return fallback;
    }
    Activity ref = activityRef.get();
    return (ref != null && !ref.isDestroyed()) ? ref : null;
  }

  private static WebView getWebView(Activity activity) {
    if (activity instanceof BridgeActivity) {
      Bridge bridge = ((BridgeActivity) activity).getBridge();
      if (bridge != null) {
        return bridge.getWebView();
      }
    }
    return null;
  }

  private static String getLocalRootUrl(Activity activity) {
    if (activity instanceof BridgeActivity) {
      Bridge bridge = ((BridgeActivity) activity).getBridge();
      if (bridge != null) {
        return bridge.getLocalUrl();
      }
    }
    return null;
  }
}
