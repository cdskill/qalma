---
title: Angular Blocks
description: Insert a selectable Angular ticket card with typed attributes, undo, read-only rendering and HTML export.
---

# Angular blocks

Try **Insert ticket** in the [live playground](/#playground). Click the status
to mark the ticket done, then choose **Undo**. Click the ticket ID to select
the whole card. The editor treats the card as one block. The title has no
editable child document.

## Build a ticket card

The component receives a required input named `block`. Its context provides
three read-only signals and an `update` method. Keep the status in the document
so that undo, redo and reload all use the same value.

```typescript
import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { createAngularBlock, createQalmaEditor, HistoryPlugin, QalmaBlock, QalmaContent, QalmaEditor, TrailingParagraphPlugin } from '@qalma/editor';

interface Ticket {
  id: string;
  title: string;
  status: 'Open' | 'Done';
}

@Component({
  selector: 'app-ticket',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let ticket = block().attrs();
    <article [class.selected]="block().selected()">
      <strong>{{ ticket.id }}</strong> {{ ticket.title }}
      @if (block().editable()) {
        <button type="button" (click)="toggle()">
          {{ ticket.status === 'Open' ? 'Mark done' : 'Reopen' }}
        </button>
      } @else {
        <span>{{ ticket.status }}</span>
      }
    </article>
  `,
  styles: ['.selected { outline: 2px solid currentColor }'],
})
class TicketCard {
  readonly block = input.required<QalmaBlock<Ticket>>();

  toggle() {
    const status = this.block().attrs().status;
    this.block().update({ status: status === 'Open' ? 'Done' : 'Open' });
  }
}

const TicketPlugin = createAngularBlock({
  name: 'ticket',
  component: TicketCard,
  attributes: {
    id: (v): v is string => /^QA-[0-9]{1,6}$/.test(v),
    title: (v): v is string => !!v.trim() && v.length <= 120,
    status: (v): v is Ticket['status'] => v === 'Open' || v === 'Done',
  },
  text: ({ id, title, status }) => `${id} · ${title} (${status})`,
});

@Component({
  selector: 'app-issue-editor',
  imports: [QalmaEditor, QalmaContent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <qalma-editor [editor]="editor">
      <button type="button" (mousedown)="$event.preventDefault()" [disabled]="!editor.canExecute('insertTicket', ticket)" (click)="editor.execute('insertTicket', ticket)">Insert ticket</button>
      <button type="button" (click)="editor.execute('undo')">Undo</button>
      <qalma-content />
    </qalma-editor>
  `,
})
export class IssueEditor {
  readonly ticket: Ticket = {
    id: 'QA-42',
    title: 'Review the release notes',
    status: 'Open',
  };
  readonly editor = createQalmaEditor({
    plugins: [TicketPlugin, HistoryPlugin, TrailingParagraphPlugin],
  });
}
```

## Define the contract

- `name` is the plugin key and node name. Use a unique camelCase identifier.
  A name of `ticket` generates `insertTicket` on the controller and command
  chain. Keep it stable across saved documents.
- `attributes` declares required string fields. Start each key with a lowercase
  letter and use only lowercase letters and digits. Provide a type guard for
  each field. Check lengths, allowed values and IDs even for typed callers.
- `component` is your Angular component. It can inject application services
  through the content injector. Qalma updates its signals in place, destroys
  the view when removed and rejects updates from a destroyed view.
- `text` returns the plain label used for exports. Avoid sensitive data in any
  field. HTML includes every declared field as a data attribute.

There are no extra queries, events or keyboard shortcuts. Use native controls
for keyboard activation. A click on a button stays inside the component.
Clicking the label selects the block. Add `DragHandlePlugin` to move selected
top-level cards with `moveBlockUp` and `moveBlockDown`.

## Save and restore

```typescript
const snapshot = editor.getStoredDocument();
editor.setStoredDocument(snapshot);
editor.setEditable(false);
```

Restore with the same block plugin installed. The snapshot stores validated
attributes. Angular components and services are recreated as needed. A bad
field in stored JSON rejects the import. Invalid HTML falls back to its
readable contents. With `PasteRulesPlugin`, pasting the exported HTML keeps the
fields registered by the receiving editor and drops undeclared attributes.
The block's `update` returns `false` for invalid, unchanged
or read-only edits. With `HistoryPlugin`, each successful update has its own
undo step.

The sandbox adds **Save snapshot**, **Restore snapshot** and **Read only**.
Its snapshot is in memory and expires on page reload.

## HTML and Markdown

After insertion, `editor.html()` contains a readable representation such as

```html
<div data-qalma-block="ticket" data-field-id="QA-42" data-field-title="Review the release notes" data-field-status="Open">QA-42 · Review the release notes (Open)</div>
```

A manual `editor.mount(host)` without an injector displays this static label.
Use `QalmaContent` or pass the Angular injector as the second argument to
`mount` for interactive rendering. In read-only mode the component stays
mounted and can hide actions using `editable()`. Markdown exports the label
as text. Use versioned JSON to retain the card when reopening the document.
