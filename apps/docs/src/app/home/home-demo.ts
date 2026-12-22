import {
  ChangeDetectionStrategy,
  Component,
  computed,
  signal,
} from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  lucideFileText,
  lucideMail,
  lucideCodeXml,
  lucideMessageSquare,
  lucideBold,
  lucideItalic,
  lucideUnderline,
  lucideHeading2,
  lucideList,
  lucideTextQuote,
  lucideUndo2,
  lucideRedo2,
} from '@ng-icons/lucide';

import { DocsCopyButton } from '../components/docs-copy-button';
import { DemoEditor } from './demo-editor';
import { DemoPaper } from './demo-paper';
import {
  editorCode,
  highlightExample,
  samples,
  templateCode,
  wordCount,
} from './samples';

@Component({
  selector: 'app-home-demo',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgIcon, DocsCopyButton, DemoEditor, DemoPaper],
  providers: [
    provideIcons({
      lucideFileText,
      lucideMail,
      lucideMessageSquare,
      lucideCodeXml,
      lucideBold,
      lucideItalic,
      lucideUnderline,
      lucideHeading2,
      lucideList,
      lucideTextQuote,
      lucideUndo2,
      lucideRedo2,
    }),
  ],
  styleUrl: './home-demo.css',
  host: { id: 'examples' },
  template: `
    <div class="options" role="group" aria-label="Editor examples">
      @for (example of examples; track example.sample.label; let i = $index) {
        <button
          type="button"
          [attr.aria-pressed]="active() === i"
          (click)="active.set(i)"
        >
          <ng-icon [name]="example.sample.icon" aria-hidden="true" size="16" />
          {{ example.sample.label }}
        </button>
      }
      <button
        type="button"
        class="source"
        [class.toggled]="toggled()"
        (click)="toggleCode()"
      >
        <ng-icon name="lucideCodeXml" aria-hidden="true" size="16" />
        <span>{{ toggled() ? 'Show code' : 'Hide code' }}</span>
        <small>{{ toggled() ? 'Editor' : 'Code' }}</small>
      </button>
    </div>
    <div class="split" [class.toggled]="toggled()">
      <div class="editors">
        @for (example of examples; track example.sample.label; let i = $index) {
          <div [hidden]="active() !== i" class="editor">
            @defer (on viewport) {
              <app-demo-editor
                [sample]="example.sample"
                (htmlChange)="example.html.set($event)"
              />
            } @placeholder {
              <div aria-busy="true">
                <div class="demo-toolbar" aria-hidden="true">
                  @for (tool of example.sample.tools; track tool.command) {
                    <button
                      type="button"
                      disabled
                      [attr.aria-label]="tool.label"
                    >
                      <ng-icon [name]="tool.icon" size="16" />
                    </button>
                  }
                  <span>{{ example.words }} words</span>
                </div>
                <app-demo-paper [label]="example.sample.label">
                  <div
                    class="preview-text"
                    [innerHTML]="example.sample.content"
                  ></div>
                </app-demo-paper>
              </div>
            } @error {
              <p role="alert" class="p-6">
                The editor could not load. Reload the page to try again.
              </p>
            }
          </div>
        }
      </div>
      <aside aria-label="Example source">
        <div class="files" role="group" aria-label="Code view">
          @for (name of files; track name) {
            <button
              type="button"
              [attr.aria-pressed]="file() === name"
              (click)="file.set(name)"
            >
              {{ name }}
            </button>
          }
          <app-docs-copy-button [text]="source()" label="Copy code" />
        </div>
        <pre
          tabindex="0"
          aria-label="Example code"
          [class.output]="file() === 'Output'"
        >@if (file()==='Output') {<code>{{ source() }}</code>} @else {@for (line of lines();track $index) {<span class="line">@for (token of line;track $index) {<span [class]="token.kind">{{token.text}}</span>}</span>}}</pre>
      </aside>
    </div>
  `,
})
export class HomeDemo {
  protected readonly examples = samples.map((sample) => ({
    sample,
    html: signal<string>(sample.content),
    words: wordCount(sample.content),
  }));
  protected readonly active = signal(0);
  protected readonly toggled = signal(false);
  protected readonly files = ['editor.ts', 'template.html', 'Output'] as const;
  protected readonly file = signal<(typeof this.files)[number]>('editor.ts');
  protected readonly source = computed(() => {
    const { sample, html } = this.examples[this.active()];
    switch (this.file()) {
      case 'editor.ts':
        return editorCode(sample);
      case 'template.html':
        return templateCode(sample);
      case 'Output':
        return html();
    }
  });
  protected readonly lines = computed(() => highlightExample(this.source()));
  protected toggleCode(): void {
    this.toggled.update((value) => !value);
  }
}
