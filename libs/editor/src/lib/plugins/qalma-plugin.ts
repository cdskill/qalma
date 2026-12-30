import { MarkSpec, NodeSpec, Schema } from 'prosemirror-model';
import {
  Command,
  EditorState,
  Plugin as ProseMirrorPlugin,
} from 'prosemirror-state';

import type { QalmaContentLimits } from '../editor/content-limits';

export type QalmaStateQuery = (state: EditorState) => boolean;
export type QalmaQuery<TValue = unknown> = (state: EditorState) => TValue;
export type QalmaCommandValue = unknown;
export interface QalmaParsedContent {
  html: string;
}
export type QalmaContentParser = (content: string) => QalmaParsedContent;
// This type-only marker describes the caller's input. Handlers still receive
// unknown at runtime because commands can also come from dynamic UI bindings.
declare const commandInput: unique symbol;

export type QalmaCommandHandler<TInput = unknown> = ((
  state: Parameters<Command>[0],
  dispatch?: Parameters<Command>[1],
  view?: Parameters<Command>[2],
  value?: QalmaCommandValue,
) => boolean) & { readonly [commandInput]?: { value: TInput } };

type Commands = Record<string, QalmaCommandHandler>;
type Queries = Record<string, QalmaQuery>;

export interface QalmaPlugin<
  TCommands extends Commands = Commands,
  TQueries extends Queries = Queries,
> {
  key: string;
  nodes?: Record<string, NodeSpec>;
  extendNodes?: (
    nodes: Readonly<Record<string, NodeSpec>>,
  ) => Record<string, NodeSpec>;
  marks?: Record<string, MarkSpec>;
  commands?: (
    schema: Schema,
    limits?: Readonly<QalmaContentLimits>,
  ) => TCommands;
  commandStates?: (schema: Schema) => Record<string, QalmaStateQuery>;
  queries?: (schema: Schema) => TQueries;
  contentParsers?: Record<string, QalmaContentParser>;
  shortcuts?: (schema: Schema) => Record<string, Command>;
  prosemirrorPlugins?: (schema: Schema) => ProseMirrorPlugin[];
}

export interface ConfigurableQalmaPlugin<
  TOptions extends object,
  TCommands extends Commands = Commands,
  TQueries extends Queries = Queries,
> extends QalmaPlugin<TCommands, TQueries> {
  readonly options: Readonly<TOptions>;
  configure(
    options?: Partial<TOptions>,
  ): ConfigurableQalmaPlugin<TOptions, TCommands, TQueries>;
}

// Tree-shaking note: the library ships as a single FESM, so a bundler cannot
// drop an unused `export const XPlugin = createQalmaPlugin(...)` unless the call
// is marked side-effect-free. Always prefix plugin/kit factory exports with
// the Rollup/Terser pure-call annotation before `createQalmaPlugin(...)`
// so editors that don't import a plugin don't pay for its code.
// Infer registries from the definition alone, even inside a plugins array.
export function createQalmaPlugin<
  TCommands extends Commands = Record<never, never>,
  TQueries extends Queries = Record<never, never>,
>(
  plugin: QalmaPlugin<TCommands, TQueries> & QalmaPlugin,
): QalmaPlugin<NoInfer<TCommands>, NoInfer<TQueries>> {
  return plugin;
}

export function createConfigurableQalmaPlugin<
  TOptions extends object,
  TCommands extends Commands = Commands,
  TQueries extends Queries = Queries,
>(
  defaultOptions: Readonly<TOptions>,
  createPlugin: (
    options: Readonly<TOptions>,
  ) => QalmaPlugin<TCommands, TQueries>,
  options: Partial<TOptions> = {},
): ConfigurableQalmaPlugin<TOptions, TCommands, TQueries> {
  const resolvedOptions = Object.freeze({
    ...defaultOptions,
    ...options,
  }) as Readonly<TOptions>;
  const plugin = createPlugin(resolvedOptions);

  return Object.assign(plugin, {
    options: resolvedOptions,
    configure(nextOptions: Partial<TOptions> = {}) {
      return createConfigurableQalmaPlugin(defaultOptions, createPlugin, {
        ...resolvedOptions,
        ...nextOptions,
      });
    },
  });
}
