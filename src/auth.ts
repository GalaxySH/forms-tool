/**
 * OAuth for every command: google-auth-library only mints access tokens from the stored refresh
 * token; the API calls themselves are plain fetch (see forms-api.ts, script-api.ts,
 * drive-sheets-api.ts).
 */
import { OAuth2Client } from "google-auth-library";
import { env } from "./env.js";

/** Requested once by `npm run authorize`. A command whose scope wasn't granted fails with 403. */
export const SCOPES = [
  "https://www.googleapis.com/auth/forms.body", // get-form, update
  "https://www.googleapis.com/auth/forms.responses.readonly", // responses
  "https://www.googleapis.com/auth/script.projects", // script-create / -pull / -push
  "https://www.googleapis.com/auth/drive.readonly", // drive-download, forms-list
  "https://www.googleapis.com/auth/spreadsheets", // sheet-get / -put / -grow
];

export function oauthClient(redirectUri: string): OAuth2Client {
  return new OAuth2Client({
    clientId: env.clientId,
    clientSecret: env.clientSecret,
    redirectUri,
  });
}

/** Mint a short-lived access token from the stored refresh token. */
export async function getAccessToken(): Promise<string> {
  const client = oauthClient(env.redirectUri);
  client.setCredentials({ refresh_token: env.refreshToken });
  const { token } = await client.getAccessToken();
  if (!token) throw new Error("Failed to obtain an access token from the refresh token.");
  return token;
}
