import { Injector, Signal, WritableSignal, signal } from '@angular/core';
import { closeHistory } from 'prosemirror-history';
import { Node as ProseMirrorNode, Schema } from 'prosemirror-model';
import { EditorState, TextSelection, Transaction } from 'prosemirror-state';
import { EditorView, NodeViewConstructor } from 'prosemirror-view';

import {
  QalmaCommandHandler,
  QalmaCommandValue,
  QalmaContentParser,
  QalmaPlugin,
  QalmaQuery,
  QalmaStateQuery,
} from '../plugins/qalma-plugin';
import { parseHtmlDocument, serializeHtmlDocument } from '../prosemirror/html';
import {
  QalmaDocument,
  parseJsonDocument,
  serializeJsonDocument,
} from '../prosemirror/json';
import { serializeMarkdownDocument } from '../prosemirror/markdown';
import {
  createCommandRegistry,
  createCommandStateRegistry,
  createContentParserRegistry,
  createQueryRegistry,
} from '../prosemirror/plugins';
import { createQalmaSchema } from '../prosemirror/schema';
import { createQalmaState } from '../prosemirror/state';
import {
  assertStringWithinLimit,
  QALMA_DEFAULT_CONTENT_LIMITS,
  resolveContentLimits,
  type QalmaContentLimits,
} from './content-limits';
import { EditTargets, QalmaEditTarget, QalmaTextRange } from './edit-target';
import { blockView, BlockPlugin } from './block-view';
import {
  composeCommands,
  createCommandChain,
  QalmaCommandChain,
} from './command-chain';
import {
  QALMA_STORED_DOCUMENT_FORMAT,
  QALMA_STORED_DOCUMENT_FORMAT_VERSION,
  QalmaDocumentMigration,
  QalmaStoredDocument,
  createMigrationRegistry,
  migrateStoredDocument,
} from './stored-document';
import type {
  CommandCall,
  SelectedCall,
  CompatibleQuery,
  DynamicName,
  QueryResults,
} from './plugin-interactions';

const EMPTY_DOCUMENT_HTML = '<p></p>';

export { QALMA_DEFAULT_CONTENT_LIMITS, type QalmaContentLimits };

export interface QalmaEditorOptions<
  TPlugins extends readonly QalmaPlugin[] = readonly QalmaPlugin[],
> {
  content?: string;
  contentLimits?: Partial<QalmaContentLimits>;
  editable?: boolean;
  plugins?: TPlugins;
  schemaVersion?: number;
  migrations?: readonly QalmaDocumentMigration[];
}

export interface QalmaEditorCoordinates {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

export class QalmaEditorController<
  const TPlugins extends readonly QalmaPlugin[] = readonly QalmaPlugin[],
> {
  readonly html: Signal<string>;
  readonly editable: Signal<boolean>;

  private readonly plugins: readonly BlockPlugin[];
  private readonly schema: Schema;
  private readonly htmlState: WritableSignal<string>;
  private readonly editableState: WritableSignal<boolean>;
  private readonly viewVersion = signal(0);
  private readonly commands: Record<string, QalmaCommandHandler>;
  private readonly commandStates: Record<string, QalmaStateQuery>;
  private readonly queries: Partial<Record<string, QalmaQuery>>;
  private readonly contentParsers: Partial<Record<string, QalmaContentParser>>;
  private readonly contentLimits: Readonly<QalmaContentLimits>;
  private readonly schemaVersion: number;
  private readonly migrations: ReadonlyMap<number, QalmaDocumentMigration>;
  private editorState?: EditorState;
  private readonly targets = new EditTargets();
  private separateNextEdit = false;
  private editorView?: EditorView;
  private host?: HTMLElement;
  /** Faithful document set via `setJSON` before the view is mounted. */
  private pendingDoc?: ProseMirrorNode;

  constructor(options: QalmaEditorOptions<TPlugins> = {}) {
    this.contentLimits = resolveContentLimits(options.contentLimits);
    assertStringWithinLimit(
      options.content ?? EMPTY_DOCUMENT_HTML,
      this.contentLimits.maxHtmlLength,
      'HTML content',
    );
    this.plugins = [...(options.plugins ?? [])];
    this.schema = createQalmaSchema(this.plugins);
    this.commands = createCommandRegistry(
      this.schema,
      this.plugins,
      this.contentLimits,
    );
    this.commandStates = createCommandStateRegistry(this.schema, this.plugins);
    this.queries = createQueryRegistry(this.schema, this.plugins);
    this.contentParsers = createContentParserRegistry(this.plugins);
    this.schemaVersion = options.schemaVersion ?? 1;
    this.migrations = createMigrationRegistry(
      this.schemaVersion,
      options.migrations ?? [],
    );

    this.htmlState = signal(options.content ?? EMPTY_DOCUMENT_HTML);
    this.editableState = signal(options.editable ?? true);

    this.html = this.htmlState.asReadonly();
    this.editable = this.editableState.asReadonly();
  }

  mount(host: HTMLElement, injector?: Injector): void {
    if (this.host === host && this.editorView) {
      return;
    }

    this.unmount();
    host.replaceChildren();

    this.editorState = createQalmaState({
      doc: this.pendingDoc,
      html: this.html(),
      plugins: this.plugins,
      schema: this.schema,
    });
    assertProseMirrorDocumentWithinLimits(
      this.editorState.doc,
      this.contentLimits,
    );
    this.pendingDoc = undefined;
    this.host = host;
    const nodeViews: Record<string, NodeViewConstructor> = {};
    if (injector) {
      for (const plugin of this.plugins) {
        const factory = plugin[blockView];
        if (factory) {
          nodeViews[plugin.key] = factory(injector, this.editable, (tr) =>
            this.dispatchTransaction(tr, true),
          );
        }
      }
    }
    this.editorView = new EditorView(host, {
      nodeViews,
      state: this.editorState,
      editable: () => this.editable(),
      attributes: this.createEditorAttributes(),
      dispatchTransaction: (transaction) =>
        this.dispatchTransaction(transaction),
    });
    this.syncHtmlFromEditorState();
    this.bumpViewVersion();
  }

  unmount(host?: HTMLElement): void {
    if (host && host !== this.host) {
      return;
    }

    this.targets.reset();
    this.editorView?.destroy();
    this.editorView = undefined;
    this.editorState = undefined;
    this.separateNextEdit = false;
    this.host = undefined;
    this.bumpViewVersion();
  }

  /** Capture the current text selection or caret before an asynchronous action. */
  captureSelection(): QalmaEditTarget | null {
    const selection = this.editorState?.selection;
    return selection instanceof TextSelection
      ? this.captureRange(selection)
      : null;
  }

  captureRange(range: QalmaTextRange): QalmaEditTarget | null {
    return this.editorState && this.editable()
      ? this.targets.capture(this.editorState, range)
      : null;
  }

  /** A missing or stale explicit target must never fall back to the live cursor. */
  chain(
    ...args: [] | [target: QalmaEditTarget | null]
  ): QalmaCommandChain<TPlugins> {
    const target = args[0];

    return createCommandChain<TPlugins>((actions, focus) => {
      if (!this.editable() || !this.editorState) return false;

      const resolved =
        target && this.targets.resolve(target, this.editorState.doc);
      if (args.length && !resolved) return false;
      const transaction = composeCommands(
        this.editorState,
        this.commands,
        actions,
        resolved ?? undefined,
      );
      if (
        !transaction ||
        !this.dispatchTransaction(transaction, true, target ?? undefined)
      ) {
        return false;
      }

      if (focus) this.focus();
      return true;
    });
  }

  execute<Name extends CommandCall<TPlugins[number]>[0]>(
    ...args: SelectedCall<CommandCall<TPlugins[number]>, Name>
  ): boolean;
  execute(...args: CommandCall<TPlugins[number]>): boolean;
  execute<Name extends string>(
    commandName: DynamicName<Name>,
    value?: unknown,
  ): boolean;
  execute(commandName: string, value?: QalmaCommandValue): boolean {
    const command = this.commands[commandName];

    if (!this.editable() || !command || !this.editorState) {
      return false;
    }

    const executed = command(
      this.editorState,
      (transaction) => this.dispatchTransaction(transaction),
      this.editorView,
      value,
    );

    if (executed) {
      this.editorView?.focus();
    }

    return executed;
  }

  canExecute<Name extends CommandCall<TPlugins[number]>[0]>(
    ...args: SelectedCall<CommandCall<TPlugins[number]>, Name>
  ): boolean;
  canExecute(...args: CommandCall<TPlugins[number]>): boolean;
  canExecute<Name extends string>(
    commandName: DynamicName<Name>,
    value?: unknown,
  ): boolean;
  canExecute(commandName: string, value?: QalmaCommandValue): boolean {
    this.viewVersion();

    const command = this.commands[commandName];

    return Boolean(
      this.editable() &&
      command &&
      this.editorState &&
      command(this.editorState, undefined, this.editorView, value),
    );
  }

  /** Registration is independent of the current selection and editability. */
  hasCommand(commandName: string): boolean {
    return Object.prototype.hasOwnProperty.call(this.commands, commandName);
  }

  hasCommandState(commandName: string): boolean {
    return Boolean(this.commandStates[commandName]);
  }

  isCommandActive(commandName: string): boolean {
    this.viewVersion();

    const query = this.commandStates[commandName];

    return Boolean(query && this.editorState && query(this.editorState));
  }

  hasQuery(queryName: string): boolean {
    return Boolean(this.queries[queryName]);
  }

  query<
    const Args extends [
      queryName: keyof QueryResults<TPlugins[number]> & string,
    ],
  >(...args: Args): QueryResults<TPlugins[number]>[Args[0]] | null;
  query<TValue>(
    queryName: CompatibleQuery<QueryResults<TPlugins[number]>, TValue>,
  ): TValue | null;
  query<const Args extends [queryName: string]>(
    ...args: Args & [DynamicName<Args[0]>]
  ): unknown;
  query<TValue = unknown>(queryName: string): TValue | null {
    this.viewVersion();

    const query = this.queries[queryName];

    return query && this.editorState
      ? (query(this.editorState) as TValue)
      : null;
  }

  setHtml(html: string): void {
    assertStringWithinLimit(
      html,
      this.contentLimits.maxHtmlLength,
      'HTML content',
    );

    if (html === this.html()) {
      return;
    }

    this.pendingDoc = undefined;

    if (!this.editorView) {
      this.htmlState.set(html);

      return;
    }

    const nextState = createQalmaState({
      html,
      plugins: this.plugins,
      schema: this.schema,
    });
    assertProseMirrorDocumentWithinLimits(nextState.doc, this.contentLimits);
    this.targets.reset();
    this.editorState = nextState;
    this.separateNextEdit = false;
    this.editorView.updateState(nextState);
    this.syncHtmlFromEditorState();
    this.bumpViewVersion();
  }

  /**
   * Serializes the current document to ProseMirror's native JSON — the
   * lossless format to persist and later restore with `setJSON`.
   */
  getJSON(): QalmaDocument {
    const json = serializeJsonDocument(this.currentDoc());
    // Custom attributes must also fit the bounds applied on reloading.
    assertDocumentWithinLimits(json, this.contentLimits);
    return json;
  }

  /** Replaces the document content from a JSON document produced by `getJSON`. */
  setJSON(json: QalmaDocument): void {
    assertDocumentWithinLimits(json, this.contentLimits);

    const doc = parseJsonDocument(json, this.schema);
    assertProseMirrorDocumentWithinLimits(doc, this.contentLimits);

    if (!this.editorView) {
      this.pendingDoc = doc;
      this.htmlState.set(serializeHtmlDocument(doc, this.schema));

      return;
    }

    this.targets.reset();
    this.separateNextEdit = false;
    this.editorState = createQalmaState({
      doc,
      plugins: this.plugins,
      schema: this.schema,
    });
    this.editorView.updateState(this.editorState);
    this.syncHtmlFromEditorState();
    this.bumpViewVersion();
  }

  /**
   * Returns a versioned persistence envelope around the lossless document JSON.
   * Schema plugins are recorded so missing node and mark definitions fail
   * clearly when the document is restored elsewhere.
   */
  getStoredDocument(): QalmaStoredDocument {
    return {
      format: QALMA_STORED_DOCUMENT_FORMAT,
      formatVersion: QALMA_STORED_DOCUMENT_FORMAT_VERSION,
      schemaVersion: this.schemaVersion,
      schemaPlugins: this.schemaPluginKeys(),
      document: this.getJSON(),
    };
  }

  /**
   * Restores a versioned document and applies each configured schema migration
   * before parsing it with the current editor schema.
   */
  setStoredDocument(storedDocument: QalmaStoredDocument): void {
    const document = migrateStoredDocument(
      storedDocument,
      this.schemaVersion,
      this.migrations,
      (input) => assertDocumentWithinLimits(input, this.contentLimits),
    );
    const availableSchemaPlugins = new Set(this.schemaPluginKeys());
    const missingPlugins = storedDocument.schemaPlugins.filter(
      (plugin) => !availableSchemaPlugins.has(plugin),
    );

    if (missingPlugins.length > 0) {
      throw new Error(
        `Cannot load QALMA document because schema plugins are missing: ${missingPlugins.join(', ')}.`,
      );
    }

    this.setJSON(document);
  }

  hasContentParser(format: string): boolean {
    return Boolean(this.contentParsers[format]);
  }

  /**
   * Parses Markdown through the optional `@qalma/editor/markdown` entrypoint
   * and loads the resulting schema-normalized document.
   */
  setMarkdown(markdown: string): void {
    assertStringWithinLimit(
      markdown,
      this.contentLimits.maxMarkdownLength,
      'Markdown content',
    );

    const parser = this.contentParsers['markdown'];

    if (!parser) {
      throw new Error(
        'QALMA Markdown parsing is not configured. Add MarkdownPlugin from "@qalma/editor/markdown".',
      );
    }

    this.setHtml(parser(markdown).html);
  }

  /**
   * Serializes the current document to Markdown (CommonMark + GFM). Marks with
   * no Markdown equivalent (underline, color, highlight, sub/superscript,
   * mentions) fall back to inline HTML so no content is lost.
   */
  getMarkdown(): string {
    return serializeMarkdownDocument(this.currentDoc());
  }

  /**
   * Whether the document has no user-visible content: no text and no media
   * (images, mentions, tables, horizontal rules). Empty paragraphs, empty
   * structural containers (blockquotes, lists) and hard breaks all count as
   * empty. Computed from the document model when one exists; before mount,
   * serialized HTML is parsed through the editor schema when a DOM parser is
   * available, with a schema-aware string fallback for server-side rendering.
   * Tracks editor state like the other read models, so it stays live inside
   * `computed`/`effect`. Form adapters use it to normalize an empty editor to an
   * empty control value.
   */
  isEmpty(): boolean {
    this.viewVersion();

    const doc = this.editorState?.doc ?? this.pendingDoc;

    if (doc) {
      return isEmptyDocument(doc);
    }

    return isEmptyHtmlDocument(this.html(), this.schema);
  }

  setEditable(editable: boolean): void {
    if (!editable) this.targets.reset();
    this.editableState.set(editable);
    this.editorView?.setProps({
      editable: () => editable,
    });
  }

  focus(): void {
    this.editorView?.focus();
  }

  getCoordinatesAtPosition(position: number): QalmaEditorCoordinates | null {
    this.viewVersion();

    if (!this.editorView || !this.editorState) {
      return null;
    }

    if (position < 0 || position > this.editorState.doc.content.size) {
      return null;
    }

    try {
      return this.editorView.coordsAtPos(position);
    } catch {
      return null;
    }
  }

  private dispatchTransaction(
    transaction: Transaction,
    isolateHistory = false,
    target?: QalmaEditTarget,
  ): boolean {
    if (!this.editorState) return false;

    const previousDoc = this.editorState.doc;
    // Delimit both sides of the action, even for adjacent rapid typing.
    if (transaction.docChanged && (isolateHistory || this.separateNextEdit)) {
      closeHistory(transaction);
    }
    const { state: nextState, transactions } =
      this.editorState.applyTransaction(transaction);
    if (!transactions.length) return false;

    assertProseMirrorDocumentWithinLimits(nextState.doc, this.contentLimits);
    this.targets.advance(transactions, target);
    if (transaction.docChanged) this.separateNextEdit = isolateHistory;
    this.editorState = nextState;
    this.editorView?.updateState(nextState);

    if (!previousDoc.eq(nextState.doc)) {
      this.syncHtmlFromEditorState();
    }

    this.bumpViewVersion();
    return true;
  }

  private currentDoc(): ProseMirrorNode {
    const document =
      this.editorState?.doc ??
      this.pendingDoc ??
      parseHtmlDocument(this.html(), this.schema);

    assertProseMirrorDocumentWithinLimits(document, this.contentLimits);

    return document;
  }

  private syncHtmlFromEditorState(): void {
    if (!this.editorState) {
      return;
    }

    const html = serializeHtmlDocument(this.editorState.doc, this.schema);

    if (html !== this.html()) {
      this.htmlState.set(html);
    }
  }

  private bumpViewVersion(): void {
    this.viewVersion.update((value) => value + 1);
  }

  private createEditorAttributes(): Record<string, string> {
    return {
      'aria-label': 'Rich text editor',
    };
  }

  private schemaPluginKeys(): string[] {
    return this.plugins
      .filter(
        (plugin) =>
          Boolean(plugin.nodes) ||
          Boolean(plugin.marks) ||
          Boolean(plugin.extendNodes),
      )
      .map((plugin) => plugin.key);
  }
}

function isEmptyDocument(doc: ProseMirrorNode): boolean {
  if (doc.textContent.replace(/\u200b/g, '').trim().length > 0) {
    return false;
  }

  let hasContent = false;

  doc.descendants((node) => {
    if (hasContent) {
      return false;
    }

    if (isContentNode(node)) {
      hasContent = true;

      return false;
    }

    return true;
  });

  return !hasContent;
}

function isEmptyHtmlDocument(html: string, schema: Schema): boolean {
  if (canParseHtmlDocument()) {
    return isEmptyDocument(parseHtmlDocument(html, schema));
  }

  return isEmptySerializedHtml(html, schema);
}

function canParseHtmlDocument(): boolean {
  return (
    typeof document !== 'undefined' &&
    typeof document.createElement === 'function'
  );
}

function isEmptySerializedHtml(html: string, schema: Schema): boolean {
  const trimmedHtml = html.trim();

  if (trimmedHtml === '') {
    return true;
  }

  if (
    (schema.nodes['image'] && /<img\b/i.test(trimmedHtml)) ||
    (schema.nodes['horizontalRule'] && /<hr\b/i.test(trimmedHtml)) ||
    (schema.nodes['table'] && /<table\b/i.test(trimmedHtml)) ||
    (schema.nodes['mention'] &&
      /<span\b[^>]*\bdata-qalma-mention\b/i.test(trimmedHtml))
  ) {
    return false;
  }

  return (
    trimmedHtml
      .replace(/<br\b[^>]*>/gi, '')
      .replace(/<[^>]+>/g, '')
      .replace(/&nbsp;|&#160;|&#xa0;/gi, ' ')
      .replace(/&#8203;|&#x200b;|&ZeroWidthSpace;/gi, '')
      .replace(/\u00a0/g, ' ')
      .replace(/\u200b/g, '')
      .trim().length === 0
  );
}

/**
 * A node that counts as content even when the document carries no text: media
 * atoms (images, mentions), tables, and block-level leaves (horizontal rules,
 * and any future block embed). Hard breaks — inline, non-atom leaves — do not.
 */
function isContentNode(node: ProseMirrorNode): boolean {
  if (node.isText) {
    return false;
  }

  return (
    node.type.spec.atom === true ||
    node.type.name === 'table' ||
    (node.isLeaf && !node.type.isInline)
  );
}

export function createQalmaEditor<
  const TPlugins extends readonly QalmaPlugin[] = readonly QalmaPlugin[],
>(options: QalmaEditorOptions<TPlugins> = {}): QalmaEditorController<TPlugins> {
  return new QalmaEditorController(options);
}

// Use the same units on both sides of serialization, including before a
// migration or ProseMirror's recursive JSON parser can inspect the input.
function createDocumentCounter(limits: Readonly<QalmaContentLimits>) {
  let nodes = 0;
  let textLength = 0;

  return (depth: number, marks: number, text: number) => {
    nodes += 1 + marks;
    textLength += text;

    if (nodes > limits.maxJsonNodes) {
      throw new RangeError(
        `QALMA document exceeds the configured limit of ${limits.maxJsonNodes} nodes and marks.`,
      );
    }
    if (depth > limits.maxJsonDepth) {
      throw new RangeError(
        `QALMA document exceeds the configured depth limit of ${limits.maxJsonDepth}.`,
      );
    }
    if (textLength > limits.maxJsonTextLength) {
      throw new RangeError(
        `QALMA document exceeds the configured text limit of ${limits.maxJsonTextLength} characters.`,
      );
    }
  };
}

// Allow room for the type, attributes and nested values of first-party nodes
// (e.g. table cells with column widths). The budget is shared across the tree.
const METADATA_VALUES_PER_NODE = 16;

function assertDocumentWithinLimits(
  document: QalmaDocument,
  limits: Readonly<QalmaContentLimits>,
): void {
  const count = createDocumentCounter(limits);
  // Attribute bags, mark payloads and unknown fields are untrusted too. Bound
  // them separately so that a short text limit still permits e.g. a long URL.
  const maxMetadataDepth = QALMA_DEFAULT_CONTENT_LIMITS.maxJsonDepth;
  let remainingValues = limits.maxJsonNodes * METADATA_VALUES_PER_NODE;
  let remainingCharacters = Math.max(
    QALMA_DEFAULT_CONTENT_LIMITS.maxJsonTextLength,
    limits.maxJsonTextLength,
  );
  const ancestors = new WeakSet<object>();

  function enter(value: object): void {
    // Siblings may share the same default ProseMirror attributes.
    if (ancestors.has(value)) {
      throw new RangeError('QALMA JSON document must not contain cycles.');
    }
    ancestors.add(value);
  }

  function metadata(value: unknown, depth: number): void {
    if (typeof value === 'string') {
      remainingCharacters -= value.length;
    }
    if (
      --remainingValues < 0 ||
      remainingCharacters < 0 ||
      depth > maxMetadataDepth
    ) {
      throw new RangeError('QALMA JSON metadata exceeds the safety limit.');
    }
    if (typeof value !== 'object' || value === null) {
      return;
    }
    enter(value);
    if (Array.isArray(value)) {
      if (value.length > remainingValues) {
        throw new RangeError('QALMA JSON metadata exceeds the safety limit.');
      }
      for (const child of value) {
        metadata(child, depth + 1);
      }
    } else {
      for (const key in value) {
        if (Object.prototype.hasOwnProperty.call(value, key)) {
          remainingCharacters -= key.length;
          metadata((value as Record<string, unknown>)[key], depth + 1);
        }
      }
    }
    ancestors.delete(value);
  }

  function visit(node: QalmaDocument, depth: number): void {
    if (!node || typeof node !== 'object' || Array.isArray(node)) {
      throw new RangeError('Invalid QALMA document node.');
    }
    enter(node);
    const text =
      node.type === 'text' && typeof node.text === 'string'
        ? node.text
        : undefined;
    count(
      depth,
      Array.isArray(node.marks) ? node.marks.length : 0,
      text?.length ?? 0,
    );
    for (const key in node) {
      if (!Object.prototype.hasOwnProperty.call(node, key)) {
        continue;
      }
      if (key === 'content' && Array.isArray(node.content)) {
        for (const child of node.content) {
          visit(child, depth + 1);
        }
      } else if (key !== 'text' || text === undefined) {
        remainingCharacters -= key.length;
        metadata(node[key], 1);
      }
    }
    ancestors.delete(node);
  }

  visit(document, 1);
}

function assertProseMirrorDocumentWithinLimits(
  document: ProseMirrorNode,
  limits: Readonly<QalmaContentLimits>,
): void {
  const count = createDocumentCounter(limits);
  const pending = [{ node: document, depth: 1 }];

  while (pending.length > 0) {
    const current = pending.pop();

    if (!current) {
      continue;
    }

    const { node, depth } = current;
    count(depth, node.marks.length, node.text?.length ?? 0);

    for (let index = 0; index < node.childCount; index += 1) {
      pending.push({ node: node.child(index), depth: depth + 1 });
    }
  }
}
