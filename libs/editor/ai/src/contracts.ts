import type { Signal } from '@angular/core';
import type { QalmaEditorController, QalmaTextRange } from '@qalma/editor';

export interface QalmaToolDescription {
  readonly name: string;
  readonly description: string;
  readonly inputSchema: Readonly<Record<string, unknown>>;
}

export interface QalmaAgentRequest {
  readonly instruction: string;
  readonly text: string;
  readonly tools: readonly QalmaToolDescription[];
  readonly signal: AbortSignal;
}

export interface QalmaAgentCall {
  readonly name: string;
  readonly input: unknown;
}

/** Zero-based sequence per request. A clean end finalizes the rewrite. */
export interface QalmaTextChunk {
  readonly index: number;
  readonly delta: string;
}

export type QalmaAgentReply =
  string | readonly QalmaAgentCall[] | AsyncIterable<QalmaTextChunk>;

export type QalmaAgentStatus =
  | 'idle'
  | 'pending'
  | 'ready'
  | 'applied'
  | 'rejected'
  | 'stopped'
  | 'conflict'
  | 'error'
  | 'destroyed';

export type QalmaAgentError =
  'selection' | 'denied' | 'invalid-response' | 'request' | 'apply';

/** Validated operations. The host chooses whether and how to render them. */
export type QalmaAgentChange =
  | { readonly kind: 'rewrite'; readonly text: string }
  | {
      readonly kind: 'toggle';
      readonly format:
        'bold' | 'italic' | 'underline' | 'strike' | 'blockquote';
    }
  | { readonly kind: 'link'; readonly href: string }
  | {
      readonly kind: 'table';
      readonly headers: readonly string[];
      readonly rows: readonly (readonly string[])[];
    }
  | { readonly kind: 'custom'; readonly name: string; readonly value: unknown };

export interface QalmaAgent {
  readonly status: Signal<QalmaAgentStatus>;
  /** Literal rewrite text, including partial responses. */
  readonly text: Signal<string>;
  readonly changes: Signal<readonly QalmaAgentChange[]>;
  readonly error: Signal<QalmaAgentError | null>;
  /** True only when this specific request is ready for acceptance. */
  propose(instruction: string, range?: QalmaTextRange): Promise<boolean>;
  accept(): boolean;
  reject(): void;
  stop(): void;
  destroy(): void;
}

type Commands<E extends QalmaEditorController> = ReturnType<E['chain']>;
type Name<E extends QalmaEditorController> = Exclude<
  keyof Commands<E> & string,
  'run' | 'then' | 'focus' | 'command'
>;
type Prepared<Args extends unknown[]> = {
  readonly change?: QalmaAgentChange;
} & (Args extends []
  ? { readonly value?: never }
  : { readonly value: Args[0] });

export interface AgentTool<
  C extends string,
  Args extends unknown[],
> extends QalmaToolDescription {
  readonly command: C;
  /** Parse untrusted arguments into a fresh value for one fixed command. */
  readonly prepare: (input: unknown) => Prepared<Args> | null;
}

export type QalmaAgentTool<E extends QalmaEditorController> = {
  [C in Name<E>]: AgentTool<
    C,
    Commands<E>[C] extends (...args: infer A) => unknown ? A : never
  > & { readonly requires?: readonly Name<E>[] };
}[Name<E>];

export interface QalmaAgentOptions<E extends QalmaEditorController> {
  readonly editor: E;
  readonly tools: readonly QalmaAgentTool<NoInfer<E>>[];
  readonly run: (
    request: QalmaAgentRequest,
  ) => QalmaAgentReply | Promise<QalmaAgentReply>;
  /** Deny sharing or applying a selection, including after permissions change. */
  readonly allow?: (
    phase: 'share' | 'apply',
    text: string,
    calls: readonly QalmaAgentCall[],
  ) => boolean;
}
