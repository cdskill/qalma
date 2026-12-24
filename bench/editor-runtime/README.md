# Editor runtime benchmark

Run from the repository root with the workspace dependencies and Playwright Chromium installed.

```sh
pnpm nx build editor
pnpm exec node bench/editor-runtime/run.mjs
```

The runner bundles the local package with Vite in memory. It instruments the
live validation and HTML serialization functions only in that bundle. No server
or production instrumentation is needed.

## Baseline

Apple M2, macOS arm64, Node 24.20.0, headless Chromium 161.0.8219.4. Each cell
shows median / p95 in milliseconds over 30 runs after five warmups at each size.
The percentiles use nearest ranks. Sub-millisecond samples can round to zero.

| Paragraphs | Mount         | Insert text  | Move caret    | Paste HTML  | Validation during insertion | HTML serialization during insertion |
| ---------- | ------------- | ------------ | ------------- | ----------- | --------------------------- | ----------------------------------- |
| 100        | 0.70 / 0.90   | 0.50 / 0.60  | 12.40 / 13.10 | 0.70 / 0.90 | 0.00 / 0.00                 | 0.10 / 0.20                         |
| 1,000      | 2.50 / 2.80   | 1.30 / 1.90  | 8.10 / 9.70   | 1.30 / 1.50 | 0.00 / 0.10                 | 0.40 / 0.60                         |
| 8,000      | 17.30 / 20.40 | 8.50 / 12.30 | 7.90 / 17.20  | 6.30 / 7.50 | 0.40 / 0.50                 | 3.00 / 3.30                         |

Each run creates a fresh editor with identical short paragraphs, TextFormattingKit,
HistoryPlugin and PasteRulesPlugin. Mount includes construction and HTML parsing.
Playwright inserts a character, presses ArrowRight and dispatches a synthetic HTML
paste. Measurements run from the corresponding beforeinput, keydown or paste event
to completion of the first editor transaction. The caret measurement includes
browser selection event scheduling. The last two columns measure parts of the
insertion transaction. Their percentiles cannot be added.

This measures editor work on a simple document. It excludes Angular application
UI, the native clipboard and time to paint. Repeat on the same hardware before
drawing conclusions about a change.
