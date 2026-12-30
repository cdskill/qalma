import {
  BoldPlugin,
  createQalmaEditor,
  EditingPlugin,
  LinkPlugin,
} from '@qalma/editor';
import { TablePlugin } from '@qalma/editor/table';

const greeting = 'Hi Sam,';
const opening =
  'Just reaching out to see if you could maybe do the cover for our spring issue.';
const notes =
  'We need sketches by March 4, a color proof by March 11 and final artwork by March 18.';
const reference = 'hoopoe engraving';
const closing = `Here’s the ${reference} for inspiration.`;
const draft = [greeting, opening, notes, closing, 'Thanks, Maya'];

// Build the four snapshots once, off the page. Only the serialized output is
// shown. Replaying or seeking never mounts a second interactive editor.
export function emailSnapshots(): readonly string[] {
  const editor = createQalmaEditor({
    content: draft.map((line) => `<p>${line}</p>`).join(''),
    plugins: [
      EditingPlugin,
      BoldPlugin,
      LinkPlugin,
      TablePlugin.configure({ resizable: false }),
    ],
  });
  editor.mount(document.createElement('div'));
  try {
    const snapshots = [editor.html()];
    // The draft starts as plain paragraphs. Capture all three ranges now,
    // before the rewrite and table change the positions of later paragraphs.
    const introStart = greeting.length + 3;
    const notesStart = introStart + opening.length + 2;
    const linkStart =
      notesStart + notes.length + 2 + closing.indexOf(reference);
    const capture = (from: number, text: string) =>
      editor.captureRange({ from, to: from + text.length });
    const intro = capture(introStart, opening);
    const schedule = capture(notesStart, notes);
    const link = capture(linkStart, reference);
    const record = (applied: boolean) => {
      if (!applied) throw new Error('The sample email could not be edited.');
      snapshots.push(editor.html());
    };
    record(
      editor
        .chain(intro)
        .replaceSelection(
          'I loved your sketches of the hoopoes. Would you illustrate the cover of our spring issue?',
        )
        .run(),
    );
    record(
      editor
        .chain(schedule)
        .insertContent(
          '<table><tr><th>Deliverable</th><th>Due date</th></tr>' +
            '<tr><td>First sketches</td><td>March 4</td></tr>' +
            '<tr><td>Color proof</td><td>March 11</td></tr>' +
            '<tr><td>Final artwork</td><td>March 18</td></tr></table>',
        )
        .run(),
    );
    record(editor.chain(link).toggleBold().setLink('/hoopoes.webp').run());
    return snapshots;
  } finally {
    editor.unmount();
  }
}
