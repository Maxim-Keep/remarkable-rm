export interface CrdtId {
  part1: number;
  part2: number;
}

export interface CrdtSequenceItem<T> {
  itemId: CrdtId;
  leftId: CrdtId;
  rightId: CrdtId;
  deletedLength: number;
  value: T;
}

const START_SENTINEL = '__start';
const END_SENTINEL = '__end';

function idKey(id: CrdtId): string {
  return `${id.part1}:${id.part2}`;
}

function isEndMarker(id: CrdtId): boolean {
  return id.part1 === 0 && id.part2 === 0;
}

/**
 * Topologically sort CRDT sequence items using Kahn's algorithm.
 * Each item has leftId and rightId that establish partial order:
 *   leftId → item → rightId
 */
function topoSort<T>(items: CrdtSequenceItem<T>[]): CrdtSequenceItem<T>[] {
  if (items.length === 0) return [];

  const itemsByKey = new Map<string, CrdtSequenceItem<T>>();
  for (const item of items) {
    itemsByKey.set(idKey(item.itemId), item);
  }

  // Build dependency graph.
  // deps[x] = set of nodes that must come before x
  const deps = new Map<string, Set<string>>();

  // Ensure sentinels are present
  deps.set(START_SENTINEL, new Set());

  const resolveLeft = (id: CrdtId): string => {
    if (isEndMarker(id) || !itemsByKey.has(idKey(id))) return START_SENTINEL;
    return idKey(id);
  };

  const resolveRight = (id: CrdtId): string => {
    if (isEndMarker(id) || !itemsByKey.has(idKey(id))) return END_SENTINEL;
    return idKey(id);
  };

  for (const item of items) {
    const key = idKey(item.itemId);
    const leftKey = resolveLeft(item.leftId);
    const rightKey = resolveRight(item.rightId);

    // item depends on its left neighbour
    if (!deps.has(key)) deps.set(key, new Set());
    deps.get(key)!.add(leftKey);

    // right neighbour depends on item
    if (!deps.has(rightKey)) deps.set(rightKey, new Set());
    deps.get(rightKey)!.add(key);
  }

  // Ensure all nodes referenced as deps are themselves in the map
  for (const [, depSet] of deps) {
    for (const dep of depSet) {
      if (!deps.has(dep)) {
        deps.set(dep, new Set());
      }
    }
  }

  // Kahn's algorithm
  const result: string[] = [];
  const inDegree = new Map<string, number>();

  for (const [node, depSet] of deps) {
    if (!inDegree.has(node)) inDegree.set(node, 0);
    for (const dep of depSet) {
      if (!inDegree.has(dep)) inDegree.set(dep, 0);
    }
    inDegree.set(node, depSet.size);
  }

  // Queue nodes with no dependencies
  const queue: string[] = [];
  for (const [node, degree] of inDegree) {
    if (degree === 0) queue.push(node);
  }

  while (queue.length > 0) {
    // Sort queue for deterministic output within same level
    queue.sort();
    const current = queue.shift()!;

    // Skip sentinels in output, stop when we reach end sentinel
    if (current === END_SENTINEL) break;
    if (current !== START_SENTINEL) {
      result.push(current);
    }

    // Reduce in-degree for all nodes that depend on current
    for (const [node, depSet] of deps) {
      if (depSet.has(current)) {
        depSet.delete(current);
        const newDegree = depSet.size;
        inDegree.set(node, newDegree);
        if (newDegree === 0) {
          queue.push(node);
        }
      }
    }
  }

  // Check for cycles
  const remaining = [...inDegree.entries()].filter(
    ([node, degree]) => degree > 0 && node !== END_SENTINEL,
  );
  if (remaining.length > 0) {
    throw new Error(
      `Cyclic dependency detected in CRDT sequence: ${remaining.map(([n]) => n).join(', ')}`,
    );
  }

  return result.filter((key) => itemsByKey.has(key)).map((key) => itemsByKey.get(key)!);
}

export class CrdtSequence<T> {
  private _items: CrdtSequenceItem<T>[] = [];

  constructor(items?: CrdtSequenceItem<T>[]) {
    if (items) {
      for (const item of items) {
        this.add(item);
      }
    }
  }

  add(item: CrdtSequenceItem<T>): void {
    const key = idKey(item.itemId);
    if (this._items.some((i) => idKey(i.itemId) === key)) {
      throw new Error(`Duplicate CRDT item ID: ${key}`);
    }
    this._items.push(item);
  }

  keys(): CrdtId[] {
    return topoSort(this._items).map((item) => item.itemId);
  }

  values(): T[] {
    return topoSort(this._items).map((item) => item.value);
  }

  get(id: CrdtId): T {
    const key = idKey(id);
    const found = this._items.find((item) => idKey(item.itemId) === key);
    if (!found) {
      throw new Error(`CRDT item not found: ${key}`);
    }
    return found.value;
  }

  sequenceItems(): CrdtSequenceItem<T>[] {
    return [...this._items];
  }
}
