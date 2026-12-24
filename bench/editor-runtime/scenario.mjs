import '@angular/compiler';
import {
  createQalmaEditor,
  PasteRulesPlugin,
  HistoryPlugin,
  TextFormattingKit,
} from '../../dist/libs/editor/fesm2022/qalma-editor.mjs';

let editor;
let start;
let completed;
const host = document.body.appendChild(document.createElement('div'));
function begin() {
  globalThis.sample = {};
  completed = undefined;
  start = performance.now();
}
host.addEventListener('beforeinput', begin, true);
host.addEventListener('keydown', begin, true);
host.addEventListener('paste', begin, true);

export function mount(size) {
  const content = '<p>Sample paragraph.</p>'.repeat(size);
  const t = performance.now();
  editor = createQalmaEditor({
    content,
    plugins: [...TextFormattingKit, HistoryPlugin, PasteRulesPlugin],
  });
  editor.mount(host);
  const elapsed = performance.now() - t;
  const dispatch = editor.dispatchTransaction.bind(editor);
  editor.dispatchTransaction = (transaction) => {
    dispatch(transaction);
    if (globalThis.sample) {
      completed = { total: performance.now() - start, ...globalThis.sample };
      globalThis.sample = undefined;
    }
  };
  editor.focus();
  return elapsed;
}

export async function finish() {
  for (let i = 0; !completed && i < 60; i++) {
    await new Promise(requestAnimationFrame);
  }
  if (!completed) throw new Error('Expected editor transaction');
  const result = completed;
  completed = undefined;
  return result;
}

export async function paste() {
  const clipboardData = new DataTransfer();
  clipboardData.setData('text/html', '<p><strong>Pasted</strong> text</p>');
  host.firstChild.dispatchEvent(
    new ClipboardEvent('paste', {
      bubbles: true,
      cancelable: true,
      clipboardData,
    }),
  );
  const result = await finish();
  if (!editor.html().includes('xS<strong>Pasted</strong> text'))
    throw new Error('Unexpected edits');
  editor.unmount();
  host.replaceChildren();
  return result;
}
