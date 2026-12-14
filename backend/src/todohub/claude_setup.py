"""Get Claude Code ready from the app: is it installed, new enough and signed in, and the one step that fixes it.

Every sweep runs ``claude``. TodoHub doesn't bundle it, so without this a new user needs Terminal to install it,
sign in and see which claude.ai connectors it loads. ``status`` says where Claude Code stands; ``Jobs`` runs the
step that fixes it (install, update, sign in) in the background, one at a time, and keeps its output for the app.

Each step runs only on a click in the app. The install is Anthropic's own installer (``claude.ai/install.sh``),
which puts ``claude`` in ``~/.local/bin`` without sudo. Signing in is ``claude auth login``: it opens the browser
and waits for the sign-in to finish. When the browser shows a code instead, the app sends it to the waiting
command."""

from __future__ import annotations

import json
import re
import shutil
import subprocess
import threading
import time
from collections import deque
from pathlib import Path
from typing import Callable

from .config import Settings
from .sweep import _env

INSTALL_URL = "https://claude.ai/install.sh"
QUICK_SECONDS = 15
JOB_SECONDS = 600           # an install downloads ~100 MB; sign-in waits for you in the browser
_URL = re.compile(r"https://\S+")


def find(settings: Settings) -> str | None:
    """The ``claude`` that sweeps run, found on the sweeps' PATH, or None."""
    found = shutil.which(settings.claude_path, path=_env()["PATH"])
    if found:
        return found
    path = Path(settings.claude_path).expanduser()
    return str(path) if path.is_absolute() and path.exists() else None


def status(settings: Settings, run: Callable[..., subprocess.CompletedProcess] = subprocess.run) -> dict:
    """Where Claude Code stands. ``state`` is one of:

    - ``missing``: no ``claude`` on the sweeps' PATH.
    - ``old``: it has no ``--restricted``, which sweeps use (only when ``sweep.restricted`` is on).
    - ``signed_out``: not signed in.
    - ``not_claude_ai``: signed in with an API key or a cloud provider, so it gets no claude.ai connectors.
    - ``ready``.
    """
    out: dict = {"state": "missing", "path": None, "version": None, "email": None, "org": None,
                 "auth_method": None, "detail": None}
    path = find(settings)
    if not path:
        return out
    out["path"] = path

    def text(*args: str) -> str:
        try:
            proc = run([path, *args], env=_env(), capture_output=True, text=True, timeout=QUICK_SECONDS)
            return proc.stdout or ""
        except (OSError, subprocess.SubprocessError):
            return ""

    version = text("--version").split()
    out["version"] = version[0] if version else None
    if settings.restricted and "--restricted" not in text("--help"):
        out["state"] = "old"
        return out
    try:
        auth = json.loads(text("auth", "status", "--json") or "{}")
    except ValueError:
        auth = {}
    out["auth_method"] = auth.get("authMethod")
    out["email"] = auth.get("email")
    out["org"] = auth.get("orgName")
    if not auth.get("loggedIn"):
        out["state"] = "signed_out"
    elif auth.get("authMethod") not in (None, "claude.ai"):
        out["state"] = "not_claude_ai"
        out["detail"] = (f"Claude Code uses {auth.get('authMethod')}, so it can't load your claude.ai connectors. "
                         "Switch account and sign in with your claude.ai account.")
    else:
        out["state"] = "ready"
    return out


def install_command(settings: Settings, state: str) -> list[str]:
    """Install when it's missing; else update the one the sweeps run."""
    if state == "missing":
        return ["/bin/bash", "-c", f"curl -fsSL {INSTALL_URL} | bash"]
    return [find(settings) or settings.claude_path, "update"]


class Jobs:
    """The one setup step running now, or the last one: what it is, its output, and how it ended."""

    def __init__(self, popen: Callable[..., subprocess.Popen] = subprocess.Popen):
        self.popen = popen
        self.lock = threading.Lock()
        self.proc: subprocess.Popen | None = None
        self.kind = ""
        self.lines: deque[str] = deque(maxlen=40)
        self.url: str | None = None
        self.exit: int | None = None
        self.started = 0.0

    def running(self) -> bool:
        return self.proc is not None and self.proc.poll() is None

    def start(self, kind: str, cmd: list[str]) -> None:
        """Start ``cmd``. Raises RuntimeError when a step runs already, or ``cmd`` can't start."""
        with self.lock:
            if self.running():
                raise RuntimeError(f"Wait for the {self.kind} to finish, or cancel it.")
            try:
                proc = self.popen(cmd, env=_env(), text=True, stdin=subprocess.PIPE, stdout=subprocess.PIPE,
                                  stderr=subprocess.STDOUT, bufsize=1)
            except OSError as exc:
                raise RuntimeError(f"Couldn't start the {kind}: {exc}") from None
            self.proc, self.kind, self.url, self.exit, self.started = proc, kind, None, None, time.time()
            self.lines.clear()
        threading.Thread(target=self._read, args=(proc,), daemon=True).start()
        threading.Timer(JOB_SECONDS, self._expire, args=(proc,)).start()

    def _read(self, proc: subprocess.Popen) -> None:
        for line in proc.stdout or []:
            line = line.rstrip()
            if not line:
                continue
            with self.lock:
                self.lines.append(line)
                found = _URL.search(line)
                if found and self.url is None:
                    self.url = found.group(0)
        code = proc.wait()
        with self.lock:
            if proc is self.proc:
                self.exit = code

    def _expire(self, proc: subprocess.Popen) -> None:
        if proc.poll() is None:
            proc.kill()

    def send(self, text: str) -> None:
        """Type ``text`` and Enter into the running step: the code that the browser shows after sign-in."""
        with self.lock:
            if not self.running() or not self.proc or not self.proc.stdin:
                raise RuntimeError("Nothing is waiting for a code. Start Sign in again.")
            self.proc.stdin.write(text.strip() + "\n")
            self.proc.stdin.flush()

    def cancel(self) -> None:
        with self.lock:
            if self.running() and self.proc:
                self.proc.kill()

    def snapshot(self) -> dict | None:
        with self.lock:
            if not self.kind:
                return None
            return {"kind": self.kind, "running": self.proc is not None and self.proc.poll() is None,
                    "exit": self.exit, "url": self.url, "output": list(self.lines)}
