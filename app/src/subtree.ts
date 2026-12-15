// The list's sub-issue tree without the DOM, so node --test can check it (app/test/subtree.test.ts).
// It imports nothing: Node runs it as it is.

export interface Item { id: string; parent: { id: string } | null }
export interface Row<T> { item: T; depth: number; under: number }

/** The items whose parent is not among ``items`` (the top rows), and the children of each item. */
export function forest<T extends Item>(items: T[]): { top: T[]; kids: Map<string, T[]> } {
  const ids = new Set(items.map((i) => i.id));
  const top: T[] = [];
  const kids = new Map<string, T[]>();
  for (const i of items) {
    if (i.parent && ids.has(i.parent.id)) kids.set(i.parent.id, [...(kids.get(i.parent.id) ?? []), i]);
    else top.push(i);
  }
  return { top, kids };
}

/** ``top`` as rows, each followed by its children at every depth, siblings in ``order``. The rows
 *  under a folded row are left out; ``under`` counts every row below one, shown or not. */
export function flatten<T extends Item>(top: T[], kids: Map<string, T[]>, order: (a: T, b: T) => number,
  folded: Set<string>): Row<T>[] {
  const rows: Row<T>[] = [];
  const walk = (i: T, depth: number): number => {
    const row = { item: i, depth, under: 0 };
    rows.push(row);
    const at = rows.length;
    for (const k of [...(kids.get(i.id) ?? [])].sort(order)) row.under += 1 + walk(k, depth + 1);
    if (folded.has(i.id)) rows.length = at;
    return row.under;
  };
  for (const i of [...top].sort(order)) walk(i, 0);
  return rows;
}
