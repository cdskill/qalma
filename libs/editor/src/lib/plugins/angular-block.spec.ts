import '@angular/compiler';
import {
  ApplicationRef,
  Component,
  DestroyRef,
  EventEmitter,
  Output,
  signal,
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
  selectText,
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
const widgets = new InjectionToken<Widget[]>('widgets');

@Component({
  selector: 'qalma-test-widget',
  template: '<button [disabled]="disabled">{{ label }}</button>',
})
class Widget {
  // eslint-disable-next-line @angular-eslint/no-input-rename -- exercise aliased third-party fields
  @Input('caption') label = '';
  @Input() disabled = false;
  @Input() selected = false;
  @Input() theme = 'original';
  // eslint-disable-next-line @angular-eslint/no-output-rename -- exercise aliased third-party events
  @Output('changed') rename = new EventEmitter<string>();
  @Output() deleted = new EventEmitter<void>();
  internal = 'not an input';
  constructor() {
    inject(widgets).push(this);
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
  let mounted: Widget[];
  beforeAll(() => {
    setupTestBed();
  });
  beforeEach(() => {
    instances = [];
    mounted = [];
    TestBed.configureTestingModule({
      providers: [
        { provide: cards, useValue: instances },
        { provide: widgets, useValue: mounted },
      ],
    });
    editor = make();
    editor.mount(document.createElement('div'), TestBed.inject(Injector));
  });
  afterEach(() => {
    editor.unmount();
    TestBed.resetTestingModule();
  });

  describe('mapping a component with its own API', () => {
    const prefix = signal('Issue');
    const config = {
      ...definition,
      name: 'widget' as const,
      component: Widget,
    };
    const changes: string[] = [];
    const plugin = createAngularBlock({
      ...config,
      inputs: (b) => ({
        label: prefix() + ': ' + b.attrs().title,
        disabled: !b.editable(),
        selected: b.selected(),
      }),
      outputs: (b) => ({
        rename: (value) => {
          expectTypeOf(value).toEqualTypeOf<string>();
          changes.push(value);
          b.update({ title: value });
        },
        deleted: () => b.remove(),
      }),
    });
    const create = () =>
      createQalmaEditor({ plugins: [plugin, HistoryPlugin, DragHandlePlugin] });
    let mapped = create();
    beforeEach(() => {
      changes.length = 0;
      prefix.set('Issue');
      mapped = create();
      mapped.mount(document.createElement('div'), TestBed.inject(Injector));
      expect(mapped.execute('insertWidget', example)).toBe(true);
    });
    afterEach(() => mapped.unmount());

    it('uses property names for aliases, preserves defaults and reacts to selection and host signals', () => {
      const card = mounted[0];
      expect(card.label).toBe('Issue: Fix');
      expect(card.theme).toBe('original');
      expect(card.selected).toBe(false);
      prefix.set('Task');
      mapped.execute('selectBlock', { pos: 0 });
      TestBed.tick();
      expect(card.label).toBe('Task: Fix');
      expect(card.selected).toBe(true);
      expect(mapped.html()).not.toContain('Task');
      expect(mapped.getJSON().content?.[0].attrs).toEqual(example);
    });

    it('updates and undoes without creating a second instance or subscription', () => {
      const card = mounted[0];
      card.rename.emit('Review');
      TestBed.tick();
      expect(card.label).toBe('Issue: Review');
      expect(mapped.execute('undo')).toBe(true);
      TestBed.tick();
      expect(card.label).toBe('Issue: Fix');
      card.rename.emit('Next');
      expect(mounted).toHaveLength(1);
      expect(changes).toEqual(['Review', 'Next']);
      expect(mapped.html()).toContain('Next open');
    });

    it('rejects invalid patches and ignores outputs while read-only', () => {
      const card = mounted[0];
      card.rename.emit(' ');
      expect(mapped.html()).toContain('Fix open');
      mapped.setEditable(false);
      TestBed.tick();
      expect(card.disabled).toBe(true);
      card.rename.emit('Hidden');
      card.deleted.emit();
      expect(changes).toEqual([' ']);
      expect(mapped.html()).toContain('Fix open');
      mapped.setEditable(true);
      card.rename.emit('Valid');
      expect(mapped.html()).toContain('Valid open');
    });

    it('removes only the emitting widget after a position shift, detaches listeners and restores on undo', () => {
      const card = mounted[0];
      const view = getEditorView(mapped);
      view.dispatch(
        view.state.tr.insert(
          0,
          view.state.schema.nodes['paragraph'].create(
            null,
            view.state.schema.text('Keep'),
          ),
        ),
      );
      card.deleted.emit();
      expect(mapped.html()).toBe('<p>Keep</p>');
      expect(card.rename.observed).toBe(false);
      expect(card.deleted.observed).toBe(false);
      mapped.execute('undo');
      expect(mapped.html()).toContain('Fix open');
      card.rename.emit('Stale');
      expect(changes).toEqual([]);
      expect(mounted).toHaveLength(2);
      mapped.unmount();
      expect(mounted[1].rename.observed).toBe(false);
    });

    it('isolates two widgets and ignores events from the previous document', () => {
      const initial = mapped.getStoredDocument();
      const first = mounted[0];
      const view = getEditorView(mapped);
      const second = view.state.schema.nodes['widget'].create({
        ...example,
        title: 'Second',
      });
      view.dispatch(view.state.tr.insert(view.state.doc.content.size, second));
      const other = mounted[1];
      other.rename.emit('Updated');
      expect(mapped.getJSON().content?.map((n) => n.attrs?.['title'])).toEqual([
        'Fix',
        'Updated',
      ]);
      mapped.setStoredDocument(initial);
      expect(other.rename.observed).toBe(false);
      other.deleted.emit();
      other.rename.emit('Late');
      expect(mapped.getJSON()).toEqual(initial.document);
      expect(changes).toEqual(['Updated']);
      expect(first.label).toBe('Issue: Fix');
    });

    it('supports a mapping with default inputs and no outputs', () => {
      const minimal = createAngularBlock({ ...config, inputs: () => ({}) });
      const other = createQalmaEditor({ plugins: [minimal] });
      other.setJSON(mapped.getJSON());
      other.mount(document.createElement('div'), TestBed.inject(Injector));
      try {
        expect(mounted[1].theme).toBe('original');
        expect(mounted[1].rename.observed).toBe(false);
        expect(other.html()).toBe(mapped.html());
      } finally {
        other.unmount();
      }
    });

    it('can remove the only block and undo it', () => {
      mounted[0].deleted.emit();
      expect(mapped.html()).toBe('<p></p>');
      expect(mapped.execute('undo')).toBe(true);
      expect(mapped.html()).toContain('Fix open');
    });

    it('rejects public properties that are not Angular inputs before attaching a view', () => {
      const invalid = createAngularBlock({
        ...config,
        inputs: () => ({ internal: 'bad' }),
      });
      const other = createQalmaEditor({ plugins: [invalid] });
      other.setJSON(mapped.getJSON());
      const app = TestBed.inject(ApplicationRef);
      const count = app.viewCount;
      expect(() =>
        other.mount(document.createElement('div'), TestBed.inject(Injector)),
      ).toThrow('Unknown Angular input internal');
      expect(app.viewCount).toBe(count);
      other.unmount();
    });

    it('checks mapping names and values at compile time', () => {
      // @ts-expect-error the mapped command still checks the status union
      mapped.chain().insertWidget({ title: 'name', state: 'bad' });
      // @ts-expect-error a numeric label is not accepted
      createAngularBlock({ ...config, inputs: () => ({ label: 42 }) });
      // @ts-expect-error unexpected input alongside a valid key
      createAngularBlock({
        ...config,
        inputs: () => ({ label: 'ok', extra: true }),
      });
      createAngularBlock({
        ...config,
        inputs: () => ({}),
        // @ts-expect-error output aliases are resolved from property names
        outputs: () => ({ deleted: () => true, changed: () => true }),
      });
      createAngularBlock({
        ...config,
        inputs: () => ({}),
        // @ts-expect-error event is a string
        outputs: () => ({ rename: (n: number) => n }),
      });
    });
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

  it('inserts a card at a tracked target without letting later text edits swallow it', () => {
    editor.setHtml('<p>Before</p><p>Replace</p><p>After</p>');
    selectText(editor, 'Replace');
    const target = editor.captureSelection();
    selectText(editor, 'After');
    expect(editor.chain(target).insertIssue(example).run()).toBe(true);
    expect(instances).toHaveLength(1);
    expect(editor.getJSON().content?.map((node) => node.type)).toEqual([
      'paragraph',
      'issue',
      'paragraph',
    ]);
    const { state } = getEditorView(editor);
    expect(
      state.doc.textBetween(state.selection.from, state.selection.to),
    ).toBe('After');
    expect(editor.captureRange({ from: 1, to: state.selection.to })).toBeNull();
    expect(editor.execute('undo')).toBe(true);
    expect(instances[0].destroyed).toBe(1);
    expect(editor.html()).toBe('<p>Before</p><p>Replace</p><p>After</p>');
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

  it.each([
    ['# Heading', '\\# Heading'],
    ['- item', '\\- item'],
    ['1. item', '1\\. item'],
    ['First\n## Next', 'First\n\\## Next'],
  ])('exports %s as a plain Markdown label', (title, escaped) => {
    editor.execute('insertIssue', { ...example, title });
    expect(editor.getMarkdown()).toBe(escaped + ' open');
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
