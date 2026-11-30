---
name: google-forms-tool
description: Read and edit Google Forms (structure, batchUpdate edits, responses), list the user's forms, download form uploads and other Drive files, read/write Google Sheets ranges, and pull/push bound Apps Script projects, through the user's local forms-tool CLI. Use whenever a task touches a Google Form (questions, sections, branching, grids, responses, uploaded files), or needs Sheets writes / Apps Script source that the Drive and Sheets connectors don't cover.
---

# Google Forms (and friends) via forms-tool

`forms-tool` is a local Node CLI that calls Google's REST APIs as the user's own Google
account, through their own OAuth client. It lives at:

```
FORMS_TOOL=/path/to/forms-tool
```

(Set that line to where this repo is checked out when installing the skill.) Its `CLAUDE.md` holds the full list of API limits;
read it before a non-trivial form edit.

## Running a command

Commands must run from the repo directory (the npm scripts load `.env.local` relative to it).
Pass absolute paths for any file argument, and use `-s` so stdout is pure JSON:

```bash
cd "$FORMS_TOOL" && npm run -s get-form -- <formId> > "<scratchpad>/form.json"
```

| Command | Does |
|---|---|
| `whoami` | which account the token is, its scopes, the commands it can run |
| `forms-list` | forms the account can see: id, name, modifiedTime, owners |
| `get-form [-- <formId>]` | structure: items, itemIds, questionIds, settings |
| `responses [-- <formId>]` | every response, all pages |
| `update -- <requests.json> [<formId>]` | **writes**: apply a Forms `batchUpdate` Request array |
| `drive-download -- <fileId> <outPath>` | bytes of a binary Drive file (form uploads) |
| `sheet-get -- <spreadsheetId> "<range>"` | values as displayed |
| `sheet-put -- <spreadsheetId> "<range>" <values.json>` | **writes**: clears the range, then writes a 2D array (USER_ENTERED) |
| `sheet-grow -- <spreadsheetId> <tab> <minRows>` | **writes**: appends rows so the tab has at least minRows |
| `script-create -- <parentFileId> <title>` | **writes**: new Apps Script project bound to a file |
| `script-pull -- <scriptId> <dir>` | project source into dir |
| `script-push -- <scriptId> <dir>` | **writes**: replaces ALL project files with dir's .gs/.html + appsscript.json |

The form id is the long id in `/forms/d/<formId>/edit` (not the `/e/.../viewform` id).
Without one, form commands fall back to `FORM_ID` in `.env.local`, which may be a different
form than the one in front of you: pass the id explicitly.

**Accounts and scopes.** Every command takes `--profile NAME` (one profile per Google account;
no flag = the default one). Run `whoami` first when it matters which account acts. Tokens carry
only the scopes the user chose; if a command needs one it lacks, the CLI stops and prints an
`npm run authorize -- ... --add <command>` line. Pass that to the user to run; it needs them
to sign in. Per-form notes, if any, are in `local/<name>/CLAUDE.md` under the repo.

## Rules

1. **Never read, print or copy `.env.local`** (client secret and refresh token). If a command
   fails with `invalid_grant`, the token expired: ask the user to run `npm run authorize`
   themselves (with `--profile NAME` if it was a profile) and paste the token into `.env.local`.
   Don't run authorize for them.
2. **Writes are live and have no undo.** Before `update`, `sheet-put`, `script-push` or
   `script-create`, show the user exactly what will change and get a yes. For a form, that
   means: `get-form` first, write the request array to a file, describe it, apply it, then
   `get-form` again to check the result.
3. **Responses and uploads are personal data.** Save output to the session scratchpad, never
   into a repo, and show in chat only what the task needs.
4. `script-push` replaces the whole project: `script-pull` first if the user may have edited
   in the Apps Script editor, and diff before pushing.

## Forms API facts that bite

- `updateItem` addresses items by `location.index` (position in `items`, 0-based), not itemId.
  For a grid (`questionGroupItem`), resend the whole `questionGroupItem` with
  `updateMask: "questionGroupItem"`. Form title/description go through `updateFormInfo`.
- **File-upload questions can't be created or edited** through the API; the user has to do it
  in the Forms editor.
- **Section "After section X, go to..." settings are invisible** to `get-form`; ask the user to
  check the editor before concluding a flow is broken.
- Responses come from the form, not its linked sheet: hand edits in the sheet never show up in
  `responses`. A respondent editing their answer resets `createTime`.
- Writing past a sheet tab's last row fails: `sheet-grow` first. A failed `sheet-put` has
  already cleared its range.

## When not to use it

For reading or creating Docs, Sheets and Drive files in general, prefer the claude.ai Google
Drive / Sheets connectors when they're connected. This tool is for what they don't cover:
Google Forms, form uploads, Apps Script, and Sheets writes driven by local scripts.
