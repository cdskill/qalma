import {
  ApplicationRef,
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
import { createQalmaPlugin, QalmaCommandHandler } from './qalma-plugin';

export interface QalmaBlock<T> {
  readonly attrs: Signal<Readonly<T>>;
  readonly selected: Signal<boolean>;
  readonly editable: Signal<boolean>;
  /** Apply one undoable change. Returns false for stale, invalid or unchanged edits. */
  update(patch: Partial<T>): boolean;
}

export interface AngularBlockOptions<Name extends string, T> {
  name: Name;
  component: Type<{
    readonly block: InputSignal<QalmaBlock<T>> | QalmaBlock<T>;
  }>;
  attributes: { [K in keyof T]-?: (value: string) => value is T[K] & string };
  text: (attrs: Readonly<T>) => string;
}

/** A selectable leaf block with a typed insert command and a plain HTML fallback. */
export function createAngularBlock<
  const Name extends string,
  T extends Record<keyof T, string>,
>(options: AngularBlockOptions<Name, T>) {
  const { name, component } = options;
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

  Object.assign(plugin, { [blockView]: createBlockView(component, data) });
  return plugin;
}

interface BlockData<T> {
  fields: [string, (value: string) => boolean][];
  valid(value: unknown): value is T;
  read(attrs: Record<string, unknown>): Readonly<T>;
}

function blockData<T>(options: AngularBlockOptions<string, T>): BlockData<T> {
  const { name, component, text } = options;
  if (
    typeof component !== 'function' ||
    !reflectComponentType(component)?.inputs.some(
      (input) => input.templateName === 'block' && input.propName === 'block',
    )
  ) {
    throw new TypeError(
      'Angular blocks require a component with a block input.',
    );
  }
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

function createBlockView<T>(
  component: AngularBlockOptions<string, T>['component'],
  { fields, valid, read }: BlockData<T>,
): NonNullable<BlockPlugin[typeof blockView]> {
  return (injector, editable, commit) => (node, view, getPos) => {
    const dom = view.dom.ownerDocument.createElement('div');
    dom.contentEditable = 'false';
    const attrs = signal(read(node.attrs));
    const selected = signal(false);
    let destroyed = false;
    const block: QalmaBlock<T> = {
      attrs: attrs.asReadonly(),
      selected: selected.asReadonly(),
      editable,
      update(patch) {
        if (
          destroyed ||
          !editable() ||
          !patch ||
          typeof patch !== 'object' ||
          Array.isArray(patch)
        )
          return false;
        const pos = getPos();
        if (pos === undefined) return false;
        const state = view.state;
        const current = state.doc.nodeAt(pos);
        if (current?.type !== node.type) return false;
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
    });
    const app = injector.get(ApplicationRef);
    try {
      ref.setInput('block', block);
      app.attachView(ref.hostView);
      ref.changeDetectorRef.detectChanges();
    } catch (error) {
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
        destroyed = true;
        ref.destroy();
      },
    };
  };
}
