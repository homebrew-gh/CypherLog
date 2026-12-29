package io.cypherlog.app;

import android.app.Activity;
import android.hardware.biometrics.BiometricPrompt;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import org.json.JSONObject;

import java.util.Iterator;
import java.util.LinkedHashMap;
import java.util.Map;

import javax.crypto.Cipher;

/**
 * Capacitor bridge exposing Android encrypted vault snapshots, PIN management, biometric unlock
 * enrollment, security preferences, and lock/unlock lifecycle events.
 */
@CapacitorPlugin(name = "AppLock")
public class AppLockPlugin extends Plugin {
  private AppLockManager manager;

  @Override
  public void load() {
    manager = AppLockManager.getInstance(getContext());
    manager.setEventListener(new AppLockManager.EventListener() {
      @Override
      public void onVaultLocked() {
        notifyListeners("vaultLocked", new JSObject());
      }

      @Override
      public void onVaultUnlocked() {
        notifyListeners("vaultUnlocked", new JSObject());
      }

      @Override
      public void onVaultWiped(boolean triggeredByFailedAttempts) {
        JSObject data = new JSObject();
        data.put("triggeredByFailedAttempts", triggeredByFailedAttempts);
        notifyListeners("vaultWiped", data);
      }
    });
  }

  private AppLockManager ensureManager() {
    if (manager == null) {
      manager = AppLockManager.getInstance(getContext());
    }
    return manager;
  }

  private JSObject buildStateObject() {
    EncryptedVaultStore.StatusSnapshot s = ensureManager().getStore().getStatusSnapshot();
    JSObject ret = new JSObject();
    ret.put("pinEnabled", s.pinEnabled);
    ret.put("unlocked", s.unlocked);
    ret.put("biometricEnabled", s.biometricEnabled);
    ret.put("biometricAvailable", BiometricHelper.isAvailable(getContext()));
    ret.put("lockTimeoutSeconds", s.lockTimeoutSeconds);
    ret.put("screenPrivacy", s.screenPrivacy);
    ret.put("maxFailedAttempts", s.maxFailedAttempts);
    ret.put("failedAttempts", s.failedAttempts);
    ret.put("cooldownRemainingMs", s.cooldownRemainingMs);
    ret.put("wipedByFailedAttempts", s.wipedByFailedAttempts);
    return ret;
  }

  @PluginMethod
  public void getState(PluginCall call) {
    AppLockManager mgr = ensureManager();
    mgr.executeCrypto(() -> {
      mgr.getStore().ensureDeviceUnlocked();
      call.resolve(buildStateObject());
    });
  }

  @PluginMethod
  public void acknowledgeWipeNotice(PluginCall call) {
    AppLockManager mgr = ensureManager();
    mgr.executeCrypto(() -> {
      boolean consumed = mgr.getStore().consumeWipedByFailedAttempts();
      JSObject ret = new JSObject();
      ret.put("consumed", consumed);
      call.resolve(ret);
    });
  }

  @PluginMethod
  public void getVaultSnapshot(PluginCall call) {
    AppLockManager mgr = ensureManager();
    mgr.executeCrypto(() -> {
      EncryptedVaultStore store = mgr.getStore();
      store.ensureDeviceUnlocked();
      JSObject ret = new JSObject();
      if (!store.isUnlocked()) {
        ret.put("unlocked", false);
        ret.put("entries", new JSObject());
        call.resolve(ret);
        return;
      }
      JSObject entriesJson = new JSObject();
      Map<String, String> entries = store.getAllEntries();
      for (Map.Entry<String, String> entry : entries.entrySet()) {
        entriesJson.put(entry.getKey(), entry.getValue());
      }
      ret.put("unlocked", true);
      ret.put("entries", entriesJson);
      call.resolve(ret);
    });
  }

  @PluginMethod
  public void setVaultItems(PluginCall call) {
    JSObject entriesObj = call.getObject("entries");
    if (entriesObj == null) {
      JSObject ret = new JSObject();
      ret.put("ok", true);
      call.resolve(ret);
      return;
    }

    Map<String, String> updates = new LinkedHashMap<>();
    Iterator<String> keys = entriesObj.keys();
    while (keys.hasNext()) {
      String key = keys.next();
      if (entriesObj.isNull(key)) {
        updates.put(key, null);
      } else {
        Object val = entriesObj.opt(key);
        if (val == null || val == JSONObject.NULL) {
          updates.put(key, null);
        } else {
          updates.put(key, String.valueOf(val));
        }
      }
    }

    AppLockManager mgr = ensureManager();
    mgr.executeCrypto(() -> {
      EncryptedVaultStore store = mgr.getStore();
      if (!store.isPinEnabled()) {
        store.ensureDeviceUnlocked();
      }
      if (!store.isUnlocked()) {
        call.reject("vault_locked", "Vault is locked.");
        return;
      }
      try {
        store.putEntries(updates);
        JSObject ret = new JSObject();
        ret.put("ok", true);
        call.resolve(ret);
      } catch (Exception e) {
        call.reject("write_failed", e.getMessage(), e);
      }
    });
  }

  @PluginMethod
  public void clearVaultEntries(PluginCall call) {
    String preserveServerUrl = call.getString("preserveServerUrl");
    AppLockManager mgr = ensureManager();
    mgr.clearSessionArtifacts(getActivity(), preserveServerUrl);
    mgr.executeCrypto(() -> {
      JSObject ret = new JSObject();
      ret.put("ok", true);
      call.resolve(ret);
    });
  }

  @PluginMethod
  public void setupPin(PluginCall call) {
    String pinStr = call.getString("pin");
    if (!VaultCrypto.isValidPin(pinStr)) {
      call.reject("invalid_pin", "PIN must be 4 to 8 digits.");
      return;
    }
    Integer timeout = call.hasOption("lockTimeoutSeconds") ? call.getInt("lockTimeoutSeconds") : null;
    Boolean privacy = call.hasOption("screenPrivacy") ? call.getBoolean("screenPrivacy") : null;
    Integer maxFailed = call.hasOption("maxFailedAttempts") ? call.getInt("maxFailedAttempts") : null;
    char[] pinChars = pinStr.toCharArray();

    AppLockManager mgr = ensureManager();
    mgr.executeCrypto(() -> {
      try {
        EncryptedVaultStore store = mgr.getStore();
        store.ensureDeviceUnlocked();
        store.enablePin(pinChars, timeout, privacy, maxFailed);
        mgr.applyScreenPrivacy(getActivity());
        call.resolve(buildStateObject());
      } catch (Exception e) {
        VaultCrypto.zeroize(pinChars);
        call.reject("setup_failed", e.getMessage(), e);
      }
    });
  }

  @PluginMethod
  public void changePin(PluginCall call) {
    String currentStr = call.getString("currentPin");
    String newStr = call.getString("newPin");
    if (currentStr == null || currentStr.isEmpty()) {
      call.reject("invalid_pin", "Current PIN is required.");
      return;
    }
    if (!VaultCrypto.isValidPin(newStr)) {
      call.reject("invalid_pin", "New PIN must be 4 to 8 digits.");
      return;
    }
    char[] currentChars = currentStr.toCharArray();
    char[] newChars = newStr.toCharArray();

    AppLockManager mgr = ensureManager();
    mgr.executeCrypto(() -> {
      try {
        boolean updated = mgr.getStore().changePin(currentChars, newChars);
        if (!updated) {
          call.reject("wrong_pin", "Current PIN is incorrect.");
          return;
        }
        call.resolve(buildStateObject());
      } catch (Exception e) {
        VaultCrypto.zeroize(currentChars);
        VaultCrypto.zeroize(newChars);
        call.reject("change_failed", e.getMessage(), e);
      }
    });
  }

  @PluginMethod
  public void disablePin(PluginCall call) {
    String currentStr = call.getString("currentPin");
    if (currentStr == null || currentStr.isEmpty()) {
      call.reject("invalid_pin", "Current PIN is required.");
      return;
    }
    char[] currentChars = currentStr.toCharArray();

    AppLockManager mgr = ensureManager();
    mgr.executeCrypto(() -> {
      try {
        boolean disabled = mgr.getStore().disablePin(currentChars);
        if (!disabled) {
          call.reject("wrong_pin", "Current PIN is incorrect.");
          return;
        }
        BiometricHelper.deleteBiometricKey();
        mgr.applyScreenPrivacy(getActivity());
        call.resolve(buildStateObject());
      } catch (Exception e) {
        VaultCrypto.zeroize(currentChars);
        call.reject("disable_failed", e.getMessage(), e);
      }
    });
  }

  @PluginMethod
  public void setBiometricEnabled(PluginCall call) {
    boolean enabled = Boolean.TRUE.equals(call.getBoolean("enabled", false));
    AppLockManager mgr = ensureManager();

    if (!enabled) {
      mgr.executeCrypto(() -> {
        mgr.getStore().disableBiometric();
        BiometricHelper.deleteBiometricKey();
        call.resolve(buildStateObject());
      });
      return;
    }

    if (!BiometricHelper.isAvailable(getContext())) {
      call.reject("biometric_unavailable", "Strong biometric unlock is not set up on this device.");
      return;
    }

    Activity activity = getActivity();
    if (activity == null) {
      call.reject("missing_activity", "Activity is not available.");
      return;
    }

    mgr.executeCrypto(() -> {
      EncryptedVaultStore store = mgr.getStore();
      if (!store.isPinEnabled() || !store.isUnlocked()) {
        call.reject("pin_required", "Set up and unlock your PIN first.");
        return;
      }

      final Cipher encryptCipher;
      try {
        encryptCipher = BiometricHelper.createEncryptCipher();
      } catch (Exception e) {
        call.reject("biometric_error", "Could not initialize biometric key.", e);
        return;
      }

      activity.runOnUiThread(() -> BiometricHelper.authenticate(
        activity,
        encryptCipher,
        "Enable Biometric Unlock",
        "Confirm fingerprint or face to unlock Cypher Log",
        new BiometricHelper.AuthCallback() {
          @Override
          public void onSucceeded(Cipher authenticatedCipher) {
            mgr.executeCrypto(() -> {
              byte[] dekCopy = null;
              try {
                dekCopy = store.copyActiveDek();
                byte[] wrapped = authenticatedCipher.doFinal(dekCopy);
                byte[] iv = authenticatedCipher.getIV();
                store.enrollBiometric(wrapped, iv);
                call.resolve(buildStateObject());
              } catch (Exception e) {
                BiometricHelper.deleteBiometricKey();
                call.reject("biometric_error", "Could not save biometric key.", e);
              } finally {
                VaultCrypto.zeroize(dekCopy);
              }
            });
          }

          @Override
          public void onNegativeButton() {
            BiometricHelper.deleteBiometricKey();
            call.reject("cancelled", "Biometric enrollment cancelled.");
          }

          @Override
          public void onFailedAttempt() {
            // System prompt handles retry feedback.
          }

          @Override
          public void onError(int errorCode, String message) {
            BiometricHelper.deleteBiometricKey();
            if (errorCode == BiometricPrompt.BIOMETRIC_ERROR_USER_CANCELED
              || errorCode == BiometricPrompt.BIOMETRIC_ERROR_CANCELED) {
              call.reject("cancelled", "Biometric enrollment cancelled.");
            } else {
              call.reject("biometric_error", message == null || message.isEmpty() ? "Biometric enrollment failed." : message);
            }
          }
        }
      ));
    });
  }

  @PluginMethod
  public void updateSettings(PluginCall call) {
    Integer timeout = call.hasOption("lockTimeoutSeconds") ? call.getInt("lockTimeoutSeconds") : null;
    Boolean privacy = call.hasOption("screenPrivacy") ? call.getBoolean("screenPrivacy") : null;
    Integer maxFailed = call.hasOption("maxFailedAttempts") ? call.getInt("maxFailedAttempts") : null;

    AppLockManager mgr = ensureManager();
    mgr.executeCrypto(() -> {
      try {
        mgr.getStore().updateSettings(timeout, privacy, maxFailed);
        mgr.applyScreenPrivacy(getActivity());
        call.resolve(buildStateObject());
      } catch (Exception e) {
        call.reject("invalid_setting", e.getMessage(), e);
      }
    });
  }

  @PluginMethod
  public void lockNow(PluginCall call) {
    ensureManager().lockNow(getActivity());
    JSObject ret = new JSObject();
    ret.put("ok", true);
    call.resolve(ret);
  }

  @PluginMethod
  public void syncTheme(PluginCall call) {
    boolean isDark = Boolean.TRUE.equals(call.getBoolean("isDark", true));
    ensureManager().syncTheme(isDark);
    JSObject ret = new JSObject();
    ret.put("ok", true);
    call.resolve(ret);
  }
}
