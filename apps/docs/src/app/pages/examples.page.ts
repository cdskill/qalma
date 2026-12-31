import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
} from '@angular/core';
import { RouteMeta } from '@analogjs/router';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  lucideFileText,
  lucideGauge,
  lucideLayoutDashboard,
  lucideMail,
  lucideMessageSquare,
  lucideMessagesSquare,
  lucideStar,
} from '@ng-icons/lucide';
import { BrnTabsImports } from '@spartan-ng/brain/tabs';

import { AgUiChat } from '../examples/ag-ui-chat';
import { CodePanel } from '../examples/code-panel';
import { CommentBox } from '../examples/comment-box';
import { DocsHeader } from '../components/docs-header';
import { EXAMPLES, type ExampleId } from '../examples/examples-registry';
import { FormStates } from '../examples/form-states';
import { MailBox } from '../examples/mail-box';
import { MarkdownNotes } from '../examples/markdown-notes';
import { NotionDoc } from '../examples/notion-doc';
import { ProductReview } from '../examples/product-review';
import { QalmaEditorLoading } from '../components/qalma-editor-loading';

export const routeMeta: RouteMeta = {
  title: 'Angular rich text editor examples with code',
  meta: [
    {
      name: 'description',
      content:
        'Try seven Angular rich text editor examples and copy the TypeScript for each one. Edit a comment, compose an email or test validation in a reactive form.',
    },
  ],
};

/** Mount only the selected example and show its matching TypeScript recipe. */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-examples',
  imports: [
    BrnTabsImports,
    NgIcon,
    RouterLink,
    DocsHeader,
    CodePanel,
    AgUiChat,
    CommentBox,
    FormStates,
    MailBox,
    MarkdownNotes,
    NotionDoc,
    ProductReview,
    QalmaEditorLoading,
  ],
  providers: [
    provideIcons({
      lucideFileText,
      lucideGauge,
      lucideLayoutDashboard,
      lucideMail,
      lucideMessageSquare,
      lucideMessagesSquare,
      lucideStar,
    }),
  ],
  template: `
    <app-docs-header />

    <main class="mx-auto max-w-[84rem] px-4 pb-24 sm:px-6">
      <section class="pb-8 pt-12 text-center sm:pt-16">
        <p
          class="mb-3 text-xs font-semibold uppercase tracking-[0.12em] text-accent"
        >
          Live demos
        </p>
        <h1
          class="mx-auto max-w-2xl font-serif text-4xl font-medium leading-[1.1] tracking-tight sm:text-[2.75rem]"
        >
          Angular rich text editor examples
        </h1>
        <p
          class="mx-auto mt-4 max-w-xl text-base leading-relaxed text-muted-foreground"
        >
          Try a comment box, an email composer or a Markdown editor. Switch
          examples to see which plugins each one uses, then copy the TypeScript
          below the editor.
        </p>
      </section>

      @let currentId = activeId();
      @let currentExample = activeExample();

      <div
        brnTabs
        [brnTabs]="currentId"
        (brnTabsChange)="select($event)"
        class="lg:grid lg:grid-cols-[14rem_minmax(0,1fr)] lg:gap-10"
      >
        <div
          brnTabsList
          aria-label="Examples"
          class="mb-6 flex gap-2 overflow-x-auto pb-1 lg:mb-0 lg:flex-col lg:overflow-visible lg:pb-0 lg:sticky lg:top-20 lg:self-start"
        >
          @for (example of examples; track example.id) {
            <button
              [brnTabsTrigger]="example.id"
              type="button"
              class="group flex shrink-0 items-center gap-2.5 rounded-lg border px-3 py-2 text-left transition-colors lg:w-full"
              [class]="currentId === example.id ? activeTabClass : idleTabClass"
            >
              <ng-icon
                [name]="example.icon"
                class="shrink-0 text-base"
                [class.text-accent]="currentId === example.id"
                aria-hidden="true"
              />
              <span class="min-w-0">
                <span class="block text-sm font-medium">{{
                  example.title
                }}</span>
                <span
                  class="hidden truncate text-xs text-muted-foreground lg:block"
                  >{{ example.tagline }}</span
                >
              </span>
            </button>
          }
        </div>

        <section class="min-w-0">
          <div class="mb-3">
            <h2 class="font-serif text-xl font-medium tracking-tight">
              {{ currentExample.title }}
            </h2>
            <p class="text-sm text-muted-foreground">
              {{ currentExample.tagline }}
            </p>
          </div>

          <div class="min-w-0">
            @defer (on viewport; prefetch on idle) {
              @switch (currentId) {
                @case ('comment-box') {
                  <app-comment-box />
                }
                @case ('mail-box') {
                  <app-mail-box />
                }
                @case ('ag-ui-chat') {
                  <app-ag-ui-chat />
                }
                @case ('product-review') {
                  <app-product-review />
                }
                @case ('form-states') {
                  <app-form-states />
                }
                @case ('notion-doc') {
                  <app-notion-doc />
                }
                @case ('markdown-notes') {
                  <app-markdown-notes />
                }
              }
            } @placeholder {
              <app-qalma-editor-loading
                height="28.75rem"
                eyebrow="Example loading"
              >
                Qalma is getting dressed for this surface...
              </app-qalma-editor-loading>
            } @loading (minimum 300ms) {
              <app-qalma-editor-loading
                height="28.75rem"
                eyebrow="Example loading"
              >
                Qalma is getting dressed for this surface...
              </app-qalma-editor-loading>
            }
          </div>

          <app-code-panel
            class="mt-5 block"
            [code]="currentExample.recipe"
            [exampleId]="currentId"
          />
        </section>
      </div>
      <p class="mt-10 text-center text-sm text-muted-foreground">
        <a class="underline underline-offset-4" routerLink="/docs/quick-start"
          >Build your first editor</a
        >
        or
        <a
          class="underline underline-offset-4"
          routerLink="/docs/forms-integration"
          >connect it to Angular forms</a
        >.
      </p>
    </main>

    <footer
      class="border-t border-border/60 py-8 text-center text-sm text-muted-foreground"
    >
      <p>Qalma — the qalam for Angular. Built on ProseMirror.</p>
    </footer>
  `,
})
export default class ExamplesComponent {
  protected readonly examples = EXAMPLES;
  private readonly requested =
    inject(ActivatedRoute).snapshot.queryParamMap.get('example');
  protected readonly activeId = signal<ExampleId>(
    EXAMPLES.find((example) => example.id === this.requested)?.id ??
      EXAMPLES[0].id,
  );
  protected readonly activeExample = computed(
    () =>
      this.examples.find((example) => example.id === this.activeId()) ??
      this.examples[0],
  );

  protected readonly activeTabClass =
    'border-accent/40 bg-accent-subtle text-foreground';
  protected readonly idleTabClass =
    'border-transparent text-muted-foreground hover:border-border hover:bg-secondary hover:text-foreground';

  protected select(id: string | undefined): void {
    if (isExampleId(id)) {
      this.activeId.set(id);
    }
  }
}

function isExampleId(id: string | undefined): id is ExampleId {
  return EXAMPLES.some((example) => example.id === id);
}
