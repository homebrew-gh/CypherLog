package io.cypherlog.app;

import java.net.ConnectException;
import java.net.NoRouteToHostException;
import java.net.SocketTimeoutException;
import java.net.URI;
import java.net.URISyntaxException;
import java.net.UnknownHostException;
import java.security.cert.CertPathValidatorException;
import java.security.cert.CertificateException;
import java.util.Locale;

import javax.net.ssl.SSLException;
import javax.net.ssl.SSLHandshakeException;
import javax.net.ssl.SSLPeerUnverifiedException;

/**
 * Pure-Java URL building and TLS/network error classification for the server health probe.
 */
final class ServerHealthProbe {
  static final String STATUS_OK = "ok";
  static final String STATUS_NOT_FOUND = "not_found";
  static final String STATUS_NO_ANSWER = "no_answer";
  static final String STATUS_CERT_UNTRUSTED = "cert_untrusted";
  static final String STATUS_CERT_MISMATCH = "cert_mismatch";
  static final String STATUS_WRONG_APP = "wrong_app";

  private ServerHealthProbe() {}

  /**
   * Builds a normalized {@code https://<host>[:port]/api/v1/health} URL from a base URL,
   * rejecting non-HTTPS schemes and stripping any path, query, fragment, or userinfo.
   */
  static String buildHealthUrl(String rawBaseUrl) {
    if (rawBaseUrl == null) {
      return null;
    }
    String trimmed = rawBaseUrl.trim();
    if (trimmed.isEmpty()) {
      return null;
    }
    try {
      URI uri = new URI(trimmed);
      String scheme = uri.getScheme();
      String host = uri.getHost();
      if (scheme == null || !"https".equalsIgnoreCase(scheme) || host == null || host.isEmpty()) {
        return null;
      }
      int port = uri.getPort();
      String formattedHost = (host.contains(":") && !host.startsWith("[")) ? "[" + host + "]" : host;
      String authority = port > 0 ? formattedHost + ":" + port : formattedHost;
      return "https://" + authority + "/api/v1/health";
    } catch (URISyntaxException e) {
      return null;
    }
  }

  /**
   * Walks the full exception cause chain and maps network/TLS failures to onboarding error codes.
   */
  static String classifyException(Throwable error) {
    Throwable current = error;
    boolean sawSsl = false;
    int depth = 0;

    while (current != null && depth < 16) {
      if (current instanceof UnknownHostException) {
        return STATUS_NOT_FOUND;
      }
      if (current instanceof SSLPeerUnverifiedException) {
        return STATUS_CERT_MISMATCH;
      }
      if (isHostnameMismatchMessage(current.getMessage())
        && (current instanceof SSLException || current instanceof CertificateException)) {
        return STATUS_CERT_MISMATCH;
      }
      if (current instanceof CertPathValidatorException
        || current instanceof CertificateException
        || current instanceof SSLHandshakeException) {
        sawSsl = true;
      } else if (current instanceof SSLException) {
        sawSsl = true;
      } else if (current instanceof SocketTimeoutException
        || current instanceof ConnectException
        || current instanceof NoRouteToHostException) {
        return STATUS_NO_ANSWER;
      }

      current = current.getCause();
      depth++;
    }

    return sawSsl ? STATUS_CERT_UNTRUSTED : STATUS_NO_ANSWER;
  }

  private static boolean isHostnameMismatchMessage(String message) {
    if (message == null || message.isEmpty()) {
      return false;
    }
    String lower = message.toLowerCase(Locale.ROOT);
    return lower.contains("hostname")
      || lower.contains("host name")
      || lower.contains("no subject alternative")
      || lower.contains("does not match")
      || lower.contains("not verified");
  }
}
