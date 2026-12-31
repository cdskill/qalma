import {
  ChangeDetectionStrategy,
  Component,
  computed,
  signal,
  DestroyRef,
  ElementRef,
  HostListener,
  NgZone,
  afterNextRender,
  effect,
  inject,
  viewChild,
} from '@angular/core';
import {
  BlockquotePlugin,
  ClearFormattingPlugin,
  CharacterCountPlugin,
  CodeBlockPlugin,
  ColorPlugin,
  DragHandlePlugin,
  FileHandlerPlugin,
  FindReplacePlugin,
  HardBreakPlugin,
  HeadingsPlugin,
  HighlightPlugin,
  HistoryPlugin,
  HorizontalRulePlugin,
  ImageCommandValue,
  ImagePlugin,
  InlineCodePlugin,
  LinkPlugin,
  ListsPlugin,
  MentionPlugin,
  MonospacePlugin,
  PasteRulesPlugin,
  PlaceholderPlugin,
  QalmaStoredDocument,
  QalmaContent,
  QalmaEditor,
  EditingPlugin,
  type QalmaEditTarget,
  SelectionPlugin,
  SlashCommandPlugin,
  SubscriptSuperscriptPlugin,
  TaskListPlugin,
  TextAlignPlugin,
  createQalmaEditor,
  TextFormattingKit,
  TrailingParagraphPlugin,
  UniqueIdPlugin,
} from '@qalma/editor';
import {
  connectQalmaAgent,
  rewriteTextTool,
  toggleMarkTool,
} from '@qalma/editor/ai';
import { createAgUiSession } from '@qalma/editor/ag-ui';
import { TablePlugin } from '@qalma/editor/table';
import {
  LinkPopoverController,
  QalmaLinkPopover,
  QalmaMentionMenu,
  QalmaSlashCommandMenu,
} from '@qalma/kit';

import {
  SANDBOX_CODE_BLOCK_LANGUAGE_VALUES,
  SANDBOX_DEFAULT_CODE_BLOCK_LANGUAGE,
} from './sandbox-code-block';
import { SandboxCodeHighlightPlugin } from './sandbox-code-highlight-plugin';
import {
  createSandboxMentionSource,
  SandboxMentionController,
} from './sandbox-mention';
import {
  SANDBOX_EXAMPLE_IMAGE_ALT,
  SANDBOX_EXAMPLE_IMAGE_SRC,
  SANDBOX_EXAMPLE_IMAGE_TITLE,
} from './sandbox-image';
import { SandboxSlashCommandController } from './sandbox-slash-command';
import { SandboxToolbar } from './sandbox-toolbar';
import { TicketPlugin } from './ticket-block';

@Component({
  imports: [
    QalmaContent,
    QalmaEditor,
    QalmaLinkPopover,
    QalmaMentionMenu,
    QalmaSlashCommandMenu,
    SandboxToolbar,
  ],
  selector: 'app-sandbox-editor',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <qalma-editor
      class="block overflow-hidden rounded-lg border border-slate-300 bg-white text-slate-900 shadow-sm"
      [editor]="editor"
    >
      <app-sandbox-toolbar
        [editor]="editor"
        (requestImageLink)="insertImageFromUrl()"
        (requestImageUpload)="chooseImageFile()"
        (requestLink)="linkPopover.showToolbarEditor($event)"
      />

      <input
        #imageUpload
        class="sr-only"
        type="file"
        accept="image/*"
        aria-label="Upload image file"
        (change)="insertUploadedImage($event)"
      />

      <div
        #mentionSurface
        class="block min-h-64 p-4 [&_.ProseMirror]:min-h-56 [&_.ProseMirror]:break-words [&_.ProseMirror]:whitespace-pre-wrap [&_.ProseMirror]:outline-none [&_.ProseMirror_.hljs-attr]:text-sky-300 [&_.ProseMirror_.hljs-built_in]:text-cyan-300 [&_.ProseMirror_.hljs-comment]:text-slate-500 [&_.ProseMirror_.hljs-keyword]:text-violet-300 [&_.ProseMirror_.hljs-literal]:text-orange-300 [&_.ProseMirror_.hljs-meta]:text-slate-400 [&_.ProseMirror_.hljs-number]:text-orange-300 [&_.ProseMirror_.hljs-params]:text-slate-200 [&_.ProseMirror_.hljs-string]:text-emerald-300 [&_.ProseMirror_.hljs-title]:text-amber-200 [&_.ProseMirror_.hljs-type]:text-cyan-200 [&_.ProseMirror_.hljs-variable]:text-sky-200 [&_.ProseMirror_.qalma-find-match-active]:bg-orange-300 [&_.ProseMirror_.qalma-find-match]:bg-amber-200 [&_.ProseMirror_blockquote]:mb-3 [&_.ProseMirror_blockquote]:border-l-4 [&_.ProseMirror_blockquote]:border-slate-300 [&_.ProseMirror_blockquote]:pl-4 [&_.ProseMirror_blockquote]:text-slate-700 [&_.ProseMirror_h1]:mb-3 [&_.ProseMirror_h1]:text-3xl [&_.ProseMirror_h1]:font-extrabold [&_.ProseMirror_h2]:mb-3 [&_.ProseMirror_h2]:text-2xl [&_.ProseMirror_h2]:font-bold [&_.ProseMirror_h3]:mb-2.5 [&_.ProseMirror_h3]:text-xl [&_.ProseMirror_h3]:font-bold [&_.ProseMirror_li>p]:mb-1 [&_.ProseMirror_ol]:mb-3 [&_.ProseMirror_ol]:list-decimal [&_.ProseMirror_ol]:pl-6 [&_.ProseMirror_p]:mb-3 [&_.ProseMirror_pre]:mb-3 [&_.ProseMirror_pre]:overflow-x-auto [&_.ProseMirror_pre]:rounded-md [&_.ProseMirror_pre]:bg-slate-950 [&_.ProseMirror_pre]:p-3 [&_.ProseMirror_pre]:font-mono [&_.ProseMirror_pre]:text-sm [&_.ProseMirror_pre]:leading-6 [&_.ProseMirror_pre]:text-slate-100 [&_.ProseMirror_ul]:mb-3 [&_.ProseMirror_ul]:list-disc [&_.ProseMirror_ul]:pl-6"
        (mouseover)="linkPopover.showPreview($event)"
        (mouseout)="linkPopover.scheduleHideFromEvent($event)"
        (focus)="
          linkPopover.showPreview($event);
          mentionController.refresh();
          slashCommandController.refresh()
        "
        (blur)="linkPopover.scheduleHideFromEvent($event)"
        (focusin)="linkPopover.showPreview($event)"
        (focusout)="linkPopover.scheduleHideFromEvent($event)"
      >
        <qalma-content />
      </div>
    </qalma-editor>

    <details class="mt-3 rounded-xl border border-slate-300 p-3 text-sm">
      <summary class="cursor-pointer font-medium">Targeted edits</summary>
      <p class="my-2">
        Select text or place the caret, capture it, then edit elsewhere before
        applying a change.
      </p>
      <div
        class="flex flex-wrap items-center gap-2 [&_button]:cursor-pointer [&_button]:rounded-md [&_button]:border [&_button]:border-slate-300 [&_button]:px-3 [&_button]:py-1.5 [&_button:disabled]:opacity-50"
      >
        <button
          type="button"
          (mousedown)="$event.preventDefault()"
          (click)="captureTarget()"
        >
          Capture target
        </button>
        @if (target; as saved) {
          @if (saved.status() === 'active') {
            <textarea
              #draft
              rows="1"
              aria-label="Proposed text"
              class="min-w-0 flex-1 rounded-md border border-slate-300 bg-transparent px-2 py-1.5"
              placeholder="Proposed text"
              [value]="draftText"
              (input)="draftText = draft.value; targetMessage = ''"
            ></textarea>
            <button
              type="button"
              [disabled]="!draftText"
              (click)="
                applyTarget(
                  saved.text
                    ? editor.chain(saved).replaceSelection(draft.value).run()
                    : editor.chain(saved).insertText(draft.value).run()
                )
              "
            >
              Apply text
            </button>

            <button type="button" (click)="saved.release()">Cancel edit</button>
          }
        }
      </div>
      <p role="status" class="mt-2 break-words">
        @switch (target?.status()) {
          @case ('conflict') {
            The target changed. Capture it again.
          }
          @case ('released') {
            Edit cancelled.
          }
          @case ('applied') {
            Edit applied.
          }
          @default {
            {{ targetMessage }}
          }
        }
      </p>
    </details>
    <details class="mt-3 rounded-xl border border-slate-300 p-3 text-sm">
      <summary class="cursor-pointer font-medium">Agent suggestions</summary>
      <p class="my-2">Select a passage to preview a local uppercase rewrite.</p>
      <div class="flex flex-wrap gap-3">
        <button
          type="button"
          (mousedown)="$event.preventDefault()"
          (click)="assistant.propose('Uppercase')"
        >
          Suggest rewrite
        </button>
        @if (assistant.status() === 'pending') {
          <button type="button" (click)="assistant.stop()">Stop</button>
        }
        @if (assistant.status() === 'ready') {
          <button type="button" (click)="assistant.accept()">Accept</button>
          <button type="button" (click)="assistant.reject()">Reject</button>
        }
      </div>
      <p role="status">{{ assistant.error() ?? assistant.status() }}</p>
      <div class="whitespace-pre-wrap break-words">
        {{ assistant.text() }}
      </div>
    </details>

    <details class="mt-3 rounded-xl border border-slate-300 p-3 text-sm">
      <summary class="cursor-pointer font-medium">AG-UI tool calls</summary>
      <p class="my-2">
        Select text to toggle bold. Replay the same call to check that it cannot
        run twice.
      </p>
      <div class="flex flex-wrap gap-3">
        <button
          type="button"
          (mousedown)="$event.preventDefault()"
          (click)="toggleFromChat(false)"
        >
          Apply bold tool
        </button>
        <button
          type="button"
          (mousedown)="$event.preventDefault()"
          [disabled]="!callId"
          (click)="toggleFromChat(true)"
        >
          Replay call
        </button>
      </div>
      <p role="status">{{ toolStatus() }}</p>
    </details>

    <section
      class="mt-3 flex flex-wrap items-end gap-2 rounded-lg border border-slate-300 bg-white p-3"
      aria-label="Find and replace"
    >
      <label class="grid gap-1 text-xs font-semibold text-slate-700">
        Find
        <input
          #findInput
          class="h-9 rounded border border-slate-300 px-2 text-sm"
          type="search"
          (input)="setFindQuery(findInput.value)"
        />
      </label>
      <button
        type="button"
        class="h-9 rounded border border-slate-300 px-3 text-sm"
        [disabled]="findReplace().total === 0"
        (click)="editor.execute('findPrevious')"
      >
        Previous
      </button>
      <button
        type="button"
        class="h-9 rounded border border-slate-300 px-3 text-sm"
        [disabled]="findReplace().total === 0"
        (click)="editor.execute('findNext')"
      >
        Next
      </button>
      <label class="grid gap-1 text-xs font-semibold text-slate-700">
        Replace
        <input
          #replacementInput
          class="h-9 rounded border border-slate-300 px-2 text-sm"
          type="text"
        />
      </label>
      <button
        type="button"
        class="h-9 rounded border border-slate-300 px-3 text-sm"
        [disabled]="findReplace().activeMatch === null"
        (click)="editor.execute('replaceCurrent', replacementInput.value)"
      >
        Replace
      </button>
      <button
        type="button"
        class="h-9 rounded border border-slate-300 px-3 text-sm"
        [disabled]="findReplace().total === 0"
        (click)="editor.execute('replaceAll', replacementInput.value)"
      >
        Replace all
      </button>
      <p class="ml-auto text-xs text-slate-600" aria-live="polite">
        {{ findReplace().activeMatch ?? 0 }}/{{ findReplace().total }} matches ·
        {{ characterCount().characters }} characters ·
        {{ characterCount().words }} words
      </p>
    </section>

    @if (slashCommandController.open()) {
      <qalma-slash-command-menu
        [placement]="slashCommandController.placement()"
        [options]="slashCommandController.options()"
        [activeIndex]="slashCommandController.activeIndex()"
        (activate)="slashCommandController.setActiveIndex($event)"
        (pick)="slashCommandController.insert($event)"
        (dismiss)="slashCommandController.dismiss()"
      />
    }

    @if (mentionController.open()) {
      <qalma-mention-menu
        [placement]="mentionController.placement()"
        [suggestions]="mentionController.suggestions()"
        [loading]="mentionController.loading()"
        [activeIndex]="mentionController.activeIndex()"
        (activate)="mentionController.setActiveIndex($event)"
        (pick)="mentionController.insert($event)"
        (dismiss)="mentionController.hide()"
      />
    }

    <qalma-link-popover
      [popover]="linkPopover.popover()"
      [href]="linkPopover.href()"
      (hrefChange)="linkPopover.href.set($event)"
      (edit)="linkPopover.edit($event)"
      (save)="linkPopover.save($event)"
      (remove)="linkPopover.remove($event)"
      (dismiss)="linkPopover.hide()"
      (keepOpen)="linkPopover.keepOpen()"
      (scheduleHide)="linkPopover.scheduleHide()"
    />

    <section
      class="mt-3 flex flex-wrap items-center gap-2 text-sm"
      aria-label="Document controls"
    >
      <button
        type="button"
        class="rounded border px-3 py-1 disabled:opacity-40"
        [disabled]="!editor.canExecute('moveBlockUp')"
        (click)="editor.execute('moveBlockUp')"
      >
        Move block up
      </button>
      <button
        type="button"
        class="rounded border px-3 py-1 disabled:opacity-40"
        [disabled]="!editor.canExecute('moveBlockDown')"
        (click)="editor.execute('moveBlockDown')"
      >
        Move block down
      </button>
      <button
        type="button"
        class="rounded border px-3 py-1"
        (click)="snapshot = editor.getStoredDocument()"
      >
        Save snapshot
      </button>
      <button
        type="button"
        class="rounded border px-3 py-1 disabled:opacity-40"
        [disabled]="!snapshot || !editor.editable()"
        (click)="snapshot && editor.setStoredDocument(snapshot)"
      >
        Restore snapshot
      </button>
      <button
        type="button"
        class="rounded border px-3 py-1"
        [attr.aria-pressed]="!editor.editable()"
        (click)="editor.setEditable(!editor.editable())"
      >
        Read only
      </button>
    </section>
    <section class="mt-3" aria-label="Serialized HTML">
      <h2 class="mb-2.5 text-lg font-bold text-slate-900">Serialized HTML</h2>
      <pre
        class="m-0 max-h-72 overflow-y-auto whitespace-pre-wrap break-words rounded-lg border border-slate-800 bg-slate-950 p-3 font-mono text-xs leading-5 text-slate-100 shadow-inner [overflow-wrap:anywhere]"
      ><code>{{ editor.html() }}</code></pre>
    </section>
  `,
})
export class SandboxEditor {
  protected snapshot?: QalmaStoredDocument;
  private readonly destroyRef = inject(DestroyRef);
  private readonly zone = inject(NgZone);
  private readonly mentionSurface =
    viewChild.required<ElementRef<HTMLElement>>('mentionSurface');
  private readonly imageUpload =
    viewChild.required<ElementRef<HTMLInputElement>>('imageUpload');
  private readonly fileHandlerPlugin = FileHandlerPlugin.configure({
    allowedMimeTypes: ['image/*'],
    onPaste: ({ files }) => this.insertImageFile(files[0]),
    onDrop: ({ files }) => this.insertImageFile(files[0]),
  });

  protected readonly editor = createQalmaEditor({
    content: `<h1><strong>Qalma</strong></h1><p style="text-align: center;">Build headless editing primitives with a plugin stack that remains fully selected by the consumer.</p><blockquote><p>Quote important passages without taking ownership away from the consuming app.</p></blockquote><img src="${SANDBOX_EXAMPLE_IMAGE_SRC}" alt="${SANDBOX_EXAMPLE_IMAGE_ALT}" title="${SANDBOX_EXAMPLE_IMAGE_TITLE}"><p>Use the toolbar to shape content without surrendering UI ownership: try <em>italic</em>, <u>underline</u>, <s>strikethrough</s>, <code>inline code</code>, <span data-qalma-monospace="">monospace labels</span>, <mark>highlight</mark>, <span style="color: rgb(14, 116, 144); background-color: rgb(254, 240, 138);">color</span>, formulas like H<sub>2</sub>O and E=mc<sup>2</sup>, <span data-qalma-mention data-mention-id="ada-lovelace" data-mention-label="Ada Lovelace" data-mention-trigger="@">@Ada Lovelace</span>, and <a href="https://angular.dev" target="_blank" rel="noopener noreferrer">links</a>.</p><pre><code class="language-typescript">import { createQalmaEditor } from "@qalma/editor";&#10;&#10;const editor = createQalmaEditor({&#10;  plugins: [CodeBlockPlugin],&#10;});&#10;&#10;editor.execute("setCodeBlockLanguage", "typescript");</code></pre><pre><code class="language-go">package main&#10;&#10;import "fmt"&#10;&#10;func main() {&#10;  fmt.Println("Qalma")&#10;}</code></pre><ul><li><p>Compose plugins in TypeScript.</p></li><li><p>Keep toolbar markup in the consuming app.</p></li></ul><ol><li><p>Pick capabilities for the current product surface.</p></li><li><p>Render controls with Angular templates and qalmaCommand.</p></li></ol><ul data-type="task-list"><li data-type="task-item" data-checked="true"><div data-task-item-content><p>Ship engine behavior from a plugin.</p></div></li><li data-type="task-item" data-checked="false"><div data-task-item-content><p>Style task checkboxes in the consuming app.</p></div></li></ul><p>Switch paragraphs into lists, nest items with Tab, and lift them back out with Shift+Tab.</p>`,
    plugins: [
      HeadingsPlugin,
      PlaceholderPlugin.configure({
        placeholder: 'Start writing...',
      }),
      TextAlignPlugin,
      ...TextFormattingKit,
      InlineCodePlugin,
      MonospacePlugin,
      DragHandlePlugin,
      EditingPlugin,
      SelectionPlugin,
      CharacterCountPlugin.configure({
        limit: 20_000,
      }),
      this.fileHandlerPlugin,
      FindReplacePlugin,
      SubscriptSuperscriptPlugin,
      HighlightPlugin,
      ColorPlugin,
      ImagePlugin,
      LinkPlugin,
      MentionPlugin.configure({
        trigger: '@',
      }),
      SlashCommandPlugin,
      PasteRulesPlugin,
      TablePlugin.configure({ resizable: false }),
      ListsPlugin,
      TaskListPlugin,
      BlockquotePlugin,
      CodeBlockPlugin.configure({
        languages: SANDBOX_CODE_BLOCK_LANGUAGE_VALUES,
        defaultLanguage: SANDBOX_DEFAULT_CODE_BLOCK_LANGUAGE,
      }),
      HardBreakPlugin,
      TicketPlugin,
      HorizontalRulePlugin,
      ClearFormattingPlugin,
      TrailingParagraphPlugin,
      UniqueIdPlugin.configure({
        nodeTypes: ['horizontalRule'],
      }),
      SandboxCodeHighlightPlugin,
      HistoryPlugin.configure({
        depth: 200,
        newGroupDelay: 750,
      }),
    ],
  });

  protected readonly linkPopover = new LinkPopoverController(this.editor);
  protected readonly mentionController = new SandboxMentionController(
    this.editor,
    createSandboxMentionSource('lazy'),
  );
  protected readonly slashCommandController = new SandboxSlashCommandController(
    this.editor,
  );
  private readonly imagePreviewUrls: string[] = [];
  protected readonly characterCount = computed(
    () =>
      this.editor.query('characterCount') ?? {
        characters: 0,
        words: 0,
        limit: null,
        remaining: null,
        isOverLimit: false,
      },
  );
  protected readonly findReplace = computed(
    () =>
      this.editor.query('findReplace') ?? {
        query: '',
        caseSensitive: false,
        wholeWord: false,
        total: 0,
        activeMatch: null,
        current: null,
      },
  );

  protected readonly assistant = connectQalmaAgent({
    editor: this.editor,
    tools: [rewriteTextTool()],
    async *run({ text, signal }) {
      const words = text.toUpperCase().match(/\s+|\S+/g) ?? [];
      for (const [index, delta] of words.entries()) {
        await new Promise((resolve) => setTimeout(resolve, 80));
        if (signal.aborted) return;
        yield { index, delta };
      }
    },
  });

  protected readonly toolStatus = signal('Waiting for a selection');
  protected callId = 0;
  private readonly chat = createAgUiSession((message) => {
    this.toolStatus.set(message.toolCallId + ' · ' + message.content);
  }).connect({
    editor: this.editor,
    tools: [toggleMarkTool('bold')],
    run: ({ instruction }) => {
      if (instruction !== 'Replay') this.callId++;
      const toolCallId = 'call-' + this.callId;
      return [
        { type: 'TOOL_CALL_START', toolCallId, toolCallName: 'toggle_bold' },
        { type: 'TOOL_CALL_ARGS', toolCallId, delta: '{}' },
        { type: 'TOOL_CALL_END', toolCallId },
      ];
    },
  });

  protected async toggleFromChat(replay: boolean) {
    if (await this.chat.propose(replay ? 'Replay' : 'Toggle bold'))
      this.chat.accept();
    else if (this.chat.error() === 'selection')
      this.toolStatus.set('Select text first');
    else if (replay) this.toolStatus.set('Replay ignored');
  }

  protected target: QalmaEditTarget | null = null;
  protected targetMessage = '';
  protected draftText = '';

  protected captureTarget() {
    this.target?.release();
    this.target = this.editor.captureSelection();
    this.draftText = this.target?.text ?? '';
    this.targetMessage = this.target
      ? this.target.text
        ? 'Captured “' + this.target.text + '”'
        : 'Caret captured.'
      : 'Choose editable text or a caret.';
  }

  protected applyTarget(applied: boolean) {
    if (!applied) this.targetMessage = 'This edit cannot be applied here.';
  }

  constructor() {
    this.destroyRef.onDestroy(this.assistant.destroy);
    this.destroyRef.onDestroy(this.chat.destroy);
    effect(() => {
      this.editor.query('slashCommand');
      queueMicrotask(() => this.slashCommandController.refresh());
    });

    afterNextRender(() => {
      const surface = this.mentionSurface().nativeElement;
      const refreshMentions = () =>
        this.zone.run(() => this.mentionController.refresh());
      const refreshSlashCommands = () =>
        this.zone.run(() => this.slashCommandController.refresh());
      const handleMentionKeydown = (event: Event) =>
        this.zone.run(() => this.mentionController.handleMentionKeydown(event));
      const handleSlashCommandKeydown = (event: Event) =>
        this.zone.run(() =>
          this.slashCommandController.handleSlashCommandKeydown(event),
        );

      surface.addEventListener('qalma-mention-update', refreshMentions);
      surface.addEventListener('qalma-mention-keydown', handleMentionKeydown);
      surface.addEventListener(
        'qalma-slash-command-update',
        refreshSlashCommands,
      );
      surface.addEventListener(
        'qalma-slash-command-keydown',
        handleSlashCommandKeydown,
      );

      this.destroyRef.onDestroy(() => {
        surface.removeEventListener('qalma-mention-update', refreshMentions);
        surface.removeEventListener(
          'qalma-mention-keydown',
          handleMentionKeydown,
        );
        surface.removeEventListener(
          'qalma-slash-command-update',
          refreshSlashCommands,
        );
        surface.removeEventListener(
          'qalma-slash-command-keydown',
          handleSlashCommandKeydown,
        );
        this.revokeImagePreviewUrls();
      });
    });
  }

  @HostListener('document:keydown', ['$event'])
  protected handleDocumentKeydown(event: KeyboardEvent): void {
    if (event.defaultPrevented) {
      return;
    }

    if (this.editorContainsFocus()) {
      this.slashCommandController.handleEditorKeydown(event);
    }
  }

  protected insertImageFromUrl(): void {
    const currentImage = this.editor.query('image');
    const src = window.prompt(
      'Image URL',
      currentImage?.src ?? SANDBOX_EXAMPLE_IMAGE_SRC,
    );

    if (!src) {
      return;
    }

    const alt = window.prompt(
      'Alt text',
      currentImage?.alt ?? SANDBOX_EXAMPLE_IMAGE_ALT,
    );
    const title =
      window.prompt(
        'Title',
        currentImage?.title ?? SANDBOX_EXAMPLE_IMAGE_TITLE,
      ) || null;
    const commandValue: ImageCommandValue = {
      src,
      alt: alt ?? '',
      title,
    };

    this.editor.execute(
      currentImage ? 'updateImage' : 'insertImage',
      commandValue,
    );
  }

  protected chooseImageFile(): void {
    const input = this.imageUpload().nativeElement;

    input.value = '';
    input.click();
  }

  protected insertUploadedImage(event: Event): void {
    const input = event.target;

    if (!(input instanceof HTMLInputElement)) {
      return;
    }

    this.insertImageFile(input.files?.item(0));
  }

  protected setFindQuery(query: string): void {
    if (query === '') {
      this.editor.execute('clearFind');

      return;
    }

    this.editor.execute('setFindQuery', query);
  }

  private insertImageFile(file: File | null | undefined): boolean {
    if (!file || !file.type.startsWith('image/')) {
      return false;
    }

    const previewSrc = URL.createObjectURL(file);

    this.imagePreviewUrls.push(previewSrc);

    return this.editor.execute('insertImage', {
      src: createUploadedImageSrc(file),
      alt: createImageAltText(file),
      title: file.name,
      previewSrc,
    });
  }

  private revokeImagePreviewUrls(): void {
    for (const url of this.imagePreviewUrls) {
      URL.revokeObjectURL(url);
    }

    this.imagePreviewUrls.length = 0;
  }

  private editorContainsFocus(): boolean {
    const activeElement = document.activeElement;

    try {
      return Boolean(
        activeElement &&
        this.mentionSurface().nativeElement.contains(activeElement),
      );
    } catch {
      return false;
    }
  }
}

function createImageAltText(file: File): string {
  return file.name
    .replace(/\.[^.]+$/, '')
    .replace(/[-_]+/g, ' ')
    .trim();
}

function createUploadedImageSrc(file: File): string {
  const basename = file.name.trim() || 'image';
  const safeName = basename
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '');

  return `/uploads/${Date.now()}-${encodeURIComponent(safeName || 'image')}`;
}
