/**
 * NIP-55 (Android signer) permission payload for `get_public_key`.
 * Cypher Log only uses Nostr keys to sign NIP-98 HTTP sign-in challenges for the server.
 * @see https://github.com/nostr-protocol/nips/blob/master/55.md
 */

/** NIP-98 style HTTP auth: the CypherLog server sign-in challenge. */
const NIP98_KIND = 27235;

/**
 * Keep schema version stable so existing Android Amber logins are not signed out unexpectedly.
 */
export const AMBER_PERMISSION_SCHEMA_VERSION = 2;

type Nip55Permission = { type: 'sign_event'; kind: number };

/**
 * JSON string for Amber `get_public_key` `permissions` extra.
 */
export function buildAmberGetPublicKeyPermissionsJson(): string {
  const permissions: Nip55Permission[] = [{ type: 'sign_event', kind: NIP98_KIND }];
  return JSON.stringify(permissions);
}
