/**
 * Env access. Every npm script runs with `tsx --env-file=.env.local`.
 *
 * Profiles (one per Google account): `--profile <name>` on the command line, or FORMS_PROFILE.
 * A profile reads `<VAR>_<NAME>` (e.g. FORMS_REFRESH_TOKEN_WORK). The refresh token and FORM_ID
 * never fall back to the unsuffixed default, so a profile can't silently act as another account;
 * the OAuth client (GOOGLE_CLIENT_ID / _SECRET) and OAUTH_REDIRECT_PORT do, since one client can
 * serve any number of accounts.
 */

let profile = (process.env.FORMS_PROFILE ?? "").trim();

/** Pull `--profile NAME` / `--profile=NAME` / `-p NAME` out of argv; returns the rest. */
export function takeProfileArg(argv: string[]): string[] {
  const rest: string[] = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--profile" || a === "-p") {
      setProfile(argv[++i] ?? "");
    } else if (a.startsWith("--profile=")) {
      setProfile(a.slice("--profile=".length));
    } else {
      rest.push(a);
    }
  }
  return rest;
}

export function setProfile(name: string) {
  if (!/^[A-Za-z0-9_]+$/.test(name)) throw new Error(`Profile names are letters, digits and _ (got "${name}").`);
  profile = name;
}

export function profileName(): string {
  return profile || "default";
}

/** The env var a setting lives in for the current profile. */
export function varName(base: string): string {
  return profile ? `${base}_${profile.toUpperCase()}` : base;
}

function own(base: string): string | undefined {
  return process.env[varName(base)] || undefined;
}

function shared(base: string): string | undefined {
  return own(base) ?? (process.env[base] || undefined);
}

function required(base: string, value: string | undefined, hint: string): string {
  if (!value) throw new Error(`Missing ${varName(base)} in .env.local. ${hint}`);
  return value;
}

export const env = {
  get clientId() {
    return required("GOOGLE_CLIENT_ID", shared("GOOGLE_CLIENT_ID"), "Copy .env.example to .env.local and fill it in.");
  },
  get clientSecret() {
    return required("GOOGLE_CLIENT_SECRET", shared("GOOGLE_CLIENT_SECRET"), "Copy .env.example to .env.local and fill it in.");
  },
  get redirectPort() {
    return Number(shared("OAUTH_REDIRECT_PORT") ?? "47615");
  },
  // Google's loopback flow for "Desktop app" OAuth clients requires the IP
  // literal 127.0.0.1, not the hostname "localhost".
  get redirectUri() {
    return `http://127.0.0.1:${this.redirectPort}/oauth2callback`;
  },
  get refreshToken() {
    const p = profile ? ` -- --profile ${profile}` : "";
    return required("FORMS_REFRESH_TOKEN", own("FORMS_REFRESH_TOKEN"), `Run \`npm run authorize${p} <commands>\` first.`);
  },
  /** The form a command acts on: the id given on the command line, else this profile's FORM_ID. */
  formId(fromArgs?: string): string {
    const id = fromArgs || own("FORM_ID");
    if (!id) throw new Error(`No form id: pass one on the command line, or set ${varName("FORM_ID")} in .env.local.`);
    return id;
  },
};
