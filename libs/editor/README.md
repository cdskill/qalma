<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/cdskill/qalma/main/apps/docs/public/qalma-mark-dark.svg" />
    <img src="https://raw.githubusercontent.com/cdskill/qalma/main/apps/docs/public/qalma-mark-light.svg" alt="Qalma" width="56" height="56" />
  </picture>
</p>

# @qalma/editor

Angular-first, headless rich text editor toolkit built on [ProseMirror](https://prosemirror.net/).

Qalma gives you a typed editor controller, signal-based state, and a small set
of unstyled Angular primitives (`<qalma-editor>`, `<qalma-content>`,
`<qalma-toolbar>`, `qalmaCommand`). Everything else — toolbar UI, styling,
menus, popovers — stays in your app. You choose the plugins, you own the
markup.

**[Documentation & live demo → qalma.dev](https://qalma.dev)**

> See the [release notes](https://qalma.dev/docs/changelog) for version history and migration guidance.

## Installation

```sh
npm install @qalma/editor
```

`@angular/core` `>=21 <23` is a peer dependency. `@angular/forms` is an
optional peer dependency used only by the `@qalma/editor/forms` entrypoint.

## Quick start

```ts
import { createQalmaEditor, HistoryPlugin, TextFormattingKit } from '@qalma/editor';

const editor = createQalmaEditor({
  content: '<p>Hello world</p>',
  plugins: [
    ...TextFormattingKit,
    HistoryPlugin.configure({
      depth: 200,
      newGroupDelay: 750,
    }),
  ],
});
```

```html
<qalma-editor [editor]="editor">
  <qalma-toolbar>
    <button qalmaCommand="toggleBold">Bold</button>
    <button qalmaCommand="undo">Undo</button>
    <button qalmaCommand="redo">Redo</button>
  </qalma-toolbar>

  <qalma-content />
</qalma-editor>
```

## Core concepts

### `createQalmaEditor(options)`

Builds a `QalmaEditorController`, the headless API your components bind to:

| Member                          | Description                                                            |
| ------------------------------- | ---------------------------------------------------------------------- |
| `html: Signal<string>`          | Serialized HTML of the current document, kept in sync with every edit. |
| `editable: Signal<boolean>`     | Whether the document can be edited.                                    |
| `execute(command, value?)`      | Runs a registered command, e.g. `editor.execute('toggleBold')`.        |
| `hasCommand(name)` | Checks whether a command is registered independently of the current selection. |
| `captureSelection()` / `captureRange(range)` | Tracks a text range or caret for a delayed edit. |
| `chain(target)` | Applies one typed chain at a tracked target, failing on conflict. |
| `chain()`                       | Queues synchronous document commands for one atomic edit.              |
| `canExecute(command, value?)`   | Whether a command would currently succeed.                             |
| `isCommandActive(command)`      | Whether a toggleable command is active for the current selection.      |
| `query(name)`                   | Reads plugin-provided state, e.g. the link or image under the cursor.  |
| `getCoordinatesAtPosition(pos)` | Reads viewport coordinates for a document position, or `null`.         |
| `setHtml(html)`                 | Replaces the document content from an HTML string.                     |
| `getJSON()`                     | Serializes the document to ProseMirror's native, lossless JSON.        |
| `setJSON(doc)`                  | Replaces the document content from a `QalmaDocument` JSON object.      |
| `getStoredDocument()`           | Wraps lossless JSON with storage, schema, and plugin versions.         |
| `setStoredDocument(doc)`        | Validates and migrates a versioned stored document.                    |
| `getMarkdown()`                 | Serializes the document to Markdown (CommonMark + GFM).                |
| `setMarkdown(markdown)`         | Imports Markdown when `MarkdownPlugin` is configured.                  |
| `setEditable(editable)`         | Toggles editability at runtime.                                        |
| `focus()`                       | Focuses the editor view.                                               |

`options.content` accepts an initial HTML string, and `options.plugins`
accepts the list of `QalmaPlugin`s that define the schema, commands, and
behavior available to the editor. Set `schemaVersion` and `migrations` when
persisted documents must evolve across schema changes. Use
`options.contentLimits` to lower the default HTML/Markdown length and JSON/live
document node, depth, and text ceilings for short-form products. Both paths
count the root, descendants and marks, measure depth from one at the root,
and count UTF-16 code units in text nodes. JSON metadata has separate bounds
on import, export and migration.

### Typed interactions

Keep the inferred controller type to check literal command names and values
against the installed plugins, including configured plugins and spread kits.

```ts
import { createQalmaEditor, LinkPlugin } from '@qalma/editor';

const editor = createQalmaEditor({ plugins: [LinkPlugin] });
editor.execute('setLink', { href: '/docs' });
const link = editor.query('link'); // LinkState | null
```

Angular checks direct controller calls with `strictTemplates`. Projected
`qalmaCommand` inputs and names supplied as runtime strings remain dynamic.
A plain `QalmaEditorController` or `readonly QalmaPlugin[]` also keeps the
dynamic API. Custom plugins can declare the caller's value with
`QalmaCommandHandler<Input>` and must validate the received value at runtime.

### Atomic edits

With `BoldPlugin`, `LinkPlugin` and `HistoryPlugin`, apply both changes to the
current selection and undo them in one step.

```ts
const applied = editor.chain().focus().toggleBold().setLink('/docs').run();
```

Only `run()` commits the edit. A rejected step returns `false` and discards
the pending changes. Focus is opt-in and happens after success. Use
`.command(name, value)` for dynamic commands. Chained commands run without a
live view or plugin state and may dispatch at most one transaction without
metadata. Use `execute()` for history operations and plugin-specific actions
such as find and replace.

### Targeted edits

Capture before waiting for a dialog or external result. With `EditingPlugin`
and `BoldPlugin` installed, a replacement can be formatted in the same edit.

```typescript
const target = editor.captureSelection();
if (target) {
  try {
    const text = await proposeText(target.text);
    if (text && target.text) {
      const applied = editor.chain(target).replaceSelection(text).toggleBold().run();
      if (!applied) console.warn('Check the target', target.status());
    }
  } finally {
    target.release();
  }
}
```

The same handle works with other chainable plugin commands. Use a fresh handle
per edit and validate external proposals in the host app. See
[targeted edits](https://qalma.dev/docs/targeted-edits).

### Connect your own agent

Use the optional `@qalma/editor/ai` entry point to review suggestions on a
selected passage. For an editor with `EditingPlugin` and an existing host
service, connect a rewrite tool in the component.

```typescript
import { connectQalmaAgent, rewriteTextTool } from '@qalma/editor/ai';

readonly assistant = connectQalmaAgent({
  editor: this.editor,
  run: request => this.agent.run(request),
  tools: [rewriteTextTool()],
});
```

When `await assistant.propose(instruction)` returns true, your app can
call `accept()` directly if authorized or render its own review UI using
`text()` and `changes()`. Call `reject()` to discard and `destroy()` on teardown.
The host owns the UI, transport, credentials and authorization. See
[Agent suggestions](https://qalma.dev/docs/ai) for streaming, structured tables,
typed custom tools, cancellation and conflicts.

### AG-UI tool calls

Use the optional `@qalma/editor/ag-ui` entry point for normalized AG-UI client
tool events. Keep one session per conversation across reconnects.

```typescript
import { createAgUiSession } from '@qalma/editor/ag-ui';
import { rewriteTextTool } from '@qalma/editor/ai';

const session = createAgUiSession(message => chat.append(message));
const assistant = session.connect({
  editor,
  tools: [rewriteTextTool()],
  run: request => chat.toolEvents(request),
});
```

The host supplies the transport, permissions and review UI. Resolve a proposal
with `accept()` or `reject()` and call `destroy()` on editor close.
See the [AG-UI guide](https://qalma.dev/docs/ag-ui) for the event contract,
result messages, replay handling and opening a host component from chat.

### Angular blocks

Use `createAngularBlock({ name: 'ticket', component, attributes, text })` for
a selectable card. Register the returned plugin in `plugins` and call
`editor.execute('insertTicket', ticket)`. Choose one of two ways to connect the component.

- For an existing component, return its input values from `inputs` and event
  handlers from `outputs`. Use the component's TypeScript property names.
- For a dedicated component, omit both mappings and declare
  `block = input.required<QalmaBlock<Ticket>>()`.

Both modes share `attrs()`, `selected()`, `editable()`, `update(patch)` and
`remove()`. The [ticket guide](https://qalma.dev/docs/angular-blocks) covers
typed mappings, required inputs, aliases, undo and persistence.

### Serializing content

The controller can read and write the document in three formats:

- **HTML** — `html()` (a live signal) and `setHtml()`. Best for rendering and
  interop with existing HTML content.
- **JSON** — `getJSON()` / `setJSON()` for raw interop, or
  `getStoredDocument()` / `setStoredDocument()` for versioned persistence.
  Both preserve ProseMirror's native document model losslessly.
- **Markdown** — `getMarkdown()` and optional `setMarkdown()`. CommonMark plus GFM (tables, task lists,
  strikethrough). Marks Markdown cannot express (underline, text color,
  highlight, sub/superscript, mentions) fall back to inline HTML so no content
  is dropped on export. Import lives in the optional
  `@qalma/editor/markdown` entrypoint, so apps that do not need it do not ship
  a Markdown parser.

```ts
const stored = editor.getStoredDocument(); // persist this envelope
editor.setStoredDocument(stored); // validate and migrate it later

const markdown = editor.getMarkdown(); // export to Markdown
```

```ts
import { MarkdownPlugin } from '@qalma/editor/markdown';

const editor = createQalmaEditor({ plugins: [MarkdownPlugin] });
editor.setMarkdown('# Imported');
```

### Security boundary

First-party plugins validate persisted attributes across HTML, commands, JSON,
paste, and serialization. Custom plugins remain trusted code: validate every
attribute with `AttributeSpec.validate`, build fresh allowlisted DOM attribute
objects, and never merge untrusted attribute bags. Keep Angular's normal
sanitizer when rendering stored HTML outside the editor; do not apply
`bypassSecurityTrustHtml()` to user-authored content. File MIME types are
client-provided hints and require server-side validation. See the repository
[`SECURITY.md`](../../SECURITY.md) and dated audit for the complete model.

### Components and directives

- `<qalma-editor [editor]="editor">` — root container that shares the
  controller with its content.
- `<qalma-content />` — mounts the ProseMirror view. Style its
  `.qalma-content` / `.ProseMirror` descendants from your app's CSS.
- `<qalma-toolbar>` — an accessible (`role="toolbar"`) wrapper for your
  toolbar controls. Purely structural.
- `button[qalmaCommand]` — binds a button to a command by name. It calls
  `execute()` on click, reflects `isCommandActive()` via
  `.qalma-command-active` and `aria-pressed`, and disables itself when
  `canExecute()` is false. Pass a command argument with `[qalmaCommandValue]`.
- `QalmaControlValueAccessor` from `@qalma/editor/forms` — optional Angular
  forms adapter for `formControl`, `formControlName`, and `ngModel`.

### Plugins and kits

A `QalmaPlugin` contributes schema nodes/marks, commands, command-state
queries, content parsers, shortcuts, and ProseMirror plugins. A **kit** (e.g.
`TextFormattingKit`) is just a `readonly QalmaPlugin[]` bundling related
plugins — spread it into `plugins` like any other entry.

Configurable plugins expose a `.configure(options)` method that returns a new
plugin instance with merged options, e.g.
`HistoryPlugin.configure({ depth: 200 })`.

The broad `EssentialsKit` is intentionally imported from
`@qalma/editor/essentials`. Keeping the composite in a secondary entrypoint
prevents its eager imports from retaining every included plugin in smaller
main-entrypoint bundles.

## Available plugins

| Plugin                                                                                | Commands                                                                                                                   |
| ------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `BoldPlugin`, `ItalicPlugin`, `UnderlinePlugin`, `StrikePlugin` (`TextFormattingKit`) | `toggleBold`, `toggleItalic`, `toggleUnderline`, `toggleStrike`                                                            |
| `InlineCodePlugin`                                                                    | `toggleInlineCode` (`Mod-e`, single-backtick input rule)                                                                   |
| `MonospacePlugin`                                                                     | `toggleMonospace`                                                                                                          |
| `SubscriptSuperscriptPlugin`                                                          | `toggleSubscript`, `toggleSuperscript`                                                                                     |
| `HeadingsPlugin`                                                                      | `setParagraph`, `toggleHeading1`…`toggleHeading6` (configurable levels)                                                    |
| `BlockquotePlugin`                                                                    | `toggleBlockquote`                                                                                                         |
| `TablePlugin` from `@qalma/editor/table`                                              | `insertTable`, `addRow*`/`addColumn*`, `deleteRow`/`deleteColumn`/`deleteTable`, `mergeCells`/`splitCell`, `toggleHeader*` |
| [`createAngularBlock`](https://qalma.dev/docs/angular-blocks) | Creates an atomic Angular card with a typed insertion command such as `insertTicket` |
| `HorizontalRulePlugin`                                                                | `insertHorizontalRule`                                                                                                     |
| `ListsPlugin`                                                                         | `toggleBulletList`, `toggleOrderedList`, `splitListItem`, `liftListItem`, `sinkListItem`                                   |
| `TaskListPlugin`                                                                      | `toggleTaskList`, `toggleTaskItemChecked`, `setTaskItemChecked`, `splitTaskItem`, `liftTaskItem`, `sinkTaskItem`           |
| `CodeBlockPlugin`                                                                     | `toggleCodeBlock`, `setCodeBlockLanguage`                                                                                  |
| `LinkPlugin`                                                                          | `setLink`, `selectLink`, `unsetLink`                                                                                       |
| `ImagePlugin`                                                                         | `insertImage`, `updateImage`                                                                                               |
| `MentionPlugin`                                                                       | `insertMention`                                                                                                            |
| `SlashCommandPlugin`                                                                  | `deleteSlashCommand`, `dismissSlashCommand`                                                                                |
| `DragHandlePlugin`                                                                    | `selectBlock`, `deleteBlock`, `duplicateBlock`, `moveBlockTo`, `moveBlockUp`, `moveBlockDown`                              |
| `EditingPlugin` | `insertText`, `replaceSelection`, `deleteSelection`, `insertContent` |
| `SelectionPlugin`                                                                     | None (`query('selection')`, `qalma-selection-update`)                                                                      |
| `ColorPlugin`                                                                         | `setTextColor`, `unsetTextColor`, `setBackgroundColor`, `unsetBackgroundColor`                                             |
| `HighlightPlugin`                                                                     | `setHighlight`, `unsetHighlight`                                                                                           |
| `TextAlignPlugin`                                                                     | alignment commands for configured node types                                                                               |
| `ClearFormattingPlugin`                                                               | `clearFormatting`                                                                                                          |
| `HardBreakPlugin`                                                                     | `insertHardBreak`                                                                                                          |
| `HistoryPlugin`                                                                       | `undo`, `redo` (`Mod-z`, `Shift-Mod-z`, `Mod-y`)                                                                           |
| `PasteRulesPlugin`                                                                    | cleans HTML, preserves supported tables and images, reports replacements via `qalma-paste-loss`                              |
| `PlaceholderPlugin`                                                                   | shows placeholder text in an empty document                                                                                |
| `TrailingParagraphPlugin`                                                             | keeps a trailing empty paragraph at the end of the document                                                                |
| `CharacterCountPlugin`                                                                | None (`query('characterCount')`; optional hard limit)                                                                      |
| `FileHandlerPlugin`                                                                   | None (typed paste/drop file callbacks)                                                                                     |
| `FindReplacePlugin`                                                                   | `setFindQuery`, `findNext`, `findPrevious`, `replaceCurrent`, `replaceAll`, `clearFind`                                    |
| `UniqueIdPlugin`                                                                      | None (`query('uniqueId')`; stable configured-node IDs)                                                                     |

With HTML cleanup enabled, add `TablePlugin` from `@qalma/editor/table` to
preserve tables and `ImagePlugin` for images. Without those plugins, cells
are separated as text and images fall back to alt text. The bubbling
`qalma-paste-loss` event carries `PasteLossDetail` with `tables` and `images`
counts, including images rejected by the configured URL policy.

Read each plugin's source under `src/lib/plugins` for configuration options
(e.g. `HeadingsPlugin.configure({ levels: [1, 2, 3] })`,
`InlineCodePlugin.configure({ inputRules: false })`,
`MentionPlugin.configure({ trigger: '@' })`,
`SlashCommandPlugin.configure({ trigger: '/' })`,
`LinkPlugin.configure({ allowedProtocols: [...], onClick })`).

## Learn more

- **Documentation & live demo:** [qalma.dev](https://qalma.dev)
- **Guides & plugin reference:** [qalma.dev/docs](https://qalma.dev/docs)
- **Source & issues:** [github.com/cdskill/qalma](https://github.com/cdskill/qalma)

The repository also ships a full example app (`apps/sandbox`) — a toolbar, link
popover, mention menu, image upload, and code block highlighting — built
entirely from the public `@qalma/editor` API. See
[CONTRIBUTING.md](https://github.com/cdskill/qalma/blob/main/CONTRIBUTING.md) to
run it locally.
