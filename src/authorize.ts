/**
 * One-time setup per Google account (profile):
 *
 *   npm run authorize -- [--profile NAME] [--add] [--dry-run] <command | group> ...
 *
 * Requests only the scopes the named commands need (scopes.ts; no names = `all`), opens a
 * loopback listener, and prints the refresh token line to paste into .env.local. Never stores the
 * token itself; it's a durable credential and the user decides where it goes.
 *   --add      keep what this account already granted this client (include_granted_scopes)
 *   --dry-run  print the scopes and the consent URL, don't listen
 */
import { createServer } from "node:http";
import { oauthClient } from "./auth.js";
import { env, profileName, takeProfileArg, varName } from "./env.js";
import { IDENTITY, scopesFor, usableCommands } from "./scopes.js";

async function main() {
  const args = takeProfileArg(process.argv.slice(2));
  const add = args.includes("--add");
  const dryRun = args.includes("--dry-run");
  const names = args.filter((a) => !a.startsWith("--"));
  const { commands, scopes } = scopesFor(names.length ? names : ["all"]);

  const redirectUri = env.redirectUri;
  const client = oauthClient(redirectUri);
  const authUrl = client.generateAuthUrl({
    access_type: "offline",
    prompt: "consent", // always hand back a refresh token
    scope: [...IDENTITY, ...scopes],
    include_granted_scopes: add,
  });

  console.log(`Profile: ${profileName()}  (token goes in ${varName("FORMS_REFRESH_TOKEN")})`);
  console.log(`Commands: ${commands.join(", ")}`);
  console.log(`Scopes:\n  ${scopes.join("\n  ")}${add ? "\n  + whatever this account already granted" : ""}\n`);
  if (dryRun) {
    console.log(authUrl);
    return;
  }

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
      console.log(
        "Open this URL in a browser signed in to the Google account for this profile (use a private\n" +
          "window, or the account chooser, if several accounts are signed in) and approve:\n\n" +
          `${authUrl}\n`,
      );
    });
  });

  const { tokens } = await client.getToken(code);
  if (!tokens.refresh_token) {
    throw new Error(
      "Google did not return a refresh token. Revoke this app at https://myaccount.google.com/permissions " +
        "for that account and run authorize again.",
    );
  }
  const granted = (tokens.scope ?? "").split(" ").filter(Boolean);
  let email = "";
  if (tokens.id_token) {
    try {
      email = JSON.parse(Buffer.from(tokens.id_token.split(".")[1], "base64url").toString()).email ?? "";
    } catch {
      /* no email claim */
    }
  }
  const missing = scopes.filter((s) => !granted.includes(s));

  console.log(`\nSigned in as ${email || "(unknown account)"}.`);
  if (missing.length) {
    console.log(`Not granted (the consent screen had these unchecked):\n  ${missing.join("\n  ")}`);
  }
  console.log(`Commands this token can run: ${usableCommands(granted).join(", ") || "none"}`);
  console.log(`\nAdd this line to .env.local (replacing any older ${varName("FORMS_REFRESH_TOKEN")}):\n`);
  console.log(`${varName("FORMS_REFRESH_TOKEN")}="${tokens.refresh_token}"`);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
