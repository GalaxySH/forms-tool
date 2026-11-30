/**
 * One-time setup: run `npm run authorize`, open the printed URL, sign in as
 * the Google account whose forms/files the tool should reach, approve. Prints the refresh token to paste
 * into .env.local as FORMS_REFRESH_TOKEN. Never does this automatically; the
 * token is a durable credential and the user decides where it's stored.
 */
import { createServer } from "node:http";
import { oauthClient, SCOPES } from "./auth.js";
import { env } from "./env.js";

async function main() {
  const redirectUri = env.redirectUri;
  const client = oauthClient(redirectUri);

  const authUrl = client.generateAuthUrl({
    access_type: "offline",
    prompt: "consent", // force a refresh_token every run
    scope: SCOPES,
  });

  const code = await new Promise<string>((resolve, reject) => {
    const server = createServer((req, res) => {
      const url = new URL(req.url ?? "/", redirectUri);
      if (url.pathname !== "/oauth2callback") {
        res.writeHead(404).end();
        return;
      }
      const err = url.searchParams.get("error");
      const code = url.searchParams.get("code");
      res.writeHead(200, { "Content-Type": "text/plain" });
      res.end(err ? `Authorization failed: ${err}. You can close this tab.` : "Authorized. You can close this tab.");
      server.close();
      if (err) reject(new Error(err));
      else if (code) resolve(code);
      else reject(new Error("No code or error in callback."));
    });
    server.on("error", (e: NodeJS.ErrnoException) => {
      reject(
        e.code === "EACCES" || e.code === "EADDRINUSE"
          ? new Error(
              `Port ${env.redirectPort} is unavailable (${e.code}). Windows reserves blocks of ports ` +
                "above 49152 (see `netsh interface ipv4 show excludedportrange protocol=tcp`); set " +
                "OAUTH_REDIRECT_PORT in .env.local to a free port below 49152.",
            )
          : e,
      );
    });
    // Loopback only: the callback carries the auth code, so don't listen on other interfaces.
    server.listen(env.redirectPort, "127.0.0.1", () => {
      console.log(`Open this URL, sign in as the Google account to use, and approve:\n\n${authUrl}\n`);
    });
  });

  const { tokens } = await client.getToken(code);
  if (!tokens.refresh_token) {
    throw new Error(
      "Google did not return a refresh token. If you've authorized this client before, " +
        "revoke access at https://myaccount.google.com/permissions and re-run.",
    );
  }

  console.log("\nSuccess. Add this to forms-tool/.env.local:\n");
  console.log(`FORMS_REFRESH_TOKEN="${tokens.refresh_token}"`);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
