import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { createAngularBlock, QalmaBlock } from '@qalma/editor';

interface Ticket {
  id: string;
  title: string;
  status: 'Open' | 'Done';
}

export const exampleTicket: Ticket = {
  id: 'QA-42',
  title: 'Review the release notes',
  status: 'Open',
};

@Component({
  selector: 'app-ticket-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let ticket = block().attrs();
    <section
      class="my-2 flex flex-wrap items-center gap-3 rounded-lg border border-slate-300 bg-slate-50 p-3 text-sm text-slate-900"
      [class.ring-2]="block().selected()"
      [attr.aria-label]="'Ticket ' + ticket.id"
    >
      <strong class="font-mono text-indigo-700">{{ ticket.id }}</strong>
      <span class="flex-1">{{ ticket.title }}</span>
      @if (block().editable()) {
        <button
          type="button"
          class="rounded-full border border-slate-300 bg-white px-3 py-1 font-medium hover:border-indigo-500"
          [attr.aria-label]="
            'Mark ' + ticket.id + (ticket.status === 'Open' ? ' done' : ' open')
          "
          (click)="
            block().update({
              status: ticket.status === 'Open' ? 'Done' : 'Open',
            })
          "
        >
          {{ ticket.status }}
        </button>
      } @else {
        <span>{{ ticket.status }}</span>
      }
    </section>
  `,
})
class TicketCard {
  readonly block = input.required<QalmaBlock<Ticket>>();
}

export const TicketPlugin = createAngularBlock({
  name: 'ticket',
  component: TicketCard,
  attributes: {
    id: (v): v is string => /^QA-[0-9]{1,6}$/.test(v),
    title: (v): v is string => !!v.trim() && v.length <= 120,
    status: (v): v is Ticket['status'] => v === 'Open' || v === 'Done',
  },
  text: ({ id, title, status }) => `${id} · ${title} (${status})`,
});
