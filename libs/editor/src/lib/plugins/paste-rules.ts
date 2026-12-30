import { DOMParser as ProseMirrorDOMParser, Schema } from 'prosemirror-model';
import { Plugin as ProseMirrorPlugin } from 'prosemirror-state';

import {
  createConfigurableQalmaPlugin,
  createQalmaPlugin,
} from './qalma-plugin';
import { normalizeQalmaUrl } from '../prosemirror/url';

export interface PasteRulesPluginOptions {
  autolink: boolean;
  allowedProtocols: readonly string[];
  allowRelativeLinks: boolean;
  cleanHtml: boolean;
  defaultProtocol: 'http' | 'https';
}

export const PASTE_RULES_PLUGIN_DEFAULT_OPTIONS: Readonly<PasteRulesPluginOptions> =
  Object.freeze({
    autolink: true,
    allowedProtocols: Object.freeze(['http', 'https', 'mailto', 'tel']),
    allowRelativeLinks: true,
    cleanHtml: true,
    defaultProtocol: 'https',
  });

export const PasteRulesPlugin = /* @__PURE__ */ createConfigurableQalmaPlugin(
  PASTE_RULES_PLUGIN_DEFAULT_OPTIONS,
  (options) => {
    assertPasteRulesPluginOptions(options);

    return createQalmaPlugin({
      key: 'pasteRules',
      prosemirrorPlugins: (schema) => [createPasteRulesPlugin(schema, options)],
    });
  },
);

/** Counts of structured elements replaced during HTML clipboard cleanup. */
export interface PasteLossDetail {
  readonly tables: number;
  readonly images: number;
}

function createPasteRulesPlugin(
  schema: Schema,
  options: Readonly<PasteRulesPluginOptions>,
): ProseMirrorPlugin {
  return new ProseMirrorPlugin({
    props: {
      // Clean before ProseMirror builds its slice. Table editing needs that
      // slice to paste into a cell selection, regardless of plugin order.
      transformPastedHTML: (html, view) => {
        if (!options.cleanHtml) {
          return html;
        }

        const { container, losses } = cleanPastedHtml(html, schema, options);
        if (losses.images || losses.tables) {
          view.dom.dispatchEvent(
            new CustomEvent<PasteLossDetail>('qalma-paste-loss', {
              bubbles: true,
              detail: losses,
            }),
          );
        }

        return container.innerHTML;
      },
      handlePaste: (view, event, slice, forcedPlain) => {
        const data = event.clipboardData;
        if (
          !data ||
          forcedPlain ||
          view.state.selection.$from.parent.type.spec.code
        ) {
          return false;
        }

        const text = data.getData('text/plain');
        const hasHtml = Boolean(data.getData('text/html'));
        if (hasHtml && !options.cleanHtml) {
          return false;
        }
        // A rejected image with no alternative text must not erase a selection.
        if (hasHtml && !slice.size) {
          return true;
        }

        if (!schema.marks['link']) {
          return false;
        }

        let html: string | null = null;
        if (hasHtml) {
          const href = getClipboardHref(data, options);
          if (!href) {
            return false;
          }

          let structured = false;
          slice.content.descendants((node) => {
            if (
              node.type === schema.nodes['table'] ||
              node.type === schema.nodes['image'] ||
              schema.marks['link'].isInSet(node.marks)
            ) {
              structured = true;
            }
            return !structured;
          });
          const visible = slice.content.textBetween(0, slice.content.size, ' ');
          if (!structured && normalizeText(visible) === normalizeText(text)) {
            html = createLinkedTextHtml(text, href);
          }
        } else if (options.autolink) {
          html = createAutolinkHtml(text, options);
        }

        if (!html) {
          return false;
        }

        const container = document.createElement('div');
        container.innerHTML = html;
        const linked = ProseMirrorDOMParser.fromSchema(schema).parseSlice(
          container,
          {
            preserveWhitespace: true,
          },
        );
        view.dispatch(
          view.state.tr
            .replaceSelection(linked)
            .setMeta('paste', true)
            .setMeta('uiEvent', 'paste')
            .scrollIntoView(),
        );
        return true;
      },
    },
  });
}

function cleanPastedHtml(
  html: string,
  schema: Schema,
  options: Readonly<PasteRulesPluginOptions>,
) {
  // Detached documents keep discarded image sources from fetching resources.
  const doc = document.implementation.createHTMLDocument('');
  // A body would discard orphan rows and cells copied from spreadsheets.
  const template = doc.createElement('template');
  template.innerHTML = html;
  const fragment = template.content;
  const first = Array.from(fragment.children).find(
    (element) => !element.matches('meta, style, link'),
  );
  if (first?.matches('thead, tbody, tfoot, tr, td, th')) {
    const table = doc.createElement('table');
    const target = first.matches('td, th') ? table.insertRow() : table;
    target.append(fragment);
    fragment.append(table);
  }
  const container = doc.createElement('div');
  const losses = { images: 0, tables: 0 };
  const hasTables = Boolean(schema.nodes['table']);

  function appendChildren(
    parent: HTMLElement,
    source: HTMLElement | DocumentFragment,
  ) {
    for (const child of Array.from(source.childNodes)) {
      if (child.nodeType === Node.TEXT_NODE) {
        parent.append(child.textContent ?? '');
      } else if (child instanceof HTMLElement) {
        appendElement(parent, child);
      }
    }
  }

  function appendElement(parent: HTMLElement, source: HTMLElement) {
    const tag = source.localName;
    if (tag === 'script' || tag === 'style') {
      return;
    }

    if (tag === 'div' && source.hasAttribute('data-qalma-block')) {
      const name = source.getAttribute('data-qalma-block') ?? '';
      const fields: readonly string[] | undefined =
        schema.nodes[name]?.spec?.['qalmaBlockFields'];
      if (fields) {
        // Let the schema validate these values. Ignore event handlers, style
        // and undeclared data. Keep the label if the parser rejects the card.
        const card = doc.createElement('div');
        card.setAttribute('data-qalma-block', name);
        for (const key of fields) {
          const attr = 'data-field-' + key;
          const value = source.getAttribute(attr);
          if (value !== null) card.setAttribute(attr, value);
        }
        appendChildren(card, source);
        parent.append(card);
        return;
      }
    }

    if (tag === 'img') {
      const image = doc.createElement('img');
      for (const name of ['src', 'alt', 'title']) {
        const value = source.getAttribute(name);
        if (value !== null) {
          image.setAttribute(name, value);
        }
      }
      // Apply the configured ImagePlugin URL policy, including relative URLs.
      const wrapper = doc.createElement('div');
      wrapper.append(image);
      if (
        schema.nodes['image'] &&
        ProseMirrorDOMParser.fromSchema(schema).parseSlice(wrapper).content
          .firstChild?.type === schema.nodes['image']
      ) {
        parent.append(image);
      } else {
        losses.images++;
        parent.append(source.getAttribute('alt') ?? '');
      }
      return;
    }

    if (tag === 'a') {
      const href = normalizeHref(source.getAttribute('href') ?? '', options);
      if (!href) {
        appendChildren(parent, source);
        return;
      }
      const link = doc.createElement('a');
      link.setAttribute('href', href);
      appendChildren(link, source);
      if (!link.textContent && !link.querySelector('img')) {
        link.textContent = href;
      }
      parent.append(link);
      return;
    }

    if (!hasTables && tag === 'table') {
      losses.tables++;
    }
    if (!hasTables && tag === 'tr') {
      const row = doc.createElement('div');
      appendChildren(row, source);
      parent.append(row);
      return;
    }
    if (
      !hasTables &&
      (tag === 'td' || tag === 'th') &&
      source.previousElementSibling
    ) {
      parent.append(' | ');
    }
    const tableElement =
      hasTables &&
      ['table', 'thead', 'tbody', 'tfoot', 'tr', 'td', 'th'].includes(tag);
    if (!tableElement && !isAllowedElement(tag)) {
      appendChildren(parent, source);
      return;
    }

    const element = doc.createElement(tag);
    if (tag === 'td' || tag === 'th') {
      for (const name of ['colspan', 'rowspan']) {
        const value = source.getAttribute(name);
        if (value && /^[1-9]\d{0,2}$/.test(value)) {
          element.setAttribute(name, value);
        }
      }
    }
    appendChildren(element, source);
    parent.append(element);
  }

  appendChildren(container, fragment);
  return { container, losses };
}

function isAllowedElement(tagName: string): boolean {
  return [
    'blockquote',
    'br',
    'code',
    'del',
    'em',
    'h1',
    'h2',
    'h3',
    'h4',
    'h5',
    'h6',
    'i',
    'li',
    'mark',
    'ol',
    'p',
    'pre',
    's',
    'strike',
    'strong',
    'sub',
    'sup',
    'u',
    'ul',
  ].includes(tagName);
}

function normalizeText(value: string | null): string {
  return (value ?? '').replace(/\s+/g, ' ').trim();
}

function getClipboardHref(
  clipboardData: DataTransfer,
  options: Readonly<PasteRulesPluginOptions>,
): string | null {
  const uriList = clipboardData
    .getData('text/uri-list')
    .split(/\r?\n/)
    .find((line) => line && !line.startsWith('#'));
  const normalizedUriList = normalizeHref(uriList ?? '', options);

  if (normalizedUriList) {
    return normalizedUriList;
  }

  const text = clipboardData.getData('text/plain').trim();

  if (!isHrefLikeText(text)) {
    return null;
  }

  return normalizeHref(text, options);
}

function isHrefLikeText(text: string): boolean {
  return /^(?:[a-z][a-z0-9+.-]*:|www\.|\/|#)/i.test(text) && !/\s/.test(text);
}

function createLinkedTextHtml(text: string, href: string): string | null {
  if (!text.trim()) {
    return null;
  }

  return text
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map(
      (line) =>
        `<p><a href="${escapeAttribute(href)}">${escapeHtml(line)}</a></p>`,
    )
    .join('');
}

function createAutolinkHtml(
  text: string,
  options: Readonly<PasteRulesPluginOptions>,
): string | null {
  if (!text.trim()) {
    return null;
  }

  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  const htmlLines = lines.map((line) => autolinkLine(line, options));

  if (!htmlLines.some((line) => line.changed)) {
    return null;
  }

  return htmlLines.map((line) => `<p>${line.html || '<br>'}</p>`).join('');
}

interface AutolinkLine {
  changed: boolean;
  html: string;
}

function autolinkLine(
  line: string,
  options: Readonly<PasteRulesPluginOptions>,
): AutolinkLine {
  const pattern = /(?:https?:\/\/|mailto:|tel:|www\.)[^\s<>"']+/gi;
  let html = '';
  let changed = false;
  let position = 0;

  for (const match of line.matchAll(pattern)) {
    const rawMatch = match[0];
    const index = match.index ?? 0;
    const candidate = trimTrailingPunctuation(rawMatch);
    const href = normalizeHref(candidate.text, options);

    if (!href) {
      continue;
    }

    html += escapeHtml(line.slice(position, index));
    html += `<a href="${escapeAttribute(href)}">${escapeHtml(
      candidate.text,
    )}</a>`;
    html += escapeHtml(candidate.trailing);
    position = index + rawMatch.length;
    changed = true;
  }

  html += escapeHtml(line.slice(position));

  return {
    changed,
    html,
  };
}

interface TrimmedLinkCandidate {
  text: string;
  trailing: string;
}

function trimTrailingPunctuation(text: string): TrimmedLinkCandidate {
  let candidate = text;
  let trailing = '';

  while (/[.,;:!?]$/.test(candidate)) {
    trailing = `${candidate[candidate.length - 1] ?? ''}${trailing}`;
    candidate = candidate.slice(0, -1);
  }

  while (
    /[)\]}]$/.test(candidate) &&
    hasUnmatchedClosingPunctuation(candidate)
  ) {
    trailing = `${candidate[candidate.length - 1] ?? ''}${trailing}`;
    candidate = candidate.slice(0, -1);
  }

  return {
    text: candidate,
    trailing,
  };
}

function hasUnmatchedClosingPunctuation(value: string): boolean {
  const last = value[value.length - 1];

  if (last === ')') {
    return countCharacters(value, ')') > countCharacters(value, '(');
  }

  if (last === ']') {
    return countCharacters(value, ']') > countCharacters(value, '[');
  }

  if (last === '}') {
    return countCharacters(value, '}') > countCharacters(value, '{');
  }

  return false;
}

function countCharacters(value: string, character: string): number {
  return Array.from(value).filter((candidate) => candidate === character)
    .length;
}

function normalizeHref(
  text: string,
  options: Readonly<PasteRulesPluginOptions>,
): string | null {
  if (!text) {
    return null;
  }

  const href = text.toLowerCase().startsWith('www.')
    ? `${options.defaultProtocol}://${text}`
    : text;

  return normalizeQalmaUrl(href, {
    allowedProtocols: options.allowedProtocols,
    allowRelative: options.allowRelativeLinks,
  });
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function escapeAttribute(value: string): string {
  return escapeHtml(value).replace(/"/g, '&quot;');
}

function assertPasteRulesPluginOptions(
  options: Readonly<PasteRulesPluginOptions>,
): void {
  if (typeof options.autolink !== 'boolean') {
    throw new TypeError('PasteRulesPlugin autolink must be a boolean.');
  }

  if (!Array.isArray(options.allowedProtocols)) {
    throw new TypeError('PasteRulesPlugin allowedProtocols must be an array.');
  }

  if (options.allowedProtocols.length === 0) {
    throw new RangeError(
      'PasteRulesPlugin allowedProtocols must include at least one protocol.',
    );
  }

  for (const protocol of options.allowedProtocols) {
    if (typeof protocol !== 'string' || !/^[a-z][a-z0-9+.-]*$/.test(protocol)) {
      throw new TypeError(
        'PasteRulesPlugin allowedProtocols entries must be protocol names without colons.',
      );
    }
  }

  if (typeof options.allowRelativeLinks !== 'boolean') {
    throw new TypeError(
      'PasteRulesPlugin allowRelativeLinks must be a boolean.',
    );
  }

  if (typeof options.cleanHtml !== 'boolean') {
    throw new TypeError('PasteRulesPlugin cleanHtml must be a boolean.');
  }

  if (
    options.defaultProtocol !== 'http' &&
    options.defaultProtocol !== 'https'
  ) {
    throw new TypeError(
      'PasteRulesPlugin defaultProtocol must be "http" or "https".',
    );
  }

  if (!options.allowedProtocols.includes(options.defaultProtocol)) {
    throw new Error(
      'PasteRulesPlugin defaultProtocol must be included in allowedProtocols.',
    );
  }
}
