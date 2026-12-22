import { expect, test, type Page } from '@playwright/test';

function collectBrowserIssues(page: Page): string[] {
  const issues: string[] = [];
  page.on('pageerror', (error) => issues.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error' || message.type() === 'warning') {
      issues.push(message.text());
    }
  });
  return issues;
}

test('keeps edits, formatting and undo history when reopening the playground', async ({
  page,
}) => {
  const issues = collectBrowserIssues(page);
  await page.goto('/?ref=docs');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    'Rich text editing for Angular.',
  );
  const open = page.getByRole('button', { name: 'Open playground' });
  const close = page.getByRole('button', { name: 'Close playground' });
  await expect(page.locator('app-playground')).toHaveCount(0);
  await open.click();
  await expect(page).toHaveURL(/#playground$/);
  await expect(close).toHaveAttribute('aria-expanded', 'true');

  await page.locator('#playground').scrollIntoViewIfNeeded();
  const editor = page.locator('#playground .ProseMirror');
  await editor.click();
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.press('Backspace');
  await editor.pressSequentially('Hello Qalma');
  await expect(editor).toContainText('Hello Qalma');
  await page.keyboard.press('ControlOrMeta+a');
  const toolbar = page.locator('#playground app-playground-toolbar');
  await toolbar.getByRole('button', { name: 'Italic', exact: true }).click();
  await expect(editor.locator('em')).toHaveText('Hello Qalma');
  await close.click();
  await expect(open).toHaveAttribute('aria-expanded', 'false');
  await expect(page).toHaveURL(/\/\?ref=docs$/);
  await expect(editor).toBeHidden();
  await page.getByRole('link', { name: 'Playground', exact: true }).click();
  await expect(page).toHaveURL(/\/\?ref=docs#playground$/);
  await expect(editor).toBeVisible();
  await expect(editor.locator('em')).toHaveText('Hello Qalma');
  await toolbar.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(editor.locator('em')).toHaveCount(0);
  await expect(editor).toHaveText('Hello Qalma');
  expect(issues).toEqual([]);
});

test('keeps edits and shows live HTML when switching examples', async ({
  page,
}) => {
  const issues = collectBrowserIssues(page);
  await page.goto('/');
  const demo = page.locator('app-home-demo');
  const editor = demo.locator('.ProseMirror:visible');
  await expect(editor).toContainText('The morning visitor');
  const code = demo.locator('pre');
  await expect(code).toContainText('import {');
  await expect(code).toContainText('const editor = createQalmaEditor(');
  await expect(code).toContainText('HeadingsPlugin');
  await editor.click();
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.type('A visitor');
  await demo.getByRole('button', { name: 'Output' }).click();
  await expect(demo.locator('pre')).toContainText('A visitor');
  await demo.getByRole('button', { name: 'Comment', exact: true }).click();
  await expect(editor).toContainText('three soft taps');
  await expect(demo.locator('pre')).toContainText(
    '<strong>three soft taps</strong>',
  );
  await demo.getByRole('button', { name: 'editor.ts' }).click();
  await expect(code).toContainText('BoldPlugin');
  await expect(code).not.toContainText('HeadingsPlugin');
  await demo.getByRole('button', { name: 'Article' }).click();
  await expect(editor).toHaveText('A visitor');
  expect(issues).toEqual([]);
});

test('respects reduced motion and remembers the switch on mobile', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  const motion = page.getByRole('switch', { name: 'Motion' });
  await expect(page.locator('.ProseMirror:visible')).toBeVisible();
  await expect(motion).not.toBeChecked();
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await expect(motion).toBeChecked();
  await motion.press('Space');
  await expect(motion).not.toBeChecked();
  await page.reload();
  await expect(page.locator('.ProseMirror:visible')).toBeVisible();
  await expect(motion).not.toBeChecked();
  await page.getByRole('button', { name: 'Code', exact: true }).click();
  await expect(page.locator('pre')).toContainText('createQalmaEditor');
  await page.getByRole('button', { name: 'Editor', exact: true }).click();
  await expect(page.locator('.ProseMirror:visible')).toBeVisible();
});

test('posts styled mentions without editor metadata', async ({ page }) => {
  const issues = collectBrowserIssues(page);
  await page.goto('/examples');
  const editor = page.locator('app-comment-box .ProseMirror');
  await expect(editor).toHaveCSS('white-space', 'pre-wrap');
  await editor.click();
  await page.keyboard.press('@');
  await page.getByRole('option', { name: /Lina Mansour/ }).click();
  await page.getByRole('button', { name: 'Comment', exact: true }).click();

  const comments = page.locator('.qalma-comment-body');
  await expect(comments).toHaveCount(3);
  const label = comments.last().locator('.qalma-mention');
  await expect(label).toHaveText('@Lina Mansour');
  await expect(label).not.toHaveAttribute('contenteditable');
  await expect(label).not.toHaveAttribute('data-mention-id');
  expect(issues).toEqual([]);
});
