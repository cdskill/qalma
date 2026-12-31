# Editor Integration

Use this reference when adding Qalma to an Angular app or changing consumer UI
around an existing Qalma editor.

## Install

Install the editor package and make sure Angular satisfies the peer range shown
by the installed package:

```sh
npm install @qalma/editor
```

Use the project's package manager (`pnpm`, `npm`, `yarn`, or `bun`) rather than
introducing a new one.

## Minimal Editor

```ts
import { createQalmaEditor, HistoryPlugin, TextFormattingKit } from '@qalma/editor';

const editor = createQalmaEditor({
  content: '<p>Hello world</p>',
  plugins: [...TextFormattingKit, HistoryPlugin.configure({ depth: 200, newGroupDelay: 750 })],
});
```

```html
<qalma-editor [editor]="editor">
  <qalma-toolbar>
    <button type="button" qalmaCommand="toggleBold">Bold</button>
    <button type="button" qalmaCommand="undo">Undo</button>
    <button type="button" qalmaCommand="redo">Redo</button>
  </qalma-toolbar>

  <qalma-content />
</qalma-editor>
```

`<qalma-editor>` shares the controller with projected descendants.
`<qalma-content />` mounts the ProseMirror view. `<qalma-toolbar>` is only an
accessible structural wrapper; it does not decide which controls exist.

## Public Controller Shape

Common controller members:

- `html()` is a signal with the serialized HTML.
- `editable()` reports whether editing is enabled.
- `execute(command, value?)` runs a command.
- `chain().focus().toggleBold().setLink('/docs').run()` queues one atomic
  document edit. Focus is optional and deferred until success. With
  `HistoryPlugin`, a document edit undoes in one step. Use `.command(name, value)`
  on a plain controller or for dynamic names. Check the boolean from `run()`.
  Use synchronous commands that rely only on document state and dispatch at
  most one transaction without metadata. Keep undo, redo and operations that
  need plugin state or a live view on `execute()`.
- Capture a text range or caret with `captureSelection()` or `captureRange(range)`
  before awaiting a result. Check `target.status()`, run `chain(target)` once
  and release unused targets in `finally`. Never fall back to the live cursor
  after a conflict. Any chainable plugin command can participate. Allowlist
  actions and validate model output in the application before applying it.
  See [targeted edits](https://qalma.dev/docs/targeted-edits).
- For reviewed agent edits use `connectQalmaAgent` from the optional
  `@qalma/editor/ai` entry point. Register only tools for installed commands.
  `rewriteTextTool()` needs `EditingPlugin`. `tableTool()` also needs
  `TablePlugin`. `run` receives the instruction, selected text, tool descriptions
  and an AbortSignal. Keep credentials and permissions in the host. Render
  `text()` as text and call `accept()` only on approval. Release the agent
  with `destroy()`. See [agent suggestions](https://qalma.dev/docs/ai).
- For [AG-UI client tool calls](https://qalma.dev/docs/ag-ui), keep one
  `createAgUiSession(onResult)` from `@qalma/editor/ag-ui` per conversation.
  Use `session.connect` with the same editor tools and permissions. Supply only
  normalized start, args and end events for one turn. Throw on disconnect.
  Return tool messages through the host conversation. Keep the session across
  reconnects for replay protection. Use `session.handle` for one fixed host
  action, validate its input and permissions, and select components locally.
- Install `EditingPlugin` for `insertText` at a caret, `replaceSelection` or
  `deleteSelection` on a text range, and `insertContent` for schema-parsed HTML.
- `canExecute(command, value?)` checks whether a command can currently run.
- `isCommandActive(command)` reports toggle state for UI.
- `query(name)` infers the registered result type and returns null when unavailable.
- `setHtml(html)`, `getJSON()`, `setJSON(doc)`, `getStoredDocument()`,
  `setStoredDocument(doc)`, `getMarkdown()`, `setMarkdown(markdown)`,
  `setEditable(editable)`, and `focus()` cover common app integration needs.

Keep the inferred controller type and use `as const satisfies readonly QalmaPlugin[]`
for reusable kits. Literal calls to `execute`, `canExecute` and `query` are checked
in TypeScript and strict Angular templates. Projected `qalmaCommand` bindings,
runtime string names and plain `QalmaEditorController` references remain dynamic.
For custom commands, declare `QalmaCommandHandler<Input>` and validate the
unknown value inside the handler. Use `never` for no payload and
`Input | undefined` for an optional one.

Prefer the versioned stored-document envelope for durable persistence. Use raw
JSON for lossless ProseMirror interop and HTML for rendering/interchange.
Markdown export is built in; Markdown import requires `MarkdownPlugin` from the
optional `@qalma/editor/markdown` entrypoint. Set `schemaVersion` and a complete
one-version-at-a-time `migrations` chain when the persisted schema evolves.
Use `contentLimits` to set product-appropriate ceilings for HTML, Markdown,
document nodes including marks, node depth (root is 1), and text node length
in UTF-16 units. JSON metadata has separate bounds on import, export and migration.

## Security Boundary

- Treat HTML, Markdown, JSON, stored documents, paste/drop metadata, uploads,
  migrations, AI output, and collaboration messages as untrusted.
- Keep Angular's normal sanitizer when rendering `editor.html()` outside
  `<qalma-content>`; never use `bypassSecurityTrustHtml()` for user content.
- MIME filters are not file validation. Enforce size, magic-byte, decoded
  resource, malware, filename, authorization, and storage checks server-side.
- Remote images make browser requests. Proxy them or restrict `img-src` when
  document authors are untrusted.
- Custom plugins are trusted code. Every persisted attribute needs
  `AttributeSpec.validate`; `toDOM()` must build a fresh allowlisted attribute
  object and must not merge attacker-controlled objects.

## UI Composition

Build the product UI in the app:

- Import only Qalma's public Angular primitives.
- Use `qalmaCommand` on buttons to preserve focus, disabled state, active state,
  and `aria-pressed`.
- Pass command arguments with `[qalmaCommandValue]`.
- Style `.qalma-content` and `.ProseMirror` from the app's stylesheet.
- Keep menus, popovers, upload flows, icon choices, and toolbar grouping in app
  code.
- Make controls keyboard reachable and use native buttons unless a custom
  component provides equivalent semantics.

Do not ask the core `@qalma/editor` library to render a toolbar from a plugin
array. That is intentionally outside the core; the optional `@qalma/kit` package
below is the opt-in for data-driven chrome.

## Optional UI Kit (@qalma/kit)

`@qalma/editor` stays headless. `@qalma/kit` is a separate, optional package that
provides ready-made, Tailwind-first chrome for teams that would rather adopt than
hand-roll it. It never becomes required: install it only for the pieces you want,
restyle them through your token contract, and replace any piece with your own
component at any time. Default to consumer-owned UI; reach for the kit when its
defaults match the surface you are building.

Install it alongside the editor:

```sh
npm install @qalma/kit @ng-icons/core @ng-icons/lucide
```

What it offers:

- `QalmaButton` — a token-driven directive for native `<button>`/`<a>` hosts.
- `QalmaToolbarButton` and `QalmaToolbarRegistry` — icon command buttons and a
  data-driven toolbar composed from `QALMA_TOOLBAR_*` fragments. This is the
  opt-in that renders a toolbar from data.
- `QalmaMentionMenu`, `QalmaSlashCommandMenu` — presentational suggestion
  surfaces; your controller still owns filtering and insertion.
- `QalmaLinkPopover` (with `LinkPopoverController`), `QalmaContextualToolbar`
  (with `QalmaSelectionToolbarDirective`), and `QalmaDragHandle` (with
  `QalmaDragHandleDirective`) — editor overlays wired to the headless API.
- Behavior primitives — `anchorToRect`, `flipAbovePlacement`,
  `DismissibleOverlay`, `KeyboardNavigableList`, `cn` — for building your own
  chrome with the same placement, dismissal, and keyboard logic.

Theming: the kit does not ship a compiled stylesheet. With Tailwind v4, the
consumer must point Tailwind at the installed package, for example from a
standard `src/styles.css`:

```css
@import 'tailwindcss';
@source '../node_modules/@qalma/kit';
```

The kit reads shadcn-style Tailwind tokens (`bg-popover`,
`text-muted-foreground`, `border-border`, …). Provide that token contract once;
there is no `--qalma-*` prefix. Icons resolve by name through `@ng-icons`; use
`provideQalmaToolbarIcons()` for the defaults and your own `provideIcons()` to
override or extend them.

When the app already owns controls through PrimeNG, Material, Kendo, ng-zorro, or
a private design system, keep binding them to `editor.execute()` and skip the
kit, or use only the pieces that fit. See `https://qalma.dev/kit` for the full
component reference.

## Kits And Plugins

Most capabilities ship in two public shapes:

- A `...Plugin` is a single plugin. Configure it with `.configure(options)` when
  it accepts options, for example `HistoryPlugin.configure({ depth: 200 })`.
- A `...Kit` is a `readonly` array that bundles a plugin with its companion
  plugins. Spread it into `plugins`, for example `...TextFormattingKit`. Some
  kits wrap a single plugin for naming consistency.

Prefer the kit for a feature's default experience; reach for the individual
plugin when you need fine-grained selection or custom configuration.
`EssentialsKit` from `@qalma/editor/essentials` is a practical readonly
article-editor baseline; spread it only when its full schema matches the
product. The secondary entrypoint prevents the broad composite from retaining
plugins in consumers that do not import it.

## First-Party Plugin Selection

Select only the capabilities the user needs. Common public plugins include:

- Formatting: `TextFormattingKit`, `InlineCodePlugin`, `MonospacePlugin`,
  `SubscriptSuperscriptPlugin`, `ColorPlugin`, `HighlightPlugin`,
  `ClearFormattingPlugin`.
- Document structure: `HeadingsPlugin`, `BlockquotePlugin`, `ListsPlugin`,
  `TaskListPlugin`, `HorizontalRulePlugin`, `HardBreakPlugin`,
  `TrailingParagraphPlugin`.
- Rich content: `LinkPlugin`, `ImagePlugin`, `MentionPlugin`,
  `CodeBlockPlugin`, `TablePlugin` from `@qalma/editor/table`.
- Productivity and interaction: `HistoryPlugin`, `PasteRulesPlugin`,
  `PlaceholderPlugin`, `SelectionPlugin`, `SlashCommandPlugin`,
  `DragHandlePlugin`, `TextAlignPlugin`, `CharacterCountPlugin`,
  `FileHandlerPlugin`, `FindReplacePlugin`, `UniqueIdPlugin`.

For HTML clipboard cleanup, pair `PasteRulesPlugin` with `TablePlugin` and
`ImagePlugin` to preserve supported tables and images. Listen for bubbling
`qalma-paste-loss` events with `PasteLossDetail` to present counts of flattened
tables and omitted images. File uploads remain application-owned.

If the exact options or commands matter, inspect the installed package types or
the current docs before coding.

## Forms

Use `QalmaControlValueAccessor` from `@qalma/editor/forms` only when the app
needs Angular forms integration. Keep `@angular/forms` optional for apps that do
not use forms.

## Angular cards

Register `createAngularBlock({ name: 'ticket', component, attributes, text })`
in the plugin array. Call `editor.execute('insertTicket', ticket)` or use the
same command on a toolbar button. For existing components supply `inputs`
and optional `outputs` mapping functions using component property names.
Keep input keys stable, supply required values and route events through
`block.update(patch)` or `block.remove()`. For a dedicated Angular component
omit mappings and use `block = input.required<QalmaBlock<Ticket>>()`. Use the context's `attrs()`,
`editable()` and `selected()` signals and call `update(patch)` for changes.
Store the versioned JSON with the same schema plugin available on restore.
See [Angular blocks](https://qalma.dev/docs/angular-blocks).
