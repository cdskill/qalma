import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  output,
  effect,
} from '@angular/core';
import { NgIcon } from '@ng-icons/core';
import {
  BlockquotePlugin,
  BoldPlugin,
  HeadingsPlugin,
  HistoryPlugin,
  ItalicPlugin,
  ListsPlugin,
  UnderlinePlugin,
  QalmaCommand,
  QalmaContent,
  QalmaEditor,
  QalmaToolbar,
  createQalmaEditor,
} from '@qalma/editor';
import { DemoPaper } from './demo-paper';
import { Sample, wordCount } from './samples';

const plugins = {
  BlockquotePlugin,
  BoldPlugin,
  HeadingsPlugin,
  HistoryPlugin,
  ItalicPlugin,
  ListsPlugin,
  UnderlinePlugin,
};

@Component({
  selector: 'app-demo-editor',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DemoPaper,
    NgIcon,
    QalmaEditor,
    QalmaToolbar,
    QalmaCommand,
    QalmaContent,
  ],
  template: `
    <qalma-editor class="block" [editor]="editor()">
      <qalma-toolbar
        class="demo-toolbar"
        [label]="sample().label + ' formatting'"
      >
        @for (tool of sample().tools; track tool.command) {
          <button
            type="button"
            [qalmaCommand]="tool.command"
            [attr.aria-label]="tool.label"
            [title]="tool.label"
          >
            <ng-icon [name]="tool.icon" aria-hidden="true" size="16" />
          </button>
        }
        <span>{{ words() }} words</span>
      </qalma-toolbar>
      <app-demo-paper [label]="sample().label">
        <qalma-content class="block" />
      </app-demo-paper>
    </qalma-editor>
  `,
})
export class DemoEditor {
  readonly sample = input.required<Sample>();
  readonly htmlChange = output<string>();
  protected readonly editor = computed(() =>
    createQalmaEditor({
      content: this.sample().content,
      plugins: this.sample().plugins.map((name) => plugins[name]),
    }),
  );
  protected readonly words = computed(() => wordCount(this.editor().html()));

  constructor() {
    effect(() => this.htmlChange.emit(this.editor().html()));
  }
}
