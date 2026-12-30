---
title: Commands
description: Execute Qalma commands from Angular templates, imperative code, and custom controls.
---

# Commands

Commands are named operations registered by plugins. They are the main bridge
between consumer-owned UI and the editor state.

```typescript
editor.execute('toggleBold');
editor.execute('toggleHeading2');
editor.execute('setTextColor', 'rgb(190, 18, 60)');
```

`execute(commandName, value?)` returns a boolean. It returns `false` when the
editor is read-only, the command is not registered, the view is not mounted, or
the command cannot apply to the current selection.

## Typed commands and queries

Let TypeScript infer the controller from the plugins you pass to
`createQalmaEditor`. Configured plugins and spread kits keep their types.

```typescript
import { LinkPlugin, TextFormattingKit, createQalmaEditor } from '@qalma/editor';
import { TablePlugin } from '@qalma/editor/table';

const editor = createQalmaEditor({
  plugins: [...TextFormattingKit, LinkPlugin, TablePlugin.configure({ resizable: false })],
});

editor.execute('setLink', { href: '/docs' });
editor.execute('toggleBold');
editor.canExecute('insertTable', { rows: 2, columns: 3 });
const link = editor.query('link'); // LinkState | null
const inTable = editor.query('isInTable'); // boolean | null
```

With strict TypeScript, a numeric `href`, a value on `toggleBold`, or a
command from an absent plugin fails compilation. An explicit query result
type must be compatible with the plugin's return type. Options such as the
allowed heading levels and URL protocols are still checked at runtime.

With `strictTemplates`, Angular checks direct controller calls too.

```html
<button (click)="editor.execute('setLink', { href: '/docs' })">
  {{ editor.query('link')?.href ?? 'Add link' }}
</button>
```

The projected `qalmaCommand` directive resolves its editor through injection.
Its name and value inputs are independent and checked at runtime. Use direct
calls when you need the compiler to check the pair.

### Dynamic controls

Names held in a runtime `string` can still be dispatched. A dynamic query
returns `unknown`. For a generic toolbar that supplies its own query result
types, accept a plain `QalmaEditorController`. Annotating an entire plugin list
as `readonly QalmaPlugin[]` also opts into dynamic lookup. Use
`as const satisfies readonly QalmaPlugin[]` to preserve names in a reusable kit.

## Chain commands in one edit

Use `chain()` for a synchronous action with several steps. For example, a
toolbar button can toggle bold and apply a link to the same selection.

```typescript
import { BoldPlugin, HistoryPlugin, LinkPlugin, createQalmaEditor } from '@qalma/editor';

const editor = createQalmaEditor({
  plugins: [BoldPlugin, LinkPlugin, HistoryPlugin],
});

function applyLink(href: string) {
  return editor.chain().focus().toggleBold().setLink({ href }).run();
}
```

- `run()` reads the current selection and executes the queued commands in
  order. Each command sees the document, selection and stored marks left by
  the preceding command. A chain runs once.
- `focus()` requests focus after success. Without it, the chain leaves focus
  with the current control.
- The editor submits one transaction to its plugins. With `HistoryPlugin`,
  a document change undoes in one step, separately from adjacent typing.
  Changes to the cursor or stored marks alone create no undo entry.
- An empty chain, missing command, rejected step, read-only editor, unmounted
  editor or rejected transaction returns `false`. A blocked link URL, for
  example, leaves the original bold state intact. Content limit errors still
  throw before the editor installs the change.

Use `chain().command(name, value).run()` for a runtime name or a plain
`QalmaEditorController`. This form also reaches plugin commands named
`command`, `run`, `focus` or `then`.

Use `chain(target)` to run a chain against a previously captured selection.
See [targeted edits](/docs/targeted-edits) for delayed changes, conflict handling
and examples with formatting, links and tables.

### Which commands can be chained?

Chain document commands that use the supplied state and dispatch at most one
transaction without metadata. Staging uses a temporary document state without
plugin state or a live view. Use `execute()` for undo, redo, find and replace,
DOM targets and other operations that require plugin state or metadata.
A command that dispatches twice or attaches metadata rejects the chain.
Keep custom handlers synchronous and free of external side effects. Qalma
can discard staged document changes but cannot undo application side effects.

## Template buttons

For ordinary buttons inside `&lt;qalma-editor&gt;`, use `qalmaCommand`.

```typescript
import { ChangeDetectionStrategy, Component } from '@angular/core';
import { HistoryPlugin, QalmaCommand, QalmaContent, QalmaEditor, QalmaToolbar, TextFormattingKit, createQalmaEditor } from '@qalma/editor';

@Component({
  selector: 'app-command-editor',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [QalmaEditor, QalmaContent, QalmaToolbar, QalmaCommand],
  template: `
    <qalma-editor [editor]="editor">
      <qalma-toolbar>
        <button type="button" qalmaCommand="toggleBold">Bold</button>
        <button type="button" qalmaCommand="toggleItalic">Italic</button>
        <button type="button" qalmaCommand="undo">Undo</button>
        <button type="button" qalmaCommand="redo">Redo</button>
      </qalma-toolbar>

      <qalma-content class="block min-h-40 p-4 [&_.ProseMirror]:outline-none" />
    </qalma-editor>
  `,
})
export class CommandEditor {
  protected readonly editor = createQalmaEditor({
    plugins: [...TextFormattingKit, HistoryPlugin],
  });
}
```

The directive:

| Behavior       | Detail                                                             |
| -------------- | ------------------------------------------------------------------ |
| Click          | Calls `editor.execute(command, qalmaCommandValue)`.                |
| Mouse down     | Prevents default so the editor selection is not lost before click. |
| Disabled state | Binds `[disabled]` to `!editor.canExecute(...)`.                   |
| Active class   | Adds `.qalma-command-active` from `editor.isCommandActive(...)`.   |
| `aria-pressed` | Set only when the command has a command-state query.               |

## Command values

Some commands need a value. Pass it with `[qalmaCommandValue]` when the value is
static or can be computed in the template.

```html
<button type="button" qalmaCommand="toggleHeading2">H2</button>

<button type="button" qalmaCommand="setTextColor" [qalmaCommandValue]="'rgb(190, 18, 60)'">Rose</button>

<button type="button" qalmaCommand="setLink" [qalmaCommandValue]="{ href: 'https://angular.dev', target: '_blank' }">Angular</button>
```

For controls such as color swatches, URL forms, file uploads, and selects,
imperative calls are usually clearer:

```typescript
setCodeBlockLanguage(event: Event): void {
  const target = event.target;

  if (target instanceof HTMLSelectElement) {
    this.editor.execute('setCodeBlockLanguage', target.value);
  }
}
```

## Command state

Use `canExecute()` and `isCommandActive()` when you build controls that are not
native `button[qalmaCommand]`.

```typescript
readonly linkActive = computed(() =>
  this.editor.isCommandActive('setLink'),
);

readonly canSetLink = computed(() =>
  this.editor.canExecute('setLink', 'https://angular.dev'),
);
```

`isCommandActive()` is backed by plugin-provided command-state queries. The
formatting, inline code, monospace, heading, list, task list, blockquote, code
block, link, image, color, highlight, subscript, superscript, and text-align
plugins expose active state for their relevant commands.

## Core command reference

| Plugin                       | Commands                                                                                                         |
| ---------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `EditingPlugin` | `insertText`, `replaceSelection`, `deleteSelection`, `insertContent` |
| `TextFormattingKit`          | `toggleBold`, `toggleItalic`, `toggleUnderline`, `toggleStrike`                                                  |
| `InlineCodePlugin`           | `toggleInlineCode`                                                                                               |
| `MonospacePlugin`            | `toggleMonospace`                                                                                                |
| `SubscriptSuperscriptPlugin` | `toggleSubscript`, `toggleSuperscript`                                                                           |
| `HeadingsPlugin`             | `setParagraph`, `toggleHeading1` through configured heading levels                                               |
| `ListsPlugin`                | `toggleBulletList`, `toggleOrderedList`, `splitListItem`, `liftListItem`, `sinkListItem`                         |
| `TaskListPlugin`             | `toggleTaskList`, `toggleTaskItemChecked`, `setTaskItemChecked`, `splitTaskItem`, `liftTaskItem`, `sinkTaskItem` |
| `BlockquotePlugin`           | `toggleBlockquote`                                                                                               |
| `CodeBlockPlugin`            | `toggleCodeBlock`, `setCodeBlockLanguage`                                                                        |
| `LinkPlugin`                 | `setLink`, `selectLink`, `unsetLink`                                                                             |
| `ImagePlugin`                | `insertImage`, `updateImage`, `removeImage`                                                                      |
| `MentionPlugin`              | `insertMention`                                                                                                  |
| `SlashCommandPlugin`         | `deleteSlashCommand`, `dismissSlashCommand`, `splitSlashCommandBlock`                                            |
| `ColorPlugin`                | `setTextColor`, `unsetTextColor`, `setBackgroundColor`, `unsetBackgroundColor`                                   |
| `HighlightPlugin`            | `setHighlight`, `unsetHighlight`                                                                                 |
| `TextAlignPlugin`            | `setTextAlignLeft`, `setTextAlignCenter`, `setTextAlignRight`, `setTextAlignJustify`                             |
| `ClearFormattingPlugin`      | `clearFormatting`                                                                                                |
| `HardBreakPlugin`            | `insertHardBreak`                                                                                                |
| `HistoryPlugin`              | `undo`, `redo`                                                                                                   |

## Duplicate names

Qalma builds one command registry per editor. If two plugins define the same
command name, controller creation throws. The same uniqueness rule applies to
command-state names, query names, and shortcuts.
