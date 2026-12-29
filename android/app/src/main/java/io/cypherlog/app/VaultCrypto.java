package io.cypherlog.app;

import java.security.GeneralSecurityException;
import java.security.SecureRandom;
import java.util.Arrays;

import javax.crypto.Cipher;
import javax.crypto.SecretKeyFactory;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.PBEKeySpec;
import javax.crypto.spec.SecretKeySpec;

/**
 * Pure-Java cryptographic primitives for the encrypted Android local vault.
 * Has zero Android framework dependencies so it works across API 22-34 and runs directly on a JVM.
 */
public final class VaultCrypto {
  public static final int AES_KEY_BYTES = 32;
  public static final int GCM_IV_BYTES = 12;
  public static final int GCM_TAG_BITS = 128;
  public static final int GCM_TAG_BYTES = GCM_TAG_BITS / 8;
  public static final int SALT_BYTES = 16;
  public static final int DEFAULT_PBKDF2_ITERATIONS = 310_000;
  public static final int MIN_PIN_LENGTH = 4;
  public static final int MAX_PIN_LENGTH = 8;

  private static final String PBKDF2_ALGORITHM = "PBKDF2WithHmacSHA256";
  private static final String AES_GCM_TRANSFORMATION = "AES/GCM/NoPadding";
  private static final SecureRandom SECURE_RANDOM = new SecureRandom();

  private static final char[] BASE64_ALPHABET =
    "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/".toCharArray();
  private static final int[] BASE64_DECODE = new int[128];

  static {
    Arrays.fill(BASE64_DECODE, -1);
    for (int i = 0; i < BASE64_ALPHABET.length; i++) {
      BASE64_DECODE[BASE64_ALPHABET[i]] = i;
    }
  }

  public interface KeyWrapProvider {
    byte[] wrap(byte[] plaintext, byte[] aad) throws GeneralSecurityException;

    byte[] unwrap(byte[] wrapped, byte[] aad) throws GeneralSecurityException;

    /** Optional hook to recreate the backing device key after permanent keystore corruption. */
    default void reset() {}
  }

  private VaultCrypto() {}

  public static boolean isValidPin(String pin) {
    if (pin == null) {
      return false;
    }
    int len = pin.length();
    if (len < MIN_PIN_LENGTH || len > MAX_PIN_LENGTH) {
      return false;
    }
    for (int i = 0; i < len; i++) {
      char c = pin.charAt(i);
      if (c < '0' || c > '9') {
        return false;
      }
    }
    return true;
  }

  public static boolean isValidPin(char[] pin) {
    if (pin == null || pin.length < MIN_PIN_LENGTH || pin.length > MAX_PIN_LENGTH) {
      return false;
    }
    for (char c : pin) {
      if (c < '0' || c > '9') {
        return false;
      }
    }
    return true;
  }

  public static byte[] randomBytes(int length) {
    if (length < 0) {
      throw new IllegalArgumentException("length must be non-negative");
    }
    byte[] out = new byte[length];
    SECURE_RANDOM.nextBytes(out);
    return out;
  }

  public static byte[] derivePinKey(char[] pin, byte[] salt, int iterations)
    throws GeneralSecurityException {
    if (pin == null || pin.length == 0) {
      throw new IllegalArgumentException("PIN is required");
    }
    if (salt == null || salt.length < SALT_BYTES) {
      throw new IllegalArgumentException("Salt must be at least " + SALT_BYTES + " bytes");
    }
    if (iterations < 1) {
      throw new IllegalArgumentException("Iterations must be positive");
    }
    PBEKeySpec spec = new PBEKeySpec(pin, salt, iterations, AES_KEY_BYTES * 8);
    try {
      SecretKeyFactory factory = SecretKeyFactory.getInstance(PBKDF2_ALGORITHM);
      return factory.generateSecret(spec).getEncoded();
    } finally {
      spec.clearPassword();
    }
  }

  public static byte[] encryptGcm(byte[] key, byte[] plaintext, byte[] aad)
    throws GeneralSecurityException {
    if (key == null || key.length != AES_KEY_BYTES) {
      throw new IllegalArgumentException("AES-256 key required");
    }
    byte[] iv = randomBytes(GCM_IV_BYTES);
    Cipher cipher = Cipher.getInstance(AES_GCM_TRANSFORMATION);
    SecretKeySpec keySpec = new SecretKeySpec(key, "AES");
    cipher.init(Cipher.ENCRYPT_MODE, keySpec, new GCMParameterSpec(GCM_TAG_BITS, iv));
    if (aad != null && aad.length > 0) {
      cipher.updateAAD(aad);
    }
    byte[] ciphertext = cipher.doFinal(plaintext == null ? new byte[0] : plaintext);
    byte[] out = new byte[iv.length + ciphertext.length];
    System.arraycopy(iv, 0, out, 0, iv.length);
    System.arraycopy(ciphertext, 0, out, iv.length, ciphertext.length);
    return out;
  }

  public static byte[] decryptGcm(byte[] key, byte[] ivAndCiphertext, byte[] aad)
    throws GeneralSecurityException {
    if (key == null || key.length != AES_KEY_BYTES) {
      throw new IllegalArgumentException("AES-256 key required");
    }
    if (ivAndCiphertext == null || ivAndCiphertext.length < GCM_IV_BYTES + GCM_TAG_BYTES) {
      throw new GeneralSecurityException("Ciphertext too short");
    }
    byte[] iv = Arrays.copyOfRange(ivAndCiphertext, 0, GCM_IV_BYTES);
    Cipher cipher = Cipher.getInstance(AES_GCM_TRANSFORMATION);
    SecretKeySpec keySpec = new SecretKeySpec(key, "AES");
    cipher.init(Cipher.DECRYPT_MODE, keySpec, new GCMParameterSpec(GCM_TAG_BITS, iv));
    if (aad != null && aad.length > 0) {
      cipher.updateAAD(aad);
    }
    return cipher.doFinal(ivAndCiphertext, GCM_IV_BYTES, ivAndCiphertext.length - GCM_IV_BYTES);
  }

  public static String base64Encode(byte[] data) {
    if (data == null || data.length == 0) {
      return "";
    }
    StringBuilder sb = new StringBuilder(((data.length + 2) / 3) * 4);
    int i = 0;
    while (i < data.length) {
      int b0 = data[i++] & 0xFF;
      boolean hasB1 = i < data.length;
      int b1 = hasB1 ? (data[i++] & 0xFF) : 0;
      boolean hasB2 = i < data.length;
      int b2 = hasB2 ? (data[i++] & 0xFF) : 0;

      int triple = (b0 << 16) | (b1 << 8) | b2;
      sb.append(BASE64_ALPHABET[(triple >>> 18) & 0x3F]);
      sb.append(BASE64_ALPHABET[(triple >>> 12) & 0x3F]);
      sb.append(hasB1 ? BASE64_ALPHABET[(triple >>> 6) & 0x3F] : '=');
      sb.append(hasB2 ? BASE64_ALPHABET[triple & 0x3F] : '=');
    }
    return sb.toString();
  }

  public static byte[] base64Decode(String input) {
    if (input == null) {
      throw new IllegalArgumentException("Base64 input is null");
    }
    StringBuilder clean = new StringBuilder(input.length());
    for (int i = 0; i < input.length(); i++) {
      char c = input.charAt(i);
      if (c != ' ' && c != '\n' && c != '\r' && c != '\t') {
        clean.append(c);
      }
    }
    int len = clean.length();
    if (len == 0) {
      return new byte[0];
    }
    if (len % 4 != 0) {
      throw new IllegalArgumentException("Invalid Base64 length");
    }
    int padding = 0;
    if (clean.charAt(len - 1) == '=') {
      padding++;
      if (clean.charAt(len - 2) == '=') {
        padding++;
      }
    }
    int outLen = (len / 4) * 3 - padding;
    byte[] out = new byte[outLen];
    int outIdx = 0;
    for (int i = 0; i < len; i += 4) {
      char c0 = clean.charAt(i);
      char c1 = clean.charAt(i + 1);
      char c2 = clean.charAt(i + 2);
      char c3 = clean.charAt(i + 3);

      int v0 = decodeBase64Char(c0);
      int v1 = decodeBase64Char(c1);
      if (v0 < 0 || v1 < 0) {
        throw new IllegalArgumentException("Invalid Base64 character");
      }

      boolean pad2 = c2 == '=';
      boolean pad3 = c3 == '=';
      if ((pad2 && !pad3) || ((pad2 || pad3) && i + 4 != len)) {
        throw new IllegalArgumentException("Invalid Base64 padding");
      }
      int v2 = pad2 ? 0 : decodeBase64Char(c2);
      int v3 = pad3 ? 0 : decodeBase64Char(c3);
      if (v2 < 0 || v3 < 0) {
        throw new IllegalArgumentException("Invalid Base64 character");
      }

      int triple = (v0 << 18) | (v1 << 12) | (v2 << 6) | v3;
      out[outIdx++] = (byte) ((triple >>> 16) & 0xFF);
      if (!pad2 && outIdx < outLen) {
        out[outIdx++] = (byte) ((triple >>> 8) & 0xFF);
      }
      if (!pad3 && outIdx < outLen) {
        out[outIdx++] = (byte) (triple & 0xFF);
      }
    }
    return out;
  }

  private static int decodeBase64Char(char c) {
    if (c >= 128) {
      return -1;
    }
    return BASE64_DECODE[c];
  }

  public static void zeroize(byte[] data) {
    if (data != null) {
      Arrays.fill(data, (byte) 0);
    }
  }

  public static void zeroize(char[] data) {
    if (data != null) {
      Arrays.fill(data, '\0');
    }
  }
}
