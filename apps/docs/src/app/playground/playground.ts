import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  computed,
  effect,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideLink } from '@ng-icons/lucide';
import {
  BlockquotePlugin,
  ClearFormattingPlugin,
  CodeBlockPlugin,
  ColorPlugin,
  DragHandlePlugin,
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
  QalmaContent,
  QalmaEditor,
  EditingPlugin,
  type QalmaEditTarget,
  SelectionPlugin,
  SlashCommandPlugin,
  SubscriptSuperscriptPlugin,
  TaskListPlugin,
  TextAlignPlugin,
  TextFormattingKit,
  TrailingParagraphPlugin,
  createQalmaEditor,
} from '@qalma/editor';
import { TablePlugin } from '@qalma/editor/table';
import {
  LinkPopover,
  LinkPopoverController,
  QalmaContextualToolbar,
  QalmaDragHandle,
  QalmaDragHandleDirective,
  QalmaLinkPopover,
  QalmaMentionMenu,
  QalmaMentionOption,
  QalmaSelectionToolbarDirective,
  QalmaSlashCommandMenu,
  QalmaSlashCommandOption,
  QalmaToolbarButton,
  TOOLBAR_BUTTON_CLASS,
  provideQalmaToolbarIcons,
} from '@qalma/kit';
import { BrnToggleGroupImports } from '@spartan-ng/brain/toggle-group';

import {
  PLAYGROUND_CODE_BLOCK_LANGUAGE_VALUES,
  PLAYGROUND_DEFAULT_CODE_BLOCK_LANGUAGE,
} from './code-block';
import { PlaygroundCodeHighlightPlugin } from './code-highlight-plugin';
import { PLAYGROUND_DEMO_CONTENT } from './demo-content';
import {
  PLAYGROUND_EXAMPLE_IMAGE_ALT,
  PLAYGROUND_EXAMPLE_IMAGE_SRC,
  PLAYGROUND_EXAMPLE_IMAGE_TITLE,
} from './image';
import {
  PlaygroundMentionController,
  createPlaygroundMentionSource,
} from './mention';
import { PlaygroundSlashCommandController } from './slash-command';
import { PlaygroundToolbar } from './toolbar';
import { TicketPlugin } from './ticket-block';
import { PosthogService } from '../services/posthog.service';

type PlaygroundOutputFormat = 'html' | 'json' | 'markdown';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ...BrnToggleGroupImports,
    NgIcon,
    QalmaContent,
    QalmaEditor,
    QalmaLinkPopover,
    QalmaContextualToolbar,
    QalmaDragHandle,
    QalmaDragHandleDirective,
    QalmaMentionMenu,
    QalmaSelectionToolbarDirective,
    QalmaSlashCommandMenu,
    QalmaToolbarButton,
    PlaygroundToolbar,
  ],
  providers: [provideQalmaToolbarIcons(), provideIcons({ lucideLink })],
  selector: 'app-playground',
  template: `
    <qalma-editor
      class="block overflow-hidden rounded-xl border border-border bg-card text-card-foreground shadow-sm"
      [editor]="editor"
    >
      <app-playground-toolbar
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

      <qalma-content
        #mentionSurface
        #dragHandle="qalmaDragHandle"
        #selectionToolbar="qalmaSelectionToolbar"
        class="block max-h-[56vh] overflow-y-auto p-5 [&_.ProseMirror]:mx-auto [&_.ProseMirror]:min-h-72 [&_.ProseMirror]:max-w-[61.5rem] [&_.ProseMirror]:break-words [&_.ProseMirror]:whitespace-pre-wrap [&_.ProseMirror]:outline-none"
        [qalmaDragHandle]="editor"
        [qalmaSelectionToolbar]="editor"
        (mouseover)="linkPopover.showPreview($event)"
        (mouseout)="linkPopover.scheduleHideFromEvent($event)"
        (focus)="
          linkPopover.showPreview($event);
          selectionToolbar.refresh();
          mentionController.refresh();
          slashCommandController.refresh()
        "
        (blur)="linkPopover.scheduleHideFromEvent($event)"
        (focusin)="linkPopover.showPreview($event)"
        (focusout)="linkPopover.scheduleHideFromEvent($event)"
        (click)="mentionController.refresh()"
      />

      <qalma-contextual-toolbar
        [placement]="selectionToolbar.placement()"
        (dismiss)="selectionToolbar.hide()"
      >
        <qalma-toolbar-button command="toggleBold" icon="lucideBold" label="Bold" />
        <qalma-toolbar-button
          command="toggleItalic"
          icon="lucideItalic"
          label="Italic"
        />
        <qalma-toolbar-button
          command="toggleInlineCode"
          icon="lucideCode"
          label="Inline code"
        />
        <qalma-toolbar-button
          command="toggleMonospace"
          icon="lucideLetterText"
          label="Monospace"
        />
        <span
          class="mx-0.5 h-5 w-px shrink-0 self-center bg-border"
          aria-hidden="true"
        ></span>
        <button
          type="button"
          [class]="toolbarButtonClass"
          [class.qalma-command-active]="linkActive()"
          [attr.aria-pressed]="linkActive()"
          [disabled]="!canSetLink()"
          (click)="showContextualLinkEditor($event, selectionToolbar)"
          title="Link"
          aria-label="Link"
        >
          <ng-icon class="text-[0.9rem]" name="lucideLink" aria-hidden="true" />
        </button>
      </qalma-contextual-toolbar>

      <qalma-drag-handle
        [editor]="editor"
        [handle]="dragHandle.handle()"
        [dropIndicator]="dragHandle.dropIndicator()"
        [draggedBlockHighlight]="dragHandle.draggedBlockHighlight()"
        (dragStart)="dragHandle.startDrag($event.event, $event.handle)"
        (dismiss)="dragHandle.hide()"
      />
    </qalma-editor>

    <details class="mt-3 rounded-xl border border-border p-3 text-sm">
      <summary class="cursor-pointer font-medium">Targeted edits</summary>
      <p class="my-2">
        Select text or place the caret, capture it, then edit elsewhere before
        applying a change.
      </p>
      <div
        class="flex flex-wrap items-center gap-2 [&_button]:cursor-pointer [&_button]:rounded-md [&_button]:border [&_button]:border-border [&_button]:px-3 [&_button]:py-1.5 [&_button:disabled]:opacity-50"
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
              class="min-w-0 flex-1 rounded-md border border-border bg-transparent px-2 py-1.5"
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
            @if (saved.text) {
              <button
                type="button"
                (click)="
                  applyTarget(
                    editor
                      .chain(saved)
                      .toggleItalic()
                      .setLink('/docs/targeted-edits')
                      .run()
                  )
                "
              >
                Toggle italic and link
              </button>
            } @else {
              <button
                type="button"
                (click)="
                  applyTarget(
                    editor
                      .chain(saved)
                      .insertTable({ rows: 2, columns: 2 })
                      .run()
                  )
                "
              >
                Insert 2 × 2 table
              </button>
            }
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

    @if (slashCommandController.open()) {
      <qalma-slash-command-menu
        [placement]="slashCommandController.placement()"
        [options]="slashCommandController.options()"
        [activeIndex]="slashCommandController.activeIndex()"
        (activate)="slashCommandController.setActiveIndex($event)"
        (pick)="onSlashCommandPick($event)"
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
        (pick)="onMentionPick($event)"
        (dismiss)="mentionController.hide()"
      />
    }

    <qalma-link-popover
      [popover]="linkPopover.popover()"
      [href]="linkPopover.href()"
      (hrefChange)="linkPopover.href.set($event)"
      (edit)="linkPopover.edit($event)"
      (save)="onLinkSave($event)"
      (remove)="linkPopover.remove($event)"
      (dismiss)="linkPopover.hide()"
      (keepOpen)="linkPopover.keepOpen()"
      (scheduleHide)="linkPopover.scheduleHide()"
    />

    <details class="group mt-3 rounded-xl border border-border bg-card">
      <summary
        class="flex cursor-pointer items-center justify-between px-4 py-2.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
      >
        Serialized output
        <span class="font-mono text-xs">{{ serializedOutput().length }} chars</span>
      </summary>
      <div class="border-t border-border px-4 pt-3">
        <brn-toggle-group
          type="single"
          [nullable]="false"
          [value]="outputFormat()"
          (valueChange)="onOutputFormatChange($event)"
          aria-label="Serialization format"
          class="inline-flex items-center gap-1 rounded-lg border border-border bg-muted/40 p-1"
        >
          @for (format of outputFormats; track format.value) {
            <button
              brnToggleGroupItem
              [value]="format.value"
              class="rounded-md px-2.5 py-1 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground data-[state=on]:bg-background data-[state=on]:text-foreground data-[state=on]:shadow-sm"
            >
              {{ format.label }}
            </button>
          }
        </brn-toggle-group>
      </div>
      <pre
        class="m-0 max-h-72 overflow-y-auto whitespace-pre-wrap break-words px-4 py-3 font-mono text-xs leading-5 text-muted-foreground [overflow-wrap:anywhere]"
      ><code>{{ serializedOutput() }}</code></pre>
    </details>
  `,
})
export class Playground {
  private readonly destroyRef = inject(DestroyRef);
  private readonly posthogService = inject(PosthogService);
  // `#mentionSurface` sits on the <qalma-content> component, so without an
  // explicit `read` the query resolves to the component instance (whose
  // `.nativeElement` is undefined). Read the host ElementRef instead.
  private readonly mentionSurface = viewChild.required<
    HTMLElement,
    ElementRef<HTMLElement>
  >('mentionSurface', { read: ElementRef });
  private readonly imageUpload =
    viewChild.required<ElementRef<HTMLInputElement>>('imageUpload');

  protected readonly editor = createQalmaEditor({
    content: PLAYGROUND_DEMO_CONTENT,
    plugins: [
      HeadingsPlugin,
      PlaceholderPlugin.configure({
        placeholder: 'Start writing…',
      }),
      TextAlignPlugin,
      ...TextFormattingKit,
      InlineCodePlugin,
      MonospacePlugin,
      DragHandlePlugin,
      EditingPlugin,
      SelectionPlugin,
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
      ListsPlugin,
      TaskListPlugin,
      BlockquotePlugin,
      TicketPlugin,
      HorizontalRulePlugin,
      TablePlugin,
      CodeBlockPlugin.configure({
        languages: PLAYGROUND_CODE_BLOCK_LANGUAGE_VALUES,
        defaultLanguage: PLAYGROUND_DEFAULT_CODE_BLOCK_LANGUAGE,
      }),
      HardBreakPlugin,
      ClearFormattingPlugin,
      TrailingParagraphPlugin,
      PlaygroundCodeHighlightPlugin,
      HistoryPlugin.configure({
        depth: 200,
        newGroupDelay: 750,
      }),
    ],
  });

  protected readonly outputFormats: readonly {
    value: PlaygroundOutputFormat;
    label: string;
  }[] = [
    { value: 'html', label: 'HTML' },
    { value: 'json', label: 'JSON' },
    { value: 'markdown', label: 'Markdown' },
  ];
  protected readonly outputFormat = signal<PlaygroundOutputFormat>('html');
  // Reads `editor.html()` so it recomputes on every edit, then renders the
  // currently selected format. JSON/Markdown are pulled fresh on each change.
  protected readonly serializedOutput = computed(() => {
    const html = this.editor.html();

    switch (this.outputFormat()) {
      case 'json':
        return JSON.stringify(this.editor.getJSON(), null, 2);
      case 'markdown':
        return this.editor.getMarkdown();
      default:
        return html;
    }
  });

  protected readonly linkPopover = new LinkPopoverController(this.editor);

  // Contextual toolbar is a slot; the link control is app logic (opens the link
  // popover) so its styling + editor-state reads live here, not in the kit.
  protected readonly toolbarButtonClass = TOOLBAR_BUTTON_CLASS;
  protected readonly canSetLink = computed(() =>
    this.editor.canExecute('setLink', 'https://angular.dev'),
  );
  protected readonly linkActive = computed(() =>
    this.editor.isCommandActive('setLink'),
  );

  protected readonly mentionController = new PlaygroundMentionController(
    this.editor,
    createPlaygroundMentionSource('lazy'),
  );
  protected readonly slashCommandController =
    new PlaygroundSlashCommandController(this.editor);
  private readonly imagePreviewUrls: string[] = [];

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
    effect(() => {
      this.editor.query('slashCommand');
      queueMicrotask(() => this.slashCommandController.refresh());
    });

    afterNextRender(() => {
      const surface = this.mentionSurface().nativeElement;
      const refreshMentions = () => this.mentionController.refresh();
      const handleMentionKeydown = (event: Event) =>
        this.mentionController.handleMentionKeydown(event);
      const refreshSlashCommands = () => this.slashCommandController.refresh();
      const handleSlashCommandKeydown = (event: Event) =>
        this.slashCommandController.handleSlashCommandKeydown(event);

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

  protected onOutputFormatChange(value: unknown): void {
    // `nullable=false` keeps a selection, so `value` is always a single format.
    if (value === 'html' || value === 'json' || value === 'markdown') {
      this.outputFormat.set(value);
    }
  }

  protected insertImageFromUrl(): void {
    const currentImage = this.editor.query('image');
    const src = window.prompt(
      'Image URL',
      currentImage?.src ?? PLAYGROUND_EXAMPLE_IMAGE_SRC,
    );

    if (!src) {
      return;
    }

    const alt = window.prompt(
      'Alt text',
      currentImage?.alt ?? PLAYGROUND_EXAMPLE_IMAGE_ALT,
    );
    const title =
      window.prompt(
        'Title',
        currentImage?.title ?? PLAYGROUND_EXAMPLE_IMAGE_TITLE,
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

    this.posthogService.posthog.capture('playground_image_inserted', {
      type: 'url',
    });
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

    const file = input.files?.item(0);

    if (!file || !file.type.startsWith('image/')) {
      return;
    }

    const previewSrc = URL.createObjectURL(file);

    this.imagePreviewUrls.push(previewSrc);
    this.editor.execute('insertImage', {
      src: createUploadedImageSrc(file),
      alt: createImageAltText(file),
      title: file.name,
      previewSrc,
    });

    this.posthogService.posthog.capture('playground_image_uploaded', {
      mime_type: file.type,
    });
  }

  protected onLinkSave(popover: LinkPopover): void {
    this.linkPopover.save(popover);
    this.posthogService.posthog.capture('playground_link_saved');
  }

  protected showContextualLinkEditor(
    event: MouseEvent,
    selectionToolbar: QalmaSelectionToolbarDirective,
  ): void {
    selectionToolbar.hide();
    this.linkPopover.showToolbarEditor(event);
  }

  protected onMentionPick(option: QalmaMentionOption): void {
    this.mentionController.insert(option);
    this.posthogService.posthog.capture('playground_mention_inserted');
  }

  protected onSlashCommandPick(option: QalmaSlashCommandOption): void {
    this.slashCommandController.insert(option);
    this.posthogService.posthog.capture('playground_slash_command_inserted', {
      command: option.command,
    });
  }

  private revokeImagePreviewUrls(): void {
    for (const url of this.imagePreviewUrls) {
      URL.revokeObjectURL(url);
    }

    this.imagePreviewUrls.length = 0;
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
