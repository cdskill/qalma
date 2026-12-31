import type { QalmaAgentRequest, QalmaTextChunk } from '@qalma/editor/ai';

// Local simulation. Replace this function with your own agent service.
export async function* draftMail({
  text,
  instruction,
  signal,
}: QalmaAgentRequest): AsyncIterable<QalmaTextChunk> {
  const concise = text
    .replace(/\b(just |really |quick |a little |very )/gi, '')
    .trim();
  const greeting = /^Hi team, /i;
  const message = concise.replace(greeting, '');
  const draft =
    instruction === 'Shorten'
      ? concise.split(/[.!?]\s/)[0].replace(/[.!?]?$/, '.')
      : instruction === 'Formal'
        ? 'Dear colleagues, ' +
          message
            .replace(/^a note about /i, 'I’m writing about ')
            .replace('We’re close!', 'We are nearing completion.')
        : 'Thanks for your help! ' + message.replace(/^a /i, 'Here’s a ');
  let index = 0;
  for (const delta of draft.match(/\S+\s*/g) ?? []) {
    await new Promise((resolve) => setTimeout(resolve, 90));
    if (signal.aborted) return;
    yield { index: index++, delta };
  }
}

export function organizeBlocks({ instruction, text }: QalmaAgentRequest) {
  if (instruction === 'Make table') {
    const rows = text
      .split(/[,;\n]+/)
      .filter((item) => item.trim())
      .map((item) => {
        const [name, ...detail] = item.split(':');
        return [name.trim(), detail.join(':').trim()];
      });
    return [
      { name: 'insert_table', input: { headers: ['Task', 'Due'], rows } },
    ];
  }
  if (instruction === 'Quote')
    return [{ name: 'toggle_blockquote', input: {} }];
  return [
    { name: 'toggle_bold', input: {} },
    {
      name: 'set_link',
      input: { href: 'https://qalma.dev/docs/introduction' },
    },
  ];
}
