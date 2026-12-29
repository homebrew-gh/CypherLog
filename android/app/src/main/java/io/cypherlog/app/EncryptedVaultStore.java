package io.cypherlog.app;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.DataInputStream;
import java.io.DataOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.util.Arrays;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Properties;

/**
 * Pure-Java encrypted key/value vault backed by a single AES-256-GCM blob and atomic metadata file.
 * In {@code pin} mode, no device-wrapped DEK exists on disk; the DEK is wrapped solely by a
 * PBKDF2-derived PIN key (and optionally an authentication-bound AndroidKeyStore biometric key).
 */
final class EncryptedVaultStore {
  static final String VAULT_FILENAME = "cypherlog_vault.enc";
  static final String META_FILENAME = "cypherlog_vault.meta";

  static final String MODE_DEVICE = "device";
  static final String MODE_PIN = "pin";

  static final int DEFAULT_LOCK_TIMEOUT_SECONDS = 60;
  static final int DEFAULT_MAX_FAILED_ATTEMPTS = 10;

  private static final String VAULT_MAGIC = "CLV1";
  private static final int VAULT_VERSION = 1;
  private static final int MAX_ENTRIES = 100_000;
  private static final int MAX_ENTRY_BYTES = 16 * 1024 * 1024;
  private static final long MAX_REBOOT_COOLDOWN_MS = 300_000L;

  private static final byte[] AAD_VAULT = "cypherlog:vault:v1".getBytes(StandardCharsets.UTF_8);
  private static final byte[] AAD_DEVICE_WRAP = "dek-device-wrap".getBytes(StandardCharsets.UTF_8);
  private static final byte[] AAD_PIN_WRAP = "dek-pin-wrap".getBytes(StandardCharsets.UTF_8);

  private static final String META_VERSION = "version";
  private static final String META_MODE = "mode";
  private static final String META_DEVICE_WRAPPED_DEK = "device_wrapped_dek";
  private static final String META_PIN_SALT = "pin_salt";
  private static final String META_PIN_ITERATIONS = "pin_iterations";
  private static final String META_PIN_WRAPPED_DEK = "pin_wrapped_dek";
  private static final String META_BIOMETRIC_ENABLED = "biometric_enabled";
  private static final String META_BIO_WRAPPED_DEK = "bio_wrapped_dek";
  private static final String META_BIO_WRAPPED_IV = "bio_wrapped_iv";
  private static final String META_LOCK_TIMEOUT_SECONDS = "lock_timeout_seconds";
  private static final String META_SCREEN_PRIVACY = "screen_privacy";
  private static final String META_MAX_FAILED_ATTEMPTS = "max_failed_attempts";
  private static final String META_FAILED_ATTEMPTS = "failed_attempts";
  private static final String META_LOCKOUT_UNTIL_WALL_MS = "lockout_until_wall_ms";
  private static final String META_LOCKOUT_UNTIL_ELAPSED_MS = "lockout_until_elapsed_ms";
  private static final String META_LOCKOUT_BOOT_COUNT = "lockout_boot_count";
  private static final String META_WIPED_BY_FAILED_ATTEMPTS = "wiped_by_failed_attempts";

  interface Clock {
    long nowWallMs();

    long nowElapsedMs();

    int bootCount();
  }

  static final class StatusSnapshot {
    final boolean pinEnabled;
    final boolean unlocked;
    final boolean biometricEnabled;
    final int lockTimeoutSeconds;
    final boolean screenPrivacy;
    final int maxFailedAttempts;
    final int failedAttempts;
    final long cooldownRemainingMs;
    final boolean wipedByFailedAttempts;

    StatusSnapshot(
      boolean pinEnabled,
      boolean unlocked,
      boolean biometricEnabled,
      int lockTimeoutSeconds,
      boolean screenPrivacy,
      int maxFailedAttempts,
      int failedAttempts,
      long cooldownRemainingMs,
      boolean wipedByFailedAttempts
    ) {
      this.pinEnabled = pinEnabled;
      this.unlocked = unlocked;
      this.biometricEnabled = biometricEnabled;
      this.lockTimeoutSeconds = lockTimeoutSeconds;
      this.screenPrivacy = screenPrivacy;
      this.maxFailedAttempts = maxFailedAttempts;
      this.failedAttempts = failedAttempts;
      this.cooldownRemainingMs = cooldownRemainingMs;
      this.wipedByFailedAttempts = wipedByFailedAttempts;
    }
  }

  static final class UnlockResult {
    enum Status {
      SUCCESS,
      WRONG_PIN,
      COOLDOWN,
      WIPED,
      ERROR
    }

    final Status status;
    final int failedAttempts;
    final int remainingBeforeWipe;
    final long cooldownRemainingMs;
    final String errorMessage;

    private UnlockResult(
      Status status,
      int failedAttempts,
      int remainingBeforeWipe,
      long cooldownRemainingMs,
      String errorMessage
    ) {
      this.status = status;
      this.failedAttempts = failedAttempts;
      this.remainingBeforeWipe = remainingBeforeWipe;
      this.cooldownRemainingMs = cooldownRemainingMs;
      this.errorMessage = errorMessage;
    }

    static UnlockResult success() {
      return new UnlockResult(Status.SUCCESS, 0, -1, 0L, null);
    }

    static UnlockResult wrongPin(int failedAttempts, int remainingBeforeWipe, long cooldownMs) {
      return new UnlockResult(Status.WRONG_PIN, failedAttempts, remainingBeforeWipe, cooldownMs, null);
    }

    static UnlockResult cooldown(long remainingMs) {
      return new UnlockResult(Status.COOLDOWN, 0, -1, remainingMs, null);
    }

    static UnlockResult wiped() {
      return new UnlockResult(Status.WIPED, 0, 0, 0L, null);
    }

    static UnlockResult error(String message) {
      return new UnlockResult(Status.ERROR, 0, -1, 0L, message);
    }
  }

  private final Object storeLock = new Object();
  private final File dir;
  private final File vaultFile;
  private final File metaFile;
  private final VaultCrypto.KeyWrapProvider deviceKeyWrap;
  private final Clock clock;
  private final int pbkdf2Iterations;

  private byte[] activeDek;
  private Map<String, String> unlockedEntries;

  EncryptedVaultStore(
    File dir,
    VaultCrypto.KeyWrapProvider deviceKeyWrap,
    Clock clock,
    int pbkdf2Iterations
  ) {
    if (dir == null || deviceKeyWrap == null || clock == null) {
      throw new IllegalArgumentException("dir, deviceKeyWrap, and clock are required");
    }
    if (pbkdf2Iterations < 1) {
      throw new IllegalArgumentException("pbkdf2Iterations must be positive");
    }
    this.dir = dir;
    this.vaultFile = new File(dir, VAULT_FILENAME);
    this.metaFile = new File(dir, META_FILENAME);
    this.deviceKeyWrap = deviceKeyWrap;
    this.clock = clock;
    this.pbkdf2Iterations = pbkdf2Iterations;
  }

  static boolean isPinEnabledFast(File dir) {
    if (dir == null) {
      return false;
    }
    File meta = new File(dir, META_FILENAME);
    if (!meta.exists()) {
      return false;
    }
    Properties props = readPropertiesFile(meta);
    return MODE_PIN.equals(props.getProperty(META_MODE, MODE_DEVICE));
  }

  void ensureDeviceUnlocked() {
    synchronized (storeLock) {
      ensureDir();
      Properties meta = loadMeta();
      if (isPinMode(meta)) {
        return;
      }
      if (isUnlockedLocked()) {
        return;
      }

      String wrappedB64 = meta.getProperty(META_DEVICE_WRAPPED_DEK);
      if (wrappedB64 != null && !wrappedB64.isEmpty()) {
        try {
          byte[] wrapped = VaultCrypto.base64Decode(wrappedB64);
          byte[] dek = deviceKeyWrap.unwrap(wrapped, AAD_DEVICE_WRAP);
          if (dek.length != VaultCrypto.AES_KEY_BYTES) {
            VaultCrypto.zeroize(dek);
            throw new GeneralSecurityException("Invalid DEK size");
          }
          Map<String, String> entries = readVaultEntries(dek);
          setUnlockedState(dek, entries);
          return;
        } catch (Exception ignored) {
          // Device keystore key was invalidated or vault corrupted; reset cleanly in device mode.
          deviceKeyWrap.reset();
        }
      }

      initializeFreshDeviceVault(meta, false);
    }
  }

  boolean isUnlocked() {
    synchronized (storeLock) {
      return isUnlockedLocked();
    }
  }

  boolean isPinEnabled() {
    synchronized (storeLock) {
      return isPinMode(loadMeta());
    }
  }

  boolean isBiometricEnabled() {
    synchronized (storeLock) {
      Properties meta = loadMeta();
      return isPinMode(meta) && Boolean.parseBoolean(meta.getProperty(META_BIOMETRIC_ENABLED, "false"));
    }
  }

  boolean isScreenPrivacyEnabled() {
    synchronized (storeLock) {
      return Boolean.parseBoolean(loadMeta().getProperty(META_SCREEN_PRIVACY, "false"));
    }
  }

  int getLockTimeoutSeconds() {
    synchronized (storeLock) {
      return parseIntOrDefault(loadMeta().getProperty(META_LOCK_TIMEOUT_SECONDS), DEFAULT_LOCK_TIMEOUT_SECONDS);
    }
  }

  StatusSnapshot getStatusSnapshot() {
    synchronized (storeLock) {
      Properties meta = loadMeta();
      boolean pinEnabled = isPinMode(meta);
      boolean bioEnabled = pinEnabled && Boolean.parseBoolean(meta.getProperty(META_BIOMETRIC_ENABLED, "false"));
      int lockTimeout = parseIntOrDefault(
        meta.getProperty(META_LOCK_TIMEOUT_SECONDS),
        DEFAULT_LOCK_TIMEOUT_SECONDS
      );
      boolean screenPrivacy = Boolean.parseBoolean(meta.getProperty(META_SCREEN_PRIVACY, "false"));
      int maxFailed = parseIntOrDefault(
        meta.getProperty(META_MAX_FAILED_ATTEMPTS),
        DEFAULT_MAX_FAILED_ATTEMPTS
      );
      int failed = parseIntOrDefault(meta.getProperty(META_FAILED_ATTEMPTS), 0);
      long cooldown = getCooldownRemainingMsLocked(meta);
      boolean wiped = Boolean.parseBoolean(meta.getProperty(META_WIPED_BY_FAILED_ATTEMPTS, "false"));
      return new StatusSnapshot(
        pinEnabled,
        isUnlockedLocked(),
        bioEnabled,
        lockTimeout,
        screenPrivacy,
        maxFailed,
        failed,
        cooldown,
        wiped
      );
    }
  }

  boolean consumeWipedByFailedAttempts() {
    synchronized (storeLock) {
      Properties meta = loadMeta();
      boolean wiped = Boolean.parseBoolean(meta.getProperty(META_WIPED_BY_FAILED_ATTEMPTS, "false"));
      if (wiped) {
        meta.setProperty(META_WIPED_BY_FAILED_ATTEMPTS, "false");
        saveMeta(meta);
      }
      return wiped;
    }
  }

  Map<String, String> getAllEntries() {
    synchronized (storeLock) {
      requireUnlockedLocked();
      return new LinkedHashMap<>(unlockedEntries);
    }
  }

  void putEntries(Map<String, String> entries) {
    synchronized (storeLock) {
      requireUnlockedLocked();
      if (entries == null || entries.isEmpty()) {
        return;
      }
      Map<String, String> next = new LinkedHashMap<>(unlockedEntries);
      for (Map.Entry<String, String> entry : entries.entrySet()) {
        String key = entry.getKey();
        if (key == null || key.isEmpty()) {
          continue;
        }
        String value = entry.getValue();
        if (value == null) {
          next.remove(key);
        } else {
          next.put(key, value);
        }
      }
      writeVaultEntries(activeDek, next);
      unlockedEntries = next;
    }
  }

  void clearEntries() {
    clearEntries(null);
  }

  void clearEntries(Map<String, String> preserved) {
    synchronized (storeLock) {
      requireUnlockedLocked();
      Map<String, String> next = new LinkedHashMap<>();
      if (preserved != null) {
        for (Map.Entry<String, String> entry : preserved.entrySet()) {
          String key = entry.getKey();
          String value = entry.getValue();
          if (key != null && !key.isEmpty() && value != null && !value.isEmpty()) {
            next.put(key, value);
          }
        }
      }
      writeVaultEntries(activeDek, next);
      unlockedEntries = next;
    }
  }

  void lock() {
    synchronized (storeLock) {
      if (!isPinMode(loadMeta())) {
        return;
      }
      clearUnlockedMemoryLocked();
    }
  }

  byte[] copyActiveDek() {
    synchronized (storeLock) {
      requireUnlockedLocked();
      return Arrays.copyOf(activeDek, activeDek.length);
    }
  }

  long getCooldownRemainingMs() {
    synchronized (storeLock) {
      return getCooldownRemainingMsLocked(loadMeta());
    }
  }

  UnlockResult unlockWithPin(char[] pin) {
    try {
      synchronized (storeLock) {
        Properties meta = loadMeta();
        if (!isPinMode(meta)) {
          ensureDeviceUnlocked();
          return isUnlockedLocked() ? UnlockResult.success() : UnlockResult.error("Vault unavailable");
        }
        long cooldownRemaining = getCooldownRemainingMsLocked(meta);
        if (cooldownRemaining > 0L) {
          return UnlockResult.cooldown(cooldownRemaining);
        }
        if (pin == null || pin.length == 0) {
          return UnlockResult.error("PIN is required");
        }

        byte[] unwrappedDek = unwrapPinDekLocked(meta, pin);
        if (unwrappedDek == null) {
          return recordFailedAttemptLocked(meta);
        }

        try {
          Map<String, String> entries = readVaultEntries(unwrappedDek);
          resetFailureStateLocked(meta);
          saveMeta(meta);
          setUnlockedState(unwrappedDek, entries);
          unwrappedDek = null; // Owned by activeDek now.
          return UnlockResult.success();
        } catch (GeneralSecurityException | IOException e) {
          return UnlockResult.error("Could not decrypt vault data");
        } finally {
          VaultCrypto.zeroize(unwrappedDek);
        }
      }
    } finally {
      VaultCrypto.zeroize(pin);
    }
  }

  void enablePin(
    char[] newPin,
    Integer lockTimeoutSeconds,
    Boolean screenPrivacy,
    Integer maxFailedAttempts
  ) {
    try {
      synchronized (storeLock) {
        requireUnlockedLocked();
        if (!VaultCrypto.isValidPin(newPin)) {
          throw new IllegalArgumentException(
            "PIN must be " + VaultCrypto.MIN_PIN_LENGTH + " to " + VaultCrypto.MAX_PIN_LENGTH + " digits"
          );
        }
        Properties meta = loadMeta();
        byte[] salt = VaultCrypto.randomBytes(VaultCrypto.SALT_BYTES);
        byte[] kek = null;
        try {
          kek = VaultCrypto.derivePinKey(newPin, salt, pbkdf2Iterations);
          byte[] wrappedDek = VaultCrypto.encryptGcm(kek, activeDek, AAD_PIN_WRAP);

          meta.setProperty(META_VERSION, String.valueOf(VAULT_VERSION));
          meta.setProperty(META_MODE, MODE_PIN);
          // Critical invariant: no device-wrapped DEK remains on disk once PIN mode is active.
          meta.remove(META_DEVICE_WRAPPED_DEK);
          meta.setProperty(META_PIN_SALT, VaultCrypto.base64Encode(salt));
          meta.setProperty(META_PIN_ITERATIONS, String.valueOf(pbkdf2Iterations));
          meta.setProperty(META_PIN_WRAPPED_DEK, VaultCrypto.base64Encode(wrappedDek));
          meta.setProperty(META_BIOMETRIC_ENABLED, "false");
          meta.remove(META_BIO_WRAPPED_DEK);
          meta.remove(META_BIO_WRAPPED_IV);

          int timeout = lockTimeoutSeconds != null
            ? validateLockTimeout(lockTimeoutSeconds)
            : parseIntOrDefault(meta.getProperty(META_LOCK_TIMEOUT_SECONDS), DEFAULT_LOCK_TIMEOUT_SECONDS);
          boolean privacy = screenPrivacy != null ? screenPrivacy : true;
          int maxFailed = maxFailedAttempts != null
            ? validateMaxFailedAttempts(maxFailedAttempts)
            : parseIntOrDefault(meta.getProperty(META_MAX_FAILED_ATTEMPTS), DEFAULT_MAX_FAILED_ATTEMPTS);

          meta.setProperty(META_LOCK_TIMEOUT_SECONDS, String.valueOf(timeout));
          meta.setProperty(META_SCREEN_PRIVACY, String.valueOf(privacy));
          meta.setProperty(META_MAX_FAILED_ATTEMPTS, String.valueOf(maxFailed));
          meta.setProperty(META_WIPED_BY_FAILED_ATTEMPTS, "false");
          resetFailureStateLocked(meta);

          writeVaultEntries(activeDek, unlockedEntries);
          saveMeta(meta);
        } catch (GeneralSecurityException e) {
          throw new IllegalStateException("Failed to enable PIN protection", e);
        } finally {
          VaultCrypto.zeroize(kek);
        }
      }
    } finally {
      VaultCrypto.zeroize(newPin);
    }
  }

  boolean changePin(char[] currentPin, char[] newPin) {
    try {
      synchronized (storeLock) {
        requireUnlockedLocked();
        Properties meta = loadMeta();
        if (!isPinMode(meta)) {
          throw new IllegalStateException("PIN lock is not enabled");
        }
        if (!VaultCrypto.isValidPin(newPin)) {
          throw new IllegalArgumentException(
            "PIN must be " + VaultCrypto.MIN_PIN_LENGTH + " to " + VaultCrypto.MAX_PIN_LENGTH + " digits"
          );
        }
        byte[] verified = unwrapPinDekLocked(meta, currentPin);
        if (verified == null) {
          return false;
        }
        VaultCrypto.zeroize(verified);

        byte[] salt = VaultCrypto.randomBytes(VaultCrypto.SALT_BYTES);
        byte[] kek = null;
        try {
          kek = VaultCrypto.derivePinKey(newPin, salt, pbkdf2Iterations);
          byte[] wrappedDek = VaultCrypto.encryptGcm(kek, activeDek, AAD_PIN_WRAP);
          meta.setProperty(META_PIN_SALT, VaultCrypto.base64Encode(salt));
          meta.setProperty(META_PIN_ITERATIONS, String.valueOf(pbkdf2Iterations));
          meta.setProperty(META_PIN_WRAPPED_DEK, VaultCrypto.base64Encode(wrappedDek));
          meta.remove(META_DEVICE_WRAPPED_DEK);
          resetFailureStateLocked(meta);
          saveMeta(meta);
          return true;
        } catch (GeneralSecurityException e) {
          throw new IllegalStateException("Failed to update PIN", e);
        } finally {
          VaultCrypto.zeroize(kek);
        }
      }
    } finally {
      VaultCrypto.zeroize(currentPin);
      VaultCrypto.zeroize(newPin);
    }
  }

  boolean disablePin(char[] currentPin) {
    try {
      synchronized (storeLock) {
        requireUnlockedLocked();
        Properties meta = loadMeta();
        if (!isPinMode(meta)) {
          return true;
        }
        byte[] verified = unwrapPinDekLocked(meta, currentPin);
        if (verified == null) {
          return false;
        }
        VaultCrypto.zeroize(verified);

        try {
          byte[] deviceWrappedDek = deviceKeyWrap.wrap(activeDek, AAD_DEVICE_WRAP);
          meta.setProperty(META_VERSION, String.valueOf(VAULT_VERSION));
          meta.setProperty(META_MODE, MODE_DEVICE);
          meta.setProperty(META_DEVICE_WRAPPED_DEK, VaultCrypto.base64Encode(deviceWrappedDek));
          meta.remove(META_PIN_SALT);
          meta.remove(META_PIN_ITERATIONS);
          meta.remove(META_PIN_WRAPPED_DEK);
          meta.setProperty(META_BIOMETRIC_ENABLED, "false");
          meta.remove(META_BIO_WRAPPED_DEK);
          meta.remove(META_BIO_WRAPPED_IV);
          meta.setProperty(META_SCREEN_PRIVACY, "false");
          resetFailureStateLocked(meta);
          saveMeta(meta);
          return true;
        } catch (GeneralSecurityException e) {
          throw new IllegalStateException("Failed to disable PIN protection", e);
        }
      }
    } finally {
      VaultCrypto.zeroize(currentPin);
    }
  }

  void enrollBiometric(byte[] bioWrappedDek, byte[] bioIv) {
    synchronized (storeLock) {
      requireUnlockedLocked();
      Properties meta = loadMeta();
      if (!isPinMode(meta)) {
        throw new IllegalStateException("PIN lock must be enabled before biometrics");
      }
      if (bioWrappedDek == null || bioWrappedDek.length == 0 || bioIv == null || bioIv.length == 0) {
        throw new IllegalArgumentException("Biometric wrapped DEK and IV are required");
      }
      meta.setProperty(META_BIOMETRIC_ENABLED, "true");
      meta.setProperty(META_BIO_WRAPPED_DEK, VaultCrypto.base64Encode(bioWrappedDek));
      meta.setProperty(META_BIO_WRAPPED_IV, VaultCrypto.base64Encode(bioIv));
      saveMeta(meta);
    }
  }

  byte[] getBioWrappedIv() {
    synchronized (storeLock) {
      Properties meta = loadMeta();
      if (!isPinMode(meta) || !Boolean.parseBoolean(meta.getProperty(META_BIOMETRIC_ENABLED, "false"))) {
        return null;
      }
      String ivB64 = meta.getProperty(META_BIO_WRAPPED_IV);
      if (ivB64 == null || ivB64.isEmpty()) {
        return null;
      }
      try {
        return VaultCrypto.base64Decode(ivB64);
      } catch (IllegalArgumentException ignored) {
        return null;
      }
    }
  }

  byte[] getBioWrappedDek() {
    synchronized (storeLock) {
      Properties meta = loadMeta();
      if (!isPinMode(meta) || !Boolean.parseBoolean(meta.getProperty(META_BIOMETRIC_ENABLED, "false"))) {
        return null;
      }
      String dekB64 = meta.getProperty(META_BIO_WRAPPED_DEK);
      if (dekB64 == null || dekB64.isEmpty()) {
        return null;
      }
      try {
        return VaultCrypto.base64Decode(dekB64);
      } catch (IllegalArgumentException ignored) {
        return null;
      }
    }
  }

  UnlockResult unlockWithBiometricDek(byte[] unwrappedDek) {
    try {
      synchronized (storeLock) {
        Properties meta = loadMeta();
        if (!isPinMode(meta)) {
          ensureDeviceUnlocked();
          return isUnlockedLocked() ? UnlockResult.success() : UnlockResult.error("Vault unavailable");
        }
        long cooldownRemaining = getCooldownRemainingMsLocked(meta);
        if (cooldownRemaining > 0L) {
          return UnlockResult.cooldown(cooldownRemaining);
        }
        if (unwrappedDek == null || unwrappedDek.length != VaultCrypto.AES_KEY_BYTES) {
          return UnlockResult.error("Invalid biometric key");
        }
        try {
          Map<String, String> entries = readVaultEntries(unwrappedDek);
          resetFailureStateLocked(meta);
          saveMeta(meta);
          setUnlockedState(Arrays.copyOf(unwrappedDek, unwrappedDek.length), entries);
          return UnlockResult.success();
        } catch (GeneralSecurityException | IOException e) {
          return UnlockResult.error("Could not decrypt vault data");
        }
      }
    } finally {
      VaultCrypto.zeroize(unwrappedDek);
    }
  }

  void disableBiometric() {
    synchronized (storeLock) {
      Properties meta = loadMeta();
      meta.setProperty(META_BIOMETRIC_ENABLED, "false");
      meta.remove(META_BIO_WRAPPED_DEK);
      meta.remove(META_BIO_WRAPPED_IV);
      saveMeta(meta);
    }
  }

  void updateSettings(Integer lockTimeoutSeconds, Boolean screenPrivacy, Integer maxFailedAttempts) {
    synchronized (storeLock) {
      Properties meta = loadMeta();
      if (lockTimeoutSeconds != null) {
        meta.setProperty(META_LOCK_TIMEOUT_SECONDS, String.valueOf(validateLockTimeout(lockTimeoutSeconds)));
      }
      if (screenPrivacy != null) {
        meta.setProperty(META_SCREEN_PRIVACY, String.valueOf(screenPrivacy));
      }
      if (maxFailedAttempts != null) {
        meta.setProperty(META_MAX_FAILED_ATTEMPTS, String.valueOf(validateMaxFailedAttempts(maxFailedAttempts)));
      }
      saveMeta(meta);
    }
  }

  void wipeAll(boolean triggeredByFailedAttempts) {
    synchronized (storeLock) {
      clearUnlockedMemoryLocked();
      safeDelete(vaultFile);
      safeDelete(new File(dir, VAULT_FILENAME + ".tmp"));

      Properties fresh = new Properties();
      fresh.setProperty(META_VERSION, String.valueOf(VAULT_VERSION));
      fresh.setProperty(META_MODE, MODE_DEVICE);
      fresh.setProperty(META_BIOMETRIC_ENABLED, "false");
      fresh.setProperty(META_LOCK_TIMEOUT_SECONDS, String.valueOf(DEFAULT_LOCK_TIMEOUT_SECONDS));
      fresh.setProperty(META_SCREEN_PRIVACY, "false");
      fresh.setProperty(META_MAX_FAILED_ATTEMPTS, String.valueOf(DEFAULT_MAX_FAILED_ATTEMPTS));
      fresh.setProperty(META_WIPED_BY_FAILED_ATTEMPTS, String.valueOf(triggeredByFailedAttempts));
      resetFailureStateLocked(fresh);
      initializeFreshDeviceVault(fresh, triggeredByFailedAttempts);
    }
  }

  private void initializeFreshDeviceVault(Properties meta, boolean wipedByFailedAttempts) {
    ensureDir();
    byte[] dek = VaultCrypto.randomBytes(VaultCrypto.AES_KEY_BYTES);
    try {
      byte[] wrappedDek = deviceKeyWrap.wrap(dek, AAD_DEVICE_WRAP);
      Map<String, String> empty = new LinkedHashMap<>();
      writeVaultEntries(dek, empty);

      meta.setProperty(META_VERSION, String.valueOf(VAULT_VERSION));
      meta.setProperty(META_MODE, MODE_DEVICE);
      meta.setProperty(META_DEVICE_WRAPPED_DEK, VaultCrypto.base64Encode(wrappedDek));
      meta.remove(META_PIN_SALT);
      meta.remove(META_PIN_ITERATIONS);
      meta.remove(META_PIN_WRAPPED_DEK);
      meta.setProperty(META_BIOMETRIC_ENABLED, "false");
      meta.remove(META_BIO_WRAPPED_DEK);
      meta.remove(META_BIO_WRAPPED_IV);
      if (!meta.containsKey(META_LOCK_TIMEOUT_SECONDS)) {
        meta.setProperty(META_LOCK_TIMEOUT_SECONDS, String.valueOf(DEFAULT_LOCK_TIMEOUT_SECONDS));
      }
      if (!meta.containsKey(META_SCREEN_PRIVACY)) {
        meta.setProperty(META_SCREEN_PRIVACY, "false");
      }
      if (!meta.containsKey(META_MAX_FAILED_ATTEMPTS)) {
        meta.setProperty(META_MAX_FAILED_ATTEMPTS, String.valueOf(DEFAULT_MAX_FAILED_ATTEMPTS));
      }
      meta.setProperty(META_WIPED_BY_FAILED_ATTEMPTS, String.valueOf(wipedByFailedAttempts));
      resetFailureStateLocked(meta);
      saveMeta(meta);
      setUnlockedState(dek, empty);
      dek = null;
    } catch (GeneralSecurityException e) {
      throw new IllegalStateException("Failed to initialize device vault", e);
    } finally {
      VaultCrypto.zeroize(dek);
    }
  }

  private byte[] unwrapPinDekLocked(Properties meta, char[] pin) {
    String saltB64 = meta.getProperty(META_PIN_SALT);
    String wrappedB64 = meta.getProperty(META_PIN_WRAPPED_DEK);
    int iterations = parseIntOrDefault(meta.getProperty(META_PIN_ITERATIONS), pbkdf2Iterations);
    if (saltB64 == null || wrappedB64 == null || iterations < 1) {
      return null;
    }
    byte[] kek = null;
    try {
      byte[] salt = VaultCrypto.base64Decode(saltB64);
      byte[] wrapped = VaultCrypto.base64Decode(wrappedB64);
      kek = VaultCrypto.derivePinKey(pin, salt, iterations);
      byte[] dek = VaultCrypto.decryptGcm(kek, wrapped, AAD_PIN_WRAP);
      if (dek.length != VaultCrypto.AES_KEY_BYTES) {
        VaultCrypto.zeroize(dek);
        return null;
      }
      return dek;
    } catch (GeneralSecurityException | IllegalArgumentException ignored) {
      return null;
    } finally {
      VaultCrypto.zeroize(kek);
    }
  }

  private UnlockResult recordFailedAttemptLocked(Properties meta) {
    int failed = parseIntOrDefault(meta.getProperty(META_FAILED_ATTEMPTS), 0) + 1;
    int maxFailed = parseIntOrDefault(
      meta.getProperty(META_MAX_FAILED_ATTEMPTS),
      DEFAULT_MAX_FAILED_ATTEMPTS
    );
    if (maxFailed > 0 && failed >= maxFailed) {
      wipeAll(true);
      return UnlockResult.wiped();
    }

    long cooldownMs = computeCooldownMs(failed);
    meta.setProperty(META_FAILED_ATTEMPTS, String.valueOf(failed));
    if (cooldownMs > 0L) {
      meta.setProperty(META_LOCKOUT_UNTIL_WALL_MS, String.valueOf(clock.nowWallMs() + cooldownMs));
      meta.setProperty(META_LOCKOUT_UNTIL_ELAPSED_MS, String.valueOf(clock.nowElapsedMs() + cooldownMs));
      meta.setProperty(META_LOCKOUT_BOOT_COUNT, String.valueOf(clock.bootCount()));
    } else {
      meta.setProperty(META_LOCKOUT_UNTIL_WALL_MS, "0");
      meta.setProperty(META_LOCKOUT_UNTIL_ELAPSED_MS, "0");
      meta.setProperty(META_LOCKOUT_BOOT_COUNT, "-1");
    }
    saveMeta(meta);
    int remaining = maxFailed > 0 ? Math.max(0, maxFailed - failed) : -1;
    return UnlockResult.wrongPin(failed, remaining, cooldownMs);
  }

  private static long computeCooldownMs(int failedAttempts) {
    if (failedAttempts < 5) {
      return 0L;
    }
    if (failedAttempts == 5) {
      return 30_000L;
    }
    if (failedAttempts == 6) {
      return 60_000L;
    }
    if (failedAttempts == 7) {
      return 120_000L;
    }
    return 300_000L;
  }

  private long getCooldownRemainingMsLocked(Properties meta) {
    long untilElapsed = parseLongOrDefault(meta.getProperty(META_LOCKOUT_UNTIL_ELAPSED_MS), 0L);
    long untilWall = parseLongOrDefault(meta.getProperty(META_LOCKOUT_UNTIL_WALL_MS), 0L);
    int storedBoot = parseIntOrDefault(meta.getProperty(META_LOCKOUT_BOOT_COUNT), -1);
    if (untilElapsed <= 0L && untilWall <= 0L) {
      return 0L;
    }
    int currentBoot = clock.bootCount();
    long remaining;
    if (storedBoot >= 0 && currentBoot >= 0 && storedBoot == currentBoot && untilElapsed > 0L) {
      remaining = untilElapsed - clock.nowElapsedMs();
    } else {
      remaining = Math.min(MAX_REBOOT_COOLDOWN_MS, untilWall - clock.nowWallMs());
    }
    return Math.max(0L, remaining);
  }

  private static void resetFailureStateLocked(Properties meta) {
    meta.setProperty(META_FAILED_ATTEMPTS, "0");
    meta.setProperty(META_LOCKOUT_UNTIL_WALL_MS, "0");
    meta.setProperty(META_LOCKOUT_UNTIL_ELAPSED_MS, "0");
    meta.setProperty(META_LOCKOUT_BOOT_COUNT, "-1");
  }

  private void setUnlockedState(byte[] dek, Map<String, String> entries) {
    clearUnlockedMemoryLocked();
    this.activeDek = dek;
    this.unlockedEntries = entries;
  }

  private void clearUnlockedMemoryLocked() {
    if (unlockedEntries != null) {
      unlockedEntries.clear();
      unlockedEntries = null;
    }
    if (activeDek != null) {
      VaultCrypto.zeroize(activeDek);
      activeDek = null;
    }
  }

  private boolean isUnlockedLocked() {
    return activeDek != null && unlockedEntries != null;
  }

  private void requireUnlockedLocked() {
    if (!isUnlockedLocked()) {
      throw new IllegalStateException("Vault is locked");
    }
  }

  private static boolean isPinMode(Properties meta) {
    return MODE_PIN.equals(meta.getProperty(META_MODE, MODE_DEVICE));
  }

  private static int validateLockTimeout(int seconds) {
    if (seconds == 0 || seconds == 60 || seconds == 300 || seconds == 900) {
      return seconds;
    }
    throw new IllegalArgumentException("Unsupported lock timeout: " + seconds);
  }

  private static int validateMaxFailedAttempts(int count) {
    if (count == 0 || count == 5 || count == 10) {
      return count;
    }
    throw new IllegalArgumentException("Unsupported max failed attempts: " + count);
  }

  private Map<String, String> readVaultEntries(byte[] dek) throws GeneralSecurityException, IOException {
    if (!vaultFile.exists()) {
      return new LinkedHashMap<>();
    }
    byte[] encrypted = readAllBytes(vaultFile);
    byte[] plain = null;
    try {
      plain = VaultCrypto.decryptGcm(dek, encrypted, AAD_VAULT);
      return decodeEntries(plain);
    } finally {
      VaultCrypto.zeroize(plain);
    }
  }

  private void writeVaultEntries(byte[] dek, Map<String, String> entries) {
    byte[] plain = null;
    try {
      plain = encodeEntries(entries == null ? Collections.emptyMap() : entries);
      byte[] encrypted = VaultCrypto.encryptGcm(dek, plain, AAD_VAULT);
      writeFileAtomic(vaultFile, encrypted);
    } catch (GeneralSecurityException | IOException e) {
      throw new IllegalStateException("Failed to persist encrypted vault", e);
    } finally {
      VaultCrypto.zeroize(plain);
    }
  }

  private static byte[] encodeEntries(Map<String, String> entries) throws IOException {
    ByteArrayOutputStream baos = new ByteArrayOutputStream();
    DataOutputStream dos = new DataOutputStream(baos);
    dos.write(VAULT_MAGIC.getBytes(StandardCharsets.US_ASCII));
    dos.writeInt(entries.size());
    for (Map.Entry<String, String> entry : entries.entrySet()) {
      byte[] k = entry.getKey().getBytes(StandardCharsets.UTF_8);
      byte[] v = (entry.getValue() == null ? "" : entry.getValue()).getBytes(StandardCharsets.UTF_8);
      dos.writeInt(k.length);
      dos.write(k);
      dos.writeInt(v.length);
      dos.write(v);
    }
    dos.flush();
    return baos.toByteArray();
  }

  private static Map<String, String> decodeEntries(byte[] plain) throws IOException {
    if (plain == null || plain.length < 8) {
      throw new IOException("Corrupt vault payload");
    }
    DataInputStream dis = new DataInputStream(new ByteArrayInputStream(plain));
    byte[] magic = new byte[4];
    dis.readFully(magic);
    if (!VAULT_MAGIC.equals(new String(magic, StandardCharsets.US_ASCII))) {
      throw new IOException("Unexpected vault magic");
    }
    int count = dis.readInt();
    if (count < 0 || count > MAX_ENTRIES) {
      throw new IOException("Invalid vault entry count");
    }
    Map<String, String> map = new LinkedHashMap<>(count);
    for (int i = 0; i < count; i++) {
      int kLen = dis.readInt();
      if (kLen < 0 || kLen > MAX_ENTRY_BYTES) {
        throw new IOException("Invalid vault key length");
      }
      byte[] kBytes = new byte[kLen];
      dis.readFully(kBytes);

      int vLen = dis.readInt();
      if (vLen < 0 || vLen > MAX_ENTRY_BYTES) {
        throw new IOException("Invalid vault value length");
      }
      byte[] vBytes = new byte[vLen];
      dis.readFully(vBytes);

      map.put(new String(kBytes, StandardCharsets.UTF_8), new String(vBytes, StandardCharsets.UTF_8));
    }
    return map;
  }

  private Properties loadMeta() {
    if (!metaFile.exists()) {
      return new Properties();
    }
    return readPropertiesFile(metaFile);
  }

  private void saveMeta(Properties props) {
    ensureDir();
    ByteArrayOutputStream baos = new ByteArrayOutputStream();
    try {
      props.store(baos, "CypherLog encrypted vault metadata");
      writeFileAtomic(metaFile, baos.toByteArray());
    } catch (IOException e) {
      throw new IllegalStateException("Failed to persist vault metadata", e);
    }
  }

  private static Properties readPropertiesFile(File file) {
    Properties props = new Properties();
    try (FileInputStream fis = new FileInputStream(file)) {
      props.load(fis);
    } catch (IOException ignored) {
      return new Properties();
    }
    return props;
  }

  private void ensureDir() {
    if (!dir.exists() && !dir.mkdirs()) {
      throw new IllegalStateException("Could not create vault directory: " + dir.getAbsolutePath());
    }
  }

  private static byte[] readAllBytes(File file) throws IOException {
    try (FileInputStream fis = new FileInputStream(file);
         ByteArrayOutputStream baos = new ByteArrayOutputStream()) {
      byte[] buf = new byte[8192];
      int n;
      while ((n = fis.read(buf)) != -1) {
        baos.write(buf, 0, n);
      }
      return baos.toByteArray();
    }
  }

  private static void writeFileAtomic(File target, byte[] data) throws IOException {
    File parent = target.getParentFile();
    if (parent != null && !parent.exists() && !parent.mkdirs()) {
      throw new IOException("Could not create directory: " + parent.getAbsolutePath());
    }
    File tmp = new File(target.getParentFile(), target.getName() + ".tmp");
    try (FileOutputStream fos = new FileOutputStream(tmp)) {
      fos.write(data);
      fos.flush();
      fos.getFD().sync();
    }
    if (!tmp.renameTo(target)) {
      if (target.exists() && !target.delete()) {
        safeDelete(tmp);
        throw new IOException("Could not replace " + target.getName());
      }
      if (!tmp.renameTo(target)) {
        safeDelete(tmp);
        throw new IOException("Could not rename temp file to " + target.getName());
      }
    }
  }

  private static void safeDelete(File file) {
    if (file != null && file.exists()) {
      //noinspection ResultOfMethodCallIgnored
      file.delete();
    }
  }

  private static int parseIntOrDefault(String value, int fallback) {
    if (value == null || value.isEmpty()) {
      return fallback;
    }
    try {
      return Integer.parseInt(value.trim());
    } catch (NumberFormatException ignored) {
      return fallback;
    }
  }

  private static long parseLongOrDefault(String value, long fallback) {
    if (value == null || value.isEmpty()) {
      return fallback;
    }
    try {
      return Long.parseLong(value.trim());
    } catch (NumberFormatException ignored) {
      return fallback;
    }
  }
}
