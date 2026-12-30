---
title: Angular Blocks
description: Insert a selectable Angular ticket card with typed attributes, undo, read-only rendering and HTML export.
---

# Angular blocks

Try **Insert ticket** in the [live playground](/#playground). Click the status
to mark the ticket done, then choose **Undo**. Click the ticket ID to select
the whole card. The editor treats the card as one block. The title has no
editable child document.

## Connect an existing component

The playground uses a regular Angular card. Its inputs describe the ticket
and its outputs report user actions. It has no dependency on Qalma. Here is
a minimal version you can copy into `ticket-card.ts`.

```typescript
import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

export interface Ticket {
  id: string;
  title: string;
  status: 'Open' | 'Done';
}

@Component({
  selector: 'app-ticket-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <article [class.selected]="selected()">
      <strong>{{ ticketId() }}</strong> {{ title() }}
      @if (disabled()) {
        <span>{{ status() }}</span>
      } @else {
        <button type="button"
          (click)="statusChanged.emit(status() === 'Open' ? 'Done' : 'Open')">
          {{ status() }}
        </button>
      }
    </article>
  `,
})
export class TicketCard {
  readonly ticketId = input.required<string>();
  readonly title = input.required<string>();
  readonly status = input.required<Ticket['status']>();
  readonly selected = input(false);
  readonly disabled = input(false);
  readonly statusChanged = output<Ticket['status']>();
}
```

Define the mapping in your application, for example in `ticket-block.ts`.
The object returned from `inputs` connects the document and UI state to
the component. The `outputs` callback connects events to document edits.

```typescript
import { createAngularBlock } from '@qalma/editor';
import { Ticket, TicketCard } from './ticket-card';

export const exampleTicket: Ticket = {
  id: 'QA-42',
  title: 'Review the release notes',
  status: 'Open',
};

export const TicketPlugin = createAngularBlock({
  name: 'ticket',
  component: TicketCard,
  attributes: {
    id: (v): v is string => /^QA-[0-9]{1,6}$/.test(v),
    title: (v): v is string => !!v.trim() && v.length <= 120,
    status: (v): v is Ticket['status'] => v === 'Open' || v === 'Done',
  },
  inputs: (block) => ({
    ticketId: block.attrs().id,
    title: block.attrs().title,
    status: block.attrs().status,
    disabled: !block.editable(),
    selected: block.selected(),
  }),
  outputs: (block) => ({
    statusChanged: (status) => block.update({ status }),
  }),
  text: ({ id, title, status }) => `${id} · ${title} (${status})`,
});
```

Register `TicketPlugin` in the editor's plugin list and call
`editor.execute('insertTicket', exampleTicket)`. Clicking the status emits a
typed event. Only the validated status is persisted. Selection and read-only
state are computed for each view.

### Mapping rules

- Use the TypeScript property names. Qalma looks up public Angular aliases
  at mount time. Both signal bindings and decorator-based inputs and outputs work.
- Supply all required inputs. TypeScript checks the values you supply, including
  the write type of transformed signal inputs. It cannot infer which inputs
  Angular marked required. A plain public property can resemble a decorated
  input in TypeScript. Qalma checks the Angular metadata when mounting.
- Keep the set of input keys stable. Read signals inside `inputs` to update
  their values. Omit optional keys to keep component defaults.
- `outputs` is optional and runs once per component instance. Read current
  attributes inside the event handler. Qalma ignores mapped events during
  initialization, in read-only mode and after teardown. Angular cleans up
  subscriptions when the component is destroyed.
- A component that emits a deletion request can bind it to
  `deleted: () => block.remove()`. Removal targets the current position
  of the emitting card. With `HistoryPlugin`, undo restores the card.

## Build a ticket card

Alternatively, a component designed for the editor can receive the entire
context via a required `block` input. Omit both mappings for this mode.
The following standalone example uses the same schema and command name.
Register one version of the ticket plugin per editor.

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
