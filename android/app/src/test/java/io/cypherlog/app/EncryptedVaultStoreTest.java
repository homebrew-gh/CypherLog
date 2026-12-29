package io.cypherlog.app;

import static org.junit.Assert.assertArrayEquals;
import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;
import static org.junit.Assert.fail;

import org.junit.Test;

import java.io.File;
import java.io.FileInputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.security.GeneralSecurityException;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Properties;

public class EncryptedVaultStoreTest {
  private static final int TEST_PBKDF2_ITERS = 2_000;

  private static final class FakeKeyWrap implements VaultCrypto.KeyWrapProvider {
    private final byte[] key = VaultCrypto.randomBytes(VaultCrypto.AES_KEY_BYTES);

    @Override
    public byte[] wrap(byte[] plaintext, byte[] aad) throws GeneralSecurityException {
      return VaultCrypto.encryptGcm(key, plaintext, aad);
    }

    @Override
    public byte[] unwrap(byte[] wrapped, byte[] aad) throws GeneralSecurityException {
      return VaultCrypto.decryptGcm(key, wrapped, aad);
    }
  }

  private static final class FakeClock implements EncryptedVaultStore.Clock {
    long wallMs = 1_700_000_000_000L;
    long elapsedMs = 50_000L;
    int boot = 1;

    @Override
    public long nowWallMs() {
      return wallMs;
    }

    @Override
    public long nowElapsedMs() {
      return elapsedMs;
    }

    @Override
    public int bootCount() {
      return boot;
    }
  }

  private static File newTempDir() throws Exception {
    return Files.createTempDirectory("cypherlog-vault-test").toFile();
  }

  private static Properties readMeta(File dir) throws Exception {
    Properties p = new Properties();
    try (FileInputStream fis = new FileInputStream(new File(dir, EncryptedVaultStore.META_FILENAME))) {
      p.load(fis);
    }
    return p;
  }

  private static byte[] readFileBytes(File file) throws Exception {
    return Files.readAllBytes(file.toPath());
  }

  @Test
  public void testPinValidation() {
    assertFalse(VaultCrypto.isValidPin((String) null));
    assertFalse(VaultCrypto.isValidPin(""));
    assertFalse(VaultCrypto.isValidPin("123"));
    assertFalse(VaultCrypto.isValidPin("123456789"));
    assertFalse(VaultCrypto.isValidPin("12a4"));
    assertFalse(VaultCrypto.isValidPin("12 4"));
    assertTrue(VaultCrypto.isValidPin("1234"));
    assertTrue(VaultCrypto.isValidPin("123456"));
    assertTrue(VaultCrypto.isValidPin("09876543"));
  }

  @Test
  public void testBase64RoundTripAndRejectsInvalid() {
    assertEquals("", VaultCrypto.base64Encode(new byte[0]));
    assertArrayEquals(new byte[0], VaultCrypto.base64Decode(""));
    for (int len = 1; len <= 37; len++) {
      byte[] sample = VaultCrypto.randomBytes(len);
      String encoded = VaultCrypto.base64Encode(sample);
      assertArrayEquals(sample, VaultCrypto.base64Decode(encoded));
    }
    try {
      VaultCrypto.base64Decode("abc");
      fail("Expected IllegalArgumentException for invalid Base64 length");
    } catch (IllegalArgumentException expected) {
      // ok
    }
    try {
      VaultCrypto.base64Decode("ab!d");
      fail("Expected IllegalArgumentException for invalid Base64 character");
    } catch (IllegalArgumentException expected) {
      // ok
    }
  }

  @Test
  public void testAesGcmRoundTripAndTamperDetection() throws Exception {
    byte[] key = VaultCrypto.randomBytes(VaultCrypto.AES_KEY_BYTES);
    byte[] otherKey = VaultCrypto.randomBytes(VaultCrypto.AES_KEY_BYTES);
    byte[] aad = "aad-v1".getBytes(StandardCharsets.UTF_8);
    byte[] plain = "secret-bearer-token-123".getBytes(StandardCharsets.UTF_8);

    byte[] ct = VaultCrypto.encryptGcm(key, plain, aad);
    assertArrayEquals(plain, VaultCrypto.decryptGcm(key, ct, aad));

    try {
      VaultCrypto.decryptGcm(otherKey, ct, aad);
      fail("Expected failure with wrong key");
    } catch (GeneralSecurityException expected) {
      // ok
    }

    try {
      VaultCrypto.decryptGcm(key, ct, "wrong-aad".getBytes(StandardCharsets.UTF_8));
      fail("Expected failure with wrong AAD");
    } catch (GeneralSecurityException expected) {
      // ok
    }

    ct[ct.length - 1] ^= 0x01;
    try {
      VaultCrypto.decryptGcm(key, ct, aad);
      fail("Expected failure with tampered ciphertext");
    } catch (GeneralSecurityException expected) {
      // ok
    }
  }

  @Test
  public void testPbkdf2KeyDerivation() throws Exception {
    byte[] salt = VaultCrypto.randomBytes(VaultCrypto.SALT_BYTES);
    byte[] k1 = VaultCrypto.derivePinKey("246810".toCharArray(), salt, TEST_PBKDF2_ITERS);
    byte[] k2 = VaultCrypto.derivePinKey("246810".toCharArray(), salt, TEST_PBKDF2_ITERS);
    byte[] k3 = VaultCrypto.derivePinKey("246811".toCharArray(), salt, TEST_PBKDF2_ITERS);
    assertEquals(VaultCrypto.AES_KEY_BYTES, k1.length);
    assertArrayEquals(k1, k2);
    assertFalse(java.util.Arrays.equals(k1, k3));
  }

  @Test
  public void testDeviceModePersistenceAndEnablePinRemovesDeviceKey() throws Exception {
    File dir = newTempDir();
    FakeKeyWrap wrap = new FakeKeyWrap();
    FakeClock clock = new FakeClock();

    EncryptedVaultStore store = new EncryptedVaultStore(dir, wrap, clock, TEST_PBKDF2_ITERS);
    store.ensureDeviceUnlocked();
    assertTrue(store.isUnlocked());
    assertFalse(store.isPinEnabled());

    Map<String, String> items = new LinkedHashMap<>();
    items.put("cypherlog:session-token", "tok_super_secret_value");
    items.put("cypherlog:server-url", "https://home.local");
    store.putEntries(items);

    // Ensure disk file does not contain plaintext token.
    String diskText = new String(readFileBytes(new File(dir, EncryptedVaultStore.VAULT_FILENAME)), StandardCharsets.ISO_8859_1);
    assertFalse(diskText.contains("tok_super_secret_value"));
    assertFalse(diskText.contains("home.local"));

    // Reopen in device mode.
    EncryptedVaultStore reopened = new EncryptedVaultStore(dir, wrap, clock, TEST_PBKDF2_ITERS);
    reopened.ensureDeviceUnlocked();
    assertEquals("tok_super_secret_value", reopened.getAllEntries().get("cypherlog:session-token"));

    // Enable PIN: device_wrapped_dek must be removed and screen_privacy defaults to true.
    reopened.enablePin("482910".toCharArray(), null, null, null);
    Properties meta = readMeta(dir);
    assertEquals("pin", meta.getProperty("mode"));
    assertNull(meta.getProperty("device_wrapped_dek"));
    assertNotNull(meta.getProperty("pin_wrapped_dek"));
    assertEquals("true", meta.getProperty("screen_privacy"));

    // Cold reopen stays locked even after ensureDeviceUnlocked().
    EncryptedVaultStore cold = new EncryptedVaultStore(dir, wrap, clock, TEST_PBKDF2_ITERS);
    assertTrue(EncryptedVaultStore.isPinEnabledFast(dir));
    cold.ensureDeviceUnlocked();
    assertFalse(cold.isUnlocked());
    try {
      cold.getAllEntries();
      fail("Expected IllegalStateException while locked");
    } catch (IllegalStateException expected) {
      // ok
    }

    // Wrong PIN fails; right PIN unlocks and reads persisted items.
    EncryptedVaultStore.UnlockResult wrong = cold.unlockWithPin("000000".toCharArray());
    assertEquals(EncryptedVaultStore.UnlockResult.Status.WRONG_PIN, wrong.status);
    assertEquals(1, wrong.failedAttempts);
    assertEquals(9, wrong.remainingBeforeWipe);

    EncryptedVaultStore.UnlockResult ok = cold.unlockWithPin("482910".toCharArray());
    assertEquals(EncryptedVaultStore.UnlockResult.Status.SUCCESS, ok.status);
    assertTrue(cold.isUnlocked());
    assertEquals("tok_super_secret_value", cold.getAllEntries().get("cypherlog:session-token"));
    assertEquals(0, cold.getStatusSnapshot().failedAttempts);
  }

  @Test
  public void testLockZeroizesAndBlocksReads() throws Exception {
    File dir = newTempDir();
    FakeKeyWrap wrap = new FakeKeyWrap();
    FakeClock clock = new FakeClock();
    EncryptedVaultStore store = new EncryptedVaultStore(dir, wrap, clock, TEST_PBKDF2_ITERS);
    store.ensureDeviceUnlocked();
    Map<String, String> items = new LinkedHashMap<>();
    items.put("k", "v");
    store.putEntries(items);
    store.enablePin("135790".toCharArray(), 0, true, 10);

    store.lock();
    assertFalse(store.isUnlocked());
    try {
      store.getAllEntries();
      fail("Expected locked exception");
    } catch (IllegalStateException expected) {
      // ok
    }
    try {
      store.putEntries(items);
      fail("Expected locked exception on write");
    } catch (IllegalStateException expected) {
      // ok
    }

    assertEquals(
      EncryptedVaultStore.UnlockResult.Status.SUCCESS,
      store.unlockWithPin("135790".toCharArray()).status
    );
    assertEquals("v", store.getAllEntries().get("k"));

    Map<String, String> sessionData = new LinkedHashMap<>();
    sessionData.put("cypherlog:server-url", "https://home.local");
    sessionData.put("cypherlog:session-token", "tok-123");
    sessionData.put("cypherlog:offline:https://home.local:snap:session", "{}");
    store.putEntries(sessionData);
    store.clearEntries(java.util.Collections.singletonMap("cypherlog:server-url", "https://home.local"));
    assertEquals("https://home.local", store.getAllEntries().get("cypherlog:server-url"));
    assertNull(store.getAllEntries().get("cypherlog:session-token"));
    assertNull(store.getAllEntries().get("cypherlog:offline:https://home.local:snap:session"));
  }

  @Test
  public void testChangePinAndDisablePinPreserveData() throws Exception {
    File dir = newTempDir();
    FakeKeyWrap wrap = new FakeKeyWrap();
    FakeClock clock = new FakeClock();
    EncryptedVaultStore store = new EncryptedVaultStore(dir, wrap, clock, TEST_PBKDF2_ITERS);
    store.ensureDeviceUnlocked();
    Map<String, String> items = new LinkedHashMap<>();
    items.put("cypherlog:household", "maple-st");
    store.putEntries(items);
    store.enablePin("112233".toCharArray(), 60, true, 10);

    assertFalse(store.changePin("999999".toCharArray(), "445566".toCharArray()));
    assertTrue(store.changePin("112233".toCharArray(), "445566".toCharArray()));
    store.lock();

    assertEquals(
      EncryptedVaultStore.UnlockResult.Status.WRONG_PIN,
      store.unlockWithPin("112233".toCharArray()).status
    );
    assertEquals(
      EncryptedVaultStore.UnlockResult.Status.SUCCESS,
      store.unlockWithPin("445566".toCharArray()).status
    );
    assertEquals("maple-st", store.getAllEntries().get("cypherlog:household"));

    assertFalse(store.disablePin("112233".toCharArray()));
    assertTrue(store.disablePin("445566".toCharArray()));
    Properties meta = readMeta(dir);
    assertEquals("device", meta.getProperty("mode"));
    assertNotNull(meta.getProperty("device_wrapped_dek"));
    assertNull(meta.getProperty("pin_wrapped_dek"));
    assertEquals("false", meta.getProperty("screen_privacy"));

    EncryptedVaultStore reopened = new EncryptedVaultStore(dir, wrap, clock, TEST_PBKDF2_ITERS);
    reopened.ensureDeviceUnlocked();
    assertTrue(reopened.isUnlocked());
    assertEquals("maple-st", reopened.getAllEntries().get("cypherlog:household"));
  }

  @Test
  public void testBiometricSlotAndMonotonicCooldownAndAutoWipe() throws Exception {
    File dir = newTempDir();
    FakeKeyWrap wrap = new FakeKeyWrap();
    FakeClock clock = new FakeClock();
    EncryptedVaultStore store = new EncryptedVaultStore(dir, wrap, clock, TEST_PBKDF2_ITERS);
    store.ensureDeviceUnlocked();
    Map<String, String> items = new LinkedHashMap<>();
    items.put("secret", "alpha");
    store.putEntries(items);
    store.enablePin("556677".toCharArray(), 60, true, 10);

    byte[] dekCopy = store.copyActiveDek();
    store.enrollBiometric(new byte[] { 1, 2, 3, 4 }, new byte[] { 5, 6, 7, 8 });
    assertTrue(store.isBiometricEnabled());
    assertArrayEquals(new byte[] { 5, 6, 7, 8 }, store.getBioWrappedIv());

    store.lock();
    assertEquals(
      EncryptedVaultStore.UnlockResult.Status.SUCCESS,
      store.unlockWithBiometricDek(dekCopy).status
    );
    assertEquals("alpha", store.getAllEntries().get("secret"));

    store.lock();
    // Attempts 1..4: no cooldown
    for (int i = 1; i <= 4; i++) {
      EncryptedVaultStore.UnlockResult r = store.unlockWithPin("000000".toCharArray());
      assertEquals(EncryptedVaultStore.UnlockResult.Status.WRONG_PIN, r.status);
      assertEquals(0L, r.cooldownRemainingMs);
    }
    // Attempt 5: 30s cooldown, resists wall-clock rollback within same boot.
    EncryptedVaultStore.UnlockResult r5 = store.unlockWithPin("000000".toCharArray());
    assertEquals(EncryptedVaultStore.UnlockResult.Status.WRONG_PIN, r5.status);
    assertEquals(30_000L, r5.cooldownRemainingMs);
    clock.wallMs -= 600_000L; // Roll wall clock backwards.
    EncryptedVaultStore.UnlockResult blocked = store.unlockWithPin("556677".toCharArray());
    assertEquals(EncryptedVaultStore.UnlockResult.Status.COOLDOWN, blocked.status);
    assertTrue(blocked.cooldownRemainingMs > 0L);

    // Advance monotonic clock past cooldown and verify ladder (6->60s, 7->120s, 8->300s, 9->300s, 10->wiped).
    long[] expectedCooldowns = { 60_000L, 120_000L, 300_000L, 300_000L };
    for (long expected : expectedCooldowns) {
      clock.elapsedMs += 301_000L;
      EncryptedVaultStore.UnlockResult r = store.unlockWithPin("000000".toCharArray());
      assertEquals(EncryptedVaultStore.UnlockResult.Status.WRONG_PIN, r.status);
      assertEquals(expected, r.cooldownRemainingMs);
    }

    clock.elapsedMs += 301_000L;
    EncryptedVaultStore.UnlockResult r10 = store.unlockWithPin("000000".toCharArray());
    assertEquals(EncryptedVaultStore.UnlockResult.Status.WIPED, r10.status);
    assertFalse(store.isPinEnabled());
    assertTrue(store.consumeWipedByFailedAttempts());
    assertFalse(store.consumeWipedByFailedAttempts());
    assertTrue(store.getAllEntries().isEmpty());
  }
}
