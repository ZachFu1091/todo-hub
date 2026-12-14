<!-- claude-projects-attribution: {"github_login":"ZachFu1091"} -->
_Requested by **Zach** · [project thread](https://claude.ai/code/project/chan_01SbTpLqoqqskGd9yN4PW4yY?thread=cmsg_01SbTpLqoqqskGd9yN4PW4yYBi1nKp1LuH8dECzhNiuQeV)_

On a new setup, most sources failed every sweep, and the app never said why. Each fix below turns a silent failure into a message that says what to do.

Versions (from install dates; the logs don't record them): problem 1 ran Claude Code 2.1.221, the only older version on the Mac. Problem 2 ran Claude Code 2.1.345. TodoHub was 0.18 or 0.19; it updated around then.

## 1. Every source said "Not reported by the sweep."

<img src="https://raw.githubusercontent.com/ZachFu1091/todo-hub/pr-screenshots/sources-card.png" width="560"> <img src="https://raw.githubusercontent.com/ZachFu1091/todo-hub/pr-screenshots/sidebar.png" width="180">

**Problem:** My Claude Code was too old for `--restricted`. It exited at once, and TodoHub gave every source the same "Not reported by the sweep."

**Log** (`sweep-20261209-084426-528667.log` and `sweep-20261209-084458-751193.log`): stderr `error: unknown option '--restricted'`. Nothing under `--- claude.ai connectors ---`, since Claude Code quit before fetching.

**Fix:** When Claude Code returns no result, each unreported source shows "The sweep stopped before reading this source." and the error. For an unknown option, the error leads with "Your Claude Code is too old for TodoHub. In Terminal, run `claude update`."

**Why it works:** The error was already captured. Now the sources show it instead of a generic line.

## 2. Gmail and Calendar were skipped with no error

**Problem:** Claude Code was signed in to another claude.ai account, so it loaded no Gmail or Calendar tools. Claude had nothing to call, so it never reported those sources. For Calendar it tried Composio instead, which the sweep blocks.

**Log** (`sweep-20261213-162543-009364.log`, wrong account):
```
[claudeai-mcp] Fetching from https://api.anthropic.com/v1/mcp_servers?limit=1000&include_additional_installs=true
[claudeai-mcp] Fetched 9 servers
```
After `/logout` and `/login` (`sweep-20261213-165305-844772.log`): `Fetched 29 servers`, and Gmail and Calendar worked. The fetch succeeded both times, so nothing flagged the missing connectors.

**Fix:** Before each sweep, a start-up check lists the tools Claude Code loads (a few seconds, no model call). A source whose connector isn't loaded fails with: run `claude`, then `/mcp`; if it's missing, `/logout` and `/login`. If the connector loaded but none of its allowed tools exist, the message says to pick its tools again instead. The sweep skips that source. During a connector outage the check skips nothing, and the sweep reports the outage as before.

**Why it works:** The check uses the sweep's own command, so it sees exactly the tools the sweep would get.

## 3. The Linear key could not be saved

<img src="https://raw.githubusercontent.com/ZachFu1091/todo-hub/pr-screenshots/linear-row.png" width="600">

**Problem:** `set-linear-key` refuses a key until a team is set (`No Linear team with key ''`). But Settings → Linear can't list teams until a key is saved. So neither path works. (No sweep log: this is the CLI.)

**Fix:** `set-linear-key` always saves a valid key. If no team is set, or the set team isn't in the key's workspace, it lists the teams to pick from.

**Why it works:** Listing teams only needs a valid key, not a team.

## 4. The error names a command that isn't installed

<img src="https://raw.githubusercontent.com/ZachFu1091/todo-hub/pr-screenshots/linear-key-toast.png" width="600">

**Problem:** The missing-key and rejected-key messages say to run `todohub set-linear-key`. The app install doesn't put `todohub` on PATH, so that fails with `command not found`.

**Fix:** Both messages now give this install's real command, for example `/Applications/TodoHub.app/Contents/MacOS/todohub-backend cli set-linear-key`.

## Tests

`uv run pytest`: 583 passed. New tests cover each fix, including the outage and tool-name cases.

## Open question

The check adds one Claude Code start per sweep (two with `restricted = false`). Happy to merge it with the existing start-up check if you prefer.

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01VUfzLokBuVxYa1m4D7TR3s
