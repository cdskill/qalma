---
title: AG-UI tool calls
description: Route AG-UI tool calls to a selection, review edits in your Angular app and send a result for each call.
---

# AG-UI tool calls

Your agent can request a change to an open document or ask your Angular app
to open a draft. The optional `@qalma/editor/ag-ui` adapter connects
[AG-UI tool events](https://docs.ag-ui.com/concepts/tools) to the same
[typed tools](/docs/ai) you use with a direct agent connection.

<figure class="ag-flow" aria-label="AG-UI round trip">
<div class="ag-path" aria-hidden="true">
<div class="ag-node"><span class="ag-label">Your agent</span><span class="ag-graph">✦</span><span>Shorten this</span></div>
<div class="ag-wire"><span>Call</span><span>Result</span></div>
<div class="ag-protocol"><span>AG-UI</span></div>
<div class="ag-wire"><span>Events</span><span>Reply</span></div>
<div class="ag-node"><span class="ag-label">Angular app</span><span class="ag-paper">Qalma</span><span>Review edit</span></div>
</div>
<figcaption>The agent requests <b>rewrite_text</b>. Your app reviews the proposal and returns a tool message with the same call ID.</figcaption>
</figure>

[Try AG-UI chat in the examples](/examples?example=ag-ui-chat). Open a draft,
shorten the first paragraph, then turn the QA-42 reference into an interactive
card. The conversation runs locally with simulated events. The source below
the demo includes the host UI and transport simulation.

## Connect an existing editor

Create one session per conversation. Your service supplies an iterable or
async iterable of client tool events and records each tool message in the
conversation. Use an editor with `EditingPlugin` for rewrites. Add
`HistoryPlugin` to undo an accepted proposal in one step.

```typescript
import { createAgUiSession } from '@qalma/editor/ag-ui';
import { rewriteTextTool } from '@qalma/editor/ai';

readonly session = createAgUiSession(message => this.chat.append(message));
readonly assistant = this.session.connect({
  editor: this.editor,
  tools: [rewriteTextTool()],
  run: request => this.chat.toolEvents(request),
  allow: phase => phase === 'share' ? this.canShare() : this.canEdit(),
});
```

Call `assistant.propose('Shorten this')` with a nonempty selection. The target
stays local. Your service receives `instruction`, selected plain `text`, the
allowed `tools` with AG-UI JSON Schema `parameters`, and an `AbortSignal`
for your transport. Your app handles thread IDs, authentication, retries,
model choice and the rest of the conversation.

Render `assistant.text()` as plain text and use `assistant.changes()` for
structured edits. Call `accept()` or `reject()` to resolve the proposal.
An authorized workflow can skip the preview entirely.

```typescript
if (await this.assistant.propose('Shorten this')) {
  const applied = this.assistant.accept();
  if (!applied) this.reportFailure(this.assistant.status());
}
```

The app owns all UI. Qalma rechecks permissions, arguments and the original
target at acceptance. Use `stop()` during generation and `destroy()` when
the editor closes. Resolve a conflicting proposal with `accept()` (returns
false) or discard it before requesting a fresh one.

## Forward a complete turn

Your service can return this sequence for a local test. Give each new call a
unique ID within the conversation.

```typescript
import type { AgUiToolEvent } from '@qalma/editor/ag-ui';

function rewrite(toolCallId: string): AgUiToolEvent[] {
  return [
    { type: 'TOOL_CALL_START', toolCallId, toolCallName: 'rewrite_text' },
    { type: 'TOOL_CALL_ARGS', toolCallId, delta: '{"text":"See you' },
    { type: 'TOOL_CALL_ARGS', toolCallId, delta: ' Friday."}' },
    { type: 'TOOL_CALL_END', toolCallId },
  ];
}
```

- Forward only the three normalized client tool event types above for **one**
  assistant turn. Handle chat text, lifecycle events, server tools and any
  chunk normalization in your service. Throw on a failed or disconnected
  run. End the iterable only when the turn completes successfully.
- The adapter groups fragments by ID and preserves start order even when
  calls overlap. No partial JSON reaches the editor. Each call needs a JSON
  object, including `{}` for argument-free tools. An unknown tool, malformed
  call or invalid combination rejects the whole proposal.
- Each turn supports up to 16 calls and 1,000,000 UTF-16 code units of JSON
  across calls. IDs must be nonblank and at most 256 units. The
  [tool-specific limits](/docs/ai) also apply.

## Return results and reconnect

After the proposal settles, the callback receives one AG-UI tool message per
newly started call. Append it after the assistant message that requested the
tool. Continue the conversation through your own backend once all results
are available.

```json
{ "role": "tool", "id": "qalma-tool-42", "toolCallId": "42", "content": "success" }
```

On failure, `error` and `content` carry a reason such as `denied`,
`invalid-response`, `conflict`, `rejected` or `stopped`. The callback runs
in a microtask. A review still waiting for a decision has no result yet.

Keep the same session when reconnecting. It remembers started IDs in memory,
including failed calls, so a replay cannot apply a change or emit a second
result. Retry with a fresh ID. Persist results in your app if you need to
restore history across reloads or devices. Release the session at the end of
the conversation.

## Open an editor from chat

Before an editor exists, route a single host tool call to `session.handle`.
Register the tool in your chat service. The host checks the arguments and
current permissions, then sets a signal used by its Angular template.

```typescript
await this.session.handle(events, {
  name: 'open_draft',
  execute: input => {
    if (!input || typeof input !== 'object' || Object.keys(input).length) return false;
    if (!this.canOpenDraft() || this.showDraft()) return false;
    this.showDraft.set(true);
    return true;
  },
}, this.controller.signal);
```

```html
@if (showDraft()) {
  <app-mail-composer />
}
```

The handler runs synchronously after a complete object arrives. Return true
only on success. Abort the controller if the chat closes. Keep the component
choice fixed in your template. Never execute agent-supplied code or load a
component from an agent-provided URL.

For business data, map an allowed identifier to a trusted record in your app.
The demo uses a [custom tool](/docs/ai) bound to `insertTicket` from its own
[Angular block](/docs/angular-blocks). The package has no ticket model,
provider SDK or networking dependency.
