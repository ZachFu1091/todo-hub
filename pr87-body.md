<!-- claude-projects-attribution: {"github_login":"ZachFu1091"} -->
_Requested by **Zach** · [project thread](https://claude.ai/code/project/chan_01SbTpLqoqqskGd9yN4PW4yY?thread=cmsg_01SbTpLqoqqskGd9yN4PW4yYHpBz9QW76SAJBaMAdYzB2s)_

## Problem

To start using TodoHub today, you need Terminal for three things:

- **Claude Code.** Every sweep runs it, and TodoHub doesn't include it. You have to install it, keep it new enough, and sign in to the right claude.ai account. If it's too old or on the wrong account, sources just say "Not reported by the sweep", with no reason.
- **The Linear key.** It can only be set with `todohub set-linear-key`.
- **`todohub init`.** The README says to run it first.

![Before: sources fail with no reason](https://raw.githubusercontent.com/ZachFu1091/todo-hub/pr-shots-claude-setup/claude-setup/before-sources.png)

## Fix

- **Settings → Claude Code** checks Claude Code and shows one button for what's wrong: **Install**, **Update**, **Sign in**, or **Switch account**. When it's ready, it shows the account and **Show connectors**, the claude.ai connectors a sweep loads.
- **Settings → Linear** takes the key. It checks the key with Linear, saves it to the Keychain, then shows the team picker. If you have one team, it picks it for you.
- **No `init` step.** The app already makes its own folder. The README now says just open the app.
- While something is missing, a banner on every page links to the fix.
- **Terminal still works.** Each step also shows the matching command, and `todohub check` prints the same fix. The app and Terminal share the same code, so they never disagree.

| Not installed | Signing in | Ready |
|---|---|---|
| ![](https://raw.githubusercontent.com/ZachFu1091/todo-hub/pr-shots-claude-setup/claude-setup/missing.png) | ![](https://raw.githubusercontent.com/ZachFu1091/todo-hub/pr-shots-claude-setup/claude-setup/signin.png) | ![](https://raw.githubusercontent.com/ZachFu1091/todo-hub/pr-shots-claude-setup/claude-setup/ready.png) |

## Why it works

- It asks Claude Code directly. `claude --help` shows if `--restricted` is there, so an old version gets caught. `claude auth status` gives the account, so a wrong one shows.
- **Show connectors** starts Claude Code the same way a sweep does, so it lists exactly what a sweep can read. It makes no model call.
- Nothing runs on its own. Each step runs only when you click, and you can cancel it.

## Not in this PR

The app isn't signed, so the first `xattr` step in the README still needs Terminal.

## Testing

27 new tests. All 597 backend tests pass. `tsc` and `vite build` are clean.

Tried on a Mac (Claude Code 2.1.346), in throwaway folders so the real install and login weren't touched:

- `todohub check` on an empty folder: it made its own folder and showed the signed-in account. No `init` needed.
- `/api/claude` and **Show connectors**: ready, with Gmail, Calendar, Grain, Slack and HubSpot listed (2 s).
- **Install** into an empty home: it worked. A failed download now fails the step.
- **Cancel** during install: everything stopped, nothing left running or installed.
- **Sign in** while signed out: the sign-in link showed in under a second.

Not tried yet: the app window itself on the Mac (its Rust was too old to build it), and finishing a real sign-in.

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01VUfzLmeAhA2kD4rweR8Etd
