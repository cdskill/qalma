import type { AgentTool } from './contracts';

export const MAX_TEXT = 100_000;
const maxCells = 400;
const maxColumns = 20;
const maxRows = 100;

function objectSchema(properties: Record<string, unknown>) {
  return {
    type: 'object',
    properties,
    required: Object.keys(properties),
    additionalProperties: false,
  };
}

function fields(
  input: unknown,
  ...keys: string[]
): input is Record<string, unknown> {
  return (
    typeof input === 'object' &&
    input !== null &&
    !Array.isArray(input) &&
    Object.keys(input).length === keys.length &&
    keys.every((key) => Object.prototype.hasOwnProperty.call(input, key))
  );
}

export function rewriteTextTool(): AgentTool<'replaceSelection', [string]> {
  return {
    name: 'rewrite_text',
    command: 'replaceSelection',
    description:
      'Replace the selection with nonempty plain text. Use first, before formatting.',
    inputSchema: objectSchema({
      text: { type: 'string', minLength: 1, maxLength: MAX_TEXT },
    }),
    prepare(input) {
      if (!fields(input, 'text')) return null;
      const text = input['text'];
      return typeof text === 'string' && text.length <= MAX_TEXT && text.trim()
        ? { change: { kind: 'rewrite', text }, value: text }
        : null;
    },
  };
}

const marks = {
  bold: 'toggleBold',
  italic: 'toggleItalic',
  underline: 'toggleUnderline',
  strike: 'toggleStrike',
} as const;

export function toggleMarkTool<M extends keyof typeof marks>(
  mark: M,
): AgentTool<(typeof marks)[M], []> {
  return {
    name: 'toggle_' + mark,
    command: marks[mark],
    description: 'Toggle ' + mark + ' on the selected text.',
    inputSchema: objectSchema({}),
    prepare: (input) =>
      fields(input) ? { change: { kind: 'toggle', format: mark } } : null,
  };
}

export function blockquoteTool(): AgentTool<'toggleBlockquote', []> {
  return {
    name: 'toggle_blockquote',
    command: 'toggleBlockquote',
    description: 'Toggle a quotation around the selected paragraphs.',
    inputSchema: objectSchema({}),
    prepare: (input) =>
      fields(input)
        ? { change: { kind: 'toggle', format: 'blockquote' } }
        : null,
  };
}

export function linkTool(): AgentTool<'setLink', [string]> {
  return {
    name: 'set_link',
    command: 'setLink',
    description: 'Link selected text to an HTTPS destination.',
    inputSchema: objectSchema({
      href: { type: 'string', pattern: '^https://', maxLength: 2048 },
    }),
    prepare(input) {
      if (!fields(input, 'href')) return null;
      const href = input['href'];
      if (
        typeof href !== 'string' ||
        href.length > 2048 ||
        !href.startsWith('https://') ||
        /[\s\\]/u.test(href)
      )
        return null;
      try {
        const url = new URL(href);
        if (
          url.username ||
          url.password ||
          (url.href !== href && url.href !== href + '/')
        )
          return null;
        return { value: url.href, change: { kind: 'link', href: url.href } };
      } catch {
        return null;
      }
    },
  };
}

function escapeCell(text: string) {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

/** Build only fixed, escaped markup. The table plugin supplies the schema. */
export function tableTool(): AgentTool<'insertContent', [string]> & {
  requires: readonly ['insertTable'];
} {
  const row = {
    type: 'array',
    minItems: 1,
    maxItems: maxColumns,
    items: { type: 'string', maxLength: MAX_TEXT },
  };
  return {
    name: 'insert_table',
    command: 'insertContent',
    requires: ['insertTable'],
    description:
      'Replace the selection with a table of plain text. Use alone. Include headers and equally wide rows, at most 400 cells including headers.',
    inputSchema: objectSchema({
      headers: row,
      rows: { type: 'array', minItems: 1, maxItems: maxRows, items: row },
    }),
    prepare(input) {
      if (!fields(input, 'headers', 'rows')) return null;
      const headers = input['headers'],
        rows = input['rows'];
      if (
        !Array.isArray(headers) ||
        !headers.length ||
        headers.length > maxColumns ||
        !Array.isArray(rows) ||
        !rows.length ||
        rows.length > maxRows ||
        (rows.length + 1) * headers.length > maxCells
      )
        return null;
      const matrix: string[][] = [];
      let html = '<table>';
      let size = 0;
      for (const cells of [headers, ...rows]) {
        if (!Array.isArray(cells) || cells.length !== headers.length)
          return null;
        const tag = matrix.length ? 'td' : 'th';
        const line: string[] = [];
        html += '<tr>';
        for (const cell of cells) {
          if (typeof cell !== 'string') return null;
          size += cell.length;
          if (size > MAX_TEXT) return null;
          line.push(cell);
          html += '<' + tag + '>' + escapeCell(cell) + '</' + tag + '>';
        }
        html += '</tr>';
        matrix.push(line);
      }
      return {
        value: html + '</table>',
        change: { kind: 'table', headers: matrix[0], rows: matrix.slice(1) },
      };
    },
  };
}
