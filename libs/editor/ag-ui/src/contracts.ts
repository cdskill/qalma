import type { QalmaEditorController } from '@qalma/editor';
import type {
  QalmaAgent,
  QalmaAgentOptions,
  QalmaAgentRequest,
} from '@qalma/editor/ai';

/** Forward normalized client tool events only, scoped to one assistant turn. */
export type AgUiToolEvent = { readonly toolCallId: string } & (
  | {
      readonly type: 'TOOL_CALL_START';
      readonly toolCallName: string;
      readonly parentMessageId?: string;
    }
  | { readonly type: 'TOOL_CALL_ARGS'; readonly delta: string }
  | { readonly type: 'TOOL_CALL_END' }
);

export type AgUiEvents = Iterable<AgUiToolEvent> | AsyncIterable<AgUiToolEvent>;

export interface AgUiRequest extends Omit<QalmaAgentRequest, 'tools'> {
  readonly tools: readonly {
    readonly name: string;
    readonly description: string;
    readonly parameters: Readonly<Record<string, unknown>>;
  }[];
}

/** Append to the host's conversation after the corresponding assistant message. */
export interface AgUiToolMessage {
  readonly role: 'tool';
  readonly id: string;
  readonly toolCallId: string;
  readonly content: string;
  readonly error?: string;
}

export interface AgUiSession {
  connect<E extends QalmaEditorController>(
    options: Omit<QalmaAgentOptions<E>, 'run'> & {
      readonly run: (request: AgUiRequest) => AgUiEvents | Promise<AgUiEvents>;
    },
  ): QalmaAgent;

  /** One host action outside an editor. The handler must validate its input and permissions. */
  handle(
    events: AgUiEvents,
    tool: {
      readonly name: string;
      readonly execute: (input: unknown) => boolean;
    },
    signal?: AbortSignal,
  ): Promise<boolean>;
}
