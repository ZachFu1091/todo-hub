import dataclasses
import json
import time

import pytest
from fastapi.testclient import TestClient

from todohub import claude_setup, connectors
from todohub.api import create_app
from todohub.config import load_settings
from todohub.db import DB
from conftest import FakeLinear

SIGNED_IN = {"loggedIn": True, "authMethod": "claude.ai", "email": "you@example.com", "orgName": "Example"}


def fake_claude(tmp_path, help_text="--restricted  Restricted mode", auth=None):
    """A ``claude`` that answers --version, --help and auth status, and whose auth login prints a link, then waits
    for a code and says what it got."""
    auth_json = json.dumps(auth if auth is not None else SIGNED_IN)
    path = tmp_path / "claude"
    path.write_text(f"""#!/bin/sh
case "$1 $2" in
  "--version "*) echo "2.1.346 (Claude Code)" ;;
  "--help "*) echo '{help_text}' ;;
  "auth status") echo '{auth_json}' ;;
  "auth logout") echo "Logged out" ;;
  "auth login") echo "Opening browser to sign in"; echo "https://claude.ai/oauth/authorize?x=1";
                read code; echo "got $code" ;;
  "update "*) echo "Claude Code is up to date (2.1.346)" ;;
esac
""")
    path.chmod(0o755)
    return str(path)


def settings_with(claude_path, **over):
    return dataclasses.replace(load_settings(), claude_path=claude_path, **over)


def wait_done(client, seconds=5):
    end = time.time() + seconds
    while time.time() < end:
        body = client.get("/api/claude").json()
        if body["job"] and not body["job"]["running"]:
            return body
        time.sleep(0.05)
    raise AssertionError("the step did not finish")


def test_missing_when_claude_is_not_on_the_path(tmp_path):
    out = claude_setup.status(settings_with(str(tmp_path / "nope")))
    assert out["state"] == "missing" and out["path"] is None


def test_ready_with_a_claude_ai_sign_in(tmp_path):
    out = claude_setup.status(settings_with(fake_claude(tmp_path)))
    assert out | {"path": None} == {"state": "ready", "path": None, "version": "2.1.346", "email": "you@example.com",
                                     "org": "Example", "auth_method": "claude.ai", "detail": None}


def test_old_when_it_has_no_restricted_flag(tmp_path):
    claude = fake_claude(tmp_path, help_text="--print")
    assert claude_setup.status(settings_with(claude))["state"] == "old"
    assert claude_setup.status(settings_with(claude, restricted=False))["state"] == "ready"


def test_signed_out_and_api_key_sign_ins(tmp_path):
    assert claude_setup.status(settings_with(fake_claude(tmp_path, auth={"loggedIn": False})))["state"] == "signed_out"
    out = claude_setup.status(settings_with(fake_claude(tmp_path, auth={"loggedIn": True, "authMethod": "api_key"})))
    assert out["state"] == "not_claude_ai" and "claude.ai connectors" in out["detail"]


def test_install_runs_the_installer_when_missing_and_update_otherwise(tmp_path):
    s = settings_with(str(tmp_path / "nope"))
    assert claude_setup.install_command(s, "missing") == ["/bin/bash", "-c", f"curl -fsSL {claude_setup.INSTALL_URL} | bash"]
    s = settings_with(fake_claude(tmp_path))
    assert claude_setup.install_command(s, "old")[1:] == ["update"]


@pytest.fixture
def client(tmp_path):
    def make(**kw):
        s = settings_with(fake_claude(tmp_path, **kw))
        return TestClient(create_app(s, DB(s.db_path), linear_factory=FakeLinear, sweep_launcher=lambda a: None))
    return make


def test_api_update_keeps_the_output(client):
    c = client(help_text="--print")
    assert c.get("/api/claude").json()["state"] == "old"
    assert c.post("/api/claude/install").json()["job"]["kind"] == "update"
    body = wait_done(c)
    assert body["job"]["exit"] == 0 and body["job"]["output"] == ["Claude Code is up to date (2.1.346)"]


def test_api_sign_in_shows_the_link_and_takes_a_code(client):
    c = client(auth={"loggedIn": False})
    body = c.post("/api/claude/login").json()
    assert body["state"] == "signed_out" and body["job"]["kind"] == "sign-in"
    end = time.time() + 5
    while not c.get("/api/claude").json()["job"]["url"] and time.time() < end:
        time.sleep(0.05)
    assert c.get("/api/claude").json()["job"]["url"] == "https://claude.ai/oauth/authorize?x=1"
    assert c.post("/api/claude/login", params={"switch": True}).status_code == 409    # one step at a time
    assert c.post("/api/claude/login/code", json={"code": "abc#123"}).status_code == 200
    assert wait_done(c)["job"]["output"][-1] == "got abc#123"
    assert c.post("/api/claude/login/code", json={"code": "x"}).status_code == 409    # nothing waits now


def test_api_cancel_stops_the_step(client):
    c = client(auth={"loggedIn": False})
    c.post("/api/claude/login")
    c.delete("/api/claude/job")
    assert wait_done(c)["job"]["running"] is False


def test_api_connectors_lists_names_and_tool_counts(client, monkeypatch):
    found = [{"name": "Slack", "status": "connected", "tools": [{}, {}], "builtin": "slack"}]
    monkeypatch.setattr(connectors, "discover", lambda settings: found)
    assert client().get("/api/claude/connectors").json() == [
        {"name": "Slack", "status": "connected", "tools": 2, "builtin": "slack"}]


def test_api_connectors_says_why_it_failed(client, monkeypatch):
    def fail(settings):
        raise connectors.DiscoveryError("Claude Code ended without listing its tools.")
    monkeypatch.setattr(connectors, "discover", fail)
    r = client().get("/api/claude/connectors")
    assert r.status_code == 502 and "without listing" in r.json()["error"]
