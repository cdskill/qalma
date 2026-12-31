---
title: Targeted edits
description: Capture a selection or caret, keep editing and apply a typed command chain to the original target.
---

# Targeted edits

A user selects the second paragraph, opens a rewrite dialog and edits the
first paragraph while waiting. Capture the target before opening the dialog.
When the user accepts, Qalma applies the change at the tracked location.
If someone edits the selected text in the meantime, the change fails.

[Watch the writing demo](/#agent) to see a simulated assistant revise an email.
The demo uses Qalma commands to rewrite a paragraph, turn dates into a table
and link a reference. The conversation is scripted locally. Use the playback
controls to inspect each change or replay the sequence.

To connect an existing service and review its suggestions before applying
them, see [Agent suggestions](/docs/ai).

## Replace text after a delay

This Angular example runs locally. The timeout stands in for a slow operation.
Keep the handle in the application and release it on cancellation or failure.

```typescript
import { Component, signal } from '@angular/core';
import {
  createQalmaEditor, EditingPlugin, HistoryPlugin, QalmaContent,
  QalmaEditor, TextFormattingKit,
} from '@qalma/editor';

@Component({
  selector: 'app-rewrite',
  standalone: true,
  imports: [QalmaContent, QalmaEditor],
  template: `
    <qalma-editor [editor]="editor"><qalma-content /></qalma-editor>
    <button type="button" (mousedown)="$event.preventDefault()"
            (click)="rewrite()">Uppercase and toggle bold in 3 seconds</button>
    <p role="status">{{ message() }}</p>
  `,
})
export class Rewrite {
  readonly editor = createQalmaEditor({
    content: '<p>Keep typing here.</p><p>Select this sentence.</p>',
    plugins: [EditingPlugin, HistoryPlugin, ...TextFormattingKit],
  });
  readonly message = signal('');

  async rewrite() {
    const target = this.editor.captureSelection();
    if (!target) return;
    try {
      if (!target.text) {
        this.message.set('Select text first.');
        return;
      }
      this.message.set('Waiting…');
      await new Promise(resolve => setTimeout(resolve, 3000));
      const applied = this.editor.chain(target)
        .replaceSelection(target.text.toUpperCase())
        .toggleBold()
        .run();
      this.message.set(applied ? 'Applied.' : 'Check the selection and try again.');
    } finally {
      target.release();
    }
  }
}
```

## Capture a range

`captureSelection()` captures a text selection or caret in a mounted, editable
editor. `captureRange({ from, to })` accepts current document positions, such
as those from [SelectionPlugin](/docs/selection). A position includes document
structure. A string index in the HTML or plain text is not a document position.

```typescript
const range = editor.query('selection'); // Install SelectionPlugin for this query.
const target = range && editor.captureRange(range);
```

Both methods return a local `QalmaEditTarget` or `null`. Invalid positions,
split UTF-16 surrogate pairs, node selections, protected atoms and ranges
crossing table cells are rejected. Contiguous sibling text blocks are supported.
The handle has the original `text`, a `status()` signal and a `release()` method.

| Status | Meaning |
| --- | --- |
| `active` | Ready to use. Edits before the range move it. Insertions at its edges stay outside. |
| `conflict` | The content, formatting or block context changed, another edit used the same caret, or the editor was reset, unmounted or made read-only. Capture again. |
| `applied` | An accepted document change consumed the handle. Undo does not reactivate it. |
| `released` | The application discarded the pending operation. Releasing a finished target is safe. |

`chain(null)`, foreign handles and finished targets fail without touching the
live selection. A rejected command leaves an active target available for retry.
A moved cursor follows the accepted edit without taking focus. Use `.focus()`
only if you want to focus the editor. With `HistoryPlugin`, undo rolls back
the entire chain in one step.

## Choose a command

Add `EditingPlugin` from `@qalma/editor` for the four operations below. It has
no options, shortcuts or UI. Commands also work with `execute()` and `chain()`
on the live selection.

| Command | Behavior |
| --- | --- |
| `insertText(text)` | Inserts nonempty literal text at a caret with the current marks. |
| `replaceSelection(text)` | Replaces a nonempty selection with nonempty literal text and selects the replacement for further formatting. |
| `deleteSelection()` | Deletes a nonempty text selection. |
| `insertContent(html)` | Parses a nonempty HTML fragment using the installed schema and inserts it at a caret or replaces a selection. |

Text commands inherit applicable marks. They do not reconstruct mixed formatting
inside a replacement. Content limits apply before parsing and before committing
the document. Handle a `RangeError` when accepting external input.

## Use other plugins

Targeting works independently of `EditingPlugin`. Any installed command that
meets the [chain requirements](/docs/commands#which-commands-can-be-chained)
can participate, including a command from your application.

```typescript
import {
  BlockquotePlugin, createQalmaEditor, HistoryPlugin, LinkPlugin, TextFormattingKit,
} from '@qalma/editor';
import { TablePlugin } from '@qalma/editor/table';

const editor = createQalmaEditor({
  plugins: [
    ...TextFormattingKit, LinkPlugin, BlockquotePlugin, HistoryPlugin,
    TablePlugin.configure({ resizable: false }),
  ],
});

// Call after mounting. Capture once per independent action.
function applyExample() {
  const target = editor.captureSelection();
  if (!target) return false;
  try {
    return target.text
      ? editor.chain(target).toggleItalic().toggleStrike()
          .setLink('/docs').toggleBlockquote().run()
      : editor.chain(target).insertTable({ rows: 2, columns: 2 }).run();
  } finally {
    target.release();
  }
}
```

A toggle can remove existing formatting. A block command can affect the entire
enclosing paragraph. Targeted chains require a document change, so toggling
a stored mark at a caret alone returns `false`. Keep undo, redo and operations
that require a live view or plugin state on `execute()`.

## How the home page animates edits

The conversation on the [home page](/#agent) is scripted. Each playback step
runs a public command against a captured target. The email is a read-only
Angular preview bound to `editor.html()`. The opening uses `replaceSelection`.
The schedule uses `insertContent` with a fixed table from the app. The last
step runs `toggleBold` and `setLink` together.

The host applies a CSS class to the changed block in its preview after a
successful command. The fade, row timing and cursor badge belong to the
website. They are never stored in the document. No model connection is needed.

Here is a smaller version you can use in a browser component. The app owns the
preview, so the editable surface can stay detached. For a live editor, capture
the user's selection before waiting for a response. The table markup here is
a constant. When using model output, validate structured fields and build the
table in your app. Never interpolate untrusted strings into HTML.

```typescript
import { afterNextRender, Component, DestroyRef, inject, signal } from '@angular/core';
import { createQalmaEditor, EditingPlugin } from '@qalma/editor';
import { TablePlugin } from '@qalma/editor/table';

@Component({
  selector: 'app-schedule-preview',
  standalone: true,
  template: `
    <button type="button" [disabled]="!ready()" (click)="showSchedule()">
      Turn dates into a table
    </button>
    <div class="schedule-preview" [class.changed]="changed()"
         [innerHTML]="editor.html()"></div>
  `,
})
export class SchedulePreview {
  readonly editor = createQalmaEditor({
    content: '<p>Sketches by March 4.</p>',
    plugins: [EditingPlugin, TablePlugin.configure({ resizable: false })],
  });
  readonly ready = signal(false);
  readonly changed = signal(false);

  constructor() {
    inject(DestroyRef).onDestroy(() => this.editor.unmount());
    afterNextRender(() => {
      this.editor.mount(document.createElement('div'));
      this.ready.set(true);
    });
  }

  showSchedule() {
    // This example starts with one plain paragraph.
    const target = this.editor.captureRange({ from: 1, to: 1 + 'Sketches by March 4.'.length });
    try {
      const applied = this.editor.chain(target).insertContent(
        '<table><tr><th>Deliverable</th><th>Due</th></tr>' +
        '<tr><td>Sketches</td><td>March 4</td></tr></table>'
      ).run();
      this.changed.set(applied);
      if (applied) this.ready.set(false);
    } finally {
      target?.release();
    }
  }
}
```

Put this in your application's global stylesheet so the rules reach the HTML
inside the preview. The [table styling guide](/docs/table#styling) covers the
borders and layout.

```css
@media (prefers-reduced-motion: no-preference) {
  .schedule-preview.changed tr {
    animation: reveal-row 400ms ease-out both;
  }
  .schedule-preview.changed tr + tr {
    animation-delay: 110ms;
  }
}
@keyframes reveal-row {
  from { opacity: 0; transform: translateY(5px); }
  to { opacity: 1; transform: translateY(0); }
}
```

## Authorize agent actions in your app

A target identifies where a command starts. It does not restrict what trusted
plugin code can change. Decide which text may leave the editor, allowlist
operations, validate arguments and check permissions again before applying.
For example, bound table dimensions and check link destinations. Prefer literal
text and typed commands for model output. Never forward arbitrary command names
or HTML from a model. Keep transport, previews and approval in the application.
