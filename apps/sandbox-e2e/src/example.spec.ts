import { test, expect, type Locator, type Page } from '@playwright/test';

const exampleImageSrc = '/qalma-mark-light.svg';
const exampleImageAlt = 'Qalma logo';
const exampleImageTitle = 'Qalma editor';

test('autolinks plain text URLs on paste', async ({ page }) => {
  await page.goto('/');

  const editor = page.locator('.ProseMirror');

  await editor.click();
  await page.keyboard.press(
    process.platform === 'darwin' ? 'Meta+A' : 'Control+A',
  );
  await page.keyboard.press('Backspace');
  await editor.evaluate((element) => {
    const event = new Event('paste', {
      bubbles: true,
      cancelable: true,
    });

    Object.defineProperty(event, 'clipboardData', {
      value: {
        files: [],
        getData: (type: string) =>
          type === 'text/plain' ? 'Read https://angular.dev/docs.' : '',
      },
    });
    element.dispatchEvent(event);
  });

  await expect(serializedHtml(page)).toContainText(
    '<p>Read <a href="https://angular.dev/docs" target="_blank" rel="noopener noreferrer">https://angular.dev/docs</a>.</p>',
  );
});

test('preserves pasted cells and images through undo and redo', async ({
  page,
}) => {
  await page.goto('/');
  const editor = page.locator('.ProseMirror');
  await editor.click();
  await page.keyboard.press('ControlOrMeta+a');
  await editor.evaluate((element, src) => {
    const data = new DataTransfer();
    data.setData('text/plain', 'A\tB\nC\tD');
    data.setData(
      'text/html',
      '<table><tr><td>A</td><td>B</td></tr>' +
        '<tr><td>C</td><td>D</td></tr></table>' +
        `<p>Before<img src="${src}" alt="Pasted logo" onerror="bad()">After</p>`,
    );
    const event = new Event('paste', { bubbles: true, cancelable: true });
    Object.defineProperty(event, 'clipboardData', { value: data });
    element.dispatchEvent(event);
  }, exampleImageSrc);

  const cells = editor.locator('td');
  const image = editor.getByRole('img', { name: 'Pasted logo' });
  await expect(cells).toHaveText(['A', 'B', 'C', 'D']);
  await expect(image).toHaveAttribute('src', exampleImageSrc);
  await expect(serializedHtml(page)).not.toContainText('onerror');
  await page.keyboard.press('ControlOrMeta+z');
  await expect(cells).toHaveCount(0);
  await expect(image).toHaveCount(0);
  await page.keyboard.press('ControlOrMeta+Shift+z');
  await expect(cells).toHaveText(['A', 'B', 'C', 'D']);
  await expect(image).toHaveAttribute('src', exampleImageSrc);
  await expect(editor).toBeFocused();
});

test('cleans pasted HTML links', async ({ page }) => {
  await page.goto('/');

  const editor = page.locator('.ProseMirror');

  await editor.click();
  await page.keyboard.press(
    process.platform === 'darwin' ? 'Meta+A' : 'Control+A',
  );
  await page.keyboard.press('Backspace');
  await editor.evaluate((element) => {
    const event = new Event('paste', {
      bubbles: true,
      cancelable: true,
    });

    Object.defineProperty(event, 'clipboardData', {
      value: {
        files: [],
        getData: (type: string) => {
          if (type === 'text/html') {
            return '<span class="text-red-500" style="color: red;">Server-Side Rendering</span>';
          }

          if (type === 'text/uri-list') {
            return 'https://analogjs.org/docs/features/server-side-rendering';
          }

          return type === 'text/plain' ? 'Server-Side Rendering' : '';
        },
      },
    });
    element.dispatchEvent(event);
  });

  await expect(serializedHtml(page)).toContainText(
    '<p><a href="https://analogjs.org/docs/features/server-side-rendering" target="_blank" rel="noopener noreferrer">Server-Side Rendering</a></p>',
  );
});

test('inserts mentions from the consumer-owned overlay', async ({ page }) => {
  await page.goto('/');

  const editor = page.locator('.ProseMirror');

  await editor.click();
  await page.keyboard.press(
    process.platform === 'darwin' ? 'Meta+A' : 'Control+A',
  );
  await page.keyboard.press('@');

  const suggestions = page.getByRole('listbox', {
    name: 'Mention suggestions',
  });

  await expect(suggestions).toBeVisible();
  await expect(suggestions.getByRole('option')).toContainText([
    'Ada Lovelace',
    'Grace Hopper',
  ]);

  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Space');
  await expect(serializedHtml(page)).toContainText(
    '<span data-qalma-mention="" data-mention-id="grace-hopper" data-mention-label="Grace Hopper" data-mention-trigger="@" contenteditable="false">@Grace Hopper</span>',
  );
});

test('runs block commands from the consumer-owned slash menu', async ({
  page,
}) => {
  await page.goto('/');

  const editor = page.locator('.ProseMirror');

  await editor.click();
  await page.keyboard.press(
    process.platform === 'darwin' ? 'Meta+A' : 'Control+A',
  );
  await page.keyboard.press('Backspace');
  await editor.pressSequentially('/he');

  const slashMenu = page.getByRole('listbox', {
    name: 'Slash command suggestions',
  });

  await expect(slashMenu).toBeVisible();
  await expect(slashMenu.getByRole('option')).toContainText([
    'Heading 1',
    'Heading 2',
    'Heading 3',
  ]);

  await page.keyboard.press('Enter');
  await editor.pressSequentially('Roadmap');
  await expect(serializedHtml(page)).toContainText('<h1>Roadmap</h1>');
});

test('undo restores the inline slash trigger separately from the next keystroke', async ({
  page,
}) => {
  await page.goto('/');
  const editor = page.locator('.ProseMirror');
  await editor.click();
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.press('Backspace');
  await editor.pressSequentially('/inline');
  const menu = page.getByRole('listbox', { name: 'Slash command suggestions' });
  await expect(
    menu.getByRole('option', { name: /Inline code/, selected: true }),
  ).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(menu).toBeHidden();
  await page.keyboard.type('x');
  await expect(editor.locator('code')).toHaveText('x');
  await page.keyboard.press('ControlOrMeta+z');
  await expect(editor).toHaveText('');
  await page.keyboard.press('ControlOrMeta+z');
  await expect(editor).toHaveText('/inline');
});

test('applies formatting shortcuts in the real editor surface', async ({
  page,
}) => {
  await page.goto('/');

  const editor = page.locator('.ProseMirror');
  const toolbar = page.getByRole('toolbar', { name: 'Editor toolbar' });
  const bold = toolbar.getByRole('button', { name: 'Bold' });

  await editor.click();
  await page.keyboard.press(
    process.platform === 'darwin' ? 'Meta+A' : 'Control+A',
  );
  await page.keyboard.press('Backspace');
  await page.keyboard.press(
    process.platform === 'darwin' ? 'Meta+B' : 'Control+B',
  );
  await editor.pressSequentially('Shortcut text');

  await expect(bold).toHaveAttribute('aria-pressed', 'true');
  await expect(serializedHtml(page)).toContainText(
    '<p><strong>Shortcut text</strong></p>',
  );
});

test('renders the configured plugin toolbar', async ({ page }) => {
  await page.goto('/');

  await expect(
    page.getByRole('heading', { name: 'ProseMirror editor foundation' }),
  ).toBeVisible();

  const toolbar = page.getByRole('toolbar', { name: 'Editor toolbar' });
  const paragraph = toolbar.getByRole('button', { name: 'Paragraph' });
  const heading1 = toolbar.getByRole('button', { name: 'Heading 1' });
  const heading2 = toolbar.getByRole('button', { name: 'Heading 2' });
  const heading3 = toolbar.getByRole('button', { name: 'Heading 3' });
  const alignLeft = toolbar.getByRole('button', { name: 'Align left' });
  const alignCenter = toolbar.getByRole('button', { name: 'Align center' });
  const alignRight = toolbar.getByRole('button', { name: 'Align right' });
  const justify = toolbar.getByRole('button', { name: 'Justify' });
  const underline = toolbar.getByRole('button', { name: 'Underline' });
  const monospace = toolbar.getByRole('button', { name: 'Monospace' });
  const subscript = toolbar.getByRole('button', { name: 'Subscript' });
  const superscript = toolbar.getByRole('button', { name: 'Superscript' });
  const highlight = toolbar.getByRole('button', {
    name: 'Highlight',
    exact: true,
  });
  const mintHighlight = toolbar.getByRole('button', {
    name: 'Mint highlight',
  });
  const clearHighlight = toolbar.getByRole('button', {
    name: 'Clear highlight',
  });
  const roseTextColor = toolbar.getByRole('button', {
    name: 'Rose text color',
  });
  const skyBackgroundColor = toolbar.getByRole('button', {
    name: 'Sky background color',
  });
  const clearTextColor = toolbar.getByRole('button', {
    name: 'Clear text color',
  });
  const clearBackgroundColor = toolbar.getByRole('button', {
    name: 'Clear background color',
  });
  const clearFormatting = toolbar.getByRole('button', {
    name: 'Clear formatting',
  });
  const bulletList = toolbar.getByRole('button', { name: 'Bullet list' });
  const orderedList = toolbar.getByRole('button', { name: 'Ordered list' });
  const blockquote = toolbar.getByRole('button', { name: 'Blockquote' });
  const codeBlock = toolbar.getByRole('button', { name: 'Code block' });
  const imageUrl = toolbar.getByRole('button', { name: 'Image URL' });
  const uploadImage = toolbar.getByRole('button', { name: 'Upload image' });
  const outdent = toolbar.getByRole('button', { name: 'Outdent' });
  const indent = toolbar.getByRole('button', { name: 'Indent' });
  const link = toolbar.getByRole('button', { name: 'Link', exact: true });
  const unlink = toolbar.getByRole('button', { name: 'Unlink' });
  const undo = toolbar.getByRole('button', { name: 'Undo' });
  const redo = toolbar.getByRole('button', { name: 'Redo' });

  await expect(page.locator('qalma-editor > button')).toHaveCount(0);
  await expect(toolbar.getByRole('button')).toHaveCount(47);
  await expect(
    toolbar.getByRole('button', { name: 'Insert ticket' }),
  ).toBeEnabled();
  await expect(paragraph).toHaveAttribute('title', 'Paragraph');
  await expect(heading1).toHaveAttribute('title', 'Heading 1');
  await expect(heading2).toHaveAttribute('title', 'Heading 2');
  await expect(heading3).toHaveAttribute('title', 'Heading 3');
  await expect(alignLeft).toHaveAttribute('title', 'Align left');
  await expect(alignLeft).toBeEnabled();
  await expect(alignCenter).toHaveAttribute('title', 'Align center');
  await expect(alignCenter).toBeEnabled();
  await expect(alignRight).toHaveAttribute('title', 'Align right');
  await expect(alignRight).toBeEnabled();
  await expect(justify).toHaveAttribute('title', 'Justify');
  await expect(justify).toBeEnabled();
  await expect(toolbar.getByRole('button', { name: 'Bold' })).toHaveAttribute(
    'title',
    'Bold',
  );
  await expect(toolbar.getByRole('button', { name: 'Italic' })).toHaveAttribute(
    'title',
    'Italic',
  );
  await expect(underline).toHaveAttribute('title', 'Underline');
  await expect(underline).toBeEnabled();
  await expect(
    toolbar.getByRole('button', { name: 'Strikethrough' }),
  ).toHaveAttribute('title', 'Strikethrough');
  await expect(monospace).toHaveAttribute('title', 'Monospace');
  await expect(monospace).toBeEnabled();
  await expect(subscript).toHaveAttribute('title', 'Subscript');
  await expect(subscript).toBeEnabled();
  await expect(superscript).toHaveAttribute('title', 'Superscript');
  await expect(superscript).toBeEnabled();
  await expect(highlight).toHaveAttribute('title', 'Highlight');
  await expect(highlight).toBeEnabled();
  await expect(mintHighlight).toHaveAttribute('title', 'Mint highlight');
  await expect(mintHighlight).toBeEnabled();
  await expect(clearHighlight).toHaveAttribute('title', 'Clear highlight');
  await expect(clearHighlight).toBeDisabled();
  await expect(roseTextColor).toHaveAttribute('title', 'Rose text color');
  await expect(roseTextColor).toBeEnabled();
  await expect(skyBackgroundColor).toHaveAttribute(
    'title',
    'Sky background color',
  );
  await expect(skyBackgroundColor).toBeEnabled();
  await expect(clearTextColor).toHaveAttribute('title', 'Clear text color');
  await expect(clearTextColor).toBeDisabled();
  await expect(clearBackgroundColor).toHaveAttribute(
    'title',
    'Clear background color',
  );
  await expect(clearBackgroundColor).toBeDisabled();
  await expect(clearFormatting).toHaveAttribute('title', 'Clear formatting');
  await expect(clearFormatting).toBeEnabled();
  await expect(bulletList).toHaveAttribute('title', 'Bullet list');
  await expect(bulletList).toBeDisabled();
  await expect(orderedList).toHaveAttribute('title', 'Ordered list');
  await expect(orderedList).toBeDisabled();
  await expect(blockquote).toHaveAttribute('title', 'Blockquote');
  await expect(blockquote).toBeEnabled();
  await expect(codeBlock).toHaveAttribute('title', 'Code block');
  await expect(codeBlock).toBeEnabled();
  await expect(imageUrl).toHaveAttribute('title', 'Image URL');
  await expect(imageUrl).toBeEnabled();
  await expect(uploadImage).toHaveAttribute('title', 'Upload image');
  await expect(uploadImage).toBeEnabled();
  await expect(outdent).toHaveAttribute('title', 'Outdent');
  await expect(outdent).toBeDisabled();
  await expect(indent).toHaveAttribute('title', 'Indent');
  await expect(indent).toBeDisabled();
  await expect(link).toHaveAttribute('title', 'Link');
  await expect(link).toBeEnabled();
  await expect(unlink).toHaveAttribute('title', 'Unlink');
  await expect(unlink).toBeDisabled();
  await expect(undo).toBeDisabled();
  await expect(redo).toBeDisabled();

  await expect(page.locator('.ProseMirror')).toContainText('Qalma');
  await expect(serializedHtml(page)).toContainText(
    '<p style="text-align: center;">Build headless editing primitives with a plugin stack that remains fully selected by the consumer.</p>',
  );
  await expect(serializedHtml(page)).toContainText(
    '<h1><strong>Qalma</strong></h1>',
  );
  await expect(serializedHtml(page)).toContainText(
    '<ul><li><p>Compose plugins in TypeScript.</p></li><li><p>Keep toolbar markup in the consuming app.</p></li></ul>',
  );
  await expect(serializedHtml(page)).toContainText(
    '<ol><li><p>Pick capabilities for the current product surface.</p></li><li><p>Render controls with Angular templates and qalmaCommand.</p></li></ol>',
  );
  await expect(serializedHtml(page)).toContainText(
    '<blockquote><p>Quote important passages without taking ownership away from the consuming app.</p></blockquote>',
  );
  await expect(serializedHtml(page)).toContainText(
    `<img src="${exampleImageSrc}" alt="${exampleImageAlt}" title="${exampleImageTitle}">`,
  );
  const exampleImage = page.getByRole('img', { name: exampleImageAlt });
  await expect
    .poll(() =>
      exampleImage.evaluate((image: HTMLImageElement) => image.naturalWidth),
    )
    .toBeGreaterThan(0);
  await expect(serializedHtml(page)).toContainText('<u>underline</u>');
  await expect(serializedHtml(page)).toContainText('<mark>highlight</mark>');
  await expect(serializedHtml(page)).toContainText(
    '<span style="color: rgb(14, 116, 144); background-color: rgb(254, 240, 138);">color</span>',
  );
  await expect(serializedHtml(page)).toContainText(
    'formulas like H<sub>2</sub>O and E=mc<sup>2</sup>',
  );
  await expect(serializedHtml(page)).toContainText(
    '<a href="https://angular.dev" target="_blank" rel="noopener noreferrer">links</a>',
  );

  await page
    .locator('.ProseMirror')
    .getByText('Build headless editing primitives')
    .selectText();
  await heading2.click();
  await expect(heading2).toHaveAttribute('aria-pressed', 'true');
  await expect(serializedHtml(page)).toContainText(
    '<h2>Build headless editing primitives with a plugin stack that remains fully selected by the consumer.</h2>',
  );
  await paragraph.click();
  await expect(serializedHtml(page)).toContainText(
    '<p>Build headless editing primitives with a plugin stack that remains fully selected by the consumer.</p>',
  );
  await alignRight.click();
  await expect(alignRight).toHaveAttribute('aria-pressed', 'true');
  await expect(serializedHtml(page)).toContainText(
    '<p style="text-align: right;">Build headless editing primitives with a plugin stack that remains fully selected by the consumer.</p>',
  );
  await alignLeft.click();
  await expect(serializedHtml(page)).toContainText(
    '<p>Build headless editing primitives with a plugin stack that remains fully selected by the consumer.</p>',
  );
  await expect(bulletList).toBeEnabled();
  await expect(orderedList).toBeEnabled();

  await bulletList.click();
  await expect(bulletList).toHaveAttribute('aria-pressed', 'true');
  await expect(serializedHtml(page)).toContainText(
    '<ul><li><p>Build headless editing primitives with a plugin stack that remains fully selected by the consumer.</p></li></ul>',
  );
  await alignRight.click();
  await expect(serializedHtml(page)).toContainText(
    '<ul><li style="text-align: right;"><p>Build headless editing primitives with a plugin stack that remains fully selected by the consumer.</p></li></ul>',
  );
  await alignLeft.click();
  await expect(serializedHtml(page)).toContainText(
    '<ul><li><p>Build headless editing primitives with a plugin stack that remains fully selected by the consumer.</p></li></ul>',
  );
  await page.locator('.ProseMirror').press('Tab');
  await expect(page.locator('.ProseMirror')).toBeFocused();
  await page.locator('.ProseMirror').press('Escape');
  await expect(page.locator('.ProseMirror')).not.toBeFocused();
  await page
    .locator('.ProseMirror')
    .getByText('Build headless editing primitives')
    .selectText();

  await orderedList.click();
  await expect(orderedList).toHaveAttribute('aria-pressed', 'true');
  await expect(serializedHtml(page)).toContainText(
    '<ol><li><p>Build headless editing primitives with a plugin stack that remains fully selected by the consumer.</p></li></ol>',
  );

  await orderedList.click();
  await expect(serializedHtml(page)).toContainText(
    '<p>Build headless editing primitives with a plugin stack that remains fully selected by the consumer.</p>',
  );

  await blockquote.click();
  await expect(blockquote).toHaveAttribute('aria-pressed', 'true');
  await expect(serializedHtml(page)).toContainText(
    '<blockquote><p>Build headless editing primitives with a plugin stack that remains fully selected by the consumer.</p></blockquote>',
  );

  await blockquote.click();
  await expect(serializedHtml(page)).toContainText(
    '<p>Build headless editing primitives with a plugin stack that remains fully selected by the consumer.</p>',
  );

  await underline.click();
  await expect(underline).toHaveAttribute('aria-pressed', 'true');

  await page.locator('.ProseMirror a[href="https://angular.dev"]').hover();
  await expect(
    page.getByRole('dialog', { name: 'Link preview' }),
  ).toBeVisible();
  await expect(
    page.getByRole('dialog', { name: 'Link preview' }).getByRole('link'),
  ).toContainText('https://angular.dev');

  await page.locator('.ProseMirror h1 strong').selectText();
  await link.click();
  await page
    .getByRole('dialog', { name: 'Link preview' })
    .getByRole('textbox', { name: 'Edit link URL' })
    .fill('/docs');
  await page
    .getByRole('dialog', { name: 'Link preview' })
    .getByRole('button', { name: 'Save' })
    .click();
  await expect(serializedHtml(page)).toContainText(
    '<h1><strong><a href="/docs" target="_blank" rel="noopener noreferrer">Qalma</a></strong></h1>',
  );
  await expect(unlink).toBeEnabled();

  await page.locator('.ProseMirror a[href="/docs"]').hover();
  await page
    .getByRole('dialog', { name: 'Link preview' })
    .getByRole('button', { name: 'Edit' })
    .click();
  await page
    .getByRole('dialog', { name: 'Link preview' })
    .getByRole('textbox', { name: 'Edit link URL' })
    .fill('/guide');
  await page
    .getByRole('dialog', { name: 'Link preview' })
    .getByRole('button', { name: 'Save' })
    .click();
  await expect(serializedHtml(page)).toContainText(
    '<h1><strong><a href="/guide" target="_blank" rel="noopener noreferrer">Qalma</a></strong></h1>',
  );

  await page.locator('.ProseMirror a[href="/guide"]').hover();
  await page
    .getByRole('dialog', { name: 'Link preview' })
    .getByRole('button', { name: 'Unlink' })
    .click();
  await expect(serializedHtml(page)).toContainText(
    '<h1><strong>Qalma</strong></h1>',
  );

  await page.locator('.ProseMirror').getByText('highlight').selectText();
  await mintHighlight.click();
  await expect(mintHighlight).toHaveAttribute('aria-pressed', 'true');
  await expect(serializedHtml(page)).toContainText(
    '<mark style="background-color: rgb(187, 247, 208);">highlight</mark>',
  );
  await clearHighlight.click();
  await expect(serializedHtml(page)).toContainText(
    'strikethrough</s>, <code>inline code</code>, <span data-qalma-monospace="">monospace labels</span>, highlight, <span style="color: rgb(14, 116, 144);',
  );

  await page.locator('.ProseMirror sub').selectText();
  await expect(subscript).toHaveAttribute('aria-pressed', 'true');
  await expect(serializedHtml(page)).toContainText('H<sub>2</sub>O');
  await superscript.click();
  await expect(superscript).toHaveAttribute('aria-pressed', 'true');
  await expect(serializedHtml(page)).toContainText('H<sup>2</sup>O');
  await subscript.click();
  await expect(serializedHtml(page)).toContainText('H<sub>2</sub>O');

  await page.locator('.ProseMirror').getByText('color').selectText();
  await roseTextColor.click();
  await expect(roseTextColor).toHaveAttribute('aria-pressed', 'true');
  await skyBackgroundColor.click();
  await expect(skyBackgroundColor).toHaveAttribute('aria-pressed', 'true');
  await expect(serializedHtml(page)).toContainText(
    '<span style="color: rgb(190, 18, 60); background-color: rgb(186, 230, 253);">color</span>',
  );
  await clearTextColor.click();
  await expect(serializedHtml(page)).toContainText(
    '<span style="background-color: rgb(186, 230, 253);">color</span>',
  );
  await clearBackgroundColor.click();
  await expect(serializedHtml(page)).toContainText(
    '<code>inline code</code>, <span data-qalma-monospace="">monospace labels</span>, highlight, color, formulas like H<sub>2</sub>O and E=mc<sup>2</sup>',
  );

  const insertedSrc = `${exampleImageSrc}?size=48&theme=light`;
  const imagePrompts = [insertedSrc, 'Inserted image', 'Demo image'];
  page.on('dialog', async (dialog) => {
    await dialog.accept(imagePrompts.shift() ?? '');
  });
  await imageUrl.click();
  await expect(imageUrl).toHaveAttribute('aria-pressed', 'true');
  await expect(serializedHtml(page)).toContainText(
    `<img src="${insertedSrc.replace(/&/g, '&amp;')}" alt="Inserted image" title="Demo image">`,
  );

  await page.locator('.ProseMirror').pressSequentially('X');
  await expect(undo).toBeEnabled();
  await expect(redo).toBeDisabled();

  await undo.click();
  await expect(redo).toBeEnabled();
});

function serializedHtml(page: Page): Locator {
  return page.getByRole('region', { name: 'Serialized HTML' }).locator('pre');
}

test('edits an Angular ticket, moves it and restores a read-only snapshot', async ({
  page,
}) => {
  await page.goto('/');
  const surface = page.locator('.ProseMirror');
  const button = (name: string) =>
    page.getByRole('button', { name, exact: true });
  await surface.press('ControlOrMeta+Home');
  await button('Insert ticket').click();
  const ticket = surface.getByRole('region', { name: 'Ticket QA-42' });
  await expect(ticket).toBeVisible();
  await button('Mark QA-42 done').press('Enter');
  await expect(button('Mark QA-42 open')).toHaveText('Done');
  await expect(serializedHtml(page)).toContainText(
    'Review the release notes (Done)',
  );
  await button('Undo').click();
  await expect(button('Mark QA-42 done')).toBeVisible();
  await button('Redo').click();
  await expect(button('Mark QA-42 open')).toBeVisible();
  await button('Save snapshot').click();
  await ticket.getByText('QA-42', { exact: true }).click();
  await expect(surface.locator('.ProseMirror-selectednode')).toContainText(
    'QA-42',
  );
  const order = () =>
    ticket.evaluate((el) => {
      const root = el.closest('.ProseMirror');
      if (!root || !el.parentElement) throw new Error('Ticket is detached');
      return Array.from(root.children).indexOf(el.parentElement);
    });
  const before = await order();
  await button('Move block down').click();
  await expect.poll(order).toBe(before + 1);
  await button('Mark QA-42 open').click();
  await button('Restore snapshot').click();
  await expect.poll(order).toBe(before);
  await expect(button('Mark QA-42 open')).toBeVisible();
  await button('Read only').click();
  await expect(ticket).toContainText('Done');
  await expect(ticket.getByRole('button')).toHaveCount(0);
  await expect(button('Insert ticket')).toBeDisabled();
});

test('applies a delayed edit to the second paragraph and rejects a conflicting edit', async ({
  page,
}) => {
  await page.goto('/');
  const surface = page.locator('.ProseMirror');
  await surface.click();
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.type('First');
  await page.keyboard.press('Enter');
  await page.keyboard.type('Second');
  const panel = page.locator('details').filter({ hasText: 'Targeted edits' });
  await panel.locator('summary').click();
  const first = surface.locator('p').first();
  const second = surface.locator('p').nth(1);
  await second.selectText();
  await panel.getByRole('button', { name: 'Capture target' }).click();
  await expect(panel.getByLabel('Proposed text')).toHaveValue('Second');
  await first.selectText();
  await page.keyboard.type('Updated');
  await panel.getByLabel('Proposed text').fill('Rewritten');
  await panel.getByRole('button', { name: 'Apply text' }).click();
  await expect(first).toHaveText('Updated');
  await expect(second).toHaveText('Rewritten');
  await expect(panel.getByRole('status')).toHaveText('Edit applied.');
  await surface.focus();
  await page.keyboard.press('ControlOrMeta+z');
  await expect(second).toHaveText('Second');
  await expect(first).toHaveText('Updated');
  await second.selectText();
  await panel.getByRole('button', { name: 'Capture target' }).click();
  await page.keyboard.type('Manual');
  await expect(panel.getByRole('status')).toContainText('target changed');
  await expect(panel.getByRole('button', { name: 'Apply text' })).toHaveCount(
    0,
  );
  await expect(second).toHaveText('Manual');
});

test('reviews an agent suggestion before applying it and preserves unrelated typing on undo', async ({
  page,
}) => {
  await page.goto('/');
  const surface = page.locator('.ProseMirror');
  await surface.click();
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.type('First');
  await page.keyboard.press('Enter');
  await page.keyboard.type('Second line');
  const panel = page
    .locator('details')
    .filter({ hasText: 'Agent suggestions' });
  await panel.locator('summary').click();
  const first = surface.locator('p').first();
  const second = surface.locator('p').nth(1);
  const suggest = async () => {
    await second.selectText();
    await panel.getByRole('button', { name: 'Suggest rewrite' }).click();
    await expect(panel.getByRole('status')).toHaveText('ready');
    await expect(panel).toContainText('SECOND LINE');
    await expect(second).toHaveText('Second line');
  };
  await suggest();
  await panel.getByRole('button', { name: 'Reject' }).click();
  await expect(panel.getByRole('status')).toHaveText('rejected');
  await suggest();
  await first.selectText();
  await page.keyboard.type('Updated');
  await panel.getByRole('button', { name: 'Accept' }).click();
  await expect(second).toHaveText('SECOND LINE');
  await surface.focus();
  await page.keyboard.press('ControlOrMeta+z');
  await expect(second).toHaveText('Second line');
  await expect(first).toHaveText('Updated');
  await suggest();
  await second.selectText();
  await page.keyboard.type('Manual');
  await expect(panel.getByRole('status')).toHaveText('conflict');
  await expect(panel.getByRole('button', { name: 'Accept' })).toHaveCount(0);
});

test('applies an allowed AG-UI tool once and ignores replay on another selection', async ({
  page,
}) => {
  await page.goto('/');
  const surface = page.locator('.ProseMirror');
  await surface.click();
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.type('First');
  await page.keyboard.press('Enter');
  await page.keyboard.type('Second');
  const panel = page.locator('details').filter({ hasText: 'AG-UI tool calls' });
  await panel.locator('summary').click();
  // The sandbox keeps a trailing empty paragraph. Undo must preserve it too.
  const paragraphs = surface.locator('p');
  await expect(paragraphs).toHaveText(['First', 'Second', '']);
  await surface.locator('p').first().selectText();
  await panel.getByRole('button', { name: 'Apply bold tool' }).click();
  await expect(panel.getByRole('status')).toHaveText('call-1 · success');
  await expect(surface.locator('strong')).toHaveText('First');
  await surface.locator('p').nth(1).selectText();
  await panel.getByRole('button', { name: 'Replay call' }).click();
  await expect(panel.getByRole('status')).toHaveText('Replay ignored');
  await expect(surface.locator('strong')).toHaveText('First');
  await surface.focus();
  await page.keyboard.press('ControlOrMeta+z');
  await expect(surface.locator('strong')).toHaveCount(0);
  await expect(paragraphs).toHaveText(['First', 'Second', '']);
});
