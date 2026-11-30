/**
 * Which OAuth scopes each command needs. `npm run authorize -- <commands or groups>` requests
 * only those; the CLI checks a command's need against what the token was granted before calling
 * Google, so a missing scope is a clear message instead of a 403.
 */

const G = "https://www.googleapis.com/auth/";

export const S = {
  formsRead: G + "forms.body.readonly",
  forms: G + "forms.body",
  responses: G + "forms.responses.readonly",
  driveMeta: G + "drive.metadata.readonly",
  driveRead: G + "drive.readonly",
  sheetsRead: G + "spreadsheets.readonly",
  sheets: G + "spreadsheets",
  scriptRead: G + "script.projects.readonly",
  script: G + "script.projects",
} as const;

/** Always requested: lets authorize / whoami name the account. Not sensitive. */
export const IDENTITY = ["openid", "email"];

/** A scope that also grants what the listed narrower scopes do. */
const COVERS: Record<string, string[]> = {
  [S.forms]: [S.formsRead],
  [S.sheets]: [S.sheetsRead],
  [S.script]: [S.scriptRead],
  [S.driveRead]: [S.driveMeta],
};

/** Each command's need, narrowest scope that works. */
export const COMMAND_SCOPES: Record<string, string> = {
  "forms-list": S.driveMeta,
  "get-form": S.formsRead,
  responses: S.responses,
  update: S.forms,
  "drive-download": S.driveRead,
  "sheet-get": S.sheetsRead,
  "sheet-put": S.sheets,
  "sheet-grow": S.sheets,
  "script-pull": S.scriptRead,
  "script-create": S.script,
  "script-push": S.script,
};

export const GROUPS: Record<string, string[]> = {
  all: Object.keys(COMMAND_SCOPES),
  read: ["forms-list", "get-form", "responses", "drive-download", "sheet-get", "script-pull"],
  forms: ["forms-list", "get-form", "responses", "update"],
  drive: ["drive-download", "forms-list"],
  sheets: ["sheet-get", "sheet-put", "sheet-grow"],
  script: ["script-pull", "script-create", "script-push"],
};

/** Does a token holding `granted` satisfy `need`? */
export function satisfies(granted: Iterable<string>, need: string): boolean {
  for (const g of granted) if (g === need || COVERS[g]?.includes(need)) return true;
  return false;
}

/** Commands and group names -> the minimal scope list (narrow scopes dropped when a wider one is in). */
export function scopesFor(names: string[]): { commands: string[]; scopes: string[] } {
  const commands = new Set<string>();
  for (const n of names) {
    if (GROUPS[n]) GROUPS[n].forEach((c) => commands.add(c));
    else if (COMMAND_SCOPES[n]) commands.add(n);
    else
      throw new Error(
        `Unknown command or group "${n}". Groups: ${Object.keys(GROUPS).join(", ")}. ` +
          `Commands: ${Object.keys(COMMAND_SCOPES).join(", ")}.`,
      );
  }
  const wanted = new Set([...commands].map((c) => COMMAND_SCOPES[c]));
  const scopes = [...wanted].filter((s) => ![...wanted].some((w) => w !== s && COVERS[w]?.includes(s)));
  return { commands: [...commands], scopes };
}

/** Commands a token holding `granted` can run. */
export function usableCommands(granted: string[]): string[] {
  return Object.keys(COMMAND_SCOPES).filter((c) => satisfies(granted, COMMAND_SCOPES[c]));
}
