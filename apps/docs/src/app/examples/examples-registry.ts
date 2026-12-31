import agUiChatSource from './ag-ui-chat.ts?raw';
import localAgentSource from './example-agent.ts?raw';

/**
 * Metadata for every example on the `/examples` page. The page renders the live
 * demo via `@switch` (one editor mounted at a time) and feeds `recipe` to the
 * code panel. Add an entry here + a `@case` in the page to grow the showcase.
 */
export type ExampleId =
  | 'ag-ui-chat'
  | 'comment-box'
  | 'mail-box'
  | 'product-review'
  | 'form-states'
  | 'notion-doc'
  | 'markdown-notes';

export interface ExampleMeta {
  readonly id: ExampleId;
  readonly title: string;
  readonly tagline: string;
  /** ng-icon (lucide) name, provided by the page. */
  readonly icon: string;
  readonly recipe: string;
}

const COMMENT_BOX_RECIPE = `import {
  createQalmaEditor,
  TextFormattingKit,
  InlineCodePlugin,
  LinkPlugin,
  ListsPlugin,
  MentionPlugin,
  PlaceholderPlugin,
  HardBreakPlugin,
  PasteRulesPlugin,
  HistoryPlugin,
} from '@qalma/editor';

// A comment box = the editor with a small, focused plugin subset.
const editor = createQalmaEditor({
  plugins: [
    ...TextFormattingKit,          // bold, italic, strike, underline
    InlineCodePlugin,
    LinkPlugin,
    ListsPlugin,
    MentionPlugin.configure({ trigger: '@' }),
    PlaceholderPlugin.configure({ placeholder: 'Write a comment…' }),
    HardBreakPlugin,
    PasteRulesPlugin,
    HistoryPlugin,
  ],
});

// A compact toolbar binds buttons to commands declaratively:
// <qalma-editor [editor]="editor">
//   <qalma-toolbar>
//     <button qalmaCommand="toggleBold">B</button>
//     <button qalmaCommand="toggleItalic">I</button>
//     <button qalmaCommand="toggleInlineCode">‹›</button>
//     <button qalmaCommand="toggleBulletList">•</button>
//   </qalma-toolbar>
//   <qalma-content />
// </qalma-editor>`;

const MAIL_BOX_RECIPE = `import { connectQalmaAgent, rewriteTextTool } from '@qalma/editor/ai';
import {
  createQalmaEditor,
  EditingPlugin,
  SelectionPlugin,
  TextFormattingKit,
  LinkPlugin,
  ListsPlugin,
  TextAlignPlugin,
  HorizontalRulePlugin,
  HardBreakPlugin,
  PasteRulesPlugin,
  PlaceholderPlugin,
  HistoryPlugin,
} from '@qalma/editor';

// An email composer: the formatting an email actually needs.
const editor = createQalmaEditor({
  plugins: [
    EditingPlugin,
    SelectionPlugin,
    ...TextFormattingKit,          // bold, italic, underline, strike
    LinkPlugin,
    ListsPlugin,
    TextAlignPlugin,               // left / center / right
    HorizontalRulePlugin,          // signature divider
    HardBreakPlugin,
    PasteRulesPlugin,
    PlaceholderPlugin.configure({ placeholder: 'Write your message…' }),
    HistoryPlugin,
  ],
});

const assistant = connectQalmaAgent({
  editor,
  tools: [rewriteTextTool()],
  run: draftMail,
});

// After selecting text in a mounted editor:
// await assistant.propose('Warm up');
// The app can render assistant.text() and assistant.changes().
// assistant.accept() or assistant.reject()
// Call assistant.destroy() when the component is destroyed.

${localAgentSource}`;

const PRODUCT_REVIEW_RECIPE = `import { computed, signal } from '@angular/core';
import { form } from '@angular/forms/signals';
import {
  createQalmaEditor,
  TextFormattingKit,
  LinkPlugin,
  ListsPlugin,
  PlaceholderPlugin,
  HardBreakPlugin,
  PasteRulesPlugin,
  HistoryPlugin,
} from '@qalma/editor';

type ReviewRating = '0' | '1' | '2' | '3' | '4' | '5';

// The editor is just one field — the rating and headline stay in
// an Angular Signal Form that your product UI owns.
const reviewModel = signal({
  rating: '0' as ReviewRating,
  headline: '',
});
const reviewForm = form(reviewModel);

const editor = createQalmaEditor({
  plugins: [
    ...TextFormattingKit,
    LinkPlugin,
    ListsPlugin,
    PlaceholderPlugin.configure({ placeholder: 'Share your experience…' }),
    HardBreakPlugin,
    PasteRulesPlugin,
    HistoryPlugin,
  ],
});

const canSubmit = computed(
  () => reviewForm.rating().value() !== '0' && editor.html() !== '<p></p>',
);

function submit() {
  const { rating, headline } = reviewModel();

  return {
    rating: Number(rating),
    headline: headline.trim() || 'My review',
    body: editor.html(),
  };
}`;

const FORM_STATES_RECIPE = `import { Component, computed, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import {
  FormControl,
  ReactiveFormsModule,
  Validators,
  type ValidatorFn,
} from '@angular/forms';
import {
  createQalmaEditor,
  QalmaContent,
  QalmaEditor,
  TextFormattingKit,
} from '@qalma/editor';
// The forms adapter lives in a secondary entry point — import it
// only where you bind the editor to a form control.
import { QalmaControlValueAccessor } from '@qalma/editor/forms';

@Component({
  selector: 'app-form-states',
  imports: [
    ReactiveFormsModule,
    QalmaControlValueAccessor,
    QalmaEditor,
    QalmaContent,
  ],
  template: \`
    <qalma-editor [editor]="editor" [formControl]="body">
      <qalma-content />
    </qalma-editor>
  \`,
})
export class FormStates {
  // An empty editor normalizes to '' through the adapter, so the
  // standard Validators.required just works with rich text.
  readonly body = new FormControl('', {
    nonNullable: true,
    validators: [Validators.required],
  });

  readonly editor = createQalmaEditor({ plugins: [...TextFormattingKit] });

  // AbstractControl.events ticks on value / status / touched / pristine
  // changes — bridge it to a signal so an OnPush view tracks live state.
  private readonly events = toSignal(this.body.events);
  readonly state = computed(() => {
    this.events();

    return {
      status: this.body.status, // VALID | INVALID | DISABLED
      touched: this.body.touched,
      dirty: this.body.dirty,
      errors: this.body.errors,
    };
  });

  // Toggle validators at runtime, then revalidate.
  setValidators(validators: ValidatorFn[]) {
    this.body.setValidators(validators);
    this.body.updateValueAndValidity();
  }

  reset() {
    this.body.reset(''); // -> writeValue('') -> editor shows an empty paragraph
  }
}`;

const NOTION_DOC_RECIPE = `import { connectQalmaAgent, toggleMarkTool, linkTool, blockquoteTool, tableTool } from '@qalma/editor/ai';
import {
  createQalmaEditor,
  EditingPlugin,
  HeadingsPlugin,
  TextFormattingKit,
  InlineCodePlugin,
  LinkPlugin,
  ListsPlugin,
  TaskListPlugin,
  BlockquotePlugin,
  HorizontalRulePlugin,
  CodeBlockPlugin,
  SlashCommandPlugin,
  DragHandlePlugin,
  SelectionPlugin,
  HardBreakPlugin,
  PasteRulesPlugin,
  PlaceholderPlugin,
  HistoryPlugin,
  TrailingParagraphPlugin,
} from '@qalma/editor';
import { TablePlugin } from '@qalma/editor/table';

// No toolbar — composition happens through a slash menu and a drag handle.
const editor = createQalmaEditor({
  plugins: [
    EditingPlugin,
    HeadingsPlugin,
    ...TextFormattingKit,
    InlineCodePlugin,
    LinkPlugin,
    ListsPlugin,
    TaskListPlugin,
    BlockquotePlugin,
    HorizontalRulePlugin,
    TablePlugin,
    CodeBlockPlugin,
    SlashCommandPlugin,   // type "/" to insert blocks
    DragHandlePlugin,     // drag blocks by the left handle
    SelectionPlugin,
    HardBreakPlugin,
    PasteRulesPlugin,
    PlaceholderPlugin.configure({ placeholder: "Type '/' for blocks…" }),
    HistoryPlugin,
    TrailingParagraphPlugin,
  ],
});

const assistant = connectQalmaAgent({
  editor,
  tools: [toggleMarkTool('bold'), linkTool(), blockquoteTool(), tableTool()],
  run: organizeBlocks,
});

// After selecting text in a mounted editor:
// await assistant.propose('Make table');
// The app can render assistant.text() and assistant.changes().
// assistant.accept() or assistant.reject()
// Call assistant.destroy() when the component is destroyed.

${localAgentSource}`;

const MARKDOWN_NOTES_RECIPE = `import {
  createQalmaEditor,
  HeadingsPlugin,
  ListsPlugin,
  TaskListPlugin,
  BlockquotePlugin,
  CodeBlockPlugin,
  HorizontalRulePlugin,
  TextFormattingKit,
  InlineCodePlugin,
  LinkPlugin,
  HardBreakPlugin,
  PasteRulesPlugin,
  PlaceholderPlugin,
  HistoryPlugin,
  TrailingParagraphPlugin,
} from '@qalma/editor';

// Plugins ship Markdown input rules by default: typing '# ', '- ', '> '
// or **bold** transforms live as you type.
const editor = createQalmaEditor({
  plugins: [
    HeadingsPlugin,
    ListsPlugin,
    TaskListPlugin,
    BlockquotePlugin,
    CodeBlockPlugin,
    HorizontalRulePlugin,
    ...TextFormattingKit,
    InlineCodePlugin,
    LinkPlugin,
    HardBreakPlugin,
    PasteRulesPlugin,
    PlaceholderPlugin.configure({ placeholder: 'Start typing Markdown…' }),
    HistoryPlugin,
    TrailingParagraphPlugin,
  ],
});

// The vendored serializer round-trips straight back to Markdown:
const md = editor.getMarkdown();`;

export const EXAMPLES: readonly ExampleMeta[] = [
  {
    id: 'comment-box',
    title: 'Comment box',
    tagline: 'Compact toolbar, @mentions',
    icon: 'lucideMessageSquare',
    recipe: COMMENT_BOX_RECIPE,
  },
  {
    id: 'mail-box',
    title: 'Email composer',
    tagline: 'Streaming suggestions',
    icon: 'lucideMail',
    recipe: MAIL_BOX_RECIPE,
  },
  {
    id: 'ag-ui-chat',
    title: 'AG-UI chat',
    tagline: 'Open a draft and edit it',
    icon: 'lucideMessagesSquare',
    recipe: agUiChatSource,
  },
  {
    id: 'product-review',
    title: 'Product review',
    tagline: 'Editor inside a form',
    icon: 'lucideStar',
    recipe: PRODUCT_REVIEW_RECIPE,
  },
  {
    id: 'form-states',
    title: 'Form states',
    tagline: 'Reactive forms adapter, live validation',
    icon: 'lucideGauge',
    recipe: FORM_STATES_RECIPE,
  },
  {
    id: 'notion-doc',
    title: 'Block document',
    tagline: 'Tables and agent tools',
    icon: 'lucideLayoutDashboard',
    recipe: NOTION_DOC_RECIPE,
  },
  {
    id: 'markdown-notes',
    title: 'Markdown notes',
    tagline: 'Input rules, live output',
    icon: 'lucideFileText',
    recipe: MARKDOWN_NOTES_RECIPE,
  },
];
