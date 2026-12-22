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

test('loads the deferred playground and accepts edits', async ({ page }) => {
  const issues = collectBrowserIssues(page);
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toContainText(
    'crafted for Angular',
  );

  await page.locator('#playground').scrollIntoViewIfNeeded();
  const editor = page.locator('#playground .ProseMirror');
  await editor.click();
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.press('Backspace');
  await editor.pressSequentially('Hello Qalma');
  await expect(editor).toContainText('Hello Qalma');
  expect(issues).toEqual([]);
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
