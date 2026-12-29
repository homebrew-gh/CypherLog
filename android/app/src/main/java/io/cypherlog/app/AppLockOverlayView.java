package io.cypherlog.app;

import android.app.AlertDialog;
import android.content.Context;
import android.graphics.Color;
import android.graphics.drawable.GradientDrawable;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.view.LayoutInflater;
import android.view.View;
import android.view.animation.CycleInterpolator;
import android.view.animation.TranslateAnimation;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

import java.util.Arrays;

/**
 * Native Android PIN lock screen rendered above the Capacitor WebView so sensitive UI never flashes
 * before authentication. Keeps entered digits only in a zeroizable {@code char[]} buffer.
 */
final class AppLockOverlayView extends FrameLayout {
  interface Listener {
    void onSubmitPin(char[] pin);

    void onRequestBiometric();

    void onConfirmForgotPin();
  }

  private final Listener listener;
  private final ScrollView rootScroll;
  private final LinearLayout contentLayout;
  private final TextView titleView;
  private final TextView subtitleView;
  private final LinearLayout dotsContainer;
  private final TextView statusView;
  private final Button[] digitButtons = new Button[10];
  private final Button auxButton;
  private final Button backspaceButton;
  private final Button unlockButton;
  private final Button biometricButton;
  private final Button forgotButton;

  private final char[] pinChars = new char[VaultCrypto.MAX_PIN_LENGTH];
  private int pinLength = 0;
  private boolean isDark = true;
  private boolean biometricAvailable = false;
  private boolean verifying = false;
  private boolean inCooldown = false;
  private long cooldownEndElapsedMs = 0L;

  private final Handler handler = new Handler(Looper.getMainLooper());
  private final Runnable cooldownTicker = new Runnable() {
    @Override
    public void run() {
      long remaining = cooldownEndElapsedMs - SystemClock.elapsedRealtime();
      if (remaining <= 0L) {
        inCooldown = false;
        cooldownEndElapsedMs = 0L;
        statusView.setText("");
        updateControlStates();
        return;
      }
      long seconds = Math.max(1L, (remaining + 999L) / 1000L);
      statusView.setText("Too many attempts. Try again in " + formatDuration(seconds) + ".");
      handler.postDelayed(this, 1000L);
    }
  };

  private int insetTop = 0;
  private int insetRight = 0;
  private int insetBottom = 0;
  private int insetLeft = 0;

  AppLockOverlayView(Context context, boolean isDark, Listener listener) {
    super(context);
    this.listener = listener;
    this.isDark = isDark;

    LayoutInflater.from(context).inflate(R.layout.view_app_lock, this, true);
    rootScroll = findViewById(R.id.lock_root);
    contentLayout = findViewById(R.id.lock_content);
    titleView = findViewById(R.id.lock_title);
    subtitleView = findViewById(R.id.lock_subtitle);
    dotsContainer = findViewById(R.id.lock_dots_container);
    statusView = findViewById(R.id.lock_status);
    auxButton = findViewById(R.id.pin_key_aux);
    backspaceButton = findViewById(R.id.pin_key_backspace);
    unlockButton = findViewById(R.id.lock_unlock_btn);
    biometricButton = findViewById(R.id.lock_biometric_btn);
    forgotButton = findViewById(R.id.lock_forgot_btn);

    int[] digitIds = {
      R.id.pin_key_0,
      R.id.pin_key_1,
      R.id.pin_key_2,
      R.id.pin_key_3,
      R.id.pin_key_4,
      R.id.pin_key_5,
      R.id.pin_key_6,
      R.id.pin_key_7,
      R.id.pin_key_8,
      R.id.pin_key_9,
    };
    for (int d = 0; d <= 9; d++) {
      final char digitChar = (char) ('0' + d);
      Button btn = findViewById(digitIds[d]);
      digitButtons[d] = btn;
      btn.setOnClickListener(v -> appendDigit(digitChar));
    }

    auxButton.setOnClickListener(v -> {
      if (pinLength > 0) {
        clearPin();
      } else if (biometricAvailable && !inCooldown && !verifying) {
        listener.onRequestBiometric();
      }
    });

    backspaceButton.setOnClickListener(v -> removeLastDigit());
    unlockButton.setOnClickListener(v -> submitPin());
    biometricButton.setOnClickListener(v -> {
      if (biometricAvailable && !inCooldown && !verifying) {
        listener.onRequestBiometric();
      }
    });
    forgotButton.setOnClickListener(v -> showForgotPinDialog());

    applyTheme(isDark);
    renderDots();
    updateControlStates();
  }

  void applyTheme(boolean dark) {
    this.isDark = dark;
    int bgColor = dark ? Color.parseColor("#0D141C") : Color.parseColor("#E8ECEE");
    int titleColor = dark ? Color.parseColor("#F1F5F9") : Color.parseColor("#0F172A");
    int subColor = dark ? Color.parseColor("#94A3B8") : Color.parseColor("#475569");
    int keyTextColor = dark ? Color.parseColor("#F8FAFC") : Color.parseColor("#0F172A");
    int errorColor = dark ? Color.parseColor("#F87171") : Color.parseColor("#DC2626");
    int bioTextColor = dark ? Color.parseColor("#38BDF8") : Color.parseColor("#0284C7");
    int keyDrawable = dark ? R.drawable.bg_pin_key_dark : R.drawable.bg_pin_key_light;

    rootScroll.setBackgroundColor(bgColor);
    titleView.setTextColor(titleColor);
    subtitleView.setTextColor(subColor);
    statusView.setTextColor(errorColor);
    biometricButton.setTextColor(bioTextColor);
    forgotButton.setTextColor(subColor);

    for (Button btn : digitButtons) {
      btn.setBackgroundResource(keyDrawable);
      btn.setTextColor(keyTextColor);
    }
    auxButton.setBackgroundResource(keyDrawable);
    auxButton.setTextColor(subColor);
    backspaceButton.setBackgroundResource(keyDrawable);
    backspaceButton.setTextColor(keyTextColor);

    renderDots();
  }

  void applyInsets(int top, int right, int bottom, int left) {
    insetTop = Math.max(0, top);
    insetRight = Math.max(0, right);
    insetBottom = Math.max(0, bottom);
    insetLeft = Math.max(0, left);
    int hPad = dp(24);
    int vTop = dp(32);
    int vBottom = dp(24);
    contentLayout.setPadding(hPad + insetLeft, vTop + insetTop, hPad + insetRight, vBottom + insetBottom);
  }

  void setBiometricAvailable(boolean available) {
    this.biometricAvailable = available;
    biometricButton.setVisibility(available ? View.VISIBLE : View.GONE);
    updateAuxButtonLabel();
    updateControlStates();
  }

  void setVerifying(boolean verifying) {
    this.verifying = verifying;
    unlockButton.setText(verifying ? "Unlocking..." : "Unlock");
    updateControlStates();
  }

  void clearPin() {
    Arrays.fill(pinChars, '\0');
    pinLength = 0;
    renderDots();
    updateAuxButtonLabel();
    updateControlStates();
  }

  void showError(String message, boolean shake) {
    if (inCooldown) {
      return;
    }
    statusView.setText(message == null ? "" : message);
    if (shake) {
      TranslateAnimation anim = new TranslateAnimation(0, dp(8), 0, 0);
      anim.setDuration(320L);
      anim.setInterpolator(new CycleInterpolator(3));
      dotsContainer.startAnimation(anim);
    }
  }

  void clearStatus() {
    if (!inCooldown) {
      statusView.setText("");
    }
  }

  void startCooldown(long remainingMs) {
    handler.removeCallbacks(cooldownTicker);
    if (remainingMs <= 0L) {
      inCooldown = false;
      cooldownEndElapsedMs = 0L;
      updateControlStates();
      return;
    }
    inCooldown = true;
    cooldownEndElapsedMs = SystemClock.elapsedRealtime() + remainingMs;
    updateControlStates();
    cooldownTicker.run();
  }

  void destroy() {
    handler.removeCallbacksAndMessages(null);
    Arrays.fill(pinChars, '\0');
    pinLength = 0;
  }

  @Override
  protected void onDetachedFromWindow() {
    handler.removeCallbacks(cooldownTicker);
    super.onDetachedFromWindow();
  }

  private void appendDigit(char digit) {
    if (verifying || inCooldown || pinLength >= VaultCrypto.MAX_PIN_LENGTH) {
      return;
    }
    clearStatus();
    pinChars[pinLength++] = digit;
    renderDots();
    updateAuxButtonLabel();
    updateControlStates();
  }

  private void removeLastDigit() {
    if (verifying || inCooldown || pinLength <= 0) {
      return;
    }
    pinChars[--pinLength] = '\0';
    renderDots();
    updateAuxButtonLabel();
    updateControlStates();
  }

  private void submitPin() {
    if (verifying || inCooldown || pinLength < VaultCrypto.MIN_PIN_LENGTH) {
      return;
    }
    char[] submitted = Arrays.copyOf(pinChars, pinLength);
    clearPin();
    listener.onSubmitPin(submitted);
  }

  private void updateAuxButtonLabel() {
    if (pinLength > 0) {
      auxButton.setText("Clear");
      auxButton.setContentDescription("Clear PIN");
    } else if (biometricAvailable) {
      auxButton.setText("Bio");
      auxButton.setContentDescription("Use biometric unlock");
    } else {
      auxButton.setText("Clear");
      auxButton.setContentDescription("Clear PIN");
    }
  }

  private void updateControlStates() {
    boolean keypadEnabled = !verifying && !inCooldown;
    for (Button btn : digitButtons) {
      btn.setEnabled(keypadEnabled);
      btn.setAlpha(keypadEnabled ? 1f : 0.45f);
    }
    backspaceButton.setEnabled(keypadEnabled && pinLength > 0);
    backspaceButton.setAlpha(keypadEnabled && pinLength > 0 ? 1f : 0.45f);

    boolean auxEnabled = keypadEnabled && (pinLength > 0 || biometricAvailable);
    auxButton.setEnabled(auxEnabled);
    auxButton.setAlpha(auxEnabled ? 1f : 0.45f);

    boolean canUnlock = keypadEnabled && pinLength >= VaultCrypto.MIN_PIN_LENGTH;
    unlockButton.setEnabled(canUnlock);
    unlockButton.setAlpha(canUnlock ? 1f : 0.45f);

    biometricButton.setEnabled(keypadEnabled && biometricAvailable);
    biometricButton.setAlpha(keypadEnabled && biometricAvailable ? 1f : 0.45f);
  }

  private void renderDots() {
    dotsContainer.removeAllViews();
    int totalSlots = Math.max(VaultCrypto.MIN_PIN_LENGTH, pinLength);
    int size = dp(14);
    int margin = dp(7);
    int filledColor = isDark ? Color.parseColor("#38BDF8") : Color.parseColor("#0284C7");
    int strokeColor = isDark ? Color.parseColor("#475569") : Color.parseColor("#94A3B8");

    for (int i = 0; i < totalSlots; i++) {
      View dot = new View(getContext());
      GradientDrawable circle = new GradientDrawable();
      circle.setShape(GradientDrawable.OVAL);
      if (i < pinLength) {
        circle.setColor(filledColor);
      } else {
        circle.setColor(Color.TRANSPARENT);
        circle.setStroke(dp(2), strokeColor);
      }
      dot.setBackground(circle);
      LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(size, size);
      lp.setMargins(margin, 0, margin, 0);
      dotsContainer.addView(dot, lp);
    }
  }

  private void showForgotPinDialog() {
    new AlertDialog.Builder(getContext())
      .setTitle("Reset local app data?")
      .setMessage(
        "Your PIN encrypts the session and offline cache on this phone, so it cannot be recovered. "
          + "Resetting signs you out and clears local data on this device. Your household records remain safe on your server."
      )
      .setNegativeButton("Cancel", null)
      .setPositiveButton("Reset & Sign Out", (dialog, which) -> listener.onConfirmForgotPin())
      .show();
  }

  private static String formatDuration(long seconds) {
    if (seconds >= 60L) {
      long mins = seconds / 60L;
      long secs = seconds % 60L;
      if (secs == 0L) {
        return mins + "m";
      }
      return mins + "m " + secs + "s";
    }
    return seconds + "s";
  }

  private int dp(int value) {
    return Math.round(value * getResources().getDisplayMetrics().density);
  }
}
