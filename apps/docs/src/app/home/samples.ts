const commands = {
  toggleHeading2: ['Heading 2', 'lucideHeading2'],
  toggleBold: ['Bold', 'lucideBold'],
  toggleItalic: ['Italic', 'lucideItalic'],
  toggleUnderline: ['Underline', 'lucideUnderline'],
  toggleBulletList: ['Bulleted list', 'lucideList'],
  toggleBlockquote: ['Quote', 'lucideTextQuote'],
  undo: ['Undo', 'lucideUndo2'],
  redo: ['Redo', 'lucideRedo2'],
} as const;

function toolbar(...keys: (keyof typeof commands)[]) {
  return keys.map((command) => ({
    command,
    label: commands[command][0],
    icon: commands[command][1],
  }));
}

const basic = ['BoldPlugin', 'ItalicPlugin', 'HistoryPlugin'] as const;
const formatted = [...basic, 'UnderlinePlugin', 'ListsPlugin'] as const;

export const samples = [
  {
    label: 'Article',
    icon: 'lucideFileText',
    content:
      '<h2>The morning visitor</h2><p>At dawn, three soft taps woke me. A <strong>hoopoe</strong> was pecking at the garden wall.</p><p>Every spring, my grandmother would lean out of this very window and ask the first hoopoe she saw a question.</p><blockquote><p>“Any news from Sheba?”</p></blockquote>',
    plugins: [...formatted, 'HeadingsPlugin', 'BlockquotePlugin'],
    tools: toolbar(
      'toggleHeading2',
      'toggleBold',
      'toggleItalic',
      'toggleUnderline',
      'toggleBulletList',
      'toggleBlockquote',
      'undo',
      'redo',
    ),
  },
  {
    label: 'Email',
    icon: 'lucideMail',
    content:
      '<p>Hi Sam,</p><p>I found a lovely old engraving of two hoopoes for <em>The morning visitor</em>. The one on the right looks like it’s about to answer.</p><p>What if we used my grandmother’s question as the caption?</p><p><em>“Any news from Sheba?”</em></p>',
    plugins: formatted,
    tools: toolbar(
      'toggleBold',
      'toggleItalic',
      'toggleUnderline',
      'toggleBulletList',
      'undo',
      'redo',
    ),
  },
  {
    label: 'Comment',
    icon: 'lucideMessageSquare',
    content:
      '<p>Keep the bit about the <strong>three soft taps</strong>. I heard the bird before I saw it.</p>',
    plugins: basic,
    tools: toolbar('toggleBold', 'toggleItalic', 'undo', 'redo'),
  },
] as const;

export type Sample = (typeof samples)[number];

export function wordCount(html: string): number {
  return html
    .replace(/<[^>]+>|&nbsp;/g, ' ')
    .split(/\s+/)
    .filter(Boolean).length;
}

export function editorCode(sample: Sample): string {
  // Keep the import and the configuration readable in the narrow code pane.
  const rows: string[] = [];
  for (let i = 0; i < sample.plugins.length; i += 2) {
    rows.push(sample.plugins.slice(i, i + 2).join(', ') + ',');
  }
  return `import {
  createQalmaEditor,
  ${rows.join('\n  ')}
} from '@qalma/editor';

const editor = createQalmaEditor({
  plugins: [
    ${rows.join('\n    ')}
  ],
});`;
}

export function templateCode(sample: Sample): string {
  const buttons = sample.tools
    .map(
      ({ command, label }) => `    <button qalmaCommand="${command}">
      ${label}
    </button>`,
    )
    .join('\n');
  return `<qalma-editor [editor]="editor">
  <qalma-toolbar>
${buttons}
  </qalma-toolbar>
  <qalma-content />
</qalma-editor>`;
}

// Only the fixed examples need syntax colours. User-edited output is plain text.
export function highlightExample(code: string) {
  return code.split('\n').map((line) =>
    line
      .split(
        /('[^']+'|"[^"]+"|\b(?:const|import|from|createQalmaEditor|plugins|qalmaCommand)\b|<\/?qalma-[\w-]+|<\/?button)/g,
      )
      .map((text) => ({
        text,
        kind: /^['"]/.test(text)
          ? 'literal'
          : /^(const|from|import)$/.test(text)
            ? 'keyword'
            : /^createQalmaEditor|^<|^plugins/.test(text)
              ? 'call'
              : '',
      })),
  );
}
