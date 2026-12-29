package io.cypherlog.app;

import android.app.Activity;
import android.app.KeyguardManager;
import android.content.Context;
import android.content.pm.PackageManager;
import android.hardware.biometrics.BiometricManager;
import android.hardware.biometrics.BiometricPrompt;
import android.os.Build;
import android.os.CancellationSignal;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyPermanentlyInvalidatedException;
import android.security.keystore.KeyProperties;

import androidx.core.content.ContextCompat;

import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.KeyStore;
import java.util.concurrent.Executor;

import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

/**
 * Built-in Android SDK biometric unlock helper (API 28+ {@link BiometricPrompt} +
 * authentication-bound AndroidKeyStore AES-256-GCM key). Uses zero extra Gradle dependencies and
 * never allows device-credential fallback.
 */
final class BiometricHelper {
  static final byte[] AAD_BIO_WRAP = "dek-bio-wrap".getBytes(StandardCharsets.UTF_8);

  private static final String ANDROID_KEYSTORE = "AndroidKeyStore";
  private static final String BIO_KEY_ALIAS = "cypherlog_vault_bio_kek";
  private static final String AES_GCM_TRANSFORMATION = "AES/GCM/NoPadding";

  interface AuthCallback {
    void onSucceeded(Cipher authenticatedCipher);

    void onNegativeButton();

    void onFailedAttempt();

    void onError(int errorCode, String message);
  }

  private BiometricHelper() {}

  static boolean isAvailable(Context context) {
    if (context == null || Build.VERSION.SDK_INT < Build.VERSION_CODES.P) {
      return false;
    }
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
      BiometricManager bm = context.getSystemService(BiometricManager.class);
      return bm != null
        && bm.canAuthenticate(BiometricManager.Authenticators.BIOMETRIC_STRONG)
          == BiometricManager.BIOMETRIC_SUCCESS;
    }
    if (Build.VERSION.SDK_INT == Build.VERSION_CODES.Q) {
      BiometricManager bm = context.getSystemService(BiometricManager.class);
      return bm != null && bm.canAuthenticate() == BiometricManager.BIOMETRIC_SUCCESS;
    }
    PackageManager pm = context.getPackageManager();
    KeyguardManager km = (KeyguardManager) context.getSystemService(Context.KEYGUARD_SERVICE);
    return pm != null
      && pm.hasSystemFeature(PackageManager.FEATURE_FINGERPRINT)
      && km != null
      && km.isDeviceSecure();
  }

  static Cipher createEncryptCipher() throws GeneralSecurityException {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.P) {
      throw new GeneralSecurityException("BiometricPrompt requires API 28+");
    }
    deleteBiometricKey();
    KeyGenerator generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, ANDROID_KEYSTORE);
    KeyGenParameterSpec.Builder builder = new KeyGenParameterSpec.Builder(
      BIO_KEY_ALIAS,
      KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT
    )
      .setKeySize(VaultCrypto.AES_KEY_BYTES * 8)
      .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
      .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
      .setUserAuthenticationRequired(true)
      .setInvalidatedByBiometricEnrollment(true)
      .setRandomizedEncryptionRequired(true);

    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
      builder.setUserAuthenticationParameters(0, KeyProperties.AUTH_BIOMETRIC_STRONG);
    } else {
      //noinspection deprecation
      builder.setUserAuthenticationValidityDurationSeconds(-1);
    }

    generator.init(builder.build());
    SecretKey key = generator.generateKey();

    Cipher cipher = Cipher.getInstance(AES_GCM_TRANSFORMATION);
    cipher.init(Cipher.ENCRYPT_MODE, key);
    cipher.updateAAD(AAD_BIO_WRAP);
    return cipher;
  }

  static Cipher createDecryptCipher(byte[] iv)
    throws KeyPermanentlyInvalidatedException, GeneralSecurityException {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.P) {
      throw new GeneralSecurityException("BiometricPrompt requires API 28+");
    }
    if (iv == null || iv.length == 0) {
      throw new GeneralSecurityException("Missing biometric IV");
    }
    SecretKey key = loadBiometricKeyOrNull();
    if (key == null) {
      throw new GeneralSecurityException("Biometric key not found");
    }
    Cipher cipher = Cipher.getInstance(AES_GCM_TRANSFORMATION);
    try {
      cipher.init(Cipher.DECRYPT_MODE, key, new GCMParameterSpec(VaultCrypto.GCM_TAG_BITS, iv));
      cipher.updateAAD(AAD_BIO_WRAP);
      return cipher;
    } catch (KeyPermanentlyInvalidatedException e) {
      deleteBiometricKey();
      throw e;
    }
  }

  static void deleteBiometricKey() {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M) {
      return;
    }
    try {
      KeyStore ks = KeyStore.getInstance(ANDROID_KEYSTORE);
      ks.load(null);
      if (ks.containsAlias(BIO_KEY_ALIAS)) {
        ks.deleteEntry(BIO_KEY_ALIAS);
      }
    } catch (Exception ignored) {
      // Best-effort cleanup.
    }
  }

  static CancellationSignal authenticate(
    Activity activity,
    Cipher cipher,
    String title,
    String subtitle,
    AuthCallback callback
  ) {
    if (activity == null || cipher == null || Build.VERSION.SDK_INT < Build.VERSION_CODES.P) {
      if (callback != null) {
        callback.onError(-1, "Biometric unlock is not available on this device.");
      }
      return null;
    }

    Executor executor = ContextCompat.getMainExecutor(activity);
    BiometricPrompt.Builder builder = new BiometricPrompt.Builder(activity)
      .setTitle(title)
      .setSubtitle(subtitle)
      .setNegativeButton("Use PIN", executor, (dialog, which) -> {
        if (callback != null) {
          callback.onNegativeButton();
        }
      });

    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
      builder.setAllowedAuthenticators(BiometricManager.Authenticators.BIOMETRIC_STRONG);
    }

    CancellationSignal signal = new CancellationSignal();
    BiometricPrompt prompt = builder.build();
    prompt.authenticate(
      new BiometricPrompt.CryptoObject(cipher),
      signal,
      executor,
      new BiometricPrompt.AuthenticationCallback() {
        @Override
        public void onAuthenticationSucceeded(BiometricPrompt.AuthenticationResult result) {
          if (callback == null) {
            return;
          }
          BiometricPrompt.CryptoObject cryptoObject = result.getCryptoObject();
          Cipher authenticatedCipher = cryptoObject != null ? cryptoObject.getCipher() : null;
          if (authenticatedCipher == null) {
            callback.onError(-1, "Biometric authentication did not return a key.");
            return;
          }
          callback.onSucceeded(authenticatedCipher);
        }

        @Override
        public void onAuthenticationFailed() {
          if (callback != null) {
            callback.onFailedAttempt();
          }
        }

        @Override
        public void onAuthenticationError(int errorCode, CharSequence errString) {
          if (callback != null) {
            callback.onError(errorCode, errString == null ? "" : errString.toString());
          }
        }
      }
    );
    return signal;
  }

  private static SecretKey loadBiometricKeyOrNull() throws GeneralSecurityException {
    try {
      KeyStore ks = KeyStore.getInstance(ANDROID_KEYSTORE);
      ks.load(null);
      KeyStore.Entry entry = ks.getEntry(BIO_KEY_ALIAS, null);
      if (entry instanceof KeyStore.SecretKeyEntry) {
        return ((KeyStore.SecretKeyEntry) entry).getSecretKey();
      }
      return null;
    } catch (GeneralSecurityException e) {
      throw e;
    } catch (Exception e) {
      throw new GeneralSecurityException("Failed to load biometric key", e);
    }
  }
}
