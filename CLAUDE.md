# forms-tool — project context

CLI over the Google Forms, Apps Script, Drive and Sheets REST APIs (setup and commands:
`README.md`). Code: `src/scopes.ts` (each command's scope, groups), `env.ts` (profiles),
`auth.ts` (tokens, tokeninfo), `forms-api.ts`, `script-api.ts`, `drive-sheets-api.ts`,
`cli.ts` (commands; checks the scope first), `authorize.ts` (per-profile token flow). The Claude
Code skill is `skill/SKILL.md`; keep it, `scopes.ts` and the README in step with the commands.
A new command needs an entry in `COMMAND_SCOPES` (and a group).

Keep the tracked files generic: nothing in them should name a particular form, sheet, org or
person. Per-form notes, request files and anything account-specific go in `local/<name>/`
(gitignored). Before editing a form, read the matching `local/*/CLAUDE.md` if there is one.

- Profiles: `--profile NAME` selects `FORMS_REFRESH_TOKEN_<NAME>` / `FORM_ID_<NAME>`. Run
  `whoami` (with the profile) to see which account a token is before writing anything.

- Never print, copy or commit `.env.local` (OAuth client secret + refresh token).
- `npx tsc --noEmit` type-checks. There are no tests; check a change with a read-only command
  (`forms-list`, `get-form`, `sheet-get`).

## Process for changing a form

1. `npm run -s get-form -- <formId>` first, always: state drifts between sessions, and item
   indices shift when items are added or removed.
2. Write a `batchUpdate` requests array to a JSON file (`examples/add-text-question.json`).
3. **Confirm the exact change with the user before writing it.** A live form has no undo
   except another batchUpdate.
4. `npm run -s update -- <file>.json <formId>`, then `get-form` again to check the result:
   field masks are easy to get subtly wrong.

### `updateItem` gotchas
- `location.index` is the item's position in the top-level `items` array (0-indexed), not
  the itemId.
- For a grid item (`questionGroupItem`), replace the *entire* `questionGroupItem` (both
  `questions` and `grid.columns`) in one `updateMask: "questionGroupItem"` request; a narrower
  nested mask like `questionGroupItem.grid.columns` is untested against the live API.
- Reuse existing `questionId`s when a row is a straightforward retime/retag of what was
  already there; omit `questionId` on genuinely new/merged rows and let Google assign one.
- Narrow `updateMask` ("description" / "title") for text-only edits; no need to echo back
  unrelated fields.
- Top-level form title/description changes go through `updateFormInfo`, not `updateItem`.
- Don't hardcode itemIds/questionIds in docs: they're reassigned whenever a grid is
  full-replaced. Re-fetch with `get-form` before writing ids into a request.

## Known API limitations

- **File-upload questions (`fileUploadQuestion`) are effectively read-only through this API.**
  Creating one fails ("Creation of file_upload question not supported"), and updating an
  existing one also fails (full resend with or without `folderId`, narrow masks, omitting it):
  the server rejects it as a disguised "creation" or as an item-type change. Edits to a
  file-upload question's title, description, required flag or allowed types have to be made
  by the user in the Forms UI.
- **Section-level unconditional navigation isn't visible via `get-form`.** The editor's
  per-section "After section X, go to..." dropdown can skip a whole section, but
  `PageBreakItem` has no fields in the API and `goToSectionId`/`goToAction` exist only on
  choice-question `Option`s. When checking flow for a section that doesn't end in a
  multiple-choice question, ask the user to confirm in the editor (a screenshot of that
  dropdown) rather than concluding the flow is broken.
- **Responses reflect the form, not its linked sheet.** Hand edits made in the response sheet
  never reach the Forms API, and when a respondent edits their answer the response's
  `createTime` resets. Read the sheet (`sheet-get`) when the sheet is the source of truth.
- **Uploads are private Drive files** owned by the form owner: `drive-download` fetches them
  (needs `drive.readonly`); a sheet's `IMAGE()` can't show them.
- **A values PUT can't write past a tab's last row** ("tried writing to row N"): run
  `sheet-grow` first. `sheet-put` clears the range before writing, so a failed write leaves
  the range empty.
- `script-push` replaces every file in the project; pull first if the user may have edited
  in the Apps Script editor.
