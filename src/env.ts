/** Minimal env access. Run with `node --env-file=.env.local` (set in each npm script). */

function required(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Missing ${name}. Copy .env.example to .env.local and fill it in.`);
  return v;
}

export const env = {
  get clientId() {
    return required("GOOGLE_CLIENT_ID");
  },
  get clientSecret() {
    return required("GOOGLE_CLIENT_SECRET");
  },
  get redirectPort() {
    return Number(process.env.OAUTH_REDIRECT_PORT ?? "47615");
  },
  // Google's loopback flow for "Desktop app" OAuth clients requires the IP
  // literal 127.0.0.1, not the hostname "localhost" (Google stopped accepting
  // "localhost" redirect URIs a few years ago).
  get redirectUri() {
    return `http://127.0.0.1:${this.redirectPort}/oauth2callback`;
  },
  get refreshToken() {
    return required("FORMS_REFRESH_TOKEN");
  },
  /** The form a command acts on: the id given on the command line, else FORM_ID (a default). */
  formId(fromArgs?: string): string {
    const id = fromArgs || process.env.FORM_ID;
    if (!id) throw new Error("No form id: pass one on the command line, or set FORM_ID in .env.local.");
    return id;
  },
};
