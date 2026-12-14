// Claude Code from the app: every sweep runs it, and TodoHub doesn't bundle it. This shows whether it is installed,
// new enough and signed in to claude.ai, with the one button that fixes it (install, update, sign in), and the
// claude.ai connectors it loads. The backend runs each step (claude_setup.py); nothing here needs Terminal.
import { api, ApiError } from "./api";
import type { ClaudeConnector, ClaudeStatus } from "./api";
import { h, link } from "./dom";

const CONNECTORS_URL = "https://claude.ai/settings/connectors";

let status: ClaudeStatus | null = null;
let loadError = "";
let busy = false;                    // a click waiting on the backend
let code = "";                       // the sign-in code as typed
let found: ClaudeConnector[] | null = null;
let foundError = "";
let finding = false;
let poll: number | undefined;
let redraw: () => void = () => undefined;

/** Read Claude Code's state. While a step runs, read it again every second and a half until it ends. */
export async function loadClaude(onChange?: () => void): Promise<void> {
  if (onChange) redraw = onChange;
  try {
    status = await api.claude();
    loadError = "";
  } catch (e) {
    loadError = e instanceof ApiError ? e.message : String(e);
  }
  const running = !!status?.job?.running;
  if (running && poll === undefined) poll = window.setInterval(() => void loadClaude(), 1500);
  if (!running && poll !== undefined) { window.clearInterval(poll); poll = undefined; }
  redraw();
}

/** Claude Code is installed, new enough and signed in to claude.ai. True until the first read. */
export function claudeReady(): boolean {
  return !status || status.state === "ready";
}

async function act(call: () => Promise<ClaudeStatus>, fail: (e: unknown) => void) {
  busy = true;
  redraw();
  try {
    status = await call();
  } catch (e) {
    fail(e);
  } finally {
    busy = false;
  }
  await loadClaude();
}

async function findConnectors() {
  finding = true;
  foundError = "";
  redraw();
  try {
    found = await api.claudeConnectors();
  } catch (e) {
    foundError = e instanceof ApiError ? e.message : String(e);
  } finally {
    finding = false;
    redraw();
  }
}

const HEADLINE: Record<ClaudeStatus["state"], string> = {
  missing: "Claude Code isn't installed",
  old: "Claude Code is too old for TodoHub",
  signed_out: "Claude Code isn't signed in",
  not_claude_ai: "Claude Code isn't signed in to claude.ai",
  ready: "Claude Code is ready",
};

const WHY: Record<ClaudeStatus["state"], string> = {
  missing: "Install it here. TodoHub runs Anthropic's own installer, which needs no password.",
  old: "Your version can't run sweeps in restricted mode. Update it here.",
  signed_out: "Sign in with the claude.ai account that has your connectors (Slack, Gmail and the rest). Your browser opens.",
  not_claude_ai: "",
  ready: "",
};

/** The banner over every page but Settings, while Claude Code isn't ready. */
export function claudeBanner(openSettings: () => void): HTMLElement | "" {
  if (claudeReady()) return "";
  return h("div", { class: "banner warn cc-banner" },
    h("span", {}, `${HEADLINE[status!.state]}, so sweeps can't run.`),
    h("button", { type: "button", class: "link-btn", onclick: openSettings }, "Set it up"));
}

function jobView(s: ClaudeStatus, fail: (e: unknown) => void): Node | "" {
  const job = s.job;
  if (!job) return "";
  const signIn = job.kind === "sign-in";
  const lines = job.output.slice(-6).join("\n");
  if (job.running) {
    return h("div", { class: "cc-job" },
      h("div", { class: "set-sub" }, signIn ? "Finish signing in with your browser." : `Running the ${job.kind}…`,
        " ", h("button", { type: "button", class: "link-btn", onclick: () => void act(api.claudeCancel, fail) }, "Cancel")),
      signIn && job.url ? h("div", { class: "set-sub" }, "No browser? ", link("Open the sign-in page ↗", job.url, "link-btn")) : "",
      signIn ? h("form", { class: "set-row-inline cc-code",
        onsubmit: (e: Event) => { e.preventDefault(); const c = code; code = ""; void act(() => api.claudeCode(c), fail); } },
        h("input", { type: "text", class: "set-input", placeholder: "Paste the code if the browser shows one",
          value: code, "aria-label": "Sign-in code", oninput: (e: Event) => { code = (e.target as HTMLInputElement).value; } }),
        h("button", { type: "submit", class: "ghost small-btn", disabled: busy }, "Send code")) : "",
      !signIn && lines ? h("pre", { class: "cc-out" }, lines) : "");
  }
  if (job.exit !== 0 && job.exit !== null) {
    return h("div", { class: "cc-job" },
      h("div", { class: "set-sub bad" }, `The ${job.kind} didn't finish (exit ${job.exit}).`),
      lines ? h("pre", { class: "cc-out" }, lines) : "");
  }
  return "";
}

/** Settings → Claude Code. */
export function claudeCard(fail: (e: unknown) => void): (Node | string)[] {
  if (!status) return [h("p", { class: "set-sub" }, loadError ? `Couldn't check Claude Code: ${loadError}` : "Checking…")];
  const s = status;
  const running = !!s.job?.running;
  const button = (label: string, call: () => Promise<ClaudeStatus>) =>
    h("button", { type: "button", class: "primary small-btn", disabled: busy || running, onclick: () => void act(call, fail) }, label);
  const action = s.state === "missing" ? button("Install Claude Code", api.claudeInstall)
    : s.state === "old" ? button("Update Claude Code", api.claudeInstall)
    : s.state === "signed_out" ? button("Sign in", () => api.claudeLogin(false))
    : s.state === "not_claude_ai" ? button("Switch account", () => api.claudeLogin(true)) : "";
  const who = s.email ? `${s.email}${s.org ? ` · ${s.org}` : ""}` : "";
  const out: (Node | string)[] = [
    h("div", { class: `cc-state cc-${s.state}` },
      h("div", { class: "set-src-name" }, HEADLINE[s.state], s.version ? h("small", {}, `v${s.version}`) : ""),
      h("div", { class: s.state === "ready" ? "set-sub" : "set-sub bad" },
        s.state === "ready" ? `Signed in as ${who || "your claude.ai account"}.` : s.detail || WHY[s.state])),
    jobView(s, fail),
    h("div", { class: "set-btns" }, action,
      s.state === "ready" ? h("button", { type: "button", class: "ghost small-btn", disabled: busy || running,
        title: "Sign out, then sign in with another claude.ai account",
        onclick: () => void act(() => api.claudeLogin(true), fail) }, "Switch account") : "",
      s.state === "ready" ? h("button", { type: "button", class: "ghost small-btn", disabled: finding || running,
        onclick: () => void findConnectors() }, finding ? "Checking…" : found ? "Check connectors again" : "Show connectors") : "",
      h("button", { type: "button", class: "link-btn", disabled: busy || running, onclick: () => void loadClaude() }, "Check again")),
  ];
  if (s.state === "ready" && (found || foundError)) {
    out.push(foundError ? h("p", { class: "set-sub bad" }, `Couldn't list the connectors: ${foundError}`)
      : h("div", { class: "cc-connectors" },
        h("div", { class: "set-sub" }, found!.length
          ? "The claude.ai connectors Claude Code loads for a sweep:"
          : "Claude Code loads no claude.ai connectors. Connect them in claude.ai, with the account above."),
        h("ul", {}, ...found!.map((c) => h("li", {}, h("b", {}, c.name),
          h("span", { class: "muted" }, ` · ${c.tools} tools${c.status && c.status !== "connected" ? ` · ${c.status}` : ""}`)))),
        h("div", { class: "set-sub" }, "One missing? ", link("Connect it in claude.ai ↗", CONNECTORS_URL, "link-btn"),
          " Then check again. Still missing? Switch account: Claude Code may be signed in to another account.")));
  }
  return out;
}
