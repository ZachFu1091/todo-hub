# Setup in the app, part 1: the Linear key, the team and the checks

## Goal

A new user can set up TodoHub in the app, without Terminal. Part 1 replaces the Terminal steps of the README install: the Linear key, the team and `todohub check`.

## Background

Today, a new user runs `cli init`, edits `team_key` in `config.toml`, runs `cli set-linear-key`, and runs `cli check`. A teammate who writes no code cannot do that.

The code on `main` shows:

- The `.dmg` app starts its bundled backend (`main.rs`, `backend_command`), and `load_settings()` makes the settings folder at each start. So `init` is not needed for a `.dmg` install. It is needed only for a checkout (`app.json`).
- Only the Linear key has no way in the app. `cli set-linear-key` reads it in Terminal, or the backend reads `$LINEAR_API_KEY`.
- Settings → Linear already sets the team, but only when the key works. Without a team, each page shows "No Linear team with key ''".
- Settings → Schedule → **Set it up** already installs the schedule.
- `cli check` prints the Claude Code and `gh` checks. The app cannot read them.

The full setup is split into parts, each with its own spec, plan and PR:

1. **Part 1 (this spec):** the Linear key, the team, the checks and the schedule.
2. **Part 2:** You, the sides, the sources, the approve target and the repos.
3. **Part 3:** the connector check. It runs Claude Code for up to 90 seconds.
4. **Part 4:** install Claude Code from the app, macOS **Open Anyway**, and the Keychain prompt after an update.

## When the setup shows

At each start, after the backend answers, the app reads `GET /api/setup`. The setup screen shows in place of the app when:

- there is no Linear key, or Linear refuses the key, or
- no team is chosen.

When Linear cannot be reached (no network, or a Linear outage), the setup does not show for that alone. The app opens and shows its usual Linear error, so an outage never locks a user out. A user with no team still sees the setup, on the key step, even then.

The setup screen has no sidebar. When the user clicks **Open TodoHub** on the last step, the app loads as usual.

A user with a working key and a team never sees the setup. A Claude Code sign-in that expires later does not bring it back: the sweep shows that error, as today.

## The steps

The screen is layout A of the mockups: the steps in a rail on the left, one step in the pane on the right, and **Back**, **Skip for now** and **Continue** under it. A click on a step in the rail opens that step.

| Step | Needed | Continue is on when | What the step does |
|---|---|---|---|
| Linear key | Yes | Linear accepts the key | A password field and **Check and save**. A link opens Linear's help page for API keys (a link into Linear's settings needs the workspace name). The hint says where the key is: Settings → Account → Security & Access, and that TodoHub keeps it in the Keychain. |
| Your team | Yes | A team is chosen | A select with the teams that the key can see. It is the same setting as Settings → Linear → Your team. |
| Claude Code | Yes | Claude Code is found and signed in | Shows "Signed in as `<email>` (`<organization>`)". **Sign in…** opens Terminal with `claude auth login`. **Check again** reads the state again. When Claude Code is not found: a link to its install page, and **Check again**. |
| Claude Desktop | No | Always | "Installed", or "Not installed. Only Start in Claude Desktop needs it." with a **Download** link. |
| GitHub CLI | No | Always | Shows only when Dev tools are on. "Signed in to GitHub", "Not signed in" or "Not installed", with a link to install `gh`. The hint says that people who write no code can turn off Dev tools in Settings → You. |
| Schedule | No | Always | "Weekdays at 8am, 10am, 12pm, 2pm and 4pm" and **Set it up**, or the schedule summary when it is installed. |
| Ready | — | — | All steps in one list. **Open TodoHub** is on when the 3 needed steps pass. |

On start, the pane opens on the first needed step that does not pass.

## Backend

### `GET /api/setup`

Returns the state of each step:

```json
{
  "linear": {"state": "ok", "viewer_name": "Alex Kim", "error": null},
  "team_key": "ENG",
  "claude_code": {"path": "~/.local/bin/claude", "signed_in": true, "email": "alex@example.com", "org": "Example Inc."},
  "claude_desktop": false,
  "gh": {"needed": true, "state": "missing"}
}
```

- `linear.state` is one of:
  - `ok`: Linear accepts the key.
  - `missing`: there is no key.
  - `refused`: Linear refuses the key.
  - `unreachable`: Linear cannot be reached. `error` holds the reason.
- The Linear client raises a new `LinearAuthError` (a kind of `LinearError`) when Linear refuses the key: HTTP 401, or a GraphQL error with the code `AUTHENTICATION_ERROR`. Other errors stay `LinearError`. The 401 text says "Linear rejected the API key (401). Quit and reopen TodoHub to paste a new one.", because the app shows it too.
- `team_key` is the saved team, or `""`.
- `gh.state` is `ok`, `signed_out` or `missing`, and `null` when Dev tools are off.
- The teams for the select come from `GET /api/teams`, after the key is saved. The schedule comes from `GET /api/settings`, which works without a key. Both endpoints exist.
- The Claude Code, Claude Desktop and gh checks run at the same time as the Linear check, so a start waits for the slowest one. The timeouts are Linear's client timeout (30 s), 15 s for Claude Code, 10 s for gh and 3 s for Claude Desktop.

### `PUT /api/setup/linear-key`

The body is `{"key": "lin_api_…"}`. The backend asks Linear for the viewer with this key. When Linear accepts it, the backend saves the key in the Keychain and forgets the cached team data. When Linear refuses it, the reply is 400 with the text in "Error texts", and nothing is saved. When Linear cannot be reached, the reply is 502, and nothing is saved. The key never goes in a log or in a reply.

### `POST /api/setup/claude-login`

Writes a `.command` script that runs `claude auth login`, and opens it in Terminal. It reuses `claude_code.write_script` and `open_script`, as Start in Claude Code does.

### One way to ask each question

The checks move out of `cli check` into functions that the CLI and the API share:

- **Find Claude Code:** on the PATH that sweeps use (`~/.local/bin`, `/opt/homebrew/bin` and the others in `EXTRA_PATH`). `claude_code.start_command` already finds it this way; it uses the shared function.
- **Claude Code sign-in:** `claude auth status --json` gives `loggedIn`, `email` and `orgName`. `claude_code.account_email` uses the same call.
- **gh:** `gh auth token`, on the sweeps' PATH. It reads the sign-in stored on this Mac and does not check it with GitHub (gh may refresh an expiring token); the token itself goes nowhere. "Not installed" when the command does not run.

`cli check` prints the same results as today. One line is shorter: "GitHub (gh): not signed in" no longer repeats gh's own message. A revoked GitHub sign-in now shows as signed in; the sweep still reports it when it uses gh.

### What does not change

The team uses `PUT /api/settings/linear`. The schedule uses `POST /api/settings/schedule/install`. Claude Desktop uses `claude_desktop.is_installed()`.

## App

- A new `app/src/setup.ts` draws the rail and the step pane with the app's own styles (`set-input`, `set-select`, `ghost`, `primary`, `link-btn`).
- `start()` in `main.ts` reads `GET /api/setup` after `waitForBackend()`. When the setup must show, it draws the setup and stops there. **Open TodoHub** reloads the page, so `start()` runs again and loads the app.
- The step pane scrolls inside the panel, so **Back** and **Continue** stay in view in a 760×520 window.
- The status icons are drawn as SVG: a ring (to do), a dashed ring (can wait), a green tick (passes), an amber mark (needs a fix) and a red cross (failed).
- Every control works with the keyboard. **Continue** that is off says why in its title.

## Docs

- README, "Install": step 4 becomes "Open TodoHub and follow the setup." The command-line steps stay for a checkout, under "Build from source".
- `docs/guide.md`: the setup section describes the setup screen.

## Error texts

| Case | Text |
|---|---|
| Linear refuses the key | "Linear did not accept this key. Copy it again from Linear: the whole key starts with lin_api_." |
| A key that is not a key (spaces, line breaks, over 200 characters) | "This is not a Linear key. Copy it again from Linear: the whole key starts with lin_api_." |
| Linear cannot be reached when the key is saved | "Could not check the key with Linear: `<reason>`." |
| There is no saved key | "No Linear API key. Open TodoHub to paste one, or run `todohub set-linear-key`." |
| The Keychain does not save the key | "The Keychain did not save the key: `<reason>`. Try again, and choose Always Allow if macOS asks." |
| Claude Code not found | "Not found on this Mac." |
| Claude Code not signed in | "Installed, but not signed in." |
| Terminal does not open | "Could not open the start script: `<reason>`." (the text that Start in Claude Code shows today) |

## Tests

Backend, with a fake Linear and a fake Keychain:

- `GET /api/setup` with no key, a refused key, a good key, and Linear unreachable (the setup does not show).
- `team_key` empty and set.
- Claude Code not found, found and not signed in, found and signed in.
- `gh` needed and not needed (Dev tools off).
- `PUT /api/setup/linear-key`: a good key is saved; a refused key is not saved and gives 400; the reply never holds the key.
- `cli check` prints the same lines (and the shorter gh line).

App:

- `tsc` and the vite build.
- A Chromium and WebKit check with a fake backend, at 1120×800 and 760×520, for these states: first open, wrong key, halfway and all done.

## Assumptions

- The workspace lets members make personal API keys. Linear lets an admin turn this off; then a member cannot set up TodoHub at all.
- A key limited to some permissions or teams passes the check but can fail later, for example on Approve. The check reads; it does not write.
- The bundled app can save the key in the Keychain with one macOS prompt at most.
- `claude auth login` works in Terminal for a Claude Enterprise account. If it needs `--sso`, part 4 adds a choice.
- A user who quits after the team step, before Claude Code passes, sees the app at the next start and not the setup. The sweep then shows its own Claude Code error.

## Not checked

- The real Keychain prompt when the app saves the key.
- `claude auth login` on an Enterprise account.
- Whether the workspace lets members make API keys.
