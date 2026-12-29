package io.cypherlog.app;

import android.content.Context;
import android.content.SharedPreferences;
import android.os.Build;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;

import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.KeyStore;
import java.util.Arrays;

import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

/**
 * Android Keystore AES-256-GCM key wrapper (API 23+) with a private SharedPreferences AES key
 * fallback on API 22. Used for device-mode vault wrapping and encrypted daily reminder prefs.
 */
final class DeviceKeystoreCrypto implements VaultCrypto.KeyWrapProvider {
  static final String ENC_PREFIX = "enc:v1:";
  private static final String ANDROID_KEYSTORE = "AndroidKeyStore";
  private static final String KEY_ALIAS = "cypherlog_device_kek";
  private static final String AES_GCM_TRANSFORMATION = "AES/GCM/NoPadding";
  private static final String FALLBACK_PREFS = "cypherlog_vault_fallback";
  private static final String FALLBACK_KEY_NAME = "device_kek_b64";

  private static final Object KEY_LOCK = new Object();

  private final Context appContext;

  DeviceKeystoreCrypto(Context context) {
    this.appContext = context.getApplicationContext();
  }

  @Override
  public byte[] wrap(byte[] plaintext, byte[] aad) throws GeneralSecurityException {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
      SecretKey key = getOrCreateKeystoreKey();
      Cipher cipher = Cipher.getInstance(AES_GCM_TRANSFORMATION);
      cipher.init(Cipher.ENCRYPT_MODE, key);
      if (aad != null && aad.length > 0) {
        cipher.updateAAD(aad);
      }
      byte[] iv = cipher.getIV();
      byte[] ciphertext = cipher.doFinal(plaintext == null ? new byte[0] : plaintext);
      byte[] out = new byte[iv.length + ciphertext.length];
      System.arraycopy(iv, 0, out, 0, iv.length);
      System.arraycopy(ciphertext, 0, out, iv.length, ciphertext.length);
      return out;
    }
    byte[] key = getOrCreateFallbackKey();
    try {
      return VaultCrypto.encryptGcm(key, plaintext, aad);
    } finally {
      VaultCrypto.zeroize(key);
    }
  }

  @Override
  public byte[] unwrap(byte[] wrapped, byte[] aad) throws GeneralSecurityException {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
      if (wrapped == null || wrapped.length < VaultCrypto.GCM_IV_BYTES + VaultCrypto.GCM_TAG_BYTES) {
        throw new GeneralSecurityException("Wrapped blob too short");
      }
      SecretKey key = getKeystoreKeyOrNull();
      if (key == null) {
        throw new GeneralSecurityException("Device keystore key missing");
      }
      byte[] iv = Arrays.copyOfRange(wrapped, 0, VaultCrypto.GCM_IV_BYTES);
      Cipher cipher = Cipher.getInstance(AES_GCM_TRANSFORMATION);
      cipher.init(Cipher.DECRYPT_MODE, key, new GCMParameterSpec(VaultCrypto.GCM_TAG_BITS, iv));
      if (aad != null && aad.length > 0) {
        cipher.updateAAD(aad);
      }
      return cipher.doFinal(wrapped, VaultCrypto.GCM_IV_BYTES, wrapped.length - VaultCrypto.GCM_IV_BYTES);
    }
    byte[] key = getOrCreateFallbackKey();
    try {
      return VaultCrypto.decryptGcm(key, wrapped, aad);
    } finally {
      VaultCrypto.zeroize(key);
    }
  }

  @Override
  public void reset() {
    resetDeviceKey(appContext);
  }

  static void resetDeviceKey(Context context) {
    synchronized (KEY_LOCK) {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
        try {
          KeyStore ks = KeyStore.getInstance(ANDROID_KEYSTORE);
          ks.load(null);
          if (ks.containsAlias(KEY_ALIAS)) {
            ks.deleteEntry(KEY_ALIAS);
          }
        } catch (Exception ignored) {
          // Best-effort cleanup.
        }
      } else {
        context
          .getApplicationContext()
          .getSharedPreferences(FALLBACK_PREFS, Context.MODE_PRIVATE)
          .edit()
          .remove(FALLBACK_KEY_NAME)
          .apply();
      }
    }
  }

  static String encryptString(Context context, String plaintext, String aad) {
    if (plaintext == null || plaintext.isEmpty()) {
      return "";
    }
    DeviceKeystoreCrypto crypto = new DeviceKeystoreCrypto(context);
    byte[] aadBytes = aad == null ? null : aad.getBytes(StandardCharsets.UTF_8);
    byte[] plainBytes = plaintext.getBytes(StandardCharsets.UTF_8);
    try {
      byte[] wrapped = crypto.wrap(plainBytes, aadBytes);
      return ENC_PREFIX + VaultCrypto.base64Encode(wrapped);
    } catch (GeneralSecurityException e) {
      throw new IllegalStateException("Failed to encrypt string with device key", e);
    } finally {
      VaultCrypto.zeroize(plainBytes);
    }
  }

  /**
   * Decrypts an {@code enc:v1:} encoded string. Fails closed by returning {@code null} on
   * decryption failure, malformed payload, or missing prefix.
   */
  static String decryptString(Context context, String encoded, String aad) {
    if (encoded == null || !encoded.startsWith(ENC_PREFIX)) {
      return null;
    }
    DeviceKeystoreCrypto crypto = new DeviceKeystoreCrypto(context);
    byte[] aadBytes = aad == null ? null : aad.getBytes(StandardCharsets.UTF_8);
    byte[] plainBytes = null;
    try {
      byte[] wrapped = VaultCrypto.base64Decode(encoded.substring(ENC_PREFIX.length()));
      plainBytes = crypto.unwrap(wrapped, aadBytes);
      return new String(plainBytes, StandardCharsets.UTF_8);
    } catch (Exception ignored) {
      return null;
    } finally {
      VaultCrypto.zeroize(plainBytes);
    }
  }

  static boolean isEncryptedValue(String value) {
    return value != null && value.startsWith(ENC_PREFIX);
  }

  private SecretKey getKeystoreKeyOrNull() throws GeneralSecurityException {
    synchronized (KEY_LOCK) {
      try {
        KeyStore ks = KeyStore.getInstance(ANDROID_KEYSTORE);
        ks.load(null);
        KeyStore.Entry entry = ks.getEntry(KEY_ALIAS, null);
        if (entry instanceof KeyStore.SecretKeyEntry) {
          return ((KeyStore.SecretKeyEntry) entry).getSecretKey();
        }
        return null;
      } catch (GeneralSecurityException e) {
        throw e;
      } catch (Exception e) {
        throw new GeneralSecurityException("Failed to load AndroidKeyStore key", e);
      }
    }
  }

  private SecretKey getOrCreateKeystoreKey() throws GeneralSecurityException {
    synchronized (KEY_LOCK) {
      SecretKey existing = getKeystoreKeyOrNull();
      if (existing != null) {
        return existing;
      }
      if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M) {
        throw new GeneralSecurityException("AndroidKeyStore AES requires API 23+");
      }
      KeyGenerator generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, ANDROID_KEYSTORE);
      KeyGenParameterSpec spec = new KeyGenParameterSpec.Builder(
        KEY_ALIAS,
        KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT
      )
        .setKeySize(VaultCrypto.AES_KEY_BYTES * 8)
        .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
        .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
        .setUserAuthenticationRequired(false)
        .setRandomizedEncryptionRequired(true)
        .build();
      generator.init(spec);
      return generator.generateKey();
    }
  }

  private byte[] getOrCreateFallbackKey() {
    synchronized (KEY_LOCK) {
      SharedPreferences sp = appContext.getSharedPreferences(FALLBACK_PREFS, Context.MODE_PRIVATE);
      String existing = sp.getString(FALLBACK_KEY_NAME, null);
      if (existing != null && !existing.isEmpty()) {
        try {
          byte[] decoded = VaultCrypto.base64Decode(existing);
          if (decoded.length == VaultCrypto.AES_KEY_BYTES) {
            return decoded;
          }
          VaultCrypto.zeroize(decoded);
        } catch (IllegalArgumentException ignored) {
          // Regenerate below.
        }
      }
      byte[] key = VaultCrypto.randomBytes(VaultCrypto.AES_KEY_BYTES);
      sp.edit().putString(FALLBACK_KEY_NAME, VaultCrypto.base64Encode(key)).apply();
      return key;
    }
  }
}
