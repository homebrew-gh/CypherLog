/** Personal API, MCP, and peer-app tokens over `/api/v1/auth/tokens`. */
import { api } from './client';
import { serverBase } from './server';

export type TokenKind = 'mcp' | 'api' | 'peer_app' | 'device';
export type MintableTokenKind = 'mcp' | 'api' | 'peer_app';
export type TokenScope = 'read' | 'draft' | 'write' | 'backlink' | 'peer';
export type TokenVisibility = 'household' | 'private';

export interface AuthToken {
  id: string;
  kind: TokenKind;
  label: string;
  households: string[];
  allowed_visibilities: TokenVisibility[];
  scopes: TokenScope[];
  expires_utc: string | null;
  last_used_utc: string | null;
  created_utc: string;
}

export interface MintedToken extends AuthToken {
  token: string;
}

export const ALLOWED_SCOPES_BY_KIND: Record<TokenKind, readonly TokenScope[]> = {
  mcp: ['read', 'draft'],
  api: ['read', 'draft', 'write'],
  device: ['read', 'draft', 'write'],
  peer_app: ['read', 'backlink', 'peer'],
};

export interface MintTokenInput {
  kind: MintableTokenKind;
  label: string;
  scopes: TokenScope[];
  households: string[];
  allowed_visibilities: TokenVisibility[];
  expires_utc?: string | null;
}

export interface UpdateTokenInput {
  label?: string;
  scopes?: TokenScope[];
  households?: string[];
  allowed_visibilities?: TokenVisibility[];
}

export async function listTokens(signal?: AbortSignal): Promise<AuthToken[]> {
  const res = await api.get<{ tokens: AuthToken[] }>('/api/v1/auth/tokens', undefined, signal);
  return res.tokens;
}

export function mintToken(input: MintTokenInput): Promise<MintedToken> {
  return api.post<MintedToken>('/api/v1/auth/tokens', {
    kind: input.kind,
    label: input.label.trim(),
    scopes: input.scopes,
    households: input.households,
    allowed_visibilities: input.allowed_visibilities,
    ...(input.expires_utc ? { expires_utc: input.expires_utc } : {}),
  });
}

export function updateToken(id: string, input: UpdateTokenInput): Promise<AuthToken> {
  return api.patch<AuthToken>(`/api/v1/auth/tokens/${encodeURIComponent(id)}`, input);
}

export async function revokeToken(id: string): Promise<void> {
  await api.delete(`/api/v1/auth/tokens/${encodeURIComponent(id)}`);
}

/** Full HTTP endpoint URL for MCP over HTTP (JSON-RPC). */
export function mcpEndpointUrl(): string {
  const base = (serverBase() ?? window.location.origin).replace(/\/+$/, '');
  return `${base}/mcp`;
}

/** Ready-to-copy JSON snippet for configuring an HTTP MCP client. */
export function buildMcpConfigSnippet(endpointUrl: string, token: string): string {
  return JSON.stringify(
    {
      mcpServers: {
        cypherlog: {
          url: endpointUrl,
          headers: {
            Authorization: `Bearer ${token}`,
          },
        },
      },
    },
    null,
    2,
  );
}
