<!-- claude-projects-attribution: {"github_login":"ZachFu1091"} -->
_Requested by **Zach** · [project thread](https://claude.ai/code/project/chan_01SbTpLqoqqskGd9yN4PW4yY?thread=cmsg_01SbTpLqoqqskGd9yN4PW4yYHpBz9QW76SAJBaMAdYzB2s)_

## Problem

Every sweep runs Claude Code (`claude`), and TodoHub doesn't include it. So a new user has to open Terminal to install it, sign in, and check which claude.ai connectors it loads. Two things go wrong today, and the app doesn't say why:

- **Claude Code is too old.** Old versions don't know `--restricted`, so every sweep fails.
- **Claude Code is signed in to the wrong account.** It loads only that account's connectors, so Gmail, Calendar and others never get read.

Both show up only as "Not reported by the sweep":

![Before: sources fail with no reason](https://raw.githubusercontent.com/ZachFu1091/todo-hub/pr-shots-claude-setup/claude-setup/before-sources.png)

## Fix

A new **Settings → Claude Code** card checks Claude Code and shows one button for what's wrong:

- **Not installed:** **Install Claude Code** runs Anthropic's installer. It needs no password.
- **Too old:** **Update Claude Code** runs `claude update`.
- **Not signed in, or signed in with an API key:** **Sign in** runs `claude auth login`. The browser opens. If it shows a code, you paste it in the app.
- **Ready:** shows the signed-in account, **Switch account**, and **Show connectors**, the claude.ai connectors a sweep loads.

While Claude Code isn't ready, a banner on every page links to the card.

| Not installed | Signing in | Ready |
|---|---|---|
| ![](https://raw.githubusercontent.com/ZachFu1091/todo-hub/pr-shots-claude-setup/claude-setup/missing.png) | ![](https://raw.githubusercontent.com/ZachFu1091/todo-hub/pr-shots-claude-setup/claude-setup/signin.png) | ![](https://raw.githubusercontent.com/ZachFu1091/todo-hub/pr-shots-claude-setup/claude-setup/ready.png) |

## Why it works

- It asks Claude Code directly before any sweep runs. `claude --help` tells it whether `--restricted` is there, so a version that's too old gets caught. `claude auth status` gives the signed-in account, so you can see if it's the wrong one.
- **Show connectors** starts Claude Code the same way a sweep does, so it lists exactly what a sweep can read. That makes a wrong account easy to spot. It reuses `connectors.discover` and makes no model call.
- Each step runs only when you click. Nothing runs on its own.

## Not in this PR

`todohub init` and the Linear key still need Terminal.

## Testing

10 new tests. All 580 backend tests pass. `tsc` and `vite build` are clean. Not yet tried on a Mac.

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01VUfzLmeAhA2kD4rweR8Etd
