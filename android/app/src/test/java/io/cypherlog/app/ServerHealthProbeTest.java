package io.cypherlog.app;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNull;

import org.junit.Test;

import java.net.ConnectException;
import java.net.SocketTimeoutException;
import java.net.UnknownHostException;
import java.security.cert.CertPathValidatorException;
import java.security.cert.CertificateException;

import javax.net.ssl.SSLException;
import javax.net.ssl.SSLHandshakeException;
import javax.net.ssl.SSLPeerUnverifiedException;

public class ServerHealthProbeTest {
  @Test
  public void buildHealthUrlRequiresHttpsAndStripsPathQueryFragment() {
    assertEquals(
      "https://example.local:8443/api/v1/health",
      ServerHealthProbe.buildHealthUrl("https://example.local:8443/some/path?x=1#frag")
    );
    assertEquals(
      "https://server.example/api/v1/health",
      ServerHealthProbe.buildHealthUrl("https://user:pass@server.example/")
    );
    assertEquals(
      "https://[::1]:8443/api/v1/health",
      ServerHealthProbe.buildHealthUrl("https://[::1]:8443/foo")
    );
    assertNull(ServerHealthProbe.buildHealthUrl("http://example.local"));
    assertNull(ServerHealthProbe.buildHealthUrl("not-a-url"));
    assertNull(ServerHealthProbe.buildHealthUrl(""));
  }

  @Test
  public void classifyExceptionMapsAllOnboardingFailureTypes() {
    assertEquals(
      ServerHealthProbe.STATUS_NOT_FOUND,
      ServerHealthProbe.classifyException(new UnknownHostException("box.local"))
    );
    assertEquals(
      ServerHealthProbe.STATUS_CERT_MISMATCH,
      ServerHealthProbe.classifyException(new SSLPeerUnverifiedException("Hostname mismatch"))
    );
    assertEquals(
      ServerHealthProbe.STATUS_CERT_MISMATCH,
      ServerHealthProbe.classifyException(new SSLHandshakeException("Certificate does not match host"))
    );
    SSLHandshakeException untrusted = new SSLHandshakeException("chain validation failed");
    untrusted.initCause(new CertPathValidatorException("untrusted"));
    assertEquals(
      ServerHealthProbe.STATUS_CERT_UNTRUSTED,
      ServerHealthProbe.classifyException(untrusted)
    );
    assertEquals(
      ServerHealthProbe.STATUS_CERT_UNTRUSTED,
      ServerHealthProbe.classifyException(new SSLException(new CertificateException("Trust anchor not found")))
    );
    assertEquals(
      ServerHealthProbe.STATUS_NO_ANSWER,
      ServerHealthProbe.classifyException(new ConnectException("Connection refused"))
    );
    assertEquals(
      ServerHealthProbe.STATUS_NO_ANSWER,
      ServerHealthProbe.classifyException(new SocketTimeoutException("timeout"))
    );
  }
}
