import {
  ChangeDetectionStrategy,
  Component,
  input,
  output,
} from '@angular/core';

export interface Ticket {
  id: string;
  title: string;
  status: 'Open' | 'Done';
}

@Component({
  selector: 'app-ticket-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section
      class="my-2 flex flex-wrap items-center gap-3 rounded-lg border border-border bg-muted p-3 font-sans text-sm text-foreground ring-ring"
      [class.ring-2]="selected()"
      [attr.aria-label]="'Ticket ' + ticketId()"
    >
      <strong class="font-mono text-accent">{{ ticketId() }}</strong>
      <span class="flex-1">{{ title() }}</span>
      @if (!disabled()) {
        <button
          type="button"
          class="rounded-full border border-border bg-card px-3 py-1 font-medium hover:border-accent"
          [attr.aria-label]="
            'Mark ' + ticketId() + (status() === 'Open' ? ' done' : ' open')
          "
          (click)="statusChanged.emit(status() === 'Open' ? 'Done' : 'Open')"
        >
          {{ status() }}
        </button>
      } @else {
        <span>{{ status() }}</span>
      }
    </section>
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
