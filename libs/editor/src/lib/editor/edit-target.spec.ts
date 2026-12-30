import { TablePlugin } from '@qalma/editor/table';
import { NodeSelection, Plugin } from 'prosemirror-state';
import { expectTypeOf, vi } from 'vitest';

import {
  BlockquotePlugin,
  createQalmaEditor,
  createQalmaPlugin,
  EditingPlugin,
  HardBreakPlugin,
  HistoryPlugin,
  HorizontalRulePlugin,
  LinkPlugin,
  QalmaCommandHandler,
  QalmaContentLimits,
  QalmaEditTarget,
  SelectionPlugin,
  TextFormattingKit,
} from '../../index';
import {
  findTextRange,
  getEditorView,
  placeCursorAfterText,
  selectEditorRange,
  selectText,
} from '../../../testing/editor-test-utils';

const annotate: QalmaCommandHandler<{ label: string }> = (
  state,
  dispatch,
  _view,
  input,
) => {
  if (
    !input ||
    typeof input !== 'object' ||
    !('label' in input) ||
    typeof input.label !== 'string'
  )
    return false;
  dispatch?.(state.tr.insertText(input.label));
  return true;
};

function setup(
  content = '<p>First</p><p>Second</p>',
  contentLimits?: Partial<QalmaContentLimits>,
  hook?: Plugin,
) {
  const editor = createQalmaEditor({
    content,
    contentLimits,
    plugins: [
      EditingPlugin,
      SelectionPlugin,
      HistoryPlugin,
      ...TextFormattingKit,
      LinkPlugin,
      BlockquotePlugin,
      HardBreakPlugin,
      HorizontalRulePlugin,
      TablePlugin.configure({ resizable: false }),
      createQalmaPlugin({
        key: 'app',
        commands: () => ({ annotate }),
        prosemirrorPlugins: () => (hook ? [hook] : []),
      }),
    ],
  });
  editor.mount(document.createElement('div'));
  cleanup.push(() => editor.unmount());
  return editor;
}

const cleanup: (() => void)[] = [];
afterEach(() => {
  for (const unmount of cleanup.splice(0)) unmount();
});

describe('tracked edits', () => {
  it('maps past typing, applies a chain once without stealing focus and isolates undo and redo', () => {
    const editor = setup();
    selectText(editor, 'Second');
    const target = editor.captureSelection();
    expect(target?.text).toBe('Second');
    const delayed = editor
      .chain(target)
      .replaceSelection('Après 🚀')
      .toggleBold()
      .toggleItalic()
      .toggleStrike()
      .setLink('/docs')
      .toggleBlockquote();
    placeCursorAfterText(editor, 'First');
    editor.execute('insertText', '!');
    const view = getEditorView(editor);
    const update = vi.spyOn(view, 'updateState');
    const focus = vi.spyOn(view, 'focus');
    const live = editor.query('selection');
    expect(delayed.run()).toBe(true);
    expect(update).toHaveBeenCalledTimes(1);
    expect(focus).not.toHaveBeenCalled();
    expect(editor.query('selection')).toEqual(live);
    expect(target?.status()).toBe('applied');
    expect(editor.chain(target).deleteSelection().run()).toBe(false);
    for (const tag of [
      '<blockquote>',
      '<strong>',
      '<em>',
      '<s>',
      'href="/docs"',
      'Après 🚀',
    ])
      expect(editor.html()).toContain(tag);
    expect(editor.execute('undo')).toBe(true);
    expect(editor.html()).toBe('<p>First!</p><p>Second</p>');
    expect(editor.execute('redo')).toBe(true);
    expect(editor.html()).toContain('Après 🚀');
  });
  it('targets duplicate text by position and preserves surrounding marks', () => {
    const editor = setup('<p>same</p><p><strong>same</strong></p>');
    const target = editor.captureRange({ from: 7, to: 11 });
    expect(editor.chain(target).replaceSelection('été').run()).toBe(true);
    expect(editor.html()).toBe('<p>same</p><p><strong>été</strong></p>');
  });
  it('keeps insertions at both edges outside the target across multiple steps', () => {
    const editor = setup();
    const target = editor.captureRange(findTextRange(editor, 'First'));
    const view = getEditorView(editor);
    view.dispatch(view.state.tr.insertText('>', 6).insertText('<', 1));
    expect(editor.chain(target).deleteSelection().run()).toBe(true);
    expect(editor.html()).toBe('<p>&lt;&gt;</p><p>Second</p>');
  });
  it('supports app-defined commands without the text plugin or a live selection change', () => {
    const editor = createQalmaEditor({
      plugins: [
        createQalmaPlugin({ key: 'app', commands: () => ({ annotate }) }),
      ],
    });
    editor.mount(document.createElement('div'));
    cleanup.push(() => editor.unmount());
    expect(
      editor.chain(editor.captureSelection()).annotate({ label: 'app' }).run(),
    ).toBe(true);
    expect(editor.html()).toBe('<p>app</p>');
  });
  it('inserts a table at a saved caret and remaps the current cursor', () => {
    const editor = setup();
    placeCursorAfterText(editor, 'First');
    const target = editor.captureSelection();
    selectText(editor, 'Second');
    expect(
      editor.chain(target).insertTable({ rows: 2, columns: 3 }).run(),
    ).toBe(true);
    expect(editor.html().match(/<tr>/g)).toHaveLength(2);
    expect(editor.query('selection')?.text).toBe('Second');
  });
  it('can format without replacement and rejects a conflicting outstanding target', () => {
    const editor = setup();
    selectText(editor, 'Second');
    const first = editor.captureSelection();
    const other = editor.captureSelection();
    const untouched = editor.captureRange(findTextRange(editor, 'First'));
    expect(editor.chain(first).toggleBold().run()).toBe(true);
    expect(other?.status()).toBe('conflict');
    expect(untouched?.status()).toBe('active');
    expect(editor.chain(other).replaceSelection('lost').run()).toBe(false);
    expect(editor.html()).toBe('<p>First</p><p><strong>Second</strong></p>');
  });
  it('detects changed block context even when wrapping leaves text unchanged', () => {
    const editor = setup();
    selectText(editor, 'First');
    const target = editor.captureSelection();
    const other = editor.captureRange(findTextRange(editor, 'Second'));
    editor.execute('toggleBlockquote');
    expect(target?.status()).toBe('conflict');
    expect(other?.status()).toBe('active');
  });
  it('tracks many independent edits without searching for matching text', () => {
    const editor = setup('<p>same</p>'.repeat(200));
    const targets = Array.from({ length: 20 }, (_, i) =>
      editor.captureRange({ from: 6 * i + 1, to: 6 * i + 5 }),
    );
    const view = getEditorView(editor);
    const tr = view.state.tr;
    for (let i = 0; i < 50; i++) tr.insertText('x', 1);
    view.dispatch(tr);
    expect(targets.every((t) => t?.status() === 'active')).toBe(true);
    for (const [index, target] of targets.entries()) {
      expect(editor.chain(target).replaceSelection(String(index)).run()).toBe(
        true,
      );
    }
    expect(editor.html()).toContain('<p>18</p><p>19</p><p>same</p>');
  });
  it('never retries a changed range even if the original text returns', () => {
    const editor = setup();
    const target = editor.captureRange(findTextRange(editor, 'Second'));
    const view = getEditorView(editor);
    view.dispatch(view.state.tr.insertText('!', 10));
    expect(target?.status()).toBe('conflict');
    editor.execute('undo');
    expect(editor.chain(target).replaceSelection('bad').run()).toBe(false);
  });
  it('leaves a failed chain retryable with no partial changes', () => {
    const editor = setup();
    selectText(editor, 'Second');
    const target = editor.captureSelection();
    expect(
      editor
        .chain(target)
        .replaceSelection('new')
        .setLink('javascript:alert(1)')
        .run(),
    ).toBe(false);
    expect(target?.status()).toBe('active');
    expect(editor.canExecute('undo')).toBe(false);
    expect(editor.chain(target).replaceSelection('new').run()).toBe(true);
  });
  it('only consumes accepted transactions and maps plugin-appended steps', () => {
    let reject = true;
    const editor = setup(
      undefined,
      undefined,
      new Plugin({
        filterTransaction: (tr) => !tr.docChanged || !reject,
        appendTransaction: (trs, _old, state) =>
          trs.some((tr) => tr.docChanged) ? state.tr.insertText('!', 1) : null,
      }),
    );
    const first = editor.captureRange(findTextRange(editor, 'First'));
    const second = editor.captureRange(findTextRange(editor, 'Second'));
    expect(editor.chain(first).replaceSelection('A').run()).toBe(false);
    expect(first?.status()).toBe('active');
    reject = false;
    expect(editor.chain(first).replaceSelection('A').run()).toBe(true);
    expect(editor.chain(second).replaceSelection('B').run()).toBe(true);
    expect(editor.html()).toBe('<p>!!A</p><p>B</p>');
  });
  it('preserves stored marks at both carets and refuses stale insertions', () => {
    const editor = setup();
    placeCursorAfterText(editor, 'First');
    editor.execute('toggleBold');
    const target = editor.captureSelection();
    const stale = editor.captureSelection();
    placeCursorAfterText(editor, 'Second');
    editor.execute('toggleItalic');
    expect(editor.chain(target).toggleBold().run()).toBe(false);
    expect(editor.chain(target).insertText('!').run()).toBe(true);
    expect(stale?.status()).toBe('conflict');
    editor.execute('insertText', '?');
    expect(editor.html()).toBe(
      '<p>First<strong>!</strong></p><p>Second<em>?</em></p>',
    );
  });
  it('never falls back to the current selection on invalid, foreign or released handles', () => {
    const editor = setup();
    selectText(editor, 'First');
    const target = editor.captureSelection();
    expect(setup().chain(target).replaceSelection('no').run()).toBe(false);
    expect(editor.chain(null).deleteSelection().run()).toBe(false);
    target?.release();
    target?.release();
    expect(target?.status()).toBe('released');
    expect(editor.chain(target).deleteSelection().run()).toBe(false);
    expect(editor.html()).toContain('First');
  });
  it.each(['html', 'json', 'readonly', 'unmount'])(
    'invalidates pending edits on %s',
    (mode) => {
      const editor = setup();
      const target = editor.captureSelection();
      if (mode === 'html') editor.setHtml('<p>New</p>');
      if (mode === 'json') editor.setJSON(editor.getJSON());
      if (mode === 'readonly') editor.setEditable(false);
      if (mode === 'unmount') editor.unmount();
      expect(target?.status()).toBe('conflict');
      if (mode === 'readonly' || mode === 'unmount')
        expect(editor.captureSelection()).toBeNull();
      editor.setEditable(true);
      expect(editor.chain(target).insertText('no').run()).toBe(false);
    },
  );
  it('rejects invalid positions and split surrogate pairs', () => {
    const editor = setup('<p>😀!</p>');
    for (const [from, to] of [
      [0, 1],
      [1, 2],
      [2, 3],
      [-1, 1],
      [NaN, 1],
      [1, 4.1],
      [4, 3],
      [1, 5],
      [1, 99],
    ])
      expect(editor.captureRange({ from, to })).toBeNull();
    expect(
      editor
        .chain(editor.captureRange({ from: 1, to: 3 }))
        .replaceSelection('👍')
        .run(),
    ).toBe(true);
    expect(editor.html()).toBe('<p>👍!</p>');
  });
  it('rejects node selections and ranges that would consume an atom', () => {
    const editor = setup('<p>A</p><hr><p>B</p>');
    const view = getEditorView(editor);
    view.dispatch(
      view.state.tr.setSelection(NodeSelection.create(view.state.doc, 3)),
    );
    expect(editor.captureSelection()).toBeNull();
    expect(editor.execute('deleteSelection')).toBe(false);
    selectEditorRange(editor, 1, 6);
    expect(editor.captureSelection()).toBeNull();
    expect(editor.execute('replaceSelection', 'oops')).toBe(false);
  });
  it('allows edits within one table cell but never across cells', () => {
    const editor = setup('<table><tr><td>A</td><td>B</td></tr></table>');
    const a = findTextRange(editor, 'A');
    const b = findTextRange(editor, 'B');
    expect(editor.captureRange({ from: a.from, to: b.to })).toBeNull();
    expect(
      editor.chain(editor.captureRange(a)).replaceSelection('safe').run(),
    ).toBe(true);
  });
  it('captures hard breaks and spans adjacent paragraphs', () => {
    const editor = setup('<p>A<br>B</p><p>C</p>');
    const target = editor.captureRange({
      from: 1,
      to: findTextRange(editor, 'C').to,
    });
    expect(target?.text).toBe('A\nB\nC');
    expect(editor.chain(target).replaceSelection('D').run()).toBe(true);
    expect(editor.html()).toBe('<p>D</p>');
  });
});

describe('EditingPlugin', () => {
  it('distinguishes plain text, replacement, deletion and schema-parsed content', () => {
    const editor = setup('<p>Hello</p>');
    expect(editor.canExecute('insertText', 'x')).toBe(true);
    expect(editor.execute('replaceSelection', 'x')).toBe(false);
    expect(editor.execute('deleteSelection')).toBe(false);
    selectText(editor, 'Hello');
    expect(editor.canExecute('insertText', 'x')).toBe(false);
    expect(editor.execute('replaceSelection', '')).toBe(false);
    expect(editor.execute('replaceSelection', '<em>text</em>')).toBe(true);
    expect(editor.html()).toBe('<p>&lt;em&gt;text&lt;/em&gt;</p>');
    expect(editor.execute('insertContent', '<script>bad()</script>')).toBe(
      false,
    );
    expect(
      editor.execute('insertContent', '<strong onclick="bad()">Hello</strong>'),
    ).toBe(true);
    expect(editor.html()).toBe('<p><strong>Hello</strong></p>');
  });
  it('checks size before parsing and the resulting document before commit', () => {
    const editor = setup('<p>1234</p>', {
      maxHtmlLength: 16,
      maxJsonTextLength: 5,
    });
    const target = editor.captureSelection();
    expect(() =>
      editor.chain(target).insertContent('<p>1234567890</p>').run(),
    ).toThrow(RangeError);
    expect(() => editor.chain(target).insertText('12').run()).toThrow(
      RangeError,
    );
    expect(target?.status()).toBe('active');
    expect(editor.html()).toBe('<p>1234</p>');
    expect(editor.chain(target).insertText('5').run()).toBe(true);
  });
  it('validates dynamic payloads and preserves installed command types', () => {
    const editor = setup();
    const command = String('insertText');
    expect(editor.execute(command, 123)).toBe(false);
    expectTypeOf(
      editor.captureSelection(),
    ).toEqualTypeOf<QalmaEditTarget | null>();
    const typed = () => {
      const chain = editor.chain(editor.captureSelection());
      // @ts-expect-error Text is required.
      chain.replaceSelection();
      // @ts-expect-error A number is not text.
      editor.execute('insertText', 1);
      // @ts-expect-error Deletion does not accept a payload.
      chain.deleteSelection('unexpected');
      // @ts-expect-error Typed plugin arguments survive targeting.
      chain.insertTable({ columns: '3' });
      // @ts-expect-error App-defined values remain typed.
      chain.annotate({ label: false });
      // @ts-expect-error Uninstalled commands stay unavailable.
      chain.toggleHeading();
      // @ts-expect-error Positions are not handles.
      editor.chain({ from: 1, to: 3 });
    };
    expectTypeOf(typed).toBeFunction();
  });
});
