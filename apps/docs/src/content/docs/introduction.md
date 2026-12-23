---
title: Using ProseMirror in Angular
description: See how Qalma connects ProseMirror to Angular components, signals and commands. Choose plugins and decide which parts of the editor UI to build yourself.
---

# Using ProseMirror in Angular with Qalma

Qalma is a headless rich text editor for Angular. [ProseMirror](https://prosemirror.net/)
manages the document, selection and editing history. Your Angular components
decide which tools people see and how those tools look.

## What does headless mean for a toolbar?

Suppose you need a comment box and an article editor in the same app.
Both can use bold and italic. The article editor also needs headings and lists.

- **Choose the document features.** Register `...TextFormattingKit` in both
  editors. Add `HeadingsPlugin` and `ListsPlugin` to the article editor.
- **Choose the controls.** Use a native button with `qalmaCommand="toggleBold"`
  in your [own toolbar](/docs/custom-toolbar), or start with the
  [optional UI Kit](/kit).
- **Read the result.** Bind `editor.html()` in your template to show the
  current HTML, or use the [Angular forms adapter](/docs/forms-integration)
  when the editor belongs to a form.

Try switching between **Article** and **Comment** in the [live editor](/).
The code next to the editor shows which plugins each example uses.

## What does Qalma add to ProseMirror?

With raw ProseMirror, your app creates the editor view and keeps the UI
in sync with document transactions. Qalma handles that connection through
an Angular controller.

```mermaid
flowchart TD
    app["Your Angular app · toolbar, menus, styling — you write"]
    qalma["Qalma · Angular mount, signals, plugins, commands"]
    pm["ProseMirror · document model, schema, transactions — the engine"]
    app --> qalma --> pm
    classDef accent fill:#8c5a2b,stroke:#8c5a2b,color:#ffffff;
    class qalma accent;
```

## What happens when you click Bold?

1. **The toolbar sends a command.** The `qalmaCommand` directive keeps the
   selection in the editor and asks the [controller](/docs/editor-controller)
   to run `toggleBold`.
2. **ProseMirror updates the document.** With text selected, the command
   adds or removes the bold mark. With a cursor, it changes the formatting
   for the next text you type.
3. **Angular updates the UI.** The toolbar reflects the active formatting.
   When the document changes, the `editor.html()` signal updates any preview
   bound to it.

For a custom control, use `editor.canExecute('toggleBold')` to decide when
to enable it and `editor.isCommandActive('toggleBold')` for its pressed
state. The [commands guide](/docs/commands) covers both checks.

## Where to go next

- [Installation](/docs/installation) — add `@qalma/editor` to your project.
- [Build a WYSIWYG editor in Angular](/docs/quick-start) with a toolbar and live HTML output.
- [Compare Angular rich text editors](/docs/comparison) before choosing an integration.
- [Plugins](/docs/plugins) — browse the full plugin reference.
- [Live Playground](/#playground) — try the editor right now, in your
  browser.
