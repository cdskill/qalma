import type {
  QalmaCommandHandler,
  QalmaPlugin,
  QalmaQuery,
} from '../plugins/qalma-plugin';

// Distribute over the installed plugins before mapping each registry. The
// discriminated tuples keep a command name paired with its own arguments.
type CommandArgs<Handler> =
  Handler extends QalmaCommandHandler<infer Input>
    ? 4 extends Parameters<Handler>['length']
      ? [Input] extends [never]
        ? []
        : undefined extends Input
          ? [value?: Input]
          : [value: Input]
      : []
    : never;

type Calls<Commands> = {
  [Name in keyof Commands & string]: [
    commandName: Name,
    ...args: CommandArgs<Commands[Name]>,
  ];
}[keyof Commands & string];

export type CommandCall<Plugin> = Plugin extends QalmaPlugin
  ? 'commands' extends keyof Plugin
    ? Calls<ReturnType<NonNullable<Plugin['commands']>>>
    : never
  : never;

// Narrow object completions to the chosen command. The controller also
// accepts the full tuple union for compatible unions of names and dynamic kits.
export type SelectedCall<
  Call extends [string, ...unknown[]],
  Name extends string,
> = [commandName: Name, ...unknown[]] & Extract<Call, [Name, ...unknown[]]>;

type QueryEntries<Queries> = {
  [Name in keyof Queries & string]: {
    name: Name;
    value: Queries[Name] extends QalmaQuery<infer Value> ? Value : never;
  };
}[keyof Queries & string];

type Entries<Plugin> = Plugin extends QalmaPlugin
  ? 'queries' extends keyof Plugin
    ? QueryEntries<ReturnType<NonNullable<Plugin['queries']>>>
    : never
  : never;

export type QueryResults<Plugin> = {
  [Entry in Entries<Plugin> as Entry['name']]: Entry['value'];
};

// Keep explicit query<T> calls when T describes the actual result.
export type CompatibleQuery<Results, Value> = string extends keyof Results
  ? string
  : {
      [Key in keyof Results & string]: Results[Key] extends Value | null
        ? Key
        : never;
    }[keyof Results & string];

// Only a runtime string may use the dynamic overload. A misspelled literal
// must never silently fall through to an untyped signature.
export type DynamicName<Name extends string> = Name &
  (string extends Name ? unknown : never);
