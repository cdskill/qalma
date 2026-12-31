import { computed, signal } from '@angular/core';
import type {
  QalmaEditorController,
  QalmaEditTarget,
  QalmaTextRange,
} from '@qalma/editor';
import type {
  QalmaAgent,
  QalmaAgentCall,
  QalmaAgentChange,
  QalmaAgentError,
  QalmaAgentOptions,
  QalmaAgentStatus,
  QalmaToolDescription,
  QalmaTextChunk,
} from './contracts';
import { MAX_TEXT } from './tools';

interface Tool extends QalmaToolDescription {
  readonly command: string;
  readonly requires?: readonly string[];
  prepare(
    input: unknown,
  ): { change?: QalmaAgentChange; value?: unknown } | null;
}

function register(editor: QalmaEditorController, tools: readonly Tool[]) {
  const registry = new Map<string, Tool>();
  const descriptions: QalmaToolDescription[] = [];
  if (!tools.length) throw new Error('Choose at least one agent tool.');
  for (const tool of tools) {
    const { name, description, inputSchema } = tool;
    if (!/^[a-zA-Z][a-zA-Z0-9_-]{0,63}$/.test(name) || registry.has(name))
      throw new Error('Invalid or duplicate agent tool: ' + name);
    for (const command of [tool.command, ...(tool.requires ?? [])]) {
      if (!editor.hasCommand(command))
        throw new Error('Missing command for ' + name + ': ' + command);
    }
    registry.set(name, {
      name,
      description,
      inputSchema,
      command: tool.command,
      prepare: tool.prepare,
    });
    descriptions.push({ name, description, inputSchema });
  }
  return { registry, descriptions };
}

interface Step {
  command: string;
  value?: unknown;
  change: QalmaAgentChange;
}

function prepare(
  registry: ReadonlyMap<string, Tool>,
  calls: readonly QalmaAgentCall[],
) {
  if (!Array.isArray(calls) || !calls.length || calls.length > 16) return null;
  const seen = new Set<string>();
  const steps: Step[] = [];
  for (const call of calls) {
    if (
      !call ||
      typeof call.name !== 'string' ||
      !Object.prototype.hasOwnProperty.call(call, 'input')
    )
      return null;
    const tool = registry.get(call.name);
    if (!tool || seen.has(tool.name)) return null;
    // A replacement must precede formatting. A table changes the block structure.
    if (
      (tool.command === 'replaceSelection' && steps.length) ||
      (tool.command === 'insertContent' && calls.length > 1)
    )
      return null;
    const value = tool.prepare(call.input);
    if (!value) return null;
    seen.add(tool.name);
    steps.push({
      command: tool.command,
      value: value.value,
      change: value.change ?? {
        kind: 'custom',
        name: tool.name,
        value: value.value,
      },
    });
  }
  return steps;
}

interface Session {
  readonly target: QalmaEditTarget;
  readonly controller: AbortController;
  calls?: readonly QalmaAgentCall[];
}

function isStream(value: unknown): value is AsyncIterable<QalmaTextChunk> {
  return !!value && typeof value === 'object' && Symbol.asyncIterator in value;
}

export function connectQalmaAgent<E extends QalmaEditorController>(
  options: QalmaAgentOptions<E>,
): QalmaAgent {
  const { editor, run, allow } = options;
  const { registry, descriptions } = register(editor, options.tools);
  const state = signal<QalmaAgentStatus>('idle');
  const error = signal<QalmaAgentError | null>(null);
  const draft = signal('');
  const changes = signal<readonly QalmaAgentChange[]>([]);
  const active = signal<Session | null>(null);
  const status = computed(() =>
    active()?.target.status() === 'conflict' ? 'conflict' : state(),
  );

  function finish(
    next: QalmaAgentStatus,
    reason: QalmaAgentError | null = null,
  ) {
    const previous = active();
    const pending = state() === 'pending';
    active.set(null);
    state.set(next);
    error.set(reason);
    draft.set('');
    changes.set([]);
    previous?.target.release();
    if (pending) previous?.controller.abort();
  }

  function current(session: Session) {
    if (active() !== session) return false;
    if (session.target.status() === 'active') return true;
    finish('conflict');
    return false;
  }

  async function collect(
    session: Session,
    stream: AsyncIterable<QalmaTextChunk>,
  ) {
    if (!registry.has('rewrite_text')) return null;
    let index = 0;
    let text = '';
    for await (const chunk of stream) {
      if (!current(session)) return null;
      if (
        !Number.isSafeInteger(chunk?.index) ||
        chunk.index < 0 ||
        chunk.index > index
      )
        return null;
      if (chunk.index < index) continue;
      if (
        typeof chunk.delta !== 'string' ||
        !chunk.delta ||
        text.length + chunk.delta.length > MAX_TEXT
      )
        return null;
      index++;
      text += chunk.delta;
      draft.set(text);
    }
    return text;
  }

  async function propose(instruction: string, range?: QalmaTextRange) {
    if (state() === 'destroyed') return false;
    finish('pending');
    const target =
      range === undefined
        ? editor.captureSelection()
        : editor.captureRange(range);
    if (!target?.text || !instruction.trim()) {
      target?.release();
      finish('error', 'selection');
      return false;
    }
    const session: Session = { target, controller: new AbortController() };
    active.set(session);
    // A transport may ignore AbortSignal. Do not hold the caller open when
    // a request is stopped, superseded or its owner is destroyed.
    const { signal } = session.controller;
    const stopped = new Promise<void>((resolve) => {
      signal.addEventListener('abort', () => resolve(), { once: true });
    });
    await Promise.race([receive(session, instruction), stopped]);
    return active() === session && status() === 'ready';
  }

  async function receive(session: Session, instruction: string) {
    const { target } = session;
    let failure: QalmaAgentError = 'denied';
    try {
      if (allow && allow('share', target.text, []) !== true) {
        finish('error', 'denied');
        return;
      }
      failure = 'request';
      const reply = await run({
        instruction,
        text: target.text,
        tools: structuredClone(descriptions),
        signal: session.controller.signal,
      });
      if (!current(session)) return;
      const result = isStream(reply) ? await collect(session, reply) : reply;
      if (!current(session)) return;
      failure = 'invalid-response';
      const calls =
        typeof result === 'string'
          ? [{ name: 'rewrite_text', input: { text: result } }]
          : result;
      const steps = calls && prepare(registry, calls);
      if (!calls || !steps) {
        finish('error', failure);
        return;
      }
      session.calls = structuredClone(calls);
      changes.set(steps.map((step) => step.change));
      const first = steps[0].change;
      draft.set(first.kind === 'rewrite' ? first.text : '');
      state.set('ready');
    } catch {
      if (current(session)) finish('error', failure);
    }
  }

  function accept() {
    const session = active();
    if (!session?.calls || !current(session) || state() !== 'ready')
      return false;
    try {
      if (
        allow &&
        allow('apply', session.target.text, structuredClone(session.calls)) !==
          true
      ) {
        finish('error', 'denied');
        return false;
      }
      const steps = prepare(registry, session.calls);
      if (!steps) {
        finish('error', 'invalid-response');
        return false;
      }
      const chain = editor.chain(session.target);
      for (const step of steps) chain.command(step.command, step.value);
      const applied = chain.run();
      if (applied) finish('applied');
      else finish('error', 'apply');
      return applied;
    } catch {
      finish('error', 'apply');
      return false;
    }
  }
  return {
    status,
    text: computed(() => (status() === 'conflict' ? '' : draft())),
    changes: computed(() => (status() === 'ready' ? changes() : [])),
    error: error.asReadonly(),
    propose,
    accept,
    stop: () => {
      if (state() === 'pending') finish('stopped');
    },
    reject: () => {
      if (state() === 'ready') finish('rejected');
    },
    destroy: () => finish('destroyed'),
  };
}
