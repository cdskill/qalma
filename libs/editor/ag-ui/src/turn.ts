import type { QalmaAgentCall } from '@qalma/editor/ai';
import type { AgUiEvents, AgUiToolMessage } from './contracts';

interface Pending {
  name: string;
  json: string;
  ended: boolean;
}

// Same batch size as the AI entry point. Bound the total buffered JSON, not
// each fragment, so interleaved calls cannot multiply the memory budget.
const maxCalls = 16;
const maxChars = 1_000_000;

export class Turn {
  private readonly calls = new Map<string, Pending>();
  private closed = false;

  constructor(
    private readonly seen: Set<string>,
    private readonly onResult: (message: AgUiToolMessage) => void,
  ) {}

  async read(
    events: AgUiEvents,
    allowed: readonly string[],
    signal?: AbortSignal,
  ): Promise<QalmaAgentCall[]> {
    let size = 0;
    let valid = true;
    if (signal?.aborted || this.closed) return [];
    for await (const event of events) {
      if (signal?.aborted || this.closed) return [];
      const id = event?.toolCallId;
      if (typeof id !== 'string' || id.length > 256 || !id.trim()) return [];
      const pending = this.calls.get(id);
      switch (event.type) {
        case 'TOOL_CALL_START': {
          if (this.seen.has(id) || this.calls.size >= maxCalls) return [];
          this.seen.add(id);
          const name = event.toolCallName;
          if (!allowed.includes(name)) valid = false;
          this.calls.set(id, { name, json: '', ended: false });
          break;
        }
        case 'TOOL_CALL_ARGS':
          if (!pending || pending.ended || typeof event.delta !== 'string')
            return [];
          size += event.delta.length;
          if (size > maxChars) return [];
          pending.json += event.delta;
          break;
        case 'TOOL_CALL_END':
          if (!pending || pending.ended) return [];
          pending.ended = true;
          break;
        default:
          return [];
      }
    }

    if (!valid || signal?.aborted || this.closed) return [];
    const result: QalmaAgentCall[] = [];
    for (const { name, json, ended } of this.calls.values()) {
      if (!ended) return [];
      try {
        const input: unknown = JSON.parse(json);
        if (!input || typeof input !== 'object' || Array.isArray(input))
          return [];
        result.push({ name, input });
      } catch {
        return [];
      }
    }
    return result;
  }

  finish(error?: string) {
    if (this.closed) return;
    this.closed = true;
    for (const toolCallId of this.calls.keys()) {
      const message: AgUiToolMessage = {
        role: 'tool',
        id: 'qalma-tool-' + toolCallId,
        toolCallId,
        content: error ?? 'success',
        ...(error ? { error } : {}),
      };
      // A host callback can start a new turn. Let the current transition finish first.
      queueMicrotask(() => this.onResult(message));
    }
    this.calls.clear();
  }
}
