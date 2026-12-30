import {
  BoldPlugin,
  createQalmaEditor,
  EditingPlugin,
  LinkPlugin,
  type QalmaEditTarget,
} from '@qalma/editor';
import { TablePlugin } from '@qalma/editor/table';

const opening =
  'Just reaching out to see if you could maybe do the cover for our spring issue.';
const notes =
  'We need sketches by March 4, a color proof by March 11 and final artwork by March 18.';
const reference = 'hoopoe engraving';
const closing = `Here’s the ${reference} for inspiration.`;
const draft = ['Hi Sam,', opening, notes, closing, 'Thanks, Maya'];
const content = draft.map((line) => `<p>${line}</p>`).join('');

// This app owns the script and the read-only preview. Commands run on a
// separate controller so the preview never needs to become editable.
export function createEmailDemo() {
  const editor = createQalmaEditor({
    content,
    plugins: [
      EditingPlugin,
      BoldPlugin,
      LinkPlugin,
      TablePlugin.configure({ resizable: false }),
    ],
  });
  editor.mount(document.createElement('div'));

  // The starting document is a known list of plain paragraphs. Capture once,
  // before the rewrite and the table move the later targets. Each action
  // replaces one block with one block, so the preview keeps its block order.
  function action(
    paragraph: string,
    text: string,
    apply: (target: QalmaEditTarget) => boolean,
  ) {
    const block = draft.indexOf(paragraph);
    const start = draft
      .slice(0, block)
      .reduce((pos, line) => pos + line.length + 2, 1);
    const from = start + paragraph.indexOf(text);
    const target = editor.captureRange({ from, to: from + text.length });
    return {
      block,
      run: () => !!target && target.text === text && apply(target),
      release: () => target?.release(),
    };
  }

  function captureActions() {
    return [
      action(opening, opening, (target) =>
        editor
          .chain(target)
          .replaceSelection(
            'I loved your sketches of the hoopoes. Would you illustrate the cover of our spring issue?',
          )
          .run(),
      ),
      action(notes, notes, (target) =>
        editor
          .chain(target)
          .insertContent(
            '<table><tr><th>Deliverable</th><th>Due date</th></tr>' +
              '<tr><td>First sketches</td><td>March 4</td></tr>' +
              '<tr><td>Color proof</td><td>March 11</td></tr>' +
              '<tr><td>Final artwork</td><td>March 18</td></tr></table>',
          )
          .run(),
      ),
      action(closing, reference, (target) =>
        editor.chain(target).toggleBold().setLink('/hoopoes.webp').run(),
      ),
    ];
  }
  let actions = captureActions();
  let applied = 0;
  return {
    html: editor.html,
    blockAt: (step: number) => actions[step].block,
    // Seeking backward recreates the targets. Normal playback executes each
    // action exactly once, when the corresponding edit is revealed.
    applyThrough(count: number) {
      if (count < applied) {
        actions.forEach((action) => action.release());
        editor.setHtml(content);
        actions = captureActions();
        applied = 0;
      }
      while (applied < count) {
        if (!actions[applied].run()) return false;
        applied++;
      }
      return true;
    },
    destroy: () => editor.unmount(),
  };
}
