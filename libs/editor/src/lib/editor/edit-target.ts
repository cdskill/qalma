import { Signal, signal, WritableSignal } from '@angular/core';
import {
  Mark,
  type Node as DocumentNode,
  type ResolvedPos,
} from 'prosemirror-model';
import { EditorState, TextSelection, Transaction } from 'prosemirror-state';

export interface QalmaTextRange {
  readonly from: number;
  readonly to: number;
}

export type QalmaTargetStatus = 'active' | 'conflict' | 'applied' | 'released';

/** Local, single-use handle. Release it when cancelling a pending operation. */
export interface QalmaEditTarget {
  readonly text: string;
  readonly status: Signal<QalmaTargetStatus>;
  release(): void;
}

interface TrackedRange {
  from: number;
  to: number;
  readonly marks: readonly Mark[] | null;
  readonly status: WritableSignal<QalmaTargetStatus>;
}

function validPosition(doc: DocumentNode, pos: number): boolean {
  if (!Number.isSafeInteger(pos) || pos < 0 || pos > doc.content.size)
    return false;
  const $pos = doc.resolve(pos);
  if (!$pos.parent.isTextblock) return false;
  if (!$pos.textOffset) return true;
  const text = $pos.parent.child($pos.index()).text ?? '';
  return !(
    /[\uD800-\uDBFF]/.test(text[$pos.textOffset - 1]) &&
    /[\uDC00-\uDFFF]/.test(text[$pos.textOffset])
  );
}

/** A text edit must not consume cards, embedded media or cross isolating cells. */
export function isTextRange(doc: DocumentNode, range: QalmaTextRange): boolean {
  if (!range) return false;
  const { from, to } = range;
  if (!validPosition(doc, from) || !validPosition(doc, to) || from > to)
    return false;
  if (from === to) return true;
  const start = doc.resolve(from);
  const end = doc.resolve(to);
  if (
    !start.sameParent(end) &&
    (start.depth !== end.depth || start.node(-1) !== end.node(-1))
  )
    return false;
  let valid = true;
  doc.nodesBetween(from, to, (node, pos) => {
    if (
      pos >= from &&
      !node.isText &&
      !node.isTextblock &&
      !node.type.spec.linebreakReplacement &&
      (node.isAtom || node.type.spec.isolating)
    )
      valid = false;
    return valid;
  });
  return valid;
}

// A wrapping or lifting step may leave text intact but change what a block
// command would do. Check only the ancestors at the mapped boundaries.
function sameContext(before: ResolvedPos, after: ResolvedPos): boolean {
  if (before.depth !== after.depth) return false;
  for (let depth = before.depth; depth > 0; depth--) {
    if (!before.node(depth).sameMarkup(after.node(depth))) return false;
  }
  return true;
}

// Rebase only outstanding ranges. Never keep a log of transactions or old documents.
export class EditTargets {
  private readonly pending = new Map<QalmaEditTarget, TrackedRange>();

  capture(state: EditorState, range: QalmaTextRange): QalmaEditTarget | null {
    if (!isTextRange(state.doc, range)) return null;
    const { from, to } = range;
    const status = signal<QalmaTargetStatus>('active');
    const target: QalmaEditTarget = Object.freeze({
      text: state.doc.textBetween(from, to, '\n', '\n'),
      status: status.asReadonly(),
      release: () => this.finish(target, 'released'),
    });
    this.pending.set(target, {
      from,
      to,
      status,
      marks:
        from === to && state.selection.empty && state.selection.from === from
          ? state.storedMarks
          : null,
    });
    return target;
  }

  resolve(target: QalmaEditTarget, doc: DocumentNode) {
    const range = this.pending.get(target);
    if (!range) return null;
    const { from, to, marks } = range;
    return { selection: TextSelection.create(doc, from, to), marks };
  }

  reset() {
    for (const target of this.pending.keys()) this.finish(target, 'conflict');
  }

  private finish(target: QalmaEditTarget, status: QalmaTargetStatus) {
    const range = this.pending.get(target);
    if (this.pending.delete(target)) range?.status.set(status);
  }

  advance(transactions: readonly Transaction[], applied?: QalmaEditTarget) {
    if (applied) this.finish(applied, 'applied');
    if (!this.pending.size) return;
    for (const tr of transactions) {
      for (const [index, map] of tr.mapping.maps.entries()) {
        const before = tr.docs[index];
        const after = tr.docs[index + 1] ?? tr.doc;
        for (const [target, range] of this.pending) {
          if (!advanceRange(range, map, before, after)) {
            this.finish(target, 'conflict');
          }
        }
      }
    }
  }
}

/** Update a pending range in place only if both boundaries survive the step. */
function advanceRange(
  range: TrackedRange,
  map: Transaction['mapping']['maps'][number],
  before: DocumentNode,
  after: DocumentNode,
): boolean {
  const { from, to } = range;
  const cursor = from === to;
  let conflict = false;
  let mapped = false;
  map.forEach((start, end) => {
    mapped = true;
    // Boundary insertions stay outside a nonempty selection. Two writers
    // inserting at exactly the same caret are ambiguous.
    if (cursor ? start <= from && end >= from : start < to && end > from) {
      conflict = true;
    }
  });
  if (conflict) return false;

  const left = map.map(from, 1);
  const right = cursor ? left : map.map(to, -1);
  if (!validPosition(after, left)) return false;
  const start = before.resolve(from);
  const nextStart = after.resolve(left);
  if (!sameContext(start, nextStart)) return false;
  if (cursor) {
    if (!Mark.sameSet(start.marks(), nextStart.marks())) return false;
  } else {
    if (
      !validPosition(after, right) ||
      !sameContext(before.resolve(to), after.resolve(right))
    )
      return false;
    // Mark steps have empty maps. Compare just the affected slice.
    if (!mapped && !before.slice(from, to).eq(after.slice(left, right)))
      return false;
  }
  range.from = left;
  range.to = right;
  return true;
}
