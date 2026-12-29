---
title: Changelog
description: Release notes for @qalma/editor, generated from libs/editor/CHANGELOG.md.
---

# Changelog

This page mirrors the canonical package changelog at
`libs/editor/CHANGELOG.md`. It is regenerated from that file on every release —
do not edit it by hand.

## 2.0.0 (2026-12-30)

### Migration from 1.x

- Inferred controllers check command names, arguments and query results against the installed plugins. Calls that TypeScript accepted in 1.x can now fail to compile. See [#66](https://github.com/cdskill/qalma/pull/66).
- For a fixed plugin list, keep the inferred controller type. Use `editor.query('link')` to obtain `LinkState | null` and omit the extra argument on toggles such as `editor.execute('toggleBold')`. Declare reusable link values with `satisfies LinkCommandValue` to preserve the literal target.
- For a toolbar that receives arbitrary names and supplies its own result types, accept a plain `QalmaEditorController` and keep calls such as `editor.query<LinkState>(name)`. Validate values from dynamic controls at runtime.
- The stored document format is unchanged. Angular 21 and 22 remain supported.

### Command composition

Use `editor.chain().focus().toggleBold().setLink('/docs').run()` to apply both commands to the selection in one edit. A rejected step discards the staged changes. With `HistoryPlugin`, undo reverses the action separately from adjacent typing. Use `execute()` for commands that depend on the live view, plugin state or transaction metadata. See [#67](https://github.com/cdskill/qalma/pull/67).

### Document reliability

Saving and restoring documents now use consistent node, mark, depth and text limits. Supported tables and images survive HTML paste, and `qalma-paste-loss` reports replacements when content falls back to text. See [#65](https://github.com/cdskill/qalma/pull/65).

## 1.0.1 (2026-12-22)

- Raised the minimum versions of several ProseMirror packages, `marked` and `tslib` to match the versions tested with Qalma. The public API and Angular 21 and 22 support are unchanged.
- Fixed startup errors in the docs playground and improved mention menu positioning in Firefox and WebKit. See [#60](https://github.com/cdskill/qalma/pull/60).

## 1.0.0 (2026-10-19)

This was a version bump only for editor to align it with other projects, there were no code changes.

## 0.6.0 (2026-09-17)

### 🚀 Features

- **repo:** expand editor plugins and harden content handling ([#26](https://github.com/cdskill/qalma/pull/26))
- **docs:** add Pagefind static search to docs site ([#25](https://github.com/cdskill/qalma/pull/25))

## 0.5.0 (2026-07-09)

This was a version bump only for editor to align it with other projects, there were no code changes.

## 0.4.0 (2026-07-08)

This was a version bump only for editor to align it with other projects, there were no code changes.

## 0.3.0 (2026-07-07)

### 🚀 Features

- **kit:** publishing necessary stuff for kit ([ddc10f1](https://github.com/cdskill/qalma/commit/ddc10f1))

## 0.2.0 (2026-07-07)

### 🚀 Features

- add Qalma UI Kit documentation and release setup ([#24](https://github.com/cdskill/qalma/pull/24))
- **release:** publish qalma skills package ([#23](https://github.com/cdskill/qalma/pull/23))
- **editor:** add monospace text formatting ([#21](https://github.com/cdskill/qalma/pull/21))
- **editor:** add Angular forms adapter ([a1b498f](https://github.com/cdskill/qalma/commit/a1b498f))
- **repo:** ci templates, contributing how to, script for beta release ([47cb9d6](https://github.com/cdskill/qalma/commit/47cb9d6))
- **editor:** add JSON and Markdown serializers ([e6e173c](https://github.com/cdskill/qalma/commit/e6e173c))
- **editor:** add drag handle plugin ([182a43c](https://github.com/cdskill/qalma/commit/182a43c))
- **editor:** add selection state plugin ([b9c2672](https://github.com/cdskill/qalma/commit/b9c2672))
- **editor:** add inline code plugin ([594ea74](https://github.com/cdskill/qalma/commit/594ea74))
- **editor:** add markdown input rule to code block ([9861d81](https://github.com/cdskill/qalma/commit/9861d81))
- **editor:** add markdown input rules to lists and blockquote ([804a6c5](https://github.com/cdskill/qalma/commit/804a6c5))
- **editor:** add table plugin ([f08ff42](https://github.com/cdskill/qalma/commit/f08ff42))
- **editor:** add horizontal rule plugin ([4d2101e](https://github.com/cdskill/qalma/commit/4d2101e))
- **editor:** add markdown input rules to headings plugin ([f8d5b0e](https://github.com/cdskill/qalma/commit/f8d5b0e))
- **editor:** link plugin no longer invoke window but instead expose onClick handler ([a55bef9](https://github.com/cdskill/qalma/commit/a55bef9))
- **repo:** add task list plugin ([8361f4b](https://github.com/cdskill/qalma/commit/8361f4b))
- **docs:** add qalma brand mark ([dcba972](https://github.com/cdskill/qalma/commit/dcba972))
- **editor:** add slash command plugin ([1bdbbac](https://github.com/cdskill/qalma/commit/1bdbbac))
- **docs:** cookieless PostHog analytics (SSR-safe) ([a028094](https://github.com/cdskill/qalma/commit/a028094))
- **seo:** GSC verification, robots.txt, IndexNow on deploy ([f0b2686](https://github.com/cdskill/qalma/commit/f0b2686))
- **docs:** add S3+CloudFront infra (Terraform) and CI deploy workflow ([6728e57](https://github.com/cdskill/qalma/commit/6728e57))
- **docs:** enable zoneless change detection + register Angular CLI MCP ([3290508](https://github.com/cdskill/qalma/commit/3290508))
- **docs:** add Analog docs app in SSG mode + sync-doc skill ([1a3e579](https://github.com/cdskill/qalma/commit/1a3e579))
- ⚠️  **editor:** rename public api to qalma ([17e7ff3](https://github.com/cdskill/qalma/commit/17e7ff3))
- **editor:** add image plugin ([2963fa3](https://github.com/cdskill/qalma/commit/2963fa3))
- **editor:** add headless mention plugin ([7ab9ea2](https://github.com/cdskill/qalma/commit/7ab9ea2))
- **plugins:** add paste rules plugin ([71a0c51](https://github.com/cdskill/qalma/commit/71a0c51))
- **editor:** add subscript superscript plugin ([23316d4](https://github.com/cdskill/qalma/commit/23316d4))
- **editor:** add trailing paragraph plugin ([0fb7a66](https://github.com/cdskill/qalma/commit/0fb7a66))
- **editor:** add placeholder plugin ([71897d7](https://github.com/cdskill/qalma/commit/71897d7))
- **editor:** add highlight plugin ([27f6720](https://github.com/cdskill/qalma/commit/27f6720))
- **editor:** add color plugin ([ba5e568](https://github.com/cdskill/qalma/commit/ba5e568))
- **editor:** add text alignment plugin ([d2ad48b](https://github.com/cdskill/qalma/commit/d2ad48b))
- **editor:** add hard break plugin ([d18edbe](https://github.com/cdskill/qalma/commit/d18edbe))
- **editor:** add clear formatting plugin ([fa6cf1a](https://github.com/cdskill/qalma/commit/fa6cf1a))
- **editor:** add code block plugin ([3c7efb4](https://github.com/cdskill/qalma/commit/3c7efb4))
- **editor:** add blockquote plugin ([32d1d9e](https://github.com/cdskill/qalma/commit/32d1d9e))
- **editor:** add headings and lists plugins ([1e25877](https://github.com/cdskill/qalma/commit/1e25877))
- **editor:** add headless link plugin ([7cad9b3](https://github.com/cdskill/qalma/commit/7cad9b3))
- **editor:** add headless plugin-based ProseMirror foundation ([b4aa486](https://github.com/cdskill/qalma/commit/b4aa486))

### 🩹 Fixes

- **editor:** prevent Safari slash command crash ([#20](https://github.com/cdskill/qalma/pull/20))
- **editor:** preserve pre-mount empty checks ([b22100b](https://github.com/cdskill/qalma/commit/b22100b))
- **release:** align beta release guidance ([834a908](https://github.com/cdskill/qalma/commit/834a908))
- **editor:** give task list checkboxes an accessible name ([ddf5e5b](https://github.com/cdskill/qalma/commit/ddf5e5b))
- **editor:** expose commandStates for unset color commands ([4a3225b](https://github.com/cdskill/qalma/commit/4a3225b))
- ⚠️  **editor:** move placeholder rendering into PlaceholderPlugin ([dbf254b](https://github.com/cdskill/qalma/commit/dbf254b))
- ⚠️  **editor:** make image node inline and validate insertion via schema ([767dd90](https://github.com/cdskill/qalma/commit/767dd90))
- **editor:** defer content mount until browser render ([f168213](https://github.com/cdskill/qalma/commit/f168213))

### 🔥 Performance

- **repo:** reduce default editor bundle size ([#19](https://github.com/cdskill/qalma/pull/19))

### ⚠️  Breaking Changes

- **editor:** move placeholder rendering into PlaceholderPlugin  ([dbf254b](https://github.com/cdskill/qalma/commit/dbf254b))
  remove QalmaEditorOptions.placeholder,
  QalmaEditorController.placeholder, and setPlaceholder().
- **editor:** make image node inline and validate insertion via schema  ([767dd90](https://github.com/cdskill/qalma/commit/767dd90))
  the image node is now inline; documents serialized
  with a top-level <img> will be re-wrapped in a paragraph on parse.
- **editor:** rename public api to qalma  ([17e7ff3](https://github.com/cdskill/qalma/commit/17e7ff3))
  public editor APIs, selectors, CSS hooks, mention attributes, and command directives now use Qalma names.

## 0.1.0-beta.4 (2026-06-26)

### 🚀 Features

- **editor:** add monospace text formatting plugin ([8663e71](https://github.com/cdskill/qalma/commit/8663e71))

## 0.1.0-beta.3 (2026-06-25)

### 🩹 Fixes

- **editor:** prevent Safari slash command crash ([#20](https://github.com/cdskill/qalma/pull/20))

## 0.1.0-beta.2 (2026-06-24)

### 🔥 Performance

- **repo:** reduce default editor bundle size ([#19](https://github.com/cdskill/qalma/pull/19))

## 0.1.0-beta.1 (2026-06-23)

### 🚀 Features

- **editor:** add Angular forms adapter ([a1b498f](https://github.com/cdskill/qalma/commit/a1b498f))

### 🩹 Fixes

- **editor:** preserve pre-mount empty checks ([b22100b](https://github.com/cdskill/qalma/commit/b22100b))

## 0.1.0-beta.0 (2026-06-21)

### 🚀 Features

- **repo:** ci templates, contributing how to, script for beta release ([47cb9d6](https://github.com/cdskill/qalma/commit/47cb9d6))
- **editor:** add JSON and Markdown serializers ([e6e173c](https://github.com/cdskill/qalma/commit/e6e173c))
- **editor:** add drag handle plugin ([182a43c](https://github.com/cdskill/qalma/commit/182a43c))
- **editor:** add selection state plugin ([b9c2672](https://github.com/cdskill/qalma/commit/b9c2672))
- **editor:** add inline code plugin ([594ea74](https://github.com/cdskill/qalma/commit/594ea74))
- **editor:** add markdown input rule to code block ([9861d81](https://github.com/cdskill/qalma/commit/9861d81))
- **editor:** add markdown input rules to lists and blockquote ([804a6c5](https://github.com/cdskill/qalma/commit/804a6c5))
- **editor:** add table plugin ([f08ff42](https://github.com/cdskill/qalma/commit/f08ff42))
- **editor:** add horizontal rule plugin ([4d2101e](https://github.com/cdskill/qalma/commit/4d2101e))
- **editor:** add markdown input rules to headings plugin ([f8d5b0e](https://github.com/cdskill/qalma/commit/f8d5b0e))
- **editor:** link plugin no longer invoke window but instead expose onClick handler ([a55bef9](https://github.com/cdskill/qalma/commit/a55bef9))
- **repo:** add task list plugin ([8361f4b](https://github.com/cdskill/qalma/commit/8361f4b))
- **docs:** add qalma brand mark ([dcba972](https://github.com/cdskill/qalma/commit/dcba972))
- **editor:** add slash command plugin ([1bdbbac](https://github.com/cdskill/qalma/commit/1bdbbac))
- **docs:** cookieless PostHog analytics (SSR-safe) ([a028094](https://github.com/cdskill/qalma/commit/a028094))
- **seo:** GSC verification, robots.txt, IndexNow on deploy ([f0b2686](https://github.com/cdskill/qalma/commit/f0b2686))
- **docs:** add S3+CloudFront infra (Terraform) and CI deploy workflow ([6728e57](https://github.com/cdskill/qalma/commit/6728e57))
- **docs:** enable zoneless change detection + register Angular CLI MCP ([3290508](https://github.com/cdskill/qalma/commit/3290508))
- **docs:** add Analog docs app in SSG mode + sync-doc skill ([1a3e579](https://github.com/cdskill/qalma/commit/1a3e579))
- ⚠️  **editor:** rename public api to qalma ([17e7ff3](https://github.com/cdskill/qalma/commit/17e7ff3))
- **editor:** add image plugin ([2963fa3](https://github.com/cdskill/qalma/commit/2963fa3))
- **editor:** add headless mention plugin ([7ab9ea2](https://github.com/cdskill/qalma/commit/7ab9ea2))
- **plugins:** add paste rules plugin ([71a0c51](https://github.com/cdskill/qalma/commit/71a0c51))
- **editor:** add subscript superscript plugin ([23316d4](https://github.com/cdskill/qalma/commit/23316d4))
- **editor:** add trailing paragraph plugin ([0fb7a66](https://github.com/cdskill/qalma/commit/0fb7a66))
- **editor:** add placeholder plugin ([71897d7](https://github.com/cdskill/qalma/commit/71897d7))
- **editor:** add highlight plugin ([27f6720](https://github.com/cdskill/qalma/commit/27f6720))
- **editor:** add color plugin ([ba5e568](https://github.com/cdskill/qalma/commit/ba5e568))
- **editor:** add text alignment plugin ([d2ad48b](https://github.com/cdskill/qalma/commit/d2ad48b))
- **editor:** add hard break plugin ([d18edbe](https://github.com/cdskill/qalma/commit/d18edbe))
- **editor:** add clear formatting plugin ([fa6cf1a](https://github.com/cdskill/qalma/commit/fa6cf1a))
- **editor:** add code block plugin ([3c7efb4](https://github.com/cdskill/qalma/commit/3c7efb4))
- **editor:** add blockquote plugin ([32d1d9e](https://github.com/cdskill/qalma/commit/32d1d9e))
- **editor:** add headings and lists plugins ([1e25877](https://github.com/cdskill/qalma/commit/1e25877))
- **editor:** add headless link plugin ([7cad9b3](https://github.com/cdskill/qalma/commit/7cad9b3))
- **editor:** add headless plugin-based ProseMirror foundation ([b4aa486](https://github.com/cdskill/qalma/commit/b4aa486))

### 🩹 Fixes

- **release:** align beta release guidance ([834a908](https://github.com/cdskill/qalma/commit/834a908))
- **editor:** give task list checkboxes an accessible name ([ddf5e5b](https://github.com/cdskill/qalma/commit/ddf5e5b))
- **editor:** expose commandStates for unset color commands ([4a3225b](https://github.com/cdskill/qalma/commit/4a3225b))
- ⚠️  **editor:** move placeholder rendering into PlaceholderPlugin ([dbf254b](https://github.com/cdskill/qalma/commit/dbf254b))
- ⚠️  **editor:** make image node inline and validate insertion via schema ([767dd90](https://github.com/cdskill/qalma/commit/767dd90))
- **editor:** defer content mount until browser render ([f168213](https://github.com/cdskill/qalma/commit/f168213))

### ⚠️  Breaking Changes

- **editor:** move placeholder rendering into PlaceholderPlugin  ([dbf254b](https://github.com/cdskill/qalma/commit/dbf254b))
  remove QalmaEditorOptions.placeholder,
  QalmaEditorController.placeholder, and setPlaceholder().
- **editor:** make image node inline and validate insertion via schema  ([767dd90](https://github.com/cdskill/qalma/commit/767dd90))
  the image node is now inline; documents serialized
  with a top-level <img> will be re-wrapped in a paragraph on parse.
- **editor:** rename public api to qalma  ([17e7ff3](https://github.com/cdskill/qalma/commit/17e7ff3))
  public editor APIs, selectors, CSS hooks, mention attributes, and command directives now use Qalma names.

## 0.0.1-alpha.15 (2026-06-19)

### 🚀 Features

- **editor:** add JSON and Markdown serializers ([e6e173c](https://github.com/cdskill/qalma/commit/e6e173c))

## 0.0.1-alpha.14 (2026-06-19)

This was a version bump only for editor to align it with other projects, there were no code changes.

## 0.0.1-alpha.13 (2026-06-18)

### 🚀 Features

- **editor:** add drag handle plugin ([182a43c](https://github.com/cdskill/qalma/commit/182a43c))

## 0.0.1-alpha.12 (2026-06-17)

### 🚀 Features

- **editor:** add selection state plugin ([b9c2672](https://github.com/cdskill/qalma/commit/b9c2672))

## 0.0.1-alpha.11 (2026-06-17)

### 🚀 Features

- **editor:** add inline code plugin ([594ea74](https://github.com/cdskill/qalma/commit/594ea74))

## 0.0.1-alpha.10 (2026-06-17)

### 🚀 Features

- **editor:** add markdown input rule to code block ([9861d81](https://github.com/cdskill/qalma/commit/9861d81))

### 🩹 Fixes

- **editor:** give task list checkboxes an accessible name ([ddf5e5b](https://github.com/cdskill/qalma/commit/ddf5e5b))

## 0.0.1-alpha.9 (2026-06-17)

### 🚀 Features

- **editor:** add markdown input rules to lists and blockquote ([804a6c5](https://github.com/cdskill/qalma/commit/804a6c5))

## 0.0.1-alpha.8 (2026-06-16)

### 🚀 Features

- **editor:** add table plugin ([f08ff42](https://github.com/cdskill/qalma/commit/f08ff42))
- **editor:** add horizontal rule plugin ([4d2101e](https://github.com/cdskill/qalma/commit/4d2101e))
- **editor:** add markdown input rules to headings plugin ([f8d5b0e](https://github.com/cdskill/qalma/commit/f8d5b0e))

## 0.0.1-alpha.7 (2026-06-16)

### 🚀 Features

- **editor:** link plugin no longer invoke window but instead expose onClick handler ([a55bef9](https://github.com/cdskill/qalma/commit/a55bef9))

## 0.0.1-alpha.6 (2026-06-16)

### 🚀 Features

- **repo:** add task list plugin ([8361f4b](https://github.com/cdskill/qalma/commit/8361f4b))

## 0.0.1-alpha.5 (2026-06-14)

### 🚀 Features

- **docs:** add qalma brand mark ([dcba972](https://github.com/cdskill/qalma/commit/dcba972))

## 0.0.1-alpha.4 (2026-06-14)

This was a version bump only for editor to align it with other projects, there were no code changes.

## 0.0.1-alpha.3 (2026-06-14)

### 🚀 Features

- **editor:** add slash command plugin ([1bdbbac](https://github.com/cdskill/qalma/commit/1bdbbac))
- **docs:** cookieless PostHog analytics (SSR-safe) ([a028094](https://github.com/cdskill/qalma/commit/a028094))
- **seo:** GSC verification, robots.txt, IndexNow on deploy ([f0b2686](https://github.com/cdskill/qalma/commit/f0b2686))

## 0.0.1-alpha.2 (2026-06-13)

### 🚀 Features

- **docs:** add S3+CloudFront infra (Terraform) and CI deploy workflow ([6728e57](https://github.com/cdskill/qalma/commit/6728e57))
- **docs:** enable zoneless change detection + register Angular CLI MCP ([3290508](https://github.com/cdskill/qalma/commit/3290508))
- **docs:** add Analog docs app in SSG mode + sync-doc skill ([1a3e579](https://github.com/cdskill/qalma/commit/1a3e579))

## 0.0.1-alpha.1 (2026-06-12)

### 🚀 Features

- ⚠️  **editor:** rename public api to qalma ([17e7ff3](https://github.com/cdskill/qalma/commit/17e7ff3))
- **editor:** add image plugin ([2963fa3](https://github.com/cdskill/qalma/commit/2963fa3))
- **editor:** add headless mention plugin ([7ab9ea2](https://github.com/cdskill/qalma/commit/7ab9ea2))
- **plugins:** add paste rules plugin ([71a0c51](https://github.com/cdskill/qalma/commit/71a0c51))
- **editor:** add subscript superscript plugin ([23316d4](https://github.com/cdskill/qalma/commit/23316d4))
- **editor:** add trailing paragraph plugin ([0fb7a66](https://github.com/cdskill/qalma/commit/0fb7a66))
- **editor:** add placeholder plugin ([71897d7](https://github.com/cdskill/qalma/commit/71897d7))
- **editor:** add highlight plugin ([27f6720](https://github.com/cdskill/qalma/commit/27f6720))
- **editor:** add color plugin ([ba5e568](https://github.com/cdskill/qalma/commit/ba5e568))
- **editor:** add text alignment plugin ([d2ad48b](https://github.com/cdskill/qalma/commit/d2ad48b))
- **editor:** add hard break plugin ([d18edbe](https://github.com/cdskill/qalma/commit/d18edbe))
- **editor:** add clear formatting plugin ([fa6cf1a](https://github.com/cdskill/qalma/commit/fa6cf1a))
- **editor:** add code block plugin ([3c7efb4](https://github.com/cdskill/qalma/commit/3c7efb4))
- **editor:** add blockquote plugin ([32d1d9e](https://github.com/cdskill/qalma/commit/32d1d9e))
- **editor:** add headings and lists plugins ([1e25877](https://github.com/cdskill/qalma/commit/1e25877))
- **editor:** add headless link plugin ([7cad9b3](https://github.com/cdskill/qalma/commit/7cad9b3))
- **editor:** add headless plugin-based ProseMirror foundation ([b4aa486](https://github.com/cdskill/qalma/commit/b4aa486))

### 🩹 Fixes

- **editor:** expose commandStates for unset color commands ([4a3225b](https://github.com/cdskill/qalma/commit/4a3225b))
- ⚠️  **editor:** move placeholder rendering into PlaceholderPlugin ([dbf254b](https://github.com/cdskill/qalma/commit/dbf254b))
- ⚠️  **editor:** make image node inline and validate insertion via schema ([767dd90](https://github.com/cdskill/qalma/commit/767dd90))
- **editor:** defer content mount until browser render ([f168213](https://github.com/cdskill/qalma/commit/f168213))

### ⚠️  Breaking Changes

- **editor:** move placeholder rendering into PlaceholderPlugin  ([dbf254b](https://github.com/cdskill/qalma/commit/dbf254b))
  remove QalmaEditorOptions.placeholder,
  QalmaEditorController.placeholder, and setPlaceholder().
- **editor:** make image node inline and validate insertion via schema  ([767dd90](https://github.com/cdskill/qalma/commit/767dd90))
  the image node is now inline; documents serialized
  with a top-level <img> will be re-wrapped in a paragraph on parse.
- **editor:** rename public api to qalma  ([17e7ff3](https://github.com/cdskill/qalma/commit/17e7ff3))
  public editor APIs, selectors, CSS hooks, mention attributes, and command directives now use Qalma names.
