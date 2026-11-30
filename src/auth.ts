/**
 * OAuth for every command: google-auth-library only mints access tokens from the stored refresh
 * token; the API calls themselves are plain fetch (forms-api.ts, script-api.ts,
 * drive-sheets-api.ts). Scope needs per command: scopes.ts.
 */
import { OAuth2Client } from "google-auth-library";
import { env, profileName } from "./env.js";

export function oauthClient(redirectUri: string): OAuth2Client {
  return new OAuth2Client({
    clientId: env.clientId,
    clientSecret: env.clientSecret,
    redirectUri,
  });
}

let client: OAuth2Client | undefined;

/** Short-lived access token from the stored refresh token (one client per process, so it's cached). */
export async function getAccessToken(): Promise<string> {
  if (!client) {
    client = oauthClient(env.redirectUri);
    client.setCredentials({ refresh_token: env.refreshToken });
  }
  try {
    const { token } = await client.getAccessToken();
    if (!token) throw new Error("no access token returned");
    return token;
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    if (/invalid_grant/.test(msg)) {
      throw new Error(
        `The refresh token for profile "${profileName()}" was revoked or expired (invalid_grant). ` +
          "Run `npm run authorize` again for it.",
      );
    }
    throw e;
  }
}

export interface TokenInfo {
  scopes: string[];
  email?: string;
  expiresIn?: number;
}

/** What the current token was granted (and the account's email, when `email` was granted). */
export async function tokenInfo(): Promise<TokenInfo> {
  const token = await getAccessToken();
  const res = await fetch(`https://oauth2.googleapis.com/tokeninfo?access_token=${encodeURIComponent(token)}`);
  if (!res.ok) throw new Error(`tokeninfo failed (${res.status})`);
  const j = (await res.json()) as { scope?: string; email?: string; expires_in?: string };
  return { scopes: (j.scope ?? "").split(" ").filter(Boolean), email: j.email, expiresIn: Number(j.expires_in) };
}

/** Scopes on the current access token, as Google reported them when it was minted (undefined if not reported). */
export async function grantedScopes(): Promise<string[] | undefined> {
  await getAccessToken();
  const s = client?.credentials.scope;
  return s ? s.split(" ").filter(Boolean) : undefined;
}
