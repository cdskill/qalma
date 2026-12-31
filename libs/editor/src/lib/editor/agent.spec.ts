import { TablePlugin } from '@qalma/editor/table';
import {
  blockquoteTool,
  connectQalmaAgent,
  linkTool,
  rewriteTextTool,
  tableTool,
  toggleMarkTool,
  type QalmaAgentRequest,
  type QalmaAgentReply,
  type QalmaAgentTool,
} from '@qalma/editor/ai';
import {
  BlockquotePlugin,
  BoldPlugin,
  EditingPlugin,
  HistoryPlugin,
  LinkPlugin,
  TextFormattingKit,
  createQalmaEditor,
} from '../../index';
import {
  placeCursorAfterText,
  selectText,
} from '../../../testing/editor-test-utils';
import { vi } from 'vitest';

const original = '<p>First</p><p>Second</p>';
const release: (() => void)[] = [];
afterEach(() => release.splice(0).forEach((fn) => fn()));

function setup() {
  const editor = createQalmaEditor({
    content: original,
    plugins: [
      EditingPlugin,
      ...TextFormattingKit,
      HistoryPlugin,
      LinkPlugin,
      BlockquotePlugin,
      TablePlugin.configure({ resizable: false }),
    ],
  });
  editor.mount(document.createElement('div'));
  release.push(() => editor.unmount());
  selectText(editor, 'Second');
  return editor;
}

const tools = [
  rewriteTextTool(),
  toggleMarkTool('bold'),
  toggleMarkTool('italic'),
  toggleMarkTool('strike'),
  toggleMarkTool('underline'),
  linkTool(),
  blockquoteTool(),
  tableTool(),
] as const;
const rewrite = { name: 'rewrite_text', input: { text: 'New' } };
const bold = { name: 'toggle_bold', input: {} };
const link = { name: 'set_link', input: { href: 'https://example.org/docs' } };
const table = {
  name: 'insert_table',
  input: { headers: ['Who', 'When'], rows: [['Sam', 'March 4']] },
};
function make(reply: QalmaAgentReply) {
  const editor = setup();
  const agent = connectQalmaAgent({ editor, tools, run: () => reply });
  return { editor, agent };
}

describe('agent connection', () => {
  it('advertises only the host choices without sharing the document, target or command handlers', async () => {
    const editor = setup();
    const run = vi.fn((request: QalmaAgentRequest) =>
      request.text.toUpperCase(),
    );
    const agent = connectQalmaAgent({
      editor,
      tools: [rewriteTextTool()],
      run,
    });
    await agent.propose('Uppercase');
    expect(run.mock.calls[0][0]).toEqual({
      text: 'Second',
      instruction: 'Uppercase',
      signal: expect.any(AbortSignal),
      tools: [
        {
          name: 'rewrite_text',
          description: expect.any(String),
          inputSchema: expect.objectContaining({
            required: ['text'],
            additionalProperties: false,
          }),
        },
      ],
    });
    expect(agent.text()).toBe('SECOND');
    expect(editor.html()).toBe(original);
    expect(agent.accept()).toBe(true);
    expect(agent.accept()).toBe(false);
    expect(agent.status()).toBe('applied');
    expect(editor.html()).toBe('<p>First</p><p>SECOND</p>');
  });

  it('checks dynamic configuration, duplicate tool names and missing plugins', () => {
    const editor = createQalmaEditor({ plugins: [EditingPlugin] });
    const options = { editor, run: () => '' };
    expect(editor.hasCommand('replaceSelection')).toBe(true);
    expect(editor.hasCommand('constructor')).toBe(false);
    expect(() => connectQalmaAgent({ ...options, tools: [] })).toThrow(
      'at least one',
    );
    expect(() =>
      connectQalmaAgent({
        ...options,
        tools: [rewriteTextTool(), rewriteTextTool()],
      }),
    ).toThrow('duplicate');
    expect(() =>
      // @ts-expect-error insertContent is present but TablePlugin is absent
      connectQalmaAgent({ ...options, tools: [tableTool()] }),
    ).toThrow('insertTable');
    expect(() =>
      // @ts-expect-error LinkPlugin is absent
      connectQalmaAgent({ ...options, tools: [linkTool()] }),
    ).toThrow('setLink');
    expect(() =>
      // @ts-expect-error no bold command
      connectQalmaAgent({ ...options, tools: [toggleMarkTool('bold')] }),
    ).toThrow('toggleBold');
    expect(() =>
      connectQalmaAgent({
        editor: createQalmaEditor({ plugins: [BoldPlugin] }),
        // @ts-expect-error bold alone cannot rewrite
        tools: [rewriteTextTool()],
        run: () => '',
      }),
    ).toThrow('replaceSelection');
  });

  it('allows an application tool to parse arguments for one typed command', async () => {
    const editor = setup();
    const tool: QalmaAgentTool<typeof editor> = {
      name: 'mention_team',
      description: 'Mention the team',
      command: 'replaceSelection',
      inputSchema: { type: 'string', enum: ['team'] },
      prepare: (input) => (input === 'team' ? { value: '@team' } : null),
    };
    const agent = connectQalmaAgent({
      editor,
      tools: [tool],
      run: () => [{ name: 'mention_team', input: 'team' }],
    });
    await agent.propose('Tag team');
    expect(agent.changes()).toEqual([
      { kind: 'custom', name: 'mention_team', value: '@team' },
    ]);
    expect(agent.accept()).toBe(true);
    expect(editor.html()).toContain('@team');
    const invalid: QalmaAgentTool<typeof editor> = {
      ...tool,
      // @ts-expect-error replaceSelection requires a string, including in custom tools
      prepare: () => ({ value: 42 }),
    };
    expect(invalid.command).toBe('replaceSelection');
  });

  it('does not send an empty, invalid or read-only selection', async () => {
    const editor = setup();
    const run = vi.fn(() => 'New');
    const agent = connectQalmaAgent({ editor, tools, run });
    placeCursorAfterText(editor, 'First');
    await agent.propose('Go');
    await agent.propose('Go', { from: -1, to: 2 });
    editor.setEditable(false);
    await agent.propose('Go', { from: 1, to: 6 });
    expect(agent.error()).toBe('selection');
    expect(run).not.toHaveBeenCalled();
  });

  it('checks permission before sharing and again for the exact accepted calls', async () => {
    const editor = setup();
    let allowed = false;
    const run = vi.fn(() => [rewrite, bold]);
    const allow = vi.fn(() => allowed);
    const agent = connectQalmaAgent({ editor, tools, allow, run });
    await agent.propose('Go');
    expect(agent.error()).toBe('denied');
    expect(run).not.toHaveBeenCalled();
    allowed = true;
    await agent.propose('Go');
    allowed = false;
    expect(agent.accept()).toBe(false);
    expect(allow).toHaveBeenLastCalledWith('apply', 'Second', [rewrite, bold]);
    expect(agent.error()).toBe('denied');
    expect(editor.html()).toBe(original);
  });
});

describe('reviewing a proposal', () => {
  it('replays a typed chain on the captured range and isolates its undo step', async () => {
    const { editor, agent } = make([rewrite, bold, link]);
    await agent.propose('Improve', { from: 1, to: 6 });
    placeCursorAfterText(editor, 'Second');
    editor.execute('insertText', '!');
    expect(agent.status()).toBe('ready');
    expect(agent.changes()).toEqual([
      { kind: 'rewrite', text: 'New' },
      { kind: 'toggle', format: 'bold' },
      { kind: 'link', href: 'https://example.org/docs' },
    ]);
    expect(agent.accept()).toBe(true);
    expect(editor.html()).toContain('<strong>');
    expect(editor.html()).toContain('href="https://example.org/docs"');
    expect(editor.html()).toContain('New');
    expect(editor.execute('undo')).toBe(true);
    expect(editor.html()).toBe('<p>First</p><p>Second!</p>');
  });
  it('supports quotes and the four text marks', async () => {
    const { editor, agent } = make(
      ['bold', 'italic', 'underline', 'strike', 'blockquote'].map((mark) => ({
        name: 'toggle_' + mark,
        input: {},
      })),
    );
    await agent.propose('Format');
    expect(agent.accept()).toBe(true);
    for (const tag of ['strong', 'em', 'u', 's', 'blockquote'])
      expect(editor.html()).toContain('<' + tag + '>');
  });
  it('discards late mutations to the transport response and renders cells as literal text', async () => {
    const data = {
      headers: ['Name'],
      rows: [['<img src=x onerror=alert(1)> & Sam']],
    };
    const { editor, agent } = make([{ name: 'insert_table', input: data }]);
    await agent.propose('Organize');
    data.rows[0][0] = 'mutated';
    expect(agent.accept()).toBe(true);
    expect(editor.html()).toContain('<table');
    expect(editor.html()).toContain('&lt;img');
    expect(editor.html()).not.toContain('mutated');
    expect(editor.html()).not.toContain('<img');
  });
  it('never parses a model rewrite as HTML', async () => {
    const { editor, agent } = make('<b>literal</b>');
    await agent.propose('Go');
    expect(agent.accept()).toBe(true);
    expect(editor.html()).toContain('&lt;b&gt;literal&lt;/b&gt;');
  });
  it.each(['reject', 'destroy'] as const)(
    'leaves history untouched on %s',
    async (action) => {
      const { editor, agent } = make('Proposal');
      await agent.propose('Go');
      agent[action]();
      expect(agent.accept()).toBe(false);
      expect(agent.text()).toBe('');
      expect(editor.execute('undo')).toBe(false);
      expect(editor.html()).toBe(original);
    },
  );
  it.each(['replace', 'readonly', 'reset', 'unmount'] as const)(
    'refuses a stale target after %s',
    async (action) => {
      const { editor, agent } = make('Proposed');
      await agent.propose('Go');
      if (action === 'replace') editor.execute('replaceSelection', 'Manual');
      if (action === 'readonly') editor.setEditable(false);
      if (action === 'reset') editor.setHtml('<p>Reset</p>');
      if (action === 'unmount') editor.unmount();
      expect(agent.status()).toBe('conflict');
      expect(agent.text()).toBe('');
      expect(agent.accept()).toBe(false);
      expect(editor.html()).not.toContain('Proposed');
    },
  );
  it('rechecks custom validation and rolls back a failed command', async () => {
    const editor = setup();
    const tool = {
      ...linkTool(),
      prepare: () => ({ value: 'javascript:bad' }),
    };
    const agent = connectQalmaAgent({
      editor,
      tools: [rewriteTextTool(), tool],
      run: () => [rewrite, link],
    });
    await agent.propose('Go');
    expect(agent.accept()).toBe(false);
    expect(agent.error()).toBe('apply');
    expect(editor.html()).toBe(original);
    expect(editor.execute('undo')).toBe(false);
  });
});

describe('untrusted responses', () => {
  const invalid: QalmaAgentReply[] = [
    '',
    '   ',
    'x'.repeat(100001),
    [],
    [bold, bold],
    [bold, rewrite],
    [table, bold],
    [rewrite, { name: 'deleteSelection', input: {} }],
    [{ name: 'constructor', input: {} }],
    [{ name: 'toggle_bold', input: { extra: true } }],
    [{ name: 'rewrite_text', input: { html: '<b>hi</b>' } }],
    [{ name: 'set_link', input: { href: 'javascript:alert(1)' } }],
    [{ name: 'set_link', input: { href: 'https://user:pass@example.org' } }],
    [{ name: 'insert_table', input: { headers: ['A'], rows: [['a', 'b']] } }],
    [{ name: 'insert_table', input: { headers: ['A'], rows: [] } }],
    [{ name: 'insert_table', input: { headers: ['A'], rows: [[42]] } }],
    [
      {
        name: 'insert_table',
        input: { headers: ['A'], rows: Array(101).fill(['a']) },
      },
    ],
  ];
  it.each(invalid.map((reply, i) => ({ reply, i })))(
    'rejects invalid proposal $i before review',
    async ({ reply }) => {
      const { editor, agent } = make(reply);
      await agent.propose('Go');
      expect(agent.error()).toBe('invalid-response');
      expect(agent.accept()).toBe(false);
      expect(editor.html()).toBe(original);
    },
  );
  it('does not grant implicit rewriting from a string response', async () => {
    const editor = setup();
    const agent = connectQalmaAgent({
      editor,
      tools: [toggleMarkTool('bold')],
      run: () => 'unrequested',
    });
    await agent.propose('Go');
    expect(agent.error()).toBe('invalid-response');
  });
});

describe('streaming and cancellation', () => {
  function deferred() {
    let resolve!: (value: string) => void;
    const promise = new Promise<string>((done) => (resolve = done));
    return { resolve, promise };
  }

  it('previews fragments outside history, ignores retransmissions and waits for completion', async () => {
    const gate = deferred();
    const seen = deferred();
    async function* stream() {
      yield { index: 0, delta: 'New ' };
      yield { index: 0, delta: 'New ' };
      seen.resolve('');
      yield { index: 1, delta: await gate.promise };
    }
    const { agent, editor } = make(stream());
    const pending = agent.propose('Go');
    await seen.promise;
    expect(agent.status()).toBe('pending');
    expect(agent.text()).toBe('New ');
    expect(agent.accept()).toBe(false);
    expect(editor.html()).toBe(original);
    gate.resolve('message');
    await pending;
    expect(agent.text()).toBe('New message');
    expect(agent.accept()).toBe(true);
    expect(editor.html()).toContain('New message');
    editor.execute('undo');
    expect(editor.html()).toBe(original);
    expect(editor.execute('undo')).toBe(false);
  });
  it('rejects a gap in the stream instead of applying partial output', async () => {
    async function* stream() {
      yield { index: 0, delta: 'First' };
      yield { index: 2, delta: 'Third' };
    }
    const { agent, editor } = make(stream());
    await agent.propose('Go');
    expect(agent.error()).toBe('invalid-response');
    expect(agent.text()).toBe('');
    expect(editor.html()).toBe(original);
  });
  it('clears partial output on provider failure and permits a retry', async () => {
    async function* broken() {
      yield { index: 0, delta: 'Partial' };
      throw new Error('Private error');
    }
    const editor = setup();
    const agent = connectQalmaAgent({
      editor,
      tools,
      run: ({ instruction }) =>
        instruction === 'retry' ? 'Complete' : broken(),
    });
    await agent.propose('Go');
    expect(agent.error()).toBe('request');
    expect(agent.text()).toBe('');
    await agent.propose('retry');
    expect(agent.error()).toBeNull();
    expect(agent.accept()).toBe(true);
  });
  it.each(['stop', 'destroy', 'replace'] as const)(
    'settles an unresponsive request on %s and ignores late replies',
    async (action) => {
      const gate = deferred();
      const editor = setup();
      const run = vi.fn(({ instruction }: QalmaAgentRequest) =>
        instruction === 'new' ? 'Latest' : gate.promise,
      );
      const agent = connectQalmaAgent({ editor, tools, run });
      const pending = agent.propose('Go');
      if (action === 'replace') await agent.propose('new');
      else agent[action]();
      expect(run.mock.calls[0][0].signal.aborted).toBe(true);
      expect(await pending).toBe(false);
      gate.resolve('Late reply');
      await gate.promise;
      if (action === 'destroy') await agent.propose('new');
      expect(agent.status()).toBe(
        action === 'stop'
          ? 'stopped'
          : action === 'replace'
            ? 'ready'
            : 'destroyed',
      );
      expect(agent.text()).toBe(action === 'replace' ? 'Latest' : '');
      expect(editor.html()).toBe(original);
    },
  );
  it('reports a conflict even while the response is pending', async () => {
    const gate = deferred();
    const editor = setup();
    const agent = connectQalmaAgent({ editor, tools, run: () => gate.promise });
    const pending = agent.propose('Go');
    editor.execute('replaceSelection', 'Manual');
    expect(agent.status()).toBe('conflict');
    gate.resolve('Late');
    await pending;
    expect(agent.accept()).toBe(false);
    expect(agent.status()).toBe('conflict');
    expect(editor.html()).toContain('Manual');
  });
});

describe('host control', () => {
  it('lets an authorized host commit immediately without rendering a preview', async () => {
    const editor = setup();
    const host = document.createElement('div');
    editor.mount(host);
    selectText(editor, 'Second');
    const before = host.innerHTML;
    const agent = connectQalmaAgent({
      editor,
      tools,
      run: () => [rewrite, bold],
    });
    const ready = await agent.propose('Rewrite');
    expect(ready).toBe(true);
    expect(host.innerHTML).toBe(before);
    expect(ready && agent.accept()).toBe(true);
    expect(editor.html()).toContain('<strong>New</strong>');
    expect(agent.changes()).toEqual([]);
    expect(editor.execute('undo')).toBe(true);
    expect(editor.html()).toBe(original);
  });

  it('gives the host structured table data and applies only the validated values', async () => {
    const { agent, editor } = make([table]);
    expect(await agent.propose('Make table')).toBe(true);
    expect(agent.text()).toBe('');
    expect(agent.changes()).toEqual([{ kind: 'table', ...table.input }]);
    expect(editor.html()).toBe(original);
    agent.reject();
    expect(agent.changes()).toEqual([]);
    expect(editor.html()).toBe(original);
  });

  it('runs a full reply or a stream against the same editor and tool set', async () => {
    const editor = setup();
    async function* source() {
      yield { index: 0, delta: 'New' };
    }
    const agent = connectQalmaAgent({
      editor,
      tools: [rewriteTextTool()],
      run: (r) => (r.instruction === 'Stream' ? source() : 'New'),
    });
    for (const instruction of ['Complete', 'Stream']) {
      expect(await agent.propose(instruction)).toBe(true);
      expect(agent.changes()).toEqual([{ kind: 'rewrite', text: 'New' }]);
      agent.reject();
    }
    expect(editor.html()).toBe(original);
  });

  it('does not apply an invalidated response or leave a stale proposal to accept', async () => {
    const { agent, editor } = make('Proposal');
    expect(await agent.propose('First')).toBe(true);
    expect(await agent.propose('')).toBe(false);
    expect(agent.accept()).toBe(false);
    expect(editor.html()).toBe(original);
  });

  it('checks size limits on commit without partial edits', async () => {
    const editor = createQalmaEditor({
      content: original,
      plugins: [EditingPlugin, HistoryPlugin],
      contentLimits: { maxJsonTextLength: 20 },
    });
    editor.mount(document.createElement('div'));
    release.push(() => editor.unmount());
    selectText(editor, 'Second');
    const agent = connectQalmaAgent({
      editor,
      tools: [rewriteTextTool()],
      run: () => 'a'.repeat(21),
    });
    expect(await agent.propose('Longer')).toBe(true);
    expect(agent.accept()).toBe(false);
    expect(agent.error()).toBe('apply');
    expect(editor.html()).toBe(original);
    expect(editor.execute('undo')).toBe(false);
  });
});
