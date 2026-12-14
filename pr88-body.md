<!-- claude-projects-attribution: {"github_login":"ZachFu1091"} -->
_Requested by **Zach** · [project thread](https://claude.ai/code/project/chan_01SbTpLqoqqskGd9yN4PW4yY?thread=cmsg_01SbTpLqoqqskGd9yN4PW4yYBi1nKp1LuH8dECzhNiuQeV)_

On a new setup, most sources failed every sweep, and the app never said why. Each fix below turns a silent failure into a message that says what to do.

## 1. Every source said "Not reported by the sweep."

<img src="https://raw.githubusercontent.com/ZachFu1091/todo-hub/pr-screenshots/sources-card.png" width="560"> <img src="https://raw.githubusercontent.com/ZachFu1091/todo-hub/pr-screenshots/sidebar.png" width="180">

**Problem:** My Claude Code was too old for `--restricted`. It exited at once with `error: unknown option '--restricted'`. TodoHub only logged that, and gave every source the same "Not reported by the sweep."

**Fix:** When Claude Code exits without a result, each source now shows its error. For an unknown option, it adds "run `claude update`".

**Why it works:** The error was already captured in the run. Now the sources show it instead of a generic line.

## 2. Gmail and Calendar were skipped with no error

**Problem:** Claude Code was signed in to another claude.ai account, so it loaded no Gmail or Calendar tools. Claude had nothing to call, so it never reported those sources. For Calendar it tried Composio instead, which the sweep blocks.

**Fix:** Before each sweep, a start-up check lists the tools Claude Code loads (a few seconds, no model call). A source with none of its tools fails with: run `claude`, then `/mcp`; if it's missing, `/logout` and `/login`. The sweep skips that source.

**Why it works:** The check uses the same command as the sweep, so it sees exactly what the sweep would get.

## 3. The Linear key could not be saved

<img src="https://raw.githubusercontent.com/ZachFu1091/todo-hub/pr-screenshots/linear-row.png" width="600">

**Problem:** `set-linear-key` refuses a key until a team is set (`No Linear team with key ''`). But Settings → Linear can't list teams until a key is saved. So neither path works.

**Fix:** With no team set, `set-linear-key` checks the key, saves it, and lists your teams to pick from.

**Why it works:** Listing teams only needs a valid key, not a team.

## 4. The error names a command that isn't installed

<img src="https://raw.githubusercontent.com/ZachFu1091/todo-hub/pr-screenshots/linear-key-toast.png" width="600">

**Problem:** The message says to run `todohub set-linear-key`. The app install doesn't put `todohub` on PATH, so that fails with `command not found`.

**Fix:** The message now gives the app's full path: `/Applications/TodoHub.app/Contents/MacOS/todohub-backend cli set-linear-key`.

## Tests

`uv run pytest`: 574 passed. New tests cover each fix.

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01VUfzLokBuVxYa1m4D7TR3s
