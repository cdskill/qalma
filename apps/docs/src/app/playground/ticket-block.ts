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
