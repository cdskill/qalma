import { expectTypeOf } from 'vitest';
import { EssentialsKit } from '@qalma/editor/essentials';
import { TableKit, TablePlugin } from '@qalma/editor/table';

import {
  BoldPlugin,
  createQalmaEditor,
  createQalmaPlugin,
  LinkPlugin,
  LinkState,
  QalmaCommandHandler,
  QalmaEditorController,
  QalmaPlugin,
} from '../../index';
import { selectText } from '../../../testing/editor-test-utils';

describe('plugin interaction types', () => {
  it('checks command arguments and infers queries through configured plugins', () => {
    const editor = createQalmaEditor({
      plugins: [
        LinkPlugin.configure({ defaultTarget: null }),
        TablePlugin.configure({ resizable: false }),
        BoldPlugin,
      ],
    });

    editor.execute('setLink', '/docs');
    editor.execute('setLink', { href: '/docs', target: '_blank' });
    editor.canExecute('selectLink', { from: 1, to: 5 });
    editor.execute('selectLink');
    editor.execute('toggleBold');
    editor.execute('insertTable');
    editor.canExecute('insertTable', { rows: 2, columns: 3 });
    expectTypeOf(editor.query('link')).toEqualTypeOf<LinkState | null>();
    expectTypeOf(
      editor.query<LinkState>('link'),
    ).toEqualTypeOf<LinkState | null>();
    expectTypeOf(editor.query('isInTable')).toEqualTypeOf<boolean | null>();

    const choose = (useLink: boolean) =>
      useLink ? ('setLink' as const) : ('insertTable' as const);
    // @ts-expect-error a link payload cannot be sent to a possible table command
    editor.execute(choose(true), '/docs');
    // @ts-expect-error fields from selectLink are not valid setLink options
    editor.execute('setLink', { href: '/docs', from: 1 });
    // @ts-expect-error setLink needs a value
    editor.execute('setLink');
    // @ts-expect-error href must be a string
    editor.execute('setLink', { href: 123 });
    // @ts-expect-error url is not href
    editor.canExecute('setLink', { url: '/docs' });
    // @ts-expect-error table dimensions are numbers
    editor.execute('insertTable', { rows: '2' });
    // @ts-expect-error a toggle takes no payload
    editor.execute('toggleBold', 42);
    // @ts-expect-error no payload on a table action
    editor.canExecute('deleteRow', true);
    // @ts-expect-error misspelled command
    editor.execute('setLikn', '/docs');
    // @ts-expect-error missing query
    editor.query('links');
    // @ts-expect-error explicit type must match the plugin result
    editor.query<number>('link');
    // @ts-expect-error string is not a link state either
    editor.query<string>('link');
  });

  it('keeps command names local to each editor and preserves kit types', () => {
    const editor = createQalmaEditor({ plugins: [...EssentialsKit] });
    editor.execute('toggleBold');
    editor.execute('toggleHeading2');
    expectTypeOf(editor.query('codeBlockLanguage')).toEqualTypeOf<
      string | null
    >();
    editor.execute('undo');
    expectTypeOf(editor.query('link')).toEqualTypeOf<LinkState | null>();
    // @ts-expect-error table is not installed here
    editor.execute('insertTable');
    // @ts-expect-error table query is unavailable too
    editor.query('isInTable');
    // @ts-expect-error spreading a kit must not discard payload types
    editor.execute('setLink', false);

    const tables = createQalmaEditor({ plugins: TableKit });
    tables.execute('insertTable', { withHeaderRow: true });
    // @ts-expect-error missing link plugin
    tables.canExecute('setLink', '/docs');
    // @ts-expect-error no commands were registered
    createQalmaEditor({ plugins: [] }).execute('toggleBold');
  });

  it('ignores absent registries on plugins declared with satisfies', () => {
    const engineOnly = {
      key: 'engineOnly',
      prosemirrorPlugins: () => [],
    } satisfies QalmaPlugin;
    const editor = createQalmaEditor({ plugins: [LinkPlugin, engineOnly] });

    editor.execute('setLink', '/docs');
    expectTypeOf(editor.query('link')).toEqualTypeOf<LinkState | null>();
    // @ts-expect-error a plugin without commands cannot widen link inputs
    editor.execute('setLink', { href: 42 });
    // @ts-expect-error no other command was installed
    editor.canExecute('notInstalled', true);
    // @ts-expect-error no other query was installed
    editor.query('notInstalled');
  });

  it('supports third-party commands and inferred query results', () => {
    const setTicket: QalmaCommandHandler<{ id: number }> = (
      _state,
      _dispatch,
      _view,
      value,
    ) =>
      typeof value === 'object' &&
      value !== null &&
      'id' in value &&
      typeof value.id === 'number';
    const tickets = createQalmaPlugin({
      key: 'tickets',
      commands: () => ({ setTicket }),
      queries: () => ({
        ticket: (state) => ({ length: state.doc.textContent.length }),
      }),
    });
    const editor = createQalmaEditor({
      plugins: [tickets],
      content: '<p>Hello</p>',
    });
    editor.mount(document.createElement('div'));
    try {
      expect(editor.execute('setTicket', { id: 42 })).toBe(true);
      const ticket = editor.query('ticket');
      expectTypeOf(ticket).toEqualTypeOf<{ length: number } | null>();
      expect(ticket).toEqual({ length: 5 });
      // @ts-expect-error the plugin validates untrusted input at runtime too
      expect(editor.execute('setTicket', { id: '42' })).toBe(false);
    } finally {
      editor.unmount();
    }
  });

  it('retains the runtime checks and the dynamic controller contract', () => {
    const editor = createQalmaEditor({
      plugins: [LinkPlugin],
      content: '<p>Hello</p>',
    });
    const dynamic: QalmaEditorController = editor;
    const run = (name: string, value: unknown) => editor.execute(name, value);
    const read = (name: string) => editor.query(name);
    expectTypeOf(read).returns.toBeUnknown();
    expectTypeOf(dynamic.query<string>('dynamic')).toEqualTypeOf<
      string | null
    >();
    expect(editor.query('link')).toBeNull();
    editor.mount(document.createElement('div'));
    try {
      selectText(editor, 'Hello');
      expect(run('setLink', { href: 42 })).toBe(false);
      expect(run('setLink', 'javascript:alert(1)')).toBe(false);
      expect(run('missing', '/docs')).toBe(false);
      expect(editor.html()).toBe('<p>Hello</p>');
      expect(editor.execute('setLink', '/docs')).toBe(true);
      expect(editor.query('link')?.href).toBe('/docs');
      expect(dynamic.query<LinkState>('link')).toEqual(read('link'));
      expect(read('missing')).toBeNull();
    } finally {
      editor.unmount();
    }

    const plugins: readonly QalmaPlugin[] = [LinkPlugin];
    const legacy = createQalmaEditor({ plugins });
    expect(legacy.canExecute('missing', 42)).toBe(false);
    expectTypeOf(
      legacy.query<LinkState>('link'),
    ).toEqualTypeOf<LinkState | null>();
  });
});
