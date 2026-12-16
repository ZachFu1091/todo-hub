// npm test: Node runs this TypeScript file as it is (no build step, no test package).
import { test } from "node:test";
import assert from "node:assert/strict";
import { forest, flatten } from "../src/subtree.ts";

const I = (id: string, parent: string | null = null) => ({ id, parent: parent ? { id: parent } : null });
const byId = (a: { id: string }, b: { id: string }) => a.id.localeCompare(b.id);
const show = (rows: { item: { id: string }; depth: number; under: number }[]) => rows.map((r) => `${r.item.id}@${r.depth}/${r.under}`);

// ENG-1 has ENG-2, which has ENG-3; ENG-5's parent is someone else's issue, not in the list.
const items = [I("ENG-3", "ENG-2"), I("ENG-1"), I("ENG-2", "ENG-1"), I("ENG-4", "ENG-1"), I("ENG-5", "ENG-9")];

test("a sub-issue of a sub-issue sits under its parent, one step further in", () => {
  const { top, kids } = forest(items);
  assert.deepEqual(top.map((i) => i.id), ["ENG-1", "ENG-5"]);
  assert.deepEqual(show(flatten(top, kids, byId, new Set())), ["ENG-1@0/3", "ENG-2@1/1", "ENG-3@2/0", "ENG-4@1/0", "ENG-5@0/0"]);
});

test("siblings and top rows follow the order", () => {
  const { top, kids } = forest(items);
  const back = (a: { id: string }, b: { id: string }) => b.id.localeCompare(a.id);
  assert.deepEqual(show(flatten(top, kids, back, new Set())), ["ENG-5@0/0", "ENG-1@0/3", "ENG-4@1/0", "ENG-2@1/1", "ENG-3@2/0"]);
});

test("a folded row hides every row under it and still counts them", () => {
  const { top, kids } = forest(items);
  assert.deepEqual(show(flatten(top, kids, byId, new Set(["ENG-1"]))), ["ENG-1@0/3", "ENG-5@0/0"]);
  assert.deepEqual(show(flatten(top, kids, byId, new Set(["ENG-2"]))), ["ENG-1@0/3", "ENG-2@1/1", "ENG-4@1/0", "ENG-5@0/0"]);
});
