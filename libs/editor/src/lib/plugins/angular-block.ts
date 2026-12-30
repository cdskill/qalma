import {
  ApplicationRef,
  Binding,
  EventEmitter,
  computed,
  inputBinding,
  InputSignalWithTransform,
  OutputRef,
  outputBinding,
  untracked,
  createComponent,
  EnvironmentInjector,
  InputSignal,
  Signal,
  signal,
  Type,
  reflectComponentType,
} from '@angular/core';
import { NodeSpec } from 'prosemirror-model';
import { NodeSelection } from 'prosemirror-state';

import { blockView, BlockPlugin } from '../editor/block-view';
import {
  createQalmaPlugin,
  QalmaCommandHandler,
  QalmaPlugin,
} from './qalma-plugin';

export interface QalmaBlock<T> {
  readonly attrs: Signal<Readonly<T>>;
  readonly selected: Signal<boolean>;
  readonly editable: Signal<boolean>;
  /** Apply one undoable change. Returns false for stale, invalid or unchanged edits. */
  update(patch: Partial<T>): boolean;
  /** Remove this block at its current position in one undoable edit. */
  remove(): boolean;
}

interface BlockDefinition<Name extends string, T> {
  name: Name;
  attributes: { [K in keyof T]-?: (value: string) => value is T[K] & string };
  text: (attrs: Readonly<T>) => string;
}

export interface AngularBlockOptions<
  Name extends string,
  T,
> extends BlockDefinition<Name, T> {
  component: Type<{
    readonly block: InputSignal<QalmaBlock<T>> | QalmaBlock<T>;
  }>;
  inputs?: never;
  outputs?: never;
}

type InputValue<V> =
  V extends Signal<infer Read>
    ? V extends InputSignalWithTransform<Read, infer Write>
      ? Write
      : never
    : V extends OutputRef<unknown> | ((...args: never[]) => unknown)
      ? never
      : V;

type Inputs<C> = {
  [K in keyof C as [InputValue<C[K]>] extends [never] ? never : K]?: InputValue<
    C[K]
  >;
};
type Outputs<C> = {
  [
    K in keyof C as C[K] extends OutputRef<unknown> ? K : never
  ]?: C[K] extends EventEmitter<infer E>
    ? (value: E) => void
    : C[K] extends OutputRef<infer Event>
      ? (value: Event) => void
      : never;
};

// Preserve contextual typing for output callbacks while rejecting extra keys.
type Exact<Shape, Actual> = Shape &
  Actual &
  NoInfer<Record<Exclude<keyof Actual, keyof Shape>, never>>;

export interface MappedAngularBlockOptions<
  Name extends string,
  T,
  C,
  I extends Inputs<C> = Inputs<C>,
  O extends object = Outputs<C>,
> extends BlockDefinition<Name, T> {
  component: Type<C>;
  inputs: (block: QalmaBlock<T>) => Exact<Inputs<C>, I>;
  outputs?: (block: QalmaBlock<T>) => Exact<Outputs<C>, O>;
}

type BlockResult<Name extends string, T> = QalmaPlugin<
  Record<`insert${Capitalize<Name>}`, QalmaCommandHandler<T>>,
  Record<never, never>
>;

/** A selectable leaf block with a typed insert command and a plain HTML fallback. */
export function createAngularBlock<
  const Name extends string,
  T extends Record<keyof T, string>,
>(options: AngularBlockOptions<Name, T>): BlockResult<Name, T>;
export function createAngularBlock<
  const Name extends string,
  T extends Record<keyof T, string>,
  C,
  I extends Inputs<C>,
  O extends object,
>(options: MappedAngularBlockOptions<Name, T, C, I, O>): BlockResult<Name, T>;
export function createAngularBlock<
  const Name extends string,
  T extends Record<keyof T, string>,
>(options: BlockDefinition<Name, T> & ViewOptions<T>) {
  const { name } = options;
  const bindings = blockBindings(options);
  const data = blockData(options);
  const spec = blockSpec(name, options.text, data);
  const command = ('insert' +
    name[0].toUpperCase() +
    name.slice(1)) as `insert${Capitalize<Name>}`;
  const plugin = createQalmaPlugin({
    key: name,
    nodes: { [name]: spec },
    commands(schema) {
      const insert: QalmaCommandHandler<T> = (
        state,
        dispatch,
        _view,
        value,
      ) => {
        if (!data.valid(value)) return false;
        const node = schema.nodes[name].create(value);
        const tr = state.tr.replaceSelectionWith(node, false);
        if (!tr.docChanged) return false;
        let inserted = false;
        // Inspect only the inserted range. Toolbar availability runs on every selection.
        tr.mapping.maps[0].forEach((_oldStart, _oldEnd, from, to) => {
          tr.doc.nodesBetween(from, to, (child) => {
            if (child === node) inserted = true;
            return !inserted;
          });
        });
        if (!inserted) return false;
        dispatch?.(tr.scrollIntoView());
        return true;
      };
      return { [command]: insert } as Record<typeof command, typeof insert>;
    },
  });

  Object.assign(plugin, {
    [blockView]: createBlockView(options.component, bindings, data),
  });
  return plugin;
}

interface BlockData<T> {
  fields: [string, (value: string) => boolean][];
  valid(value: unknown): value is T;
  read(attrs: Record<string, unknown>): Readonly<T>;
}

function blockData<T>(options: BlockDefinition<string, T>): BlockData<T> {
  const { name, text } = options;
  const fields = Object.entries<(value: string) => boolean>(options.attributes);
  if (
    typeof name !== 'string' ||
    !/^[a-z][a-zA-Z0-9]*$/.test(name) ||
    name in Object.prototype ||
    !fields.length ||
    fields.some(
      ([key, check]) =>
        !/^[a-z][a-z0-9]*$/.test(key) ||
        key in Object.prototype ||
        typeof check !== 'function',
    ) ||
    typeof text !== 'function'
  ) {
    throw new TypeError(
      'Invalid Angular block definition. Use a camelCase name and lowercase attribute names with validators.',
    );
  }
  const valid = (value: unknown): value is T => {
    if (
      !value ||
      typeof value !== 'object' ||
      Array.isArray(value) ||
      Object.keys(value).length !== fields.length
    )
      return false;
    return fields.every(([key, check]) => {
      const item = (value as Record<string, unknown>)[key];
      return (
        Object.prototype.hasOwnProperty.call(value, key) &&
        typeof item === 'string' &&
        check(item)
      );
    });
  };
  const read = (attrs: Record<string, unknown>): Readonly<T> => {
    const data = Object.fromEntries(fields.map(([key]) => [key, attrs[key]]));
    if (!valid(data)) throw new RangeError('Invalid ' + name + ' block.');
    return Object.freeze(data);
  };
  return { fields, valid, read };
}

function blockSpec<T>(
  name: string,
  text: (attrs: Readonly<T>) => string,
  { fields, valid, read }: BlockData<T>,
): NodeSpec {
  return {
    group: 'block',
    qalmaBlockFields: Object.freeze(fields.map(([key]) => key)),
    atom: true,
    selectable: true,
    draggable: true,
    attrs: Object.fromEntries(
      fields.map(([key, check]) => [
        key,
        {
          validate(value: unknown) {
            if (typeof value !== 'string' || !check(value))
              throw new RangeError('Invalid ' + name + '.' + key);
          },
        },
      ]),
    ),
    parseDOM: [
      {
        tag: 'div[data-qalma-block="' + name + '"]',
        getAttrs(element) {
          const data = Object.fromEntries(
            fields.map(([key]) => [
              key,
              element.getAttribute('data-field-' + key),
            ]),
          );
          return valid(data) ? data : false;
        },
      },
    ],
    toDOM(node) {
      const attrs = read(node.attrs);
      const html: Record<string, string> = { 'data-qalma-block': name };
      for (const [key] of fields) html['data-field-' + key] = node.attrs[key];
      return ['div', html, String(text(attrs))];
    },
    leafText: (node) => String(text(read(node.attrs))),
  };
}

interface ViewOptions<T> {
  component: Type<unknown>;
  inputs?: (block: QalmaBlock<T>) => object;
  outputs?: (block: QalmaBlock<T>) => object;
}

type BindBlock<T> = (block: QalmaBlock<T>, active: () => boolean) => Binding[];

function blockBindings<T>({
  component,
  inputs,
  outputs,
}: ViewOptions<T>): BindBlock<T> {
  const mirror =
    typeof component === 'function' && reflectComponentType(component);
  if (!mirror)
    throw new TypeError(
      'Expected an Angular component with mappings or a block input.',
    );
  if (inputs === undefined) {
    if (
      outputs !== undefined ||
      !mirror.inputs.some(
        (i) => i.propName === 'block' && i.templateName === 'block',
      )
    ) {
      throw new TypeError(
        'Angular blocks require an inputs mapping or a block input.',
      );
    }
    return (block) => [inputBinding('block', () => block)];
  }
  if (
    typeof inputs !== 'function' ||
    (outputs !== undefined && typeof outputs !== 'function')
  ) {
    throw new TypeError('Angular block mappings must be functions.');
  }
  const names = (
    entries: readonly { propName: string; templateName: string }[],
  ) => new Map(entries.map((e) => [e.propName, e.templateName]));
  const inputNames = names(mirror.inputs);
  const outputNames = names(mirror.outputs);
  return (block, active) => {
    // Angular fixes the bindings when the host view is created. Only their
    // values may change. Recompute once across inputs, including host signals.
    const keys: string[] = [];
    const values = computed(() => {
      const mapped = inputs(block) as Record<string, unknown>;
      if (
        keys.length &&
        (Object.keys(mapped).length !== keys.length ||
          keys.some((k) => !Object.prototype.hasOwnProperty.call(mapped, k)))
      ) {
        throw new TypeError('Angular block input keys must stay stable.');
      }
      return mapped;
    });
    keys.push(...Object.keys(untracked(values)));
    const bindings = keys.map((key) => {
      const name = inputNames.get(key);
      if (!name) throw new TypeError('Unknown Angular input ' + key);
      return inputBinding(name, () => values()[key]);
    });
    for (const [key, handle] of Object.entries(outputs?.(block) ?? {})) {
      const name = outputNames.get(key);
      if (!name || typeof handle !== 'function')
        throw new TypeError('Invalid Angular output ' + key);
      bindings.push(
        outputBinding(name, (event) => {
          if (active() && block.editable()) handle(event);
        }),
      );
    }
    return bindings;
  };
}

function createBlockView<T>(
  component: Type<unknown>,
  bindings: BindBlock<T>,
  { fields, valid, read }: BlockData<T>,
): NonNullable<BlockPlugin[typeof blockView]> {
  return (injector, editable, commit) => (node, view, getPos) => {
    const dom = view.dom.ownerDocument.createElement('div');
    dom.contentEditable = 'false';
    const attrs = signal(read(node.attrs));
    const selected = signal(false);
    // Ignore initialization and teardown events while ProseMirror builds its view.
    let active = false;
    function target() {
      if (!active || !editable()) return;
      const pos = getPos();
      if (pos === undefined) return;
      const { state } = view;
      const current = state.doc.nodeAt(pos);
      if (current?.type === node.type) return { state, current, pos };
      return;
    }
    const block: QalmaBlock<T> = {
      attrs: attrs.asReadonly(),
      selected: selected.asReadonly(),
      editable,
      remove() {
        const live = target();
        if (!live) return false;
        const { state, pos, current } = live;
        const tr = state.tr.delete(pos, pos + current.nodeSize);
        return tr.docChanged && commit(tr);
      },
      update(patch) {
        const live = target();
        if (
          !live ||
          !patch ||
          typeof patch !== 'object' ||
          Array.isArray(patch)
        )
          return false;
        const { state, pos, current } = live;
        const next = { ...read(current.attrs), ...patch };
        if (
          !valid(next) ||
          fields.every(([key]) => current.attrs[key] === next[key as keyof T])
        )
          return false;
        const tr = state.tr.setNodeMarkup(pos, undefined, {
          ...current.attrs,
          ...next,
        });
        if (
          state.selection instanceof NodeSelection &&
          state.selection.from === pos
        ) {
          tr.setSelection(NodeSelection.create(tr.doc, pos));
        }
        return commit(tr);
      },
    };
    const ref = createComponent(component, {
      environmentInjector: injector.get(EnvironmentInjector),
      elementInjector: injector,
      hostElement: dom,
      bindings: bindings(block, () => active),
    });
    const app = injector.get(ApplicationRef);
    try {
      app.attachView(ref.hostView);
      ref.changeDetectorRef.detectChanges();
      active = true;
    } catch (error) {
      active = false;
      ref.destroy();
      throw error;
    }
    return {
      dom,
      update(next) {
        if (next.type !== node.type) return false;
        attrs.set(read(next.attrs));
        return true;
      },
      selectNode() {
        selected.set(true);
        dom.classList.add('ProseMirror-selectednode');
      },
      deselectNode() {
        selected.set(false);
        dom.classList.remove('ProseMirror-selectednode');
      },
      stopEvent(event) {
        const target = event.target as Element | null;
        const control = target?.closest?.(
          'button,input,textarea,select,a,[contenteditable="true"],[role="button"]',
        );
        return !!control && dom.contains(control);
      },
      ignoreMutation: () => true,
      destroy() {
        active = false;
        ref.destroy();
      },
    };
  };
}
