import { vi } from 'vitest';
import {
  createAgUiSession,
  type AgUiEvents,
  type AgUiRequest,
  type AgUiToolEvent,
  type AgUiToolMessage,
} from '@qalma/editor/ag-ui';
import { rewriteTextTool, toggleMarkTool, tableTool } from '@qalma/editor/ai';
import {
  BoldPlugin,
  EditingPlugin,
  HistoryPlugin,
  createQalmaEditor,
} from '../../index';
import { selectText } from '../../../testing/editor-test-utils';

const start = (
  toolCallId = 'a',
  toolCallName = 'rewrite_text',
): AgUiToolEvent => ({ type: 'TOOL_CALL_START', toolCallId, toolCallName });
const args = (delta: string, toolCallId = 'a'): AgUiToolEvent => ({
  type: 'TOOL_CALL_ARGS',
  delta,
  toolCallId,
});
const end = (toolCallId = 'a'): AgUiToolEvent => ({
  type: 'TOOL_CALL_END',
  toolCallId,
});
const rewrite = (id = 'a') => [start(id), args('{"text":"New"}', id), end(id)];
const original = '<p>First</p><p>Second</p>';
const release: (() => void)[] = [];
afterEach(() => release.splice(0).forEach((fn) => fn()));

function setup(run: (request: AgUiRequest) => AgUiEvents = () => rewrite()) {
  const editor = createQalmaEditor({
    content: original,
    plugins: [EditingPlugin, BoldPlugin, HistoryPlugin],
  });
  editor.mount(document.createElement('div'));
  selectText(editor, 'Second');
  const results: AgUiToolMessage[] = [];
  const session = createAgUiSession((message) => results.push(message));
  const allow = vi.fn(() => true);
  const connect = () =>
    session.connect({
      editor,
      tools: [rewriteTextTool(), toggleMarkTool('bold')],
      run,
      allow,
    });
  const agent = connect();
  release.push(() => {
    agent.destroy();
    editor.unmount();
  });
  return { agent, results, editor, session, connect, allow };
}

describe('AG-UI editor turns', () => {
  it('advertises only the selected tools as AG-UI parameters and shares just the target', async () => {
    const run = vi.fn<(request: AgUiRequest) => AgUiEvents>(() => rewrite());
    const { agent } = setup(run);
    expect(await agent.propose('Edit')).toBe(true);
    expect(run.mock.calls[0][0]).toEqual({
      instruction: 'Edit',
      text: 'Second',
      signal: expect.any(AbortSignal),
      tools: [rewriteTextTool(), toggleMarkTool('bold')].map(
        ({ name, description, inputSchema }) => ({
          name,
          description,
          parameters: inputSchema,
        }),
      ),
    });
  });

  it('waits for the whole turn, preserves start order and commits once after review', async () => {
    let resume!: () => void;
    const paused = new Promise<void>((resolve) => {
      resume = resolve;
    });
    let notify!: () => void;
    const started = new Promise<void>((resolve) => {
      notify = resolve;
    });
    const { agent, editor, results } = setup(async function* () {
      yield start();
      yield args('{"text":"Hi ');
      yield start('b', 'toggle_bold');
      yield args('{}', 'b');
      yield end('b');
      notify();
      await paused;
      yield args('🌍"}');
      yield end();
    });
    const ready = agent.propose('Edit');
    await started;
    expect(agent.status()).toBe('pending');
    expect(agent.changes()).toEqual([]);
    expect(agent.accept()).toBe(false);
    expect(editor.html()).toBe(original);
    selectText(editor, 'First');
    resume();
    expect(await ready).toBe(true);
    expect(agent.text()).toBe('Hi 🌍');
    expect(results).toEqual([]);
    expect(agent.accept()).toBe(true);
    expect(agent.accept()).toBe(false);
    await Promise.resolve();
    expect(results).toEqual(
      ['a', 'b'].map((toolCallId) => ({
        role: 'tool',
        id: 'qalma-tool-' + toolCallId,
        toolCallId,
        content: 'success',
      })),
    );
    expect(editor.html()).toBe('<p>First</p><p><strong>Hi 🌍</strong></p>');
    expect(editor.execute('undo')).toBe(true);
    expect(editor.html()).toBe(original);
    expect(editor.execute('undo')).toBe(false);
  });

  const malformed: [string, AgUiToolEvent[]][] = [
    ['missing start', [args('{}'), end()]],
    ['missing end', rewrite().slice(0, 2)],
    ['missing JSON', [start(), end()]],
    ['blank id', rewrite(' ')],
    ['oversized id', rewrite('x'.repeat(257))],
    ['duplicate start', [start(), ...rewrite()]],
    ['duplicate end', [...rewrite(), end()]],
    ['late arguments', [...rewrite(), args('{}')]],
    ['wrong id', [start(), args('{}', 'b'), end()]],
    ['broken JSON', [start(), args('{"text":'), end()]],
    ['null', [start(), args('null'), end()]],
    ['array', [start(), args('[]'), end()]],
    ['bad field', [start(), args('{"text":1}'), end()]],
    ['extra field', [start(), args('{"text":"OK","html":"<b>"}'), end()]],
    ['unknown command', [start('a', 'constructor'), args('{}'), end()]],
    [
      'invalid sibling',
      [
        ...rewrite(),
        start('b', 'toggle_bold'),
        args('{"bad":1}', 'b'),
        end('b'),
      ],
    ],
    ['partial sibling', [...rewrite(), start('b', 'toggle_bold')]],
    [
      'oversized JSON',
      [start(), args(' '.repeat(1_000_001)), ...rewrite().slice(1)],
    ],
    ['too many starts', Array.from({ length: 17 }, (_, i) => start(String(i)))],
    [
      'unexpected event',
      [
        ...rewrite(),
        { type: 'RUN_ERROR', toolCallId: 'a' } as unknown as AgUiToolEvent,
      ],
    ],
  ];
  it.each(malformed)(
    'rejects %s with no partial changes',
    async (_, events) => {
      const { agent, editor, results } = setup(() => events);
      expect(await agent.propose('Edit')).toBe(false);
      expect(agent.error()).toBe('invalid-response');
      expect(agent.accept()).toBe(false);
      expect(editor.html()).toBe(original);
      expect(editor.execute('undo')).toBe(false);
      expect(results.every((m) => m.error === 'invalid-response')).toBe(true);
      expect(new Set(results.map((m) => m.toolCallId)).size).toBe(
        results.length,
      );
    },
  );

  it('reports all started tools in a rejected batch without disclosing invalid payloads', async () => {
    const { agent, results } = setup(() => [
      ...rewrite(),
      start('b', 'delete_document'),
      args('{"secret":"hidden"}', 'b'),
      end('b'),
    ]);
    await agent.propose('Edit');
    expect(results.map((m) => [m.toolCallId, m.error])).toEqual([
      ['a', 'invalid-response'],
      ['b', 'invalid-response'],
    ]);
    expect(JSON.stringify(results)).not.toContain('hidden');
  });

  it('rechecks permissions before applying and before sharing', async () => {
    const run = vi.fn(() => rewrite());
    const { agent, editor, results, allow } = setup(run);
    await agent.propose('Edit');
    allow.mockReturnValue(false);
    expect(agent.accept()).toBe(false);
    expect(await agent.propose('Again')).toBe(false);
    expect(run).toHaveBeenCalledTimes(1);
    expect(results.map((m) => m.error)).toEqual(['denied']);
    expect(editor.html()).toBe(original);
  });

  it('cancels a ready edit if the target has changed', async () => {
    const { agent, editor, results } = setup();
    await agent.propose('Edit');
    editor.execute('replaceSelection', 'Manual');
    expect(agent.accept()).toBe(false);
    await Promise.resolve();
    expect(results[0].error).toBe('conflict');
    expect(editor.html()).toContain('Manual');
  });

  it('remembers applied ids after reconnecting an editor to the same conversation', async () => {
    const { agent, results, connect, editor } = setup();
    await agent.propose('Edit');
    expect(agent.accept()).toBe(true);
    agent.destroy();
    selectText(editor, 'First');
    const next = connect();
    expect(await next.propose('Replay')).toBe(false);
    expect(next.accept()).toBe(false);
    next.destroy();
    expect(editor.html()).toBe('<p>First</p><p>New</p>');
    expect(results).toHaveLength(1);
  });

  it('rejects a replay after manual rejection and permits a fresh id', async () => {
    let id = 'a';
    const { agent, results } = setup(() => rewrite(id));
    await agent.propose('Edit');
    agent.reject();
    expect(await agent.propose('Replay')).toBe(false);
    id = 'b';
    expect(await agent.propose('Retry')).toBe(true);
    agent.destroy();
    await Promise.resolve();
    expect(results.map((m) => m.error)).toEqual(['rejected', 'destroyed']);
  });

  it('reserves an ID as soon as the first connection sees it', async () => {
    let started!: () => void;
    const reading = new Promise<void>((resolve) => {
      started = resolve;
    });
    let resume!: () => void;
    const paused = new Promise<void>((resolve) => {
      resume = resolve;
    });
    const { agent, session, results, editor } = setup(async function* () {
      yield start();
      started();
      await paused;
      yield args('{"text":"First response"}');
      yield end();
    });
    const pending = agent.propose('Edit');
    await reading;
    const execute = vi.fn(() => true);
    expect(
      await session.handle([start('a', 'open_draft'), args('{}'), end()], {
        name: 'open_draft',
        execute,
      }),
    ).toBe(false);
    expect(execute).not.toHaveBeenCalled();
    resume();
    expect(await pending).toBe(true);
    expect(agent.accept()).toBe(true);
    await Promise.resolve();
    expect(results.map((m) => m.content)).toEqual(['success']);
    expect(editor.html()).toContain('First response');
  });

  it('discards a complete call when the transport then fails', async () => {
    const { agent, editor, results } = setup(async function* () {
      yield* rewrite();
      throw new Error('private');
    });
    expect(await agent.propose('Edit')).toBe(false);
    expect(results[0].error).toBe('request');
    expect(editor.html()).toBe(original);
  });

  it.each(['stop', 'destroy', 'supersede'] as const)(
    'handles %s during a suspended stream',
    async (action) => {
      let requestSignal!: AbortSignal;
      let notify!: () => void;
      let resume!: () => void;
      const started = new Promise<void>((resolve) => {
        notify = resolve;
      });
      const pause = new Promise<void>((resolve) => {
        resume = resolve;
      });
      const { agent, results, editor } = setup(async function* ({
        signal,
        instruction,
      }) {
        if (instruction === 'Next') {
          yield* rewrite('b');
          return;
        }
        requestSignal = signal;
        yield start();
        notify();
        await pause;
        yield args('{"text":"Late"}');
        yield end();
      });
      const pending = agent.propose('Edit');
      await started;
      if (action === 'supersede')
        expect(await agent.propose('Next')).toBe(true);
      else agent[action]();
      expect(await pending).toBe(false);
      expect(requestSignal.aborted).toBe(true);
      resume();
      await Promise.resolve();
      expect(results.map((m) => m.error)).toEqual([
        action === 'stop'
          ? 'stopped'
          : action === 'destroy'
            ? 'destroyed'
            : 'superseded',
      ]);
      if (action === 'supersede') expect(agent.text()).toBe('New');
      expect(editor.html()).toBe(original);
    },
  );

  it('preserves plugin and event constraints at compile time', () => {
    const { session, editor } = setup();
    const invalidCalls = () => {
      // @ts-expect-error a table tool requires TablePlugin
      session.connect({ editor, tools: [tableTool()], run: () => [] });
      session.connect({
        editor,
        tools: [rewriteTextTool()],
        // @ts-expect-error the adapter accepts tool events, not direct text
        run: () => 'text',
      });
      // @ts-expect-error args require a string delta
      session.handle([{ type: 'TOOL_CALL_ARGS', toolCallId: 'x', delta: 12 }], {
        name: 'a',
        execute: () => true,
      });
    };
    expect(invalidCalls).toThrow('insertTable');
  });
});

describe('host actions before an editor is mounted', () => {
  const open = [start('open', 'open_draft'), args('{}', 'open'), end('open')];
  it('routes one complete object to a fixed handler once per conversation', async () => {
    const results: AgUiToolMessage[] = [];
    const session = createAgUiSession((m) => results.push(m));
    const tool = { name: 'open_draft', execute: vi.fn(() => true) };
    expect(await session.handle(open, tool)).toBe(true);
    expect(await session.handle(open, tool)).toBe(false);
    expect(tool.execute).toHaveBeenCalledExactlyOnceWith({});
    expect(results.map((m) => m.content)).toEqual(['success']);
    expect(await createAgUiSession(() => undefined).handle(open, tool)).toBe(
      true,
    );
  });
  it('rejects other tools, extra calls and unapproved arguments', async () => {
    const tool = { name: 'open_draft', execute: vi.fn(() => false) };
    const results: AgUiToolMessage[] = [];
    const session = createAgUiSession((m) => results.push(m));
    expect(await session.handle(rewrite(), tool)).toBe(false);
    expect(await session.handle([...open, ...rewrite('b')], tool)).toBe(false);
    expect(tool.execute).not.toHaveBeenCalled();
    expect(
      await session.handle(
        [start('c', tool.name), args('{"component":"remote"}', 'c'), end('c')],
        tool,
      ),
    ).toBe(false);
    expect(results.map((m) => m.error)).toEqual([
      'invalid-response',
      'invalid-response',
      'invalid-response',
      'denied',
    ]);
  });
  it('settles an interrupted host action even if the stream ignores cancellation', async () => {
    const controller = new AbortController();
    const execute = vi.fn(() => true);
    async function* events() {
      yield open[0];
      controller.abort();
      await new Promise<void>(() => undefined);
    }
    const result = vi.fn();
    const session = createAgUiSession(result);
    expect(
      await session.handle(
        events(),
        { name: 'open_draft', execute },
        controller.signal,
      ),
    ).toBe(false);
    expect(result.mock.calls[0][0].error).toBe('stopped');
    expect(execute).not.toHaveBeenCalled();
  });
});
