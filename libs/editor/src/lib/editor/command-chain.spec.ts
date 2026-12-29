import { TablePlugin } from '@qalma/editor/table';
import { Plugin } from 'prosemirror-state';
import { expectTypeOf, vi } from 'vitest';

import {
  BoldPlugin,
  CharacterCountPlugin,
  createQalmaEditor,
  createQalmaPlugin,
  HeadingsPlugin,
  HistoryPlugin,
  LinkPlugin,
  QalmaCommandHandler,
  QalmaEditorController,
  TextFormattingKit,
} from '../../index';
import {
  getEditorView,
  placeCursorAfterText,
  selectText,
  typeText,
} from '../../../testing/editor-test-utils';

const insert: QalmaCommandHandler<string> = (state, dispatch, view, text) => {
  if (view || typeof text !== 'string') return false;
  dispatch?.(state.tr.insertText(text));
  return true;
};

const CustomPlugin = createQalmaPlugin({
  key: 'custom',
  commands: () => ({
    insert,
    run: insert,
    reject: (state, dispatch) => {
      dispatch?.(state.tr.insertText('discard'));
      return false;
    },
    metadata: (state, dispatch) => {
      dispatch?.(state.tr.setMeta('custom', true));
      return true;
    },
    twice: (state, dispatch) => {
      dispatch?.(state.tr.insertText('one'));
      dispatch?.(state.tr.insertText('two'));
      return true;
    },
  }),
});

function createEditor() {
  const editor = createQalmaEditor({
    content: '<p>Hello world</p>',
    plugins: [
      ...TextFormattingKit,
      LinkPlugin.configure({ defaultTarget: null }),
      HistoryPlugin,
      CustomPlugin,
    ],
  });
  editor.mount(document.createElement('div'));
  return editor;
}

describe('QalmaEditorController.chain', () => {
  it('defers commands and focus, updates the view once and supports undo and redo', () => {
    const editor = createEditor();
    try {
      const view = getEditorView(editor);
      const chain = editor
        .chain()
        .focus()
        .toggleBold()
        .setLink({ href: '/docs' });
      selectText(editor, 'world');
      const update = vi.spyOn(view, 'updateState');
      const focus = vi.spyOn(view, 'focus');
      const original = editor.getJSON();
      expect(editor.canExecute('undo')).toBe(false);
      expect(chain.run()).toBe(true);
      expect(update).toHaveBeenCalledTimes(1);
      expect(focus).toHaveBeenCalledTimes(1);
      expect(editor.query('link')?.href).toBe('/docs');
      expect(editor.isCommandActive('toggleBold')).toBe(true);
      const changed = editor.getJSON();
      expect(chain.run()).toBe(false);
      expect(editor.execute('undo')).toBe(true);
      expect(editor.getJSON()).toEqual(original);
      expect(editor.canExecute('undo')).toBe(false);
      expect(editor.execute('redo')).toBe(true);
      expect(editor.getJSON()).toEqual(changed);
    } finally {
      editor.unmount();
    }
  });

  it('isolates the chain from adjacent typing on both sides', () => {
    const editor = createEditor();
    try {
      placeCursorAfterText(editor, 'world');
      typeText(editor, '!');
      expect(editor.chain().insert('A').command('run', 'B').run()).toBe(true);
      typeText(editor, '?');
      expect(editor.html()).toBe('<p>Hello world!AB?</p>');
      for (const value of ['Hello world!AB', 'Hello world!', 'Hello world']) {
        expect(editor.execute('undo')).toBe(true);
        expect(editor.html()).toBe('<p>' + value + '</p>');
      }
    } finally {
      editor.unmount();
    }
  });

  it('discards all steps and focus if any command fails or cannot be composed', () => {
    const editor = createEditor();
    try {
      selectText(editor, 'Hello');
      const view = getEditorView(editor);
      const original = view.state;
      const focus = vi.spyOn(view, 'focus');
      const update = vi.spyOn(view, 'updateState');
      expect(
        editor
          .chain()
          .focus()
          .toggleBold()
          .setLink('javascript:alert(1)')
          .run(),
      ).toBe(false);
      const dynamic: QalmaEditorController = editor;
      for (const name of [
        'reject',
        'metadata',
        'twice',
        'missing',
        'constructor',
      ]) {
        expect(
          dynamic.chain().focus().command('insert', 'new').command(name).run(),
        ).toBe(false);
      }
      expect(view.state).toBe(original);
      expect(focus).not.toHaveBeenCalled();
      expect(update).not.toHaveBeenCalled();
      expect(editor.canExecute('undo')).toBe(false);
    } finally {
      editor.unmount();
    }
  });

  it('uses the intermediate document, selection and stored marks', () => {
    const editor = createEditor();
    try {
      selectText(editor, 'Hello');
      expect(editor.chain().insert('Hi').toggleBold().insert('!').run()).toBe(
        true,
      );
      expect(editor.html()).toBe('<p>Hi<strong>!</strong> world</p>');
      expect(editor.chain().toggleItalic().run()).toBe(true);
      typeText(editor, 'X');
      expect(editor.html()).toContain('<em>X</em>');
      expect(editor.execute('undo')).toBe(true);
      expect(editor.execute('undo')).toBe(true);
      expect(editor.html()).toBe('<p>Hello world</p>');
    } finally {
      editor.unmount();
    }
  });

  it('runs plugin filters once on the final transaction and honors rejection', () => {
    const filterTransaction = vi.fn(() => true);
    const editor = createQalmaEditor({
      plugins: [
        CustomPlugin,
        HistoryPlugin,
        CharacterCountPlugin.configure({ limit: 3 }),
        createQalmaPlugin({
          key: 'observer',
          prosemirrorPlugins: () => [new Plugin({ filterTransaction })],
        }),
      ],
    });
    editor.mount(document.createElement('div'));
    try {
      expect(editor.chain().insert('a').insert('b').run()).toBe(true);
      expect(filterTransaction).toHaveBeenCalledTimes(1);
      expect(editor.chain().insert('c').insert('d').run()).toBe(false);
      expect(editor.html()).toBe('<p>ab</p>');
      expect(editor.execute('undo')).toBe(true);
      expect(editor.html()).toBe('<p></p>');
    } finally {
      editor.unmount();
    }
  });

  it('returns false for an unavailable configured command without losing the selection', () => {
    const editor = createQalmaEditor({
      plugins: [BoldPlugin, HeadingsPlugin.configure({ levels: [1] })],
      content: '<p>Text</p>',
    });
    editor.mount(document.createElement('div'));
    try {
      selectText(editor, 'Text');
      const view = getEditorView(editor);
      const state = view.state;
      expect(editor.chain().toggleBold().toggleHeading2().run()).toBe(false);
      expect(view.state).toBe(state);
    } finally {
      editor.unmount();
    }
  });

  it('uses the selection produced by table insertion and commits one history entry', () => {
    const editor = createQalmaEditor({
      plugins: [HistoryPlugin, TablePlugin.configure({ resizable: false })],
    });
    editor.mount(document.createElement('div'));
    try {
      const initial = editor.getJSON();
      expect(
        editor.chain().insertTable({ rows: 2, columns: 2 }).addRowAfter().run(),
      ).toBe(true);
      expect(editor.query('isInTable')).toBe(true);
      expect(editor.html().match(/<tr>/g)).toHaveLength(3);
      expect(editor.execute('undo')).toBe(true);
      expect(editor.getJSON()).toEqual(initial);
    } finally {
      editor.unmount();
    }
  });

  it('does not fall back to the current link for a DOM target in a chain', () => {
    const editor = createEditor();
    try {
      selectText(editor, 'Hello');
      expect(editor.execute('setLink', '/original')).toBe(true);
      const element = document.createElement('a');
      expect(editor.chain().selectLink({ element }).unsetLink().run()).toBe(
        false,
      );
      expect(editor.query('link')?.href).toBe('/original');
    } finally {
      editor.unmount();
    }
  });

  it('keeps content and history intact on a content limit error', () => {
    const editor = createQalmaEditor({
      plugins: [CustomPlugin, HistoryPlugin],
      contentLimits: { maxJsonTextLength: 2 },
    });
    editor.mount(document.createElement('div'));
    try {
      expect(() => editor.chain().insert('ab').insert('c').run()).toThrow(
        RangeError,
      );
      expect(editor.html()).toBe('<p></p>');
      expect(editor.canExecute('undo')).toBe(false);
    } finally {
      editor.unmount();
    }
  });

  it('rejects empty, unmounted and read-only chains', () => {
    const editor = createQalmaEditor({ plugins: [BoldPlugin] });
    expect(editor.chain().toggleBold().run()).toBe(false);
    editor.mount(document.createElement('div'));
    try {
      expect(editor.chain().focus().run()).toBe(false);
      const pending = editor.chain().toggleBold();
      editor.setEditable(false);
      expect(pending.run()).toBe(false);
      expect(editor.isCommandActive('toggleBold')).toBe(false);
    } finally {
      editor.unmount();
    }
  });

  it('preserves plugin and argument inference across chained calls', () => {
    const editor = createQalmaEditor({
      plugins: [BoldPlugin, LinkPlugin, TablePlugin, CustomPlugin],
    });
    const chain = editor
      .chain()
      .toggleBold()
      .insertTable()
      .setLink('/docs')
      .insert('text');
    expectTypeOf(chain.run()).toEqualTypeOf<boolean>();
    // @ts-expect-error link requires an input
    chain.setLink();
    // @ts-expect-error no input on a toggle
    chain.toggleBold(true);
    // @ts-expect-error wrong table dimensions
    chain.insertTable({ rows: '2' });
    // @ts-expect-error third-party command expects text
    chain.insert(42);
    // @ts-expect-error named dispatch retains the same input contract
    chain.command('setLink', { href: 42 });
    // @ts-expect-error absent command
    void chain.toggleItalic;
  });
});
