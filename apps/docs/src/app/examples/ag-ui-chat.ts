import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  inject,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  createQalmaEditor,
  EditingPlugin,
  HistoryPlugin,
  QalmaContent,
  QalmaEditor,
  SelectionPlugin,
} from '@qalma/editor';
import {
  createAgUiSession,
  type AgUiSession,
  type AgUiToolEvent,
  type AgUiToolMessage,
} from '@qalma/editor/ag-ui';
import { rewriteTextTool } from '@qalma/editor/ai';
import { exampleTicket, TicketPlugin } from '../playground/ticket-block';

const original =
  'I just wanted to ask if you could please review the release notes by Friday.';
const shorter = 'Could you review the release notes by Friday?';

// Simulate normalized events from the host transport, including fragmented JSON.
async function* localCall(
  toolCallId: string,
  toolCallName: string,
  input: object,
  signal: AbortSignal,
): AsyncIterable<AgUiToolEvent> {
  const json = JSON.stringify(input);
  yield { type: 'TOOL_CALL_START', toolCallId, toolCallName };
  yield { type: 'TOOL_CALL_ARGS', toolCallId, delta: json.slice(0, 1) };
  await new Promise((resolve) => setTimeout(resolve, 450));
  if (signal.aborted) return;
  yield { type: 'TOOL_CALL_ARGS', toolCallId, delta: json.slice(1) };
  yield { type: 'TOOL_CALL_END', toolCallId };
}

function createDraft(session: AgUiSession, nextId: () => string) {
  const editor = createQalmaEditor({
    content: `<p>${original}</p><p>QA-42</p>`,
    plugins: [EditingPlugin, HistoryPlugin, SelectionPlugin, TicketPlugin],
  });
  const agent = session.connect({
    editor,
    tools: [
      rewriteTextTool(),
      {
        name: 'insert_ticket',
        description: 'Replace a ticket reference with its card.',
        command: 'insertTicket',
        inputSchema: {
          type: 'object',
          properties: { id: { const: exampleTicket.id } },
          required: ['id'],
          additionalProperties: false,
        },
        prepare(input) {
          if (
            !input ||
            typeof input !== 'object' ||
            Object.keys(input).length !== 1 ||
            !('id' in input) ||
            input.id !== exampleTicket.id
          )
            return null;
          return { value: { ...exampleTicket } };
        },
      },
    ],
    run: ({ instruction, text, signal }) =>
      instruction === 'ticket'
        ? localCall(nextId(), 'insert_ticket', { id: text }, signal)
        : localCall(
            nextId(),
            'rewrite_text',
            {
              text:
                text === original
                  ? shorter
                  : text
                      .replace(/\b(just |really |please |very )/gi, '')
                      .trim(),
            },
            signal,
          ),
  });

  function suggest(action: 'rewrite' | 'ticket') {
    // Only fall back to a sample range when the matching seed is still intact.
    const html = editor.html();
    if (action === 'ticket') {
      const first = [original, shorter].find((text) =>
        html.startsWith(`<p>${text}</p><p>QA-42</p>`),
      );
      if (first) {
        const from = first.length + 3;
        return agent.propose(action, {
          from,
          to: from + exampleTicket.id.length,
        });
      }
    } else if (
      editor.query('selection')?.empty &&
      html.startsWith(`<p>${original}</p>`)
    ) {
      return agent.propose(action, { from: 1, to: original.length + 1 });
    }
    return agent.propose(action);
  }
  return { editor, agent, suggest };
}

@Component({
  selector: 'app-ag-ui-chat',
  imports: [RouterLink, QalmaEditor, QalmaContent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section
      class="overflow-hidden rounded-xl border border-border bg-card"
      aria-label="AG-UI conversation"
    >
      <header
        class="flex flex-wrap items-center justify-between gap-2 border-b border-border px-5 py-3 text-xs"
      >
        <span class="flex items-center gap-2 font-medium"
          ><span class="size-2 rounded-full bg-accent"></span> Local
          simulation</span
        >
        <a routerLink="/docs/ag-ui" class="text-accent hover:underline"
          >AG-UI guide ↗</a
        >
      </header>
      <div class="grid md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <section
          class="flex min-w-0 flex-col gap-4 bg-muted/60 p-5 text-sm"
          aria-label="Assistant"
        >
          <p class="text-xs font-medium text-muted-foreground">
            Release team · Assistant
          </p>
          <p>
            Let’s get the release notes reviewed. I can open a draft in your
            workspace.
          </p>
          @if (draft(); as d) {
            <p
              class="self-end rounded-xl rounded-br-sm bg-accent px-3 py-2 text-accent-foreground"
            >
              Draft a review request
            </p>
            <p>
              Your draft is open. Try a suggestion or select some text to edit.
            </p>
            @if (d.agent.status() === 'pending') {
              <button type="button" [class]="button" (click)="d.agent.stop()">
                Stop
              </button>
            } @else if (d.agent.status() === 'ready') {
              <div class="rounded-lg border border-border bg-card p-3">
                <p class="mb-2 text-xs font-medium text-muted-foreground">
                  Suggested change
                </p>
                <p class="whitespace-pre-wrap break-words">
                  {{ d.agent.text() || 'Replace QA-42 with its ticket card.' }}
                </p>
                <div class="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    [class]="primary"
                    (click)="d.agent.accept()"
                  >
                    Apply
                  </button>
                  <button
                    type="button"
                    [class]="button"
                    (click)="d.agent.reject()"
                  >
                    Reject
                  </button>
                </div>
              </div>
            } @else {
              <div class="flex flex-wrap gap-2">
                <button
                  type="button"
                  [class]="button"
                  (mousedown)="$event.preventDefault()"
                  (click)="d.suggest('rewrite')"
                >
                  Shorten text
                </button>
                <button
                  type="button"
                  [class]="button"
                  (mousedown)="$event.preventDefault()"
                  (click)="d.suggest('ticket')"
                >
                  Insert QA-42 card
                </button>
              </div>
            }
            <p role="status" class="text-xs text-muted-foreground">
              @switch (d.agent.status()) {
                @case ('pending') {
                  Receiving tool arguments…
                }
                @case ('ready') {
                  Waiting for your review
                }
                @case ('error') {
                  Select text to shorten or the QA-42 reference to replace.
                }
                @case ('conflict') {
                  The original changed. Select it again.
                }
                @default {
                  {{ lastResult()?.toolCallId }} · {{ lastResult()?.content }}
                }
              }
            </p>
          } @else {
            <button
              type="button"
              [class]="primary"
              [disabled]="opening()"
              (click)="open()"
            >
              {{ opening() ? 'Opening…' : 'Draft a review request' }}
            </button>
          }
        </section>
        @if (draft(); as d) {
          <section class="min-w-0 p-5" aria-label="Review request">
            <div class="mb-4 flex flex-wrap items-center justify-between gap-3">
              <span class="font-medium">Release notes</span>
              <div class="flex gap-2">
                <button
                  type="button"
                  [class]="button"
                  (click)="d.editor.execute('undo')"
                  [disabled]="!d.editor.canExecute('undo')"
                >
                  Undo
                </button>
                <button type="button" [class]="button" (click)="close()">
                  Close draft
                </button>
              </div>
            </div>
            <p
              class="border-b border-border pb-3 text-sm text-muted-foreground"
            >
              To · Release team
            </p>
            <qalma-editor [editor]="d.editor">
              <qalma-content
                class="site-document block py-4 [&_.ProseMirror]:min-h-44 [&_.ProseMirror]:break-words [&_.ProseMirror]:outline-none"
              />
            </qalma-editor>
          </section>
        } @else {
          <div class="grid min-h-52 place-content-center gap-2 p-6 text-center">
            <p class="font-serif text-2xl">Draft workspace</p>
            <p class="max-w-60 text-sm text-muted-foreground">
              Start in the chat to open an editable email here.
            </p>
          </div>
        }
      </div>
    </section>
  `,
})
export class AgUiChat {
  protected readonly draft = signal<ReturnType<typeof createDraft> | null>(
    null,
  );
  protected readonly lastResult = signal<AgUiToolMessage | null>(null);
  protected readonly opening = signal(false);
  protected readonly button =
    'rounded-md border border-border bg-card px-3 py-1.5 text-xs font-medium hover:border-accent disabled:opacity-50';
  protected readonly primary =
    'rounded-md bg-accent px-3 py-2 text-xs font-medium text-accent-foreground hover:opacity-90';
  private readonly session = createAgUiSession((message) =>
    this.lastResult.set(message),
  );
  private readonly controller = new AbortController();
  private counter = 0;
  private readonly nextId = () => 'call-' + ++this.counter;

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      this.controller.abort();
      this.close();
    });
  }

  protected async open() {
    if (this.opening() || this.draft()) return;
    this.opening.set(true);
    const signal = this.controller.signal;
    await this.session.handle(
      localCall(this.nextId(), 'open_draft', {}, signal),
      {
        name: 'open_draft',
        execute: (input) => {
          if (
            !input ||
            typeof input !== 'object' ||
            Object.keys(input).length ||
            this.draft()
          )
            return false;
          this.draft.set(createDraft(this.session, this.nextId));
          return true;
        },
      },
      signal,
    );
    this.opening.set(false);
  }

  protected close() {
    this.draft()?.agent.destroy();
    this.draft.set(null);
  }
}
