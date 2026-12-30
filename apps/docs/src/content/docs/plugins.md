---
title: Plugins
description: Browse the first-party Qalma plugins, kits, commands, and UI responsibilities.
---

# Plugins

Qalma features are opt-in. Add plugins to `createQalmaEditor({ plugins })` to
contribute schema, commands, command state, queries, shortcuts, or ProseMirror
behavior.

Plugins describe editing capability, not presentation. Toolbars, popovers,
menus, and styling remain consumer-owned Angular code.

## Authoring Essentials

`EssentialsKit` from `@qalma/editor/essentials` is a readonly, UI-free baseline
containing headings, common
marks, inline/code blocks, lists, blockquotes, links, history, paste rules,
hard breaks, clear formatting, and a trailing paragraph. Spread it when that
opinionated baseline fits; list plugins explicitly when your product needs a
smaller or differently configured schema.

| Plugin                  | What it adds                          | Commands                                                                                                         |
| ----------------------- | ------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `TextFormattingKit`     | Bold, italic, underline, strike marks | `toggleBold`, `toggleItalic`, `toggleUnderline`, `toggleStrike`                                                  |
| `InlineCodePlugin`      | Semantic inline code mark             | `toggleInlineCode`                                                                                               |
| `MonospacePlugin`       | Typography-only monospace mark        | `toggleMonospace`                                                                                                |
| `HeadingsPlugin`        | Paragraph and heading blocks          | `setParagraph`, `toggleHeading1` through configured heading levels                                               |
| `ListsPlugin`           | Bullet and ordered lists              | `toggleBulletList`, `toggleOrderedList`, `splitListItem`, `liftListItem`, `sinkListItem`                         |
| `TaskListPlugin`        | Checked and unchecked task lists      | `toggleTaskList`, `toggleTaskItemChecked`, `setTaskItemChecked`, `splitTaskItem`, `liftTaskItem`, `sinkTaskItem` |
| `BlockquotePlugin`      | Quote blocks                          | `toggleBlockquote`                                                                                               |
| `CodeBlockPlugin`       | Code blocks with language metadata    | `toggleCodeBlock`, `setCodeBlockLanguage`                                                                        |
| `HistoryPlugin`         | Undo and redo stack                   | `undo`, `redo`                                                                                                   |
| `ClearFormattingPlugin` | Mark and block cleanup                | `clearFormatting`                                                                                                |

## Rich Content

| Plugin               | What it adds                                          | Commands                                                                                      |
| -------------------- | ----------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| [`createAngularBlock`](/docs/angular-blocks) | Selectable cards with Angular controls | Typed insertion command derived from the name, e.g. `insertTicket` |
| `LinkPlugin`         | Links with protocol validation                        | `setLink`, `selectLink`, `unsetLink`                                                          |
| `ImagePlugin`        | Inline images with alt/title metadata                 | `insertImage`, `updateImage`, `removeImage`                                                   |
| `MentionPlugin`      | Inline mention nodes and trigger state                | `insertMention`                                                                               |
| `SlashCommandPlugin` | Slash trigger state for consumer-owned command menus  | `deleteSlashCommand`, `dismissSlashCommand`, `splitSlashCommandBlock`                         |
| `DragHandlePlugin`   | Block metadata and action commands for custom handles | `selectBlock`, `deleteBlock`, `duplicateBlock`, `moveBlockTo`, `moveBlockUp`, `moveBlockDown` |

## Styling And Layout

| Plugin                       | What it adds                             | Commands                                                                             |
| ---------------------------- | ---------------------------------------- | ------------------------------------------------------------------------------------ |
| `ColorPlugin`                | Text and background color marks          | `setTextColor`, `unsetTextColor`, `setBackgroundColor`, `unsetBackgroundColor`       |
| `HighlightPlugin`            | Highlight mark                           | `setHighlight`, `unsetHighlight`                                                     |
| `SubscriptSuperscriptPlugin` | Subscript and superscript marks          | `toggleSubscript`, `toggleSuperscript`                                               |
| `TextAlignPlugin`            | Alignment attributes on configured nodes | `setTextAlignLeft`, `setTextAlignCenter`, `setTextAlignRight`, `setTextAlignJustify` |

## Editing Behavior

| Plugin                    | What it adds                                             | Commands                                                                                |
| ------------------------- | -------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| [`EditingPlugin`](/docs/targeted-edits) | Literal text and HTML fragment edits | `insertText`, `replaceSelection`, `deleteSelection`, `insertContent` |
| `HardBreakPlugin`         | Inline hard breaks                                       | `insertHardBreak`                                                                       |
| `PasteRulesPlugin`        | Paste cleanup and autolink behavior                      | None                                                                                    |
| `PlaceholderPlugin`       | Placeholder decorations for empty documents              | None                                                                                    |
| `SelectionPlugin`         | Selection read model and update event for contextual UI  | None                                                                                    |
| `TrailingParagraphPlugin` | Ensures a final editable paragraph after terminal blocks | None                                                                                    |
| `CharacterCountPlugin`    | Character/word query and optional input limit            | None                                                                                    |
| `FileHandlerPlugin`       | Typed pasted/dropped file callbacks                      | None                                                                                    |
| `FindReplacePlugin`       | Headless search decorations and replacement              | `setFindQuery`, `findNext`, `findPrevious`, `replaceCurrent`, `replaceAll`, `clearFind` |
| `UniqueIdPlugin`          | Stable IDs on configured schema nodes                    | None                                                                                    |

## Configurable Plugins

Configurable plugins expose `.configure(options)` and return a new plugin
instance. The base plugin is not mutated.

```typescript
const editor = createQalmaEditor({
  plugins: [HeadingsPlugin.configure({ levels: [1, 2, 3] }), PlaceholderPlugin.configure({ placeholder: 'Start writing...' }), SlashCommandPlugin.configure({ trigger: '/' })],
});
```

Use the dedicated plugin pages for integration details such as public queries,
DOM events, keyboard behavior, and consumer-owned overlays.
