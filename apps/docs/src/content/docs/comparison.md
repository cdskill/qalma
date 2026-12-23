---
title: Angular rich text editors compared
description: Compare Qalma, Tiptap, ngx-editor, Quill and ProseMirror for Angular projects. Check toolbar design, forms, document storage and extension requirements.
---

# Choosing a rich text editor for Angular

Start with a field from your app. A support reply might need a small toolbar
and a required validator. A document editor might need custom blocks and a
way to reopen years of saved content. Those requirements lead to different
choices.

| Editor | When to try it |
| --- | --- |
| [Qalma](/docs/quick-start) | You build the UI in Angular 21 or 22 templates and read editor state through signals. |
| [Tiptap](https://tiptap.dev/docs/editor/getting-started/overview) | You want to share extensions across frameworks or already use Tiptap. |
| [ngx-editor](https://sibiraj-s.github.io/ngx-editor/menu/) | You want an Angular editor with a built-in menu that accepts custom controls. |
| [Quill](https://quilljs.com/docs/delta) | Your app already stores documents as Quill Deltas and needs to preserve embedded content. |
| [ProseMirror](https://prosemirror.net/docs/guide/) | You need direct access to the schema and transactions and can maintain the Angular integration. |

## Is Qalma a Tiptap alternative for Angular?

Both use ProseMirror. The choice depends on what you want to reuse.
If your team depends on a [Tiptap extension](https://tiptap.dev/docs/editor/core-concepts/extensions),
check its behavior against the [Qalma plugin list](/docs/plugins) before
switching. A Tiptap extension cannot be registered directly as a Qalma plugin.

If you already have Angular buttons and menus, try connecting one button to
`qalmaCommand="toggleBold"` in a [custom toolbar](/docs/custom-toolbar).
Select some bold text, move the cursor into plain text and check that the
button reflects both states. This tests how well the editor fits your UI.

## Try the same task in each editor

1. **Validate a required field.** Clear the text, leave the editor and reset
   the form. Check the HTML value and the touched state. Qalma's
   [forms adapter](/docs/forms-integration) maps an empty document to `''`.
2. **Reopen a saved document.** Use a copy of a real document with a heading,
   a link and a nested list. Save it, reload it and compare the structure.
   Check the [supported formats](/docs/content) before migrating stored data.
3. **Measure the features you need.** Compare builds with the same toolbar
   and plugins. The [bundle size benchmark](/docs/bundle-size) measures
   Qalma's optional UI Kit separately from the editor.

Try the [Angular editor examples](/examples) to see how a comment box,
a reactive form and a block editor use different sets of plugins.
