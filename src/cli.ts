import { readFile } from "node:fs/promises";
import { getForm, batchUpdate, listResponses } from "./forms-api.js";
import { createBoundProject, pullContent, pushContent } from "./script-api.js";
import { driveDownload, listForms, sheetGet, sheetGrow, sheetPut } from "./drive-sheets-api.js";
import { grantedScopes, tokenInfo } from "./auth.js";
import { env, profileName, takeProfileArg } from "./env.js";
import { COMMAND_SCOPES, GROUPS, satisfies, usableCommands } from "./scopes.js";

const USAGE =
  "Use: [--profile NAME] forms-list | get-form [formId] | responses [formId] | update <file.json> [formId] | " +
  "script-create <parentId> <title> | script-pull <scriptId> <dir> | script-push <scriptId> <dir> | " +
  "drive-download <fileId> <out> | sheet-get <id> <range> | sheet-put <id> <range> <values.json> | " +
  "sheet-grow <id> <tab> <minRows> | whoami";

/** Fail early, with the fix, when the token wasn't granted what `command` needs. */
async function checkScope(command: string) {
  const need = COMMAND_SCOPES[command];
  if (!need) return;
  const granted = await grantedScopes();
  if (!granted || satisfies(granted, need)) return; // Google didn't report scopes: let the API decide
  const p = profileName() === "default" ? "" : ` --profile ${profileName()}`;
  throw new Error(
    `Profile "${profileName()}" wasn't granted ${need}, which ${command} needs. ` +
      `Re-run: npm run authorize --${p} --add ${command}`,
  );
}

async function main() {
  const [command, arg, arg2, arg3] = takeProfileArg(process.argv.slice(2));
  await checkScope(command);

  switch (command) {
    case "whoami": {
      const info = await tokenInfo();
      const usable = usableCommands(info.scopes);
      console.log(
        JSON.stringify(
          {
            profile: profileName(),
            email: info.email ?? null,
            scopes: info.scopes,
            commands: usable,
            groups: Object.keys(GROUPS).filter((g) => g !== "all" && GROUPS[g].every((c) => usable.includes(c))),
          },
          null,
          2,
        ),
      );
      break;
    }
    case "forms-list": {
      console.log(JSON.stringify(await listForms(), null, 2));
      break;
    }
    case "get-form": {
      console.log(JSON.stringify(await getForm(env.formId(arg)), null, 2));
      break;
    }
    case "responses": {
      console.log(JSON.stringify(await listResponses(env.formId(arg)), null, 2));
      break;
    }
    case "update": {
      if (!arg) throw new Error("Usage: npm run update -- <path-to-requests.json> [formId]");
      const requests = JSON.parse(await readFile(arg, "utf8"));
      if (!Array.isArray(requests)) {
        throw new Error("The JSON file must contain an array of Forms API Request objects.");
      }
      console.log(JSON.stringify(await batchUpdate(env.formId(arg2), requests), null, 2));
      break;
    }
    case "script-create": {
      if (!arg || !arg2) throw new Error("Usage: npm run script-create -- <spreadsheetId> <title>");
      console.log(JSON.stringify(await createBoundProject(arg, arg2), null, 2));
      break;
    }
    case "script-pull": {
      if (!arg || !arg2) throw new Error("Usage: npm run script-pull -- <scriptId> <dir>");
      console.log((await pullContent(arg, arg2)).join("\n"));
      break;
    }
    case "script-push": {
      if (!arg || !arg2) throw new Error("Usage: npm run script-push -- <scriptId> <dir>");
      console.log(JSON.stringify(await pushContent(arg, arg2), null, 2));
      break;
    }
    case "drive-download": {
      if (!arg || !arg2) throw new Error("Usage: npm run drive-download -- <fileId> <outPath>");
      console.log(JSON.stringify(await driveDownload(arg, arg2)));
      break;
    }
    case "sheet-get": {
      if (!arg || !arg2) throw new Error("Usage: npm run sheet-get -- <spreadsheetId> <range>");
      console.log(JSON.stringify(await sheetGet(arg, arg2), null, 1));
      break;
    }
    case "sheet-put": {
      if (!arg || !arg2 || !arg3) throw new Error("Usage: npm run sheet-put -- <spreadsheetId> <range> <values.json>");
      console.log(JSON.stringify(await sheetPut(arg, arg2, arg3)));
      break;
    }
    case "sheet-grow": {
      if (!arg || !arg2 || !arg3) throw new Error("Usage: npm run sheet-grow -- <spreadsheetId> <tabTitle> <minRows>");
      console.log(JSON.stringify(await sheetGrow(arg, arg2, Number(arg3))));
      break;
    }
    default:
      throw new Error(`Unknown command "${command}". ${USAGE}`);
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
