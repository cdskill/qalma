import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideSparkles } from '@ng-icons/lucide';
import type { QalmaTextRange } from '@qalma/editor';
import type { QalmaAgent } from '@qalma/editor/ai';

@Component({
  selector: 'app-agent-panel',
  imports: [NgIcon, RouterLink],
  providers: [provideIcons({ lucideSparkles })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let assistant = agent();
    @let status = assistant.status();
    <section
      aria-label="Local writing assistant"
      class="border-t border-border bg-muted/60 px-4 py-3 text-sm"
    >
      <div class="flex flex-wrap items-center gap-2">
        <ng-icon name="lucideSparkles" aria-hidden="true" class="text-accent" />
        <a routerLink="/docs/ai" class="font-medium hover:underline"
          >Writing assistant</a
        >
        <span class="text-xs text-muted-foreground">Local simulation</span>
        <div class="flex flex-wrap gap-1.5 sm:ml-auto">
          @if (status === 'pending') {
            <button type="button" [class]="button" (click)="assistant.stop()">
              Stop
            </button>
          } @else if (status === 'ready') {
            <button type="button" [class]="button" (click)="assistant.reject()">
              Reject
            </button>
            <button
              type="button"
              class="rounded-md bg-accent px-3 py-1.5 text-xs font-medium text-accent-foreground hover:opacity-90"
              (click)="assistant.accept()"
            >
              Accept
            </button>
          } @else {
            @for (action of actions(); track action) {
              <button
                type="button"
                [class]="button"
                (mousedown)="$event.preventDefault()"
                (click)="assistant.propose(action, sample())"
              >
                {{ action }}
              </button>
            }
          }
        </div>
      </div>
      <p role="status" class="mt-1.5 text-xs text-muted-foreground">
        @switch (status) {
          @case ('pending') {
            Drafting a suggestion…
          }
          @case ('ready') {
            Review the suggestion before applying it.
          }
          @case ('error') {
            {{
              assistant.error() === 'selection'
                ? 'Select some text in the editor first.'
                : 'Could not apply this edit. Try a different selection.'
            }}
          }
          @case ('conflict') {
            The passage changed. Select it again to retry.
          }
          @case ('stopped') {
            Stopped. Your document is unchanged.
          }
          @case ('rejected') {
            Suggestion discarded.
          }
          @case ('applied') {
            Applied. Use Undo to restore the previous text.
          }
          @default {
            {{ sample() ? hint() : 'Select a passage and choose an action.' }}
          }
        }
      </p>
      @if (assistant.text(); as text) {
        <div
          class="site-document mt-3 whitespace-pre-wrap break-words rounded-lg border border-border bg-card px-4 py-3"
        >
          {{ text }}
        </div>
      }
      @for (change of assistant.changes(); track $index) {
        @switch (change.kind) {
          @case ('table') {
            <div class="site-table-scroll mt-3">
              <table aria-label="Suggested table">
                <thead>
                  <tr>
                    @for (label of change.headers; track $index) {
                      <th scope="col">{{ label }}</th>
                    }
                  </tr>
                </thead>
                <tbody>
                  @for (row of change.rows; track $index) {
                    <tr>
                      @for (cell of row; track $index) {
                        <td>{{ cell }}</td>
                      }
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          }
          @case ('toggle') {
            <p class="mt-2">
              Toggle
              {{
                change.format === 'blockquote' ? 'block quote' : change.format
              }}
            </p>
          }
          @case ('link') {
            <p class="mt-2 break-words">Link to {{ change.href }}</p>
          }
        }
      }
    </section>
  `,
})
export class AgentPanel {
  readonly agent = input.required<QalmaAgent>();
  readonly sample = input<QalmaTextRange>();
  readonly actions = input.required<readonly string[]>();
  readonly hint = input.required<string>();
  protected readonly button =
    'rounded-md border border-border bg-card px-3 py-1.5 text-xs font-medium hover:border-accent hover:text-accent focus-visible:outline-ring';
}
