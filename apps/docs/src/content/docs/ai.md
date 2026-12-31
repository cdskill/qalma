---
title: Agent suggestions
description: Connect your agent to a Qalma selection, stream a preview and review typed edits before applying them.
---

# Agent suggestions

Use the optional `@qalma/editor/ai` entry point to connect an existing service.
You choose what leaves the browser, which tools the agent can request and how
to display suggestions. The editor makes no network requests and requires no
provider SDK. Keep API credentials on your server.

Try **Email composer** or **Block document** in the [live examples](/examples).
Both run locally. Use the sample paragraph or select your own text. The email
streams a simulated rewrite. The block example converts a list such as
`Sketches: Monday, Proof: Friday` into a table or proposes a quote or a bold link.

If your service already emits AG-UI events, use the optional
[AG-UI adapter](/docs/ag-ui) with the same tools and review controls.

## Connect an existing agent

For an editor with `EditingPlugin` and a service that accepts
`QalmaAgentRequest`, the component needs only this connection.

```typescript
import { connectQalmaAgent, rewriteTextTool } from '@qalma/editor/ai';

readonly assistant = connectQalmaAgent({
  editor: this.editor,
  run: request => this.agent.run(request),
  tools: [rewriteTextTool()],
});

rewrite() { return this.assistant.propose('Make this shorter'); }
```

The service translates the request into your backend's format. It receives
`instruction`, the selected plain `text`, the enabled `tools` and an
`AbortSignal` named `signal`. Each tool description includes a name,
description and JSON input schema. Keep the signal local and pass it to your
transport for cancellation. Only send fields the user is allowed to share.

## Decide how to apply edits

The host owns the preview and the decision to apply. Qalma supplies signals
for data and status. It renders no panel, confirmation dialog or animation.
For a workflow that already has permission to edit, your application can
commit directly after a successful proposal.

```typescript
if (await this.assistant.propose('Make this shorter')) {
  const applied = this.assistant.accept();
  if (!applied) this.reportFailure(this.assistant.status());
}
```

Check the boolean result of this request before accepting. A superseded or
cancelled request resolves to false. The edit still goes through tool validation,
the application's permission check and conflict detection.

## Run a complete Angular example

This component uses a local function in place of a service. Select part of
the paragraph, ask for a suggestion and keep typing elsewhere. The buttons
and the preview belong to the host application.

```typescript
import { Component, DestroyRef, inject } from '@angular/core';
import {
  createQalmaEditor, EditingPlugin, HistoryPlugin, QalmaContent, QalmaEditor,
} from '@qalma/editor';
import { connectQalmaAgent, rewriteTextTool } from '@qalma/editor/ai';

@Component({
  selector: 'app-agent-example',
  standalone: true,
  imports: [QalmaEditor, QalmaContent],
  template: `
    <qalma-editor [editor]="editor"><qalma-content /></qalma-editor>
    <button type="button" (mousedown)="$event.preventDefault()"
            (click)="assistant.propose('Uppercase')">Suggest</button>
    <p role="status">{{ assistant.error() ?? assistant.status() }}</p>
    <p>{{ assistant.text() }}</p>
    @if (assistant.status() === 'pending') {
      <button type="button" (click)="assistant.stop()">Stop</button>
    }
    @if (assistant.status() === 'ready') {
      <button type="button" (click)="assistant.accept()">Accept</button>
      <button type="button" (click)="assistant.reject()">Reject</button>
    }
  `,
})
export class AgentExample {
  readonly editor = createQalmaEditor({
    content: '<p>Select me.</p><p>Keep writing here.</p>',
    plugins: [EditingPlugin, HistoryPlugin],
  });
  readonly assistant = connectQalmaAgent({
    editor: this.editor,
    tools: [rewriteTextTool()],
    run: ({ text }) => text.toUpperCase(),
  });

  constructor() {
    inject(DestroyRef).onDestroy(this.assistant.destroy);
  }
}
```

## Return a suggestion

Your `run` function returns a `QalmaAgentReply` or a promise of one.

- A string proposes a literal replacement. Markup stays text.
- An async iterable of `{ index, delta }` streams the same kind of replacement.
  Start at zero and increment by one. Repeated indices are ignored. Gaps fail.
  A clean end means the proposal is complete. Throw on a truncated stream.
- An array of `{ name, input }` proposes an ordered set of complete tool calls
  on **one target**. Collect partial arguments in your adapter before returning
  them. Use a fresh proposal for another passage.

For example, an adapter can translate provider tool calls into this response.

```typescript
import type { QalmaAgentReply } from '@qalma/editor/ai';

const reply: QalmaAgentReply = [
  { name: 'rewrite_text', input: { text: 'Read the guide' } },
  { name: 'toggle_bold', input: {} },
  { name: 'set_link', input: { href: 'https://qalma.dev/docs/introduction' } },
];
```

For a text stream, wrap your own source of incremental strings.

```typescript
import type { QalmaTextChunk } from '@qalma/editor/ai';

async function* stream(source: AsyncIterable<string>): AsyncIterable<QalmaTextChunk> {
  let index = 0;
  for await (const delta of source) {
    if (delta) yield { index: index++, delta };
  }
}
```

## Choose tools

Register each tool explicitly. A missing command fails type checking for a
concrete editor and registration checks the actual configuration. The agent
cannot call arbitrary editor methods. Plain text and streams require
`rewriteTextTool()`. A proposal supports up to 16 distinct calls.

| Factory | Name and input | Required plugin |
| --- | --- | --- |
| `rewriteTextTool()` | `rewrite_text` with `{ text }`, first in a chain | `EditingPlugin` |
| `toggleMarkTool('bold')` | `toggle_bold` with `{}`. Also accepts italic, strike or underline as the factory argument. | Corresponding mark plugin |
| `blockquoteTool()` | `toggle_blockquote` with `{}` | `BlockquotePlugin` |
| `linkTool()` | `set_link` with `{ href }`, HTTPS only | `LinkPlugin` |
| `tableTool()` | `insert_table` with `{ headers, rows }`, used alone | `EditingPlugin` and `TablePlugin` from `@qalma/editor/table` |

A toggle can remove existing formatting. A quote may affect the enclosing
paragraph. For links, check the destination against your application's policy.
The table tool accepts plain strings, escapes them and creates the markup
itself. Supply 1–20 columns, 1–100 equally wide data rows and at most 400
cells including headers. Rewrites and table text are limited to 100,000 UTF-16
code units. The editor's own limits also apply when accepting.

## Review and permissions

Call `propose(instruction)` with a nonempty selection or pass a second argument
`{ from, to }` using [editor positions](/docs/targeted-edits). The handle stays
local. Changing the selected text, changing its formatting, switching to
read-only mode or unmounting invalidates the target.

- `status()` starts at `idle`. During `pending`, display `text()` as plain
  text and offer `stop()`. Another proposal supersedes the pending request.
- At `ready`, `changes()` exposes typed operations. Switch on `change.kind`
  to handle `rewrite`, `toggle`, `link`, `table` or `custom`. For a table,
  render `change.headers` and `change.rows` with Angular interpolation.
  Keep model content out of HTML bindings. The array clears when review ends.
- `accept()` checks the proposal again and returns whether the edit
  succeeded. `HistoryPlugin` groups the chain into one undo. `reject()` leaves
  the document and its history unchanged.
- `applied`, `rejected` and `stopped` end the interaction. For `conflict`,
  select the current text and request a new proposal. For `error`, inspect
  `error()` for `selection`, `denied`, `request`, `invalid-response` or `apply`.
- Call `destroy()` on teardown to abort pending work and release the target.
  The controller then remains `destroyed`.

The optional synchronous `allow(phase, text, calls)` callback runs before
sharing text (`share`, empty calls) and again before committing (`apply`,
proposed calls). Return false to deny. Check permissions on your server too.
Keep provider credentials, authorization and any side effects there.

## Add a typed application tool

The host can register a tool for an installed, chainable command. Use a fixed
command name. Treat the response as unknown and validate it in a pure
`prepare` function that runs at preview and acceptance. Return a fresh command
value, or null to reject the whole proposal. The host decides how to present
the custom tool name and value.

```typescript
import { createQalmaEditor, EditingPlugin } from '@qalma/editor';
import type { QalmaAgentTool } from '@qalma/editor/ai';

const editor = createQalmaEditor({ plugins: [EditingPlugin] });
const signature: QalmaAgentTool<typeof editor> = {
  name: 'sign_off',
  description: 'Replace the selection with the approved team signature.',
  inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  command: 'replaceSelection',
  prepare(input) {
    if (!input || typeof input !== 'object' || Array.isArray(input) ||
        Object.keys(input).length) return null;
    return { value: 'The support team' };
  },
};
```

Add `signature` to the connection's `tools` array. The same pattern works for
an application-defined [Angular block](/docs/angular-blocks). Never forward
model-provided HTML or execute a command chosen directly from a model response.
