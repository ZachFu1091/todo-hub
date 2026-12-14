// A field like a select whose menu has a filter box: the client and project fields.
import { h, svg } from "./dom";

/** A pinned row that does something instead of picking a value ("New project…"). */
export type PickAction = { label: string; run: (typed: string, pick: (v: string) => void) => void };
export type PickGroup = { head: string; values: string[] };

let ids = 0, closeOpen: (() => void) | null = null;
const LIST_MAX = 264;          // px: about nine rows and two group heads

/** Closes the open menu: a re-render takes its face away. */
export function closePicker() { closeOpen?.(); }

/** The face reads like a select. A click (or a key that clicks it) opens a menu under it: a filter box
 *  that matches any part of a name, the groups, then the pinned rows under the scroll. ↑↓ move, ↵ picks,
 *  esc or Tab closes and saves nothing, 1–9 pick a row while the filter is empty. After a pick the
 *  focus goes back to the face. The face keeps its own value, so it works in cards that are not
 *  re-rendered. The menu lives in the body, so a scrolling pane does not cut it off. */
export function picker(o: {
  name: string;                                   // "Client": the face's label, and "Filter clients…"
  value: string | null;
  text: (v: string | null) => string;             // what a value shows, in the face and in the rows
  groups: () => PickGroup[];
  pinned: (typed: string) => (string | null | PickAction)[];
  onPick: (v: string | null) => void;
  focusKey?: string;
  paneKey: string;                                // data-pane, for the key that opens it
  key: string;                                    // that key, for the tooltip
}): HTMLButtonElement {
  const id = `pick${++ids}`, noun = o.name.toLowerCase();
  let cur = o.value, menu: HTMLElement | null = null, active = -1, up = false, leads = new Set<string>();
  let rows: { el: HTMLElement; item: string | null | PickAction; pinned: boolean }[] = [];
  const isAction = (x: string | null | PickAction): x is PickAction => typeof x === "object" && x !== null;

  const face = h("button", {
    type: "button", class: "pick-face", "aria-haspopup": "listbox", "aria-expanded": "false",
    "data-focus": o.focusKey, "data-pane": o.paneKey,
    onmousedown: (e: Event) => { if (menu) e.preventDefault(); },       // the filter keeps the focus, so this click closes
    onclick: () => (menu ? close(true) : open()),
  });
  const filter = h("input", {
    type: "text", class: "pick-filter", role: "combobox", "aria-expanded": "true", "aria-autocomplete": "list",
    "aria-controls": `${id}-list`, "aria-label": `Filter ${noun}s`, placeholder: `Filter ${noun}s…`, autocomplete: "off",
    oninput: () => fill(), onkeydown: keys,
    onblur: () => setTimeout(() => { if (menu && document.activeElement !== filter) close(false); }, 0),
  });
  filter.spellcheck = false;
  filter.setAttribute("autocorrect", "off");
  const list = h("div", { class: "pick-list" });
  const pins = h("div", { class: "pick-pinned", role: "group" });

  function paint() {
    const text = o.text(cur);
    face.replaceChildren(h("span", { class: "v" }, text), chevron());
    face.title = `${o.name}: ${text} (${o.key})`;
    face.setAttribute("aria-label", `${o.name}: ${text}`);
    face.classList.toggle("quiet-empty", cur === null);
  }
  paint();

  function open() {
    if (menu) return;
    filter.value = "";
    // A click in the menu (a head, the scrollbar, the footer) must not blur the filter and close it.
    menu = h("div", { class: "pick-menu", onmousedown: (e: Event) => { if (e.target !== filter) e.preventDefault(); } }, filter,
      h("div", { id: `${id}-list`, role: "listbox", "aria-label": `${o.name}s` }, list, pins),
      h("div", { class: "pick-foot", "aria-hidden": "true" },
        h("span", {}, h("kbd", {}, "↑↓"), " move"), h("span", {}, h("kbd", {}, "↵"), " pick"), h("span", {}, h("kbd", {}, "esc"), " close")));
    face.scrollIntoView({ block: "nearest" });       // ⇧P can open a field below the fold (a narrow page)
    // A digit that starts a name types into the filter; the other digits pick a row.
    leads = new Set(o.groups().flatMap((g) => g.values.map((v) => o.text(v)[0])).filter((c) => /\d/.test(c)));
    document.body.append(menu);
    closeOpen = closeThis;
    face.closest("label")?.addEventListener("mousedown", hold);
    face.setAttribute("aria-expanded", "true");
    fill(true);
    place();
    filter.focus({ preventScroll: true });
    addEventListener("scroll", onScroll, true);
    addEventListener("resize", onResize);
  }

  function fill(first = false) {
    const typed = filter.value.trim(), q = typed.toLowerCase();
    rows = [];
    // In each group, names that start with the text come first, then words that do, then the rest.
    const rank = (v: string) => { const t = o.text(v).toLowerCase(); return t.startsWith(q) ? 0 : t.includes(` ${q}`) ? 1 : t.includes(q) ? 2 : 3; };
    const groups = o.groups()
      .map((g) => ({ head: g.head, values: q ? g.values.map((v) => [rank(v), v] as const).filter(([r]) => r < 3)
        .sort((a, b) => a[0] - b[0]).map(([, v]) => v) : g.values }))
      .filter((g) => g.values.length);
    list.replaceChildren(...groups.map((g, n) => h("div", { role: "group", "aria-labelledby": `${id}-g${n}` },
      h("div", { class: "pick-head", id: `${id}-g${n}` }, g.head), ...g.values.map((v) => row(v, q, false)))));
    if (!rows.length) list.append(h("div", { class: "pick-empty" }, `No ${noun} has “${typed}”.`));
    const found = rows.length;
    pins.replaceChildren(...o.pinned(typed).map((p) => row(p, "", true)));
    // A filter that finds nothing picks nothing on ↵: a typo must not clear the field.
    setActive(q ? (found ? 0 : -1) : Math.max(0, rows.findIndex((r) => r.item === cur)), first);
  }

  function row(item: string | null | PickAction, q: string, pinned: boolean): HTMLElement {
    const n = rows.length, text = isAction(item) ? item.label : o.text(item), on = !isAction(item) && item === cur;
    const at = q ? text.toLowerCase().indexOf(q) : -1;
    const el = h("div", { id: `${id}-o${n}`, role: "option", class: "pick-row", "aria-selected": String(on),
      onmousemove: () => { if (active !== n) setActive(n); },
      onclick: () => choose(n) },
      at < 0 ? h("span", { class: "v", title: text }, text)
        : h("span", { class: "v", title: text }, text.slice(0, at), h("mark", {}, text.slice(at, at + q.length)), text.slice(at + q.length)),
      on ? h("span", { class: "check" }, "✓") : "",
      !q && !pinned && n < 9 && !leads.has(String(n + 1)) ? h("kbd", {}, String(n + 1)) : "");
    rows.push({ el, item, pinned });
    return el;
  }

  function setActive(n: number, center = false) {
    active = n;
    rows.forEach((r, i) => r.el.classList.toggle("active", i === n));
    const el = rows[n]?.el;
    if (!el) return filter.removeAttribute("aria-activedescendant");
    filter.setAttribute("aria-activedescendant", el.id);
    if (!list.contains(el)) return;
    const top = el.offsetTop, bottom = top + el.offsetHeight;
    if (center) list.scrollTop = top - (list.clientHeight - el.offsetHeight) / 2;
    else if (top < list.scrollTop) list.scrollTop = top;
    else if (bottom > list.scrollTop + list.clientHeight) list.scrollTop = bottom - list.clientHeight;
  }

  function keys(e: KeyboardEvent) {
    if (e.isComposing) return;
    const step = ({ ArrowDown: 1, ArrowUp: -1, PageDown: 8, PageUp: -8 } as Record<string, number>)[e.key];
    if (step) setActive(Math.max(0, Math.min(rows.length - 1, active + step)));
    else if (e.key === "Enter") { if (rows[active]) choose(active); }
    else if (e.key === "Escape" || e.key === "Tab") close(true);
    else if (/^[1-9]$/.test(e.key) && !filter.value && !leads.has(e.key)) { const n = Number(e.key) - 1; if (rows[n] && !rows[n].pinned) choose(n); }
    else return;
    e.preventDefault();
    e.stopPropagation();       // the page keys (↑↓ in a list, esc) must not act too
  }

  function choose(n: number) {
    const item = rows[n].item, typed = filter.value.trim();
    close(true);
    if (isAction(item)) item.run(typed, pick);
    else pick(item);
  }

  function pick(v: string | null) {
    if (v === cur) return;
    cur = v;
    paint();
    o.onPick(v);
  }

  /** Under the face, or above it when there is more room there; the list shrinks to fit the window. */
  function place() {
    if (!menu) return;
    const f = face.getBoundingClientRect(), below = innerHeight - f.bottom - 12, above = f.top - 12;
    list.style.maxHeight = `${LIST_MAX}px`;
    const natural = menu.offsetHeight;
    up = natural > below && above > below;
    list.style.maxHeight = `${Math.max(96, Math.min(LIST_MAX, (up ? above : below) - (natural - list.offsetHeight)))}px`;
    move();
    if (rows[active]) setActive(active, true);
  }

  /** Follows the face when the page scrolls; closes when the face leaves the window. */
  function move() {
    if (!menu) return;
    const f = face.getBoundingClientRect();
    if (!face.isConnected || f.bottom < 0 || f.top > innerHeight) return close(true);
    menu.style.left = `${Math.max(8, Math.min(f.left, innerWidth - menu.offsetWidth - 8))}px`;
    menu.style.top = `${up ? Math.max(8, f.top - 4 - menu.offsetHeight) : f.bottom + 4}px`;
  }

  const onScroll = (e: Event) => { if (!menu?.contains(e.target as Node)) move(); };
  const onResize = () => close(true);
  const closeThis = () => close(false);
  const hold = (e: Event) => e.preventDefault();       // a click on the field's label closes the menu, as on the face

  function close(refocus: boolean) {
    if (!menu) return;
    menu.remove();
    menu = null;
    if (closeOpen === closeThis) closeOpen = null;       // another picker's menu may be open already
    rows = [];
    face.closest("label")?.removeEventListener("mousedown", hold);
    removeEventListener("scroll", onScroll, true);
    removeEventListener("resize", onResize);
    face.setAttribute("aria-expanded", "false");
    if (!refocus) return;
    const back = face.isConnected ? face
      : o.focusKey ? document.querySelector<HTMLElement>(`[data-focus="${CSS.escape(o.focusKey)}"]`) : null;   // its copy after a re-render
    back?.focus({ preventScroll: true });
  }

  return face;
}

/** The up-down chevron of a macOS select. */
function chevron(): SVGElement {
  return svg("svg", { class: "pick-chev", width: 8, height: 12, viewBox: "0 0 8 12", "aria-hidden": "true" },
    svg("path", { d: "M1 4.5 4 1.5 7 4.5M1 7.5 4 10.5 7 7.5", fill: "none", stroke: "currentColor",
      "stroke-width": 1.5, "stroke-linecap": "round", "stroke-linejoin": "round" }));
}
