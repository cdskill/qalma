import type { Mark } from 'prosemirror-model';
import { EditorState, TextSelection, Transaction } from 'prosemirror-state';

import type { QalmaCommandHandler, QalmaPlugin } from '../plugins/qalma-plugin';
import type { CommandCall, DynamicName } from './plugin-interactions';

type Action = [commandName: string, value?: unknown];
type Reserved = 'focus' | 'command' | 'run' | 'then';

type ChainMethods<Call extends Action> = {
  [Step in Call as Exclude<Step[0], Reserved>]: (
    ...args: Step extends [string, ...infer Args] ? Args : never
  ) => Chain<Call>;
};

type Chain<Call extends Action> = {
  /** Focus the editor only after the entire chain succeeds. */
  focus(): Chain<Call>;
  /** Queue a named command, including names reserved by the chain itself. */
  command(...args: Call): Chain<Call>;
  command<Name extends string>(
    name: DynamicName<Name>,
    value?: unknown,
  ): Chain<Call>;
  /** Run once against the current selection or the supplied target. */
  run(): boolean;
} & (string extends Call[0] ? unknown : ChainMethods<Call>);

export type QalmaCommandChain<
  TPlugins extends readonly QalmaPlugin[] = readonly QalmaPlugin[],
> = Chain<CommandCall<TPlugins[number]>>;

export function createCommandChain<TPlugins extends readonly QalmaPlugin[]>(
  commit: (actions: readonly Action[], focus: boolean) => boolean,
): QalmaCommandChain<TPlugins> {
  const actions: Action[] = [];
  let focus = false;
  let consumed = false;

  const builder: Chain<Action> = {
    focus() {
      focus = true;
      return chain;
    },
    command(name: string, value?: unknown) {
      actions.push([name, value]);
      return chain;
    },
    run() {
      if (consumed || !actions.length) return false;
      consumed = true;
      return commit(actions, focus);
    },
  };

  // Resolve names at run time. A configured plugin can omit a command
  // (e.g. a heading level) even though its type advertises the method.
  const chain = new Proxy(builder, {
    get(target, name, receiver) {
      if (typeof name !== 'string' || name === 'then' || name in target) {
        return Reflect.get(target, name, receiver);
      }
      return (value?: unknown) => target.command(name, value);
    },
  });
  return chain as QalmaCommandChain<TPlugins>;
}

/** Stage document commands without running plugin hooks or exposing a live view. */
export function composeCommands(
  state: EditorState,
  commands: Record<string, QalmaCommandHandler>,
  actions: readonly Action[],
  target?: { selection: TextSelection; marks: readonly Mark[] | null },
): Transaction | null {
  let draft = state.reconfigure({ plugins: [] });
  const combined = state.tr;
  const preserveCursor = target && !state.selection.eq(target.selection);
  if (target) {
    draft = draft.apply(
      draft.tr.setSelection(target.selection).setStoredMarks(target.marks),
    );
  }

  for (const [name, value] of actions) {
    if (!Object.prototype.hasOwnProperty.call(commands, name)) return null;

    const dispatched: Transaction[] = [];
    const accepted = commands[name](
      draft,
      (tr) => dispatched.push(tr),
      undefined,
      value,
    );
    if (!accepted || dispatched.length > 1) return null;

    const [tr] = dispatched;
    if (!tr) continue;
    // Plugin metadata cannot be merged or replayed generically.
    if (!tr.isGeneric || tr.before !== draft.doc) return null;

    draft = draft.apply(tr);
    for (const step of tr.steps) combined.step(step);
    if (!preserveCursor && tr.scrolledIntoView) combined.scrollIntoView();
  }

  if (target && !combined.docChanged) return null;
  if (preserveCursor) {
    // Leave the user's live selection mapped through the steps. Do not copy
    // stored marks or scroll requests from the temporary command selection.
    if (state.storedMarks && combined.selection.empty)
      combined.setStoredMarks(state.storedMarks);
    return combined;
  }
  // Replaying the steps creates equivalent, distinct document instances.
  // Resolve the final selection against the document that will be installed.
  if (!combined.selection.eq(draft.selection)) {
    combined.setSelection(draft.selection.getBookmark().resolve(combined.doc));
  }
  if (combined.storedMarks !== draft.storedMarks) {
    combined.setStoredMarks(draft.storedMarks);
  }
  return combined;
}
