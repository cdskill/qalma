import '@angular/compiler';
import {
  ApplicationRef,
  Component,
  DestroyRef,
  Injector,
  InjectionToken,
  inject,
  Input,
} from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { setupTestBed } from '@analogjs/vitest-angular/setup-testbed';
import { expectTypeOf } from 'vitest';

import {
  createAngularBlock,
  createQalmaEditor,
  DragHandlePlugin,
  HistoryPlugin,
  PasteRulesPlugin,
  QalmaBlock,
  QalmaEditorController,
} from '../../index';
import {
  getEditorView,
  pasteClipboard,
} from '../../../testing/editor-test-utils';

interface Issue {
  title: string;
  state: 'open' | 'done';
}
const example: Issue = { title: 'Fix', state: 'open' };
const cards = new InjectionToken<Card[]>('cards');
@Component({
  selector: 'qalma-test-card',
  template: '<button>{{ block.attrs().title }}</button>',
})
class Card {
  @Input({ required: true }) block!: QalmaBlock<Issue>;
  destroyed = 0;
  constructor() {
    inject(cards).push(this);
    inject(DestroyRef).onDestroy(() => this.destroyed++);
  }
}
const definition = {
  name: 'issue' as const,
  component: Card,
  attributes: {
    title: (v: string): v is string => v.trim().length > 0 && v.length < 50,
    state: (v: string): v is Issue['state'] => v === 'open' || v === 'done',
  },
  text: ({ title, state }: Issue) => title + ' ' + state,
};
const issue = createAngularBlock(definition);
const make = () =>
  createQalmaEditor({
    plugins: [issue, HistoryPlugin, DragHandlePlugin, PasteRulesPlugin],
  });
describe('Angular blocks', () => {
  let editor: ReturnType<typeof make>;
  let instances: Card[];
  beforeAll(() => {
    setupTestBed();
  });
  beforeEach(() => {
    instances = [];
    TestBed.configureTestingModule({
      providers: [{ provide: cards, useValue: instances }],
    });
    editor = make();
    editor.mount(document.createElement('div'), TestBed.inject(Injector));
  });
  afterEach(() => {
    editor.unmount();
    TestBed.resetTestingModule();
  });

  it('rejects unsafe names, missing inputs and collisions before mounting', () => {
    expect(() =>
      createAngularBlock({ ...definition, name: 'constructor' }),
    ).toThrow();
    expect(() =>
      createAngularBlock({ ...definition, name: 'bad"name' }),
    ).toThrow();
    const attributes = {
      ...definition.attributes,
      'unsafe-key': definition.attributes.title,
    };
    expect(() => createAngularBlock({ ...definition, attributes })).toThrow();
    class MissingInput {
      block!: QalmaBlock<Issue>;
    }
    expect(() =>
      createAngularBlock({ ...definition, component: MissingInput }),
    ).toThrow('block input');
    expect(() => createQalmaEditor({ plugins: [issue, issue] })).toThrow(
      'Duplicate',
    );
  });

  it('infers insert arguments in chained and direct calls', () => {
    expectTypeOf(editor.chain().insertIssue)
      .parameter(0)
      .toEqualTypeOf<Issue>();
    // @ts-expect-error a title is required
    expect(editor.execute('insertIssue', { state: 'open' })).toBe(false);
    // @ts-expect-error invalid enum member
    editor.chain().insertIssue({ title: 'Fix', state: 'bad' });
    // @ts-expect-error the command is derived from the exact block name
    expect(editor.execute('insertCard', example)).toBe(false);
    expect(editor.chain().insertIssue(example).run()).toBe(true);
    expect(instances).toHaveLength(1);
  });

  it('preserves the instance and selection across edits and distinct undo steps', () => {
    editor.execute('insertIssue', example);
    editor.execute('selectBlock', { pos: 0 });
    const block = instances[0].block;
    expect(block.selected()).toBe(true);
    expect(block.update({ state: 'done' })).toBe(true);
    expect(block.selected()).toBe(true);
    expect(block.update({ title: 'Review' })).toBe(true);
    expect(instances).toHaveLength(1);
    expect(editor.execute('undo')).toBe(true);
    expect(block.attrs()).toEqual({ ...example, state: 'done' });
    expect(editor.execute('undo')).toBe(true);
    expect(block.attrs()).toEqual(example);
    expect(editor.execute('redo')).toBe(true);
    expect(block.attrs().state).toBe('done');
  });

  it('resolves positions after inserting content before a card', () => {
    editor.execute('insertIssue', example);
    const block = instances[0].block;
    const view = getEditorView(editor);
    view.dispatch(
      view.state.tr.insert(0, view.state.schema.nodes['paragraph'].create()),
    );
    expect(block.update({ title: 'Moved' })).toBe(true);
    expect(editor.getJSON().content?.[1].attrs?.['title']).toBe('Moved');
  });

  it('releases Angular views on removal and unmount and rejects retained callbacks', () => {
    const app = TestBed.inject(ApplicationRef);
    const initial = app.viewCount;
    editor.execute('insertIssue', example);
    expect(app.viewCount).toBe(initial + 1);
    const retained = instances[0].block;
    editor.execute('deleteBlock', { pos: 0 });
    expect(instances[0].destroyed).toBe(1);
    expect(app.viewCount).toBe(initial);
    editor.execute('insertIssue', example);
    expect(retained.update({ title: 'Stale' })).toBe(false);
    editor.unmount();
    expect(instances.map((card) => card.destroyed)).toEqual([1, 1]);
    expect(app.viewCount).toBe(initial);
  });

  it('isolates component providers and editability across mounts of a shared plugin', () => {
    const other = make();
    const local: Card[] = [];
    const injector = Injector.create({
      providers: [{ provide: cards, useValue: local }],
      parent: TestBed.inject(Injector),
    });
    try {
      editor.execute('insertIssue', example);
      other.setStoredDocument(editor.getStoredDocument());
      other.setEditable(false);
      other.mount(document.createElement('div'), injector);
      expect(instances).toHaveLength(1);
      expect(local).toHaveLength(1);
      expect(local[0].block.update({ state: 'done' })).toBe(false);
      expect(instances[0].block.update({ state: 'done' })).toBe(true);
      expect(local[0].block.attrs().state).toBe('open');
    } finally {
      other.unmount();
      injector.destroy();
    }
    expect(local[0].destroyed).toBe(1);
    expect(instances[0].destroyed).toBe(0);
  });

  it('refuses invalid, unchanged and read-only updates without polluting undo', () => {
    editor.execute('insertIssue', example);
    const block = instances[0].block;
    expect(Object.isFrozen(block.attrs())).toBe(true);
    expect(block.update({ title: ' ' })).toBe(false);
    expect(block.update({ title: example.title })).toBe(false);
    expect(block.update({ ...example, onclick: 'bad' } as Issue)).toBe(false);
    editor.setEditable(false);
    expect(block.editable()).toBe(false);
    expect(block.update({ state: 'done' })).toBe(false);
    expect(editor.execute('insertIssue', example)).toBe(false);
    editor.setEditable(true);
    editor.execute('undo');
    expect(editor.html()).toBe('<p></p>');
  });

  it('keeps escaped text and validated fields across HTML, stored JSON and a plain mount', () => {
    const title = '<img src=x onerror="bad">';
    editor.execute('insertIssue', { ...example, title });
    const html = editor.html();
    expect(html).toContain('&lt;img');
    expect(html).not.toContain('<button');
    expect(editor.getMarkdown()).toContain(
      '&lt;img src=x onerror="bad"&gt; open',
    );
    const stored = editor.getStoredDocument();
    const other = make();
    other.setStoredDocument(stored);
    expect(other.getJSON()).toEqual(editor.getJSON());
    const host = document.createElement('div');
    other.mount(host);
    try {
      expect(host.querySelector('img,button')).toBeNull();
      expect(host.textContent).toContain(title + ' open');
      other.setHtml(
        html.replace('data-field-title', 'onclick="bad" data-field-title'),
      );
      expect(other.html()).toBe(html);
    } finally {
      other.unmount();
    }
  });

  it('pastes only registered fields and derives the label from validated attributes', () => {
    pasteClipboard(editor, {
      text: 'Forged label',
      html: '<div data-qalma-block="issue" data-field-title="Fix" data-field-state="open" data-field-unknown="x" onclick="bad()">Forged label</div>',
    });
    expect(instances).toHaveLength(1);
    expect(instances[0].block.attrs()).toEqual(example);
    expect(editor.html()).toContain('Fix open');
    expect(editor.html()).not.toMatch(/onclick|unknown|Forged/);
  });

  it.each(['issue', 'unknown', 'constructor'])(
    'pastes an invalid or unavailable %s as text',
    (name) => {
      pasteClipboard(editor, {
        text: 'Fallback',
        html: `<div data-qalma-block="${name}" data-field-title="Fix" data-field-state="invalid">Fallback</div>`,
      });
      expect(instances).toHaveLength(0);
      expect(editor.html()).toBe('<p>Fallback</p>');
    },
  );

  it('rejects invalid HTML and JSON even before mounting', () => {
    const other = make();
    other.setHtml(
      '<div data-qalma-block="issue" data-field-title="Title" data-field-state="bad">fallback</div>',
    );
    expect(other.getJSON().content?.[0].type).toBe('paragraph');
    expect(other.html()).toContain('fallback');
    expect(() =>
      other.setJSON({
        type: 'doc',
        content: [{ type: 'issue', attrs: { ...example, state: 42 } }],
      }),
    ).toThrow();
    expect(other.html()).toContain('fallback');
  });

  it.each([
    null,
    {},
    { title: ' ', state: 'open' },
    { ...example, title: [] },
    { ...example, onload: 'bad' },
  ])('rejects untrusted command data %j', (value) => {
    const dynamic: QalmaEditorController = editor;
    expect(dynamic.canExecute('insertIssue', value)).toBe(false);
    expect(dynamic.execute('insertIssue', value)).toBe(false);
    expect(instances).toHaveLength(0);
  });
});
