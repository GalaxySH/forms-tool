# forms-tool

A small CLI over Google's REST APIs for the things the Google Drive / Sheets connectors don't
cover, written so Claude (or you) can run it from a shell:

- **Forms**: list your forms, dump a form's structure, apply `batchUpdate` edits, read responses
- **Apps Script**: create a project bound to a file, pull / push its source
- **Drive**: download a file's bytes (e.g. uploads to a form's file-upload question)
- **Sheets**: read a range, clear-and-write a range, add rows to a tab

Each command prints JSON to stdout. Everything runs as one Google account, through your own
OAuth client; no data passes through anything else.

## Google Cloud setup (one time)

1. Pick or create a project at https://console.cloud.google.com.
2. **APIs & Services > Library**: enable the **Google Forms API**, **Google Drive API**,
   **Google Sheets API** and **Apps Script API** (only the ones you'll use).
3. **APIs & Services > OAuth consent screen**: user type External (or Internal on a Workspace
   domain you admin), and add the account you'll sign in with under **Test users** while the
   app is in "Testing". Under **Data Access**, add the scopes listed in `src/auth.ts`.
4. **APIs & Services > Credentials > Create credentials > OAuth client ID**, type
   **Desktop app**. Its Client ID and Secret go in `.env.local`. Desktop clients have no
   redirect URI field; any `http://127.0.0.1:<port>` loopback is accepted.
5. For the `script-*` commands, also turn on "Google Apps Script API" at
   https://script.google.com/home/usersettings for the signing-in account.

**Token expiry:** the Forms scopes are "sensitive". While the consent screen is in Testing,
Google may expire the refresh token after 7 days; run `npm run authorize` again when commands
start failing with `invalid_grant`. An Internal consent screen (Workspace only) or a verified
app doesn't expire.

## Install

```bash
npm install
cp .env.example .env.local       # fill in GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET
npm run authorize -- read        # or: all, or the commands you want (below)
# open the URL, sign in, approve; paste the printed FORMS_REFRESH_TOKEN line into .env.local
npm run -s whoami                # which account and scopes the token has, and what it can run
```

## Choosing scopes

`authorize` asks only for the scopes the commands you name need (`src/scopes.ts`), plus
`openid email` so it can tell you which account signed in:

```bash
npm run authorize -- read                       # every read-only command, read-only scopes
npm run authorize -- get-form responses         # just those two
npm run authorize -- forms sheets               # groups: all, read, forms, drive, sheets, script
npm run authorize -- --add sheet-put            # add a scope, keeping what was granted before
npm run authorize -- --dry-run all              # print scopes + consent URL, don't listen
```

With no names it asks for `all`. A narrower scope is dropped when a wider one covers it (e.g.
`forms.body` covers `forms.body.readonly`). Each new token replaces the old one in `.env.local`;
without `--add` it carries only what you asked for this time. Before calling Google, every
command checks that the token has its scope and, if not, prints the `authorize --add` line to
run. To withdraw a grant completely, remove the app at https://myaccount.google.com/permissions.

## Several Google accounts (profiles)

One OAuth client serves any number of accounts; each account gets its own refresh token,
stored under a profile name:

```bash
npm run authorize -- --profile work read        # prints FORMS_REFRESH_TOKEN_WORK="..."
npm run -s whoami -- --profile work
npm run -s get-form -- --profile work <formId>
FORMS_PROFILE=work npm run -s responses -- <formId>    # same, via the environment
```

A profile reads `FORMS_REFRESH_TOKEN_<NAME>` and `FORM_ID_<NAME>` and never falls back to
the default ones, so a typo can't act as the wrong account. `GOOGLE_CLIENT_ID_<NAME>` /
`GOOGLE_CLIENT_SECRET_<NAME>` override the client for that profile (otherwise the default
client is used).

- While the consent screen is in **Testing**, add every account as a test user.
- An account in a Google Workspace domain can only sign in if that domain's admin allows
  third-party apps (or this app specifically); some school and company domains block
  unverified apps outright.
- When signing in, pick the right account in the chooser, or use a private window: the
  browser's default account is easy to approve by mistake. `authorize` prints which account
  it got.
- Often simpler than a second profile: share the form or sheet with the account you already
  authorized. Editors can read a form's structure and responses through the API.

On Windows, if the authorize port is refused, set `OAUTH_REDIRECT_PORT` to a free port below
49152 (Windows reserves blocks above that).

## Commands

Run from this directory. `-s` keeps npm's banner out of the JSON.

```bash
npm run -s whoami                                       # account, granted scopes, usable commands
npm run -s forms-list                                   # forms you own or can see: id, name, modifiedTime
npm run -s get-form   [-- <formId>]                     # structure (items, ids, settings)
npm run -s responses  [-- <formId>]                     # every response (follows pagination)
npm run -s update -- <requests.json> [<formId>]         # apply a batchUpdate Request array
npm run -s drive-download -- <fileId> <outPath>         # raw bytes of a binary Drive file
npm run -s sheet-get  -- <spreadsheetId> "<A1 range>"   # values as shown
npm run -s sheet-put  -- <spreadsheetId> "<A1 range>" <values.json>   # clear range, write 2D array
npm run -s sheet-grow -- <spreadsheetId> <tabTitle> <minRows>         # append rows if short
npm run -s script-create -- <parentFileId> <title>      # new bound Apps Script project
npm run -s script-pull -- <scriptId> <dir>              # project files -> dir (.gs/.html/.json)
npm run -s script-push -- <scriptId> <dir>              # dir -> project (replaces ALL files)
```

Any command takes `--profile NAME`. The form id is the long id in the form's edit URL
(`/forms/d/<formId>/edit`). Without one, form commands use the profile's `FORM_ID`.

`update` takes a JSON file holding an array of Forms API
[`Request`](https://developers.google.com/forms/api/reference/rest/v1/forms/batchUpdate#Request)
objects; `examples/add-text-question.json` shows the shape. Run `get-form` first to see current
item ids and indices. `CLAUDE.md` lists what the Forms API can't do.

## Using it from Claude Code

`skill/SKILL.md` is a Claude Code skill describing these commands and the API's limits. Copy
the `skill` folder to `~/.claude/skills/google-forms-tool/` and set the repo path in it, so
Claude can use the tool from any project.
