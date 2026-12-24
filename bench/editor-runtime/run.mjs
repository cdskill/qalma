import { chromium } from '@playwright/test';
import { cpus } from 'node:os';
import { resolve } from 'node:path';
import { build } from 'vite';

// Only instrument the in-memory benchmark bundle, never the published package.
const entry = resolve('dist/libs/editor/fesm2022/qalma-editor.mjs');
const bundle = await build({
  configFile: false,
  logLevel: 'error',
  plugins: [
    {
      name: 'measure-editor-phases',
      transform(code, id) {
        if (id !== entry) return;
        for (const name of [
          'assertProseMirrorDocumentWithinLimits',
          'serializeHtmlDocument',
        ]) {
          if (!code.includes(`function ${name}(`))
            throw new Error(`Missing ${name}`);
          code += `\n${name} = globalThis.timed('${name}', ${name});`;
        }
        return code;
      },
    },
  ],
  build: {
    write: false,
    lib: {
      entry: resolve('bench/editor-runtime/scenario.mjs'),
      name: 'scenario',
      formats: ['iife'],
    },
  },
});

const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  await page.evaluate(() => {
    globalThis.timed =
      (name, fn) =>
      (...args) => {
        const start = performance.now();
        const result = fn(...args);
        const elapsed = performance.now() - start;
        const sample = globalThis.sample;
        if (sample) sample[name] = (sample[name] ?? 0) + elapsed;
        return result;
      };
  });
  const result = Array.isArray(bundle) ? bundle[0] : bundle;
  await page.addScriptTag({ content: result.output[0].code });
  console.log(
    cpus()[0].model,
    process.platform,
    process.arch,
    browser.version(),
  );
  for (const size of [100, 1000, 8000]) {
    const samples = [];
    for (let i = 0; i < 35; i++) {
      const mount = await page.evaluate((n) => scenario.mount(n), size);
      await page.keyboard.insertText('x');
      const typing = await page.evaluate(() => scenario.finish());
      await page.keyboard.press('ArrowRight');
      const selection = await page.evaluate(() => scenario.finish());
      const paste = await page.evaluate(() => scenario.paste());
      if (i >= 5)
        samples.push({
          mount,
          typing: typing.total,
          selection: selection.total,
          paste: paste.total,
          validation: typing.assertProseMirrorDocumentWithinLimits,
          serialization: typing.serializeHtmlDocument,
        });
    }
    const row = { paragraphs: size };
    for (const key of Object.keys(samples[0])) {
      const values = samples.map((s) => s[key]).sort((a, b) => a - b);
      if (!values.every(Number.isFinite))
        throw new Error('Missing measurement: ' + key);
      const percentile = (p) =>
        values[Math.ceil(values.length * p) - 1].toFixed(2);
      row[key] = [percentile(0.5), percentile(0.95)].join(' / ');
    }
    console.log(row);
  }
} finally {
  await browser.close();
}
