---
title: Build a WYSIWYG editor in Angular
description: Copy a standalone Angular component with a formatting toolbar, headings, lists and undo. See how the editor updates HTML through an Angular signal.
---

# Build a WYSIWYG editor in Angular

Build a rich text editor with a formatting toolbar and a live HTML preview.
To try it first, open the [live editor](/), select **Output** in the code
panel and format some text.

## 1. Install Qalma

In an Angular 21 or 22 project, run the following command.

```bash
npm install @qalma/editor
```

The [installation guide](/docs/installation) covers other package managers
and the base styles for paragraphs, lists and headings.

## 2. Create a standalone editor component

Save this as `editor.component.ts`, add `EditorComponent` to your parent
component's `imports` and place `&lt;app-editor /&gt;` in its template.

```typescript
import { ChangeDetectionStrategy, Component } from '@angular/core';
import {
  createQalmaEditor,
  HeadingsPlugin,
  HistoryPlugin,
  ListsPlugin,
  QalmaCommand,
  QalmaContent,
  QalmaEditor,
  QalmaToolbar,
  TextFormattingKit,
} from '@qalma/editor';

@Component({
  selector: 'app-editor',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [QalmaEditor, QalmaContent, QalmaToolbar, QalmaCommand],
  template: `
    <qalma-editor [editor]="editor">
      <qalma-toolbar label="Text formatting">
        <button type="button" qalmaCommand="toggleHeading2">H2</button>
        <button type="button" qalmaCommand="toggleBold">Bold</button>
        <button type="button" qalmaCommand="toggleItalic">Italic</button>
        <button type="button" qalmaCommand="toggleBulletList">Bullet list</button>
        <button type="button" qalmaCommand="toggleOrderedList">Numbered list</button>
        <button type="button" qalmaCommand="undo">Undo</button>
        <button type="button" qalmaCommand="redo">Redo</button>
      </qalma-toolbar>
      <qalma-content />
    </qalma-editor>
    <pre>{{ editor.html() }}</pre>
  `,
})
export class EditorComponent {
  protected readonly editor = createQalmaEditor({
    content: '<p>Select a word and click Bold.</p>',
    plugins: [HeadingsPlugin, ...TextFormattingKit, ListsPlugin, HistoryPlugin],
  });
}
```

The plugins define what the editor can do. `TextFormattingKit` includes
bold, italic, underline and strike. The toolbar exposes just two of those
commands. To add a hint when the editor is empty, import `PlaceholderPlugin`
and add `PlaceholderPlugin.configure({ placeholder: 'Start writing…' })`
to the plugin list. Apply the [placeholder styles](/docs/placeholder) to
display the hint.

## 3. Check the toolbar and HTML output

Select **word** in the editor and click **Bold**. The word becomes bold and
the preview shows the HTML below.

```html
<p>Select a <strong>word</strong> and click Bold.</p>
```

Click **Undo** to remove the formatting. The `qalmaCommand` directive keeps
the selection when you click a toolbar button, disables unavailable commands
and sets `aria-pressed` for toggles. See [custom toolbars](/docs/custom-toolbar)
for styling and custom controls.

## 4. Read the HTML with Angular signals

`editor.html()` reads a signal. Angular updates the preview when the document
changes. Interpolation displays the markup as text, so the preview also
shows which tags the editor will save. You can also derive state from the
signal. For example, add this field after `editor` and import `computed`
from `@angular/core` to calculate the size of the HTML in bytes.

```typescript
protected readonly htmlBytes = computed(
  () => new TextEncoder().encode(this.editor.html()).length,
);
```

For a required field, [bind the editor to an Angular form](/docs/forms-integration).
For a document that you need to reopen later, see [saving and restoring
JSON](/docs/content).

## 5. Drive the editor from code

The controller has a small imperative API for the things you can't express as
toolbar buttons:

```typescript
// Run any command by name (returns true if it applied).
this.editor.execute('toggleBold');

// Replace the whole document.
this.editor.setHtml('<p>Loaded from the server.</p>');

// Toggle read-only mode.
this.editor.setEditable(false);

// Move focus into the editing surface.
this.editor.focus();

// Ask the editor a question (used by link/image/mention UIs).
const isBold = this.editor.isCommandActive('toggleBold');
const canUndo = this.editor.canExecute('undo');
```

## Command reference

These are the command names available from the plugins used above:

| Command             | Plugin              | Shortcut               |
| ------------------- | ------------------- | ---------------------- |
| `setParagraph`      | `HeadingsPlugin`    | —                      |
| `toggleHeading1`    | `HeadingsPlugin`    | `Cmd/Ctrl + Alt + 1`   |
| `toggleHeading2`    | `HeadingsPlugin`    | `Cmd/Ctrl + Alt + 2`   |
| `toggleHeading3`    | `HeadingsPlugin`    | `Cmd/Ctrl + Alt + 3`   |
| `toggleBold`        | `TextFormattingKit` | `Cmd/Ctrl + B`         |
| `toggleItalic`      | `TextFormattingKit` | `Cmd/Ctrl + I`         |
| `toggleUnderline`   | `TextFormattingKit` | `Cmd/Ctrl + U`         |
| `toggleStrike`      | `TextFormattingKit` | —                      |
| `toggleBulletList`  | `ListsPlugin`       | —                      |
| `toggleOrderedList` | `ListsPlugin`       | —                      |
| `undo`              | `HistoryPlugin`     | `Cmd/Ctrl + Z`         |
| `redo`              | `HistoryPlugin`     | `Cmd/Ctrl + Shift + Z` |

## Next steps

- [Plugins](/docs/plugins) — add links, mentions, images, inline code, code
  blocks, color, text alignment and more.
- [Architecture](/docs/architecture) — how the controller, schema and plugins
  fit together under the hood.
- [Live Playground](/#playground) — a fully-featured editor you can read the
  source of.
