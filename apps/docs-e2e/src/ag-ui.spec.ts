import { expect, test } from '@playwright/test';

test('opens a host draft, reviews a rewrite and inserts an interactive card with undo', async ({
  page,
}) => {
  await page.goto('/examples/');
  await page
    .locator('app-comment-box .ProseMirror')
    .waitFor({ timeout: 15000 });
  await page.getByRole('tab', { name: /AG-UI chat/ }).click();
  const chat = page.locator('app-ag-ui-chat');
  const button = (name: string) =>
    chat.getByRole('button', { name, exact: true });
  const editor = chat.locator('.ProseMirror');
  await expect(editor).toHaveCount(0);
  await button('Draft a review request').click();
  await expect(chat.getByRole('status')).toContainText('call-1 · success');
  await expect(editor).toContainText('I just wanted');
  await button('Shorten text').click();
  await expect(chat.getByRole('region', { name: 'Assistant' })).toContainText(
    'Could you review',
  );
  await expect(editor).toContainText('I just wanted');
  await button('Reject').click();
  await expect(chat.getByRole('status')).toContainText('rejected');
  await button('Shorten text').click();
  await button('Apply').click();
  await expect(editor.locator('p').first()).toHaveText(
    'Could you review the release notes by Friday?',
  );
  await button('Insert QA-42 card').click();
  await expect(chat).toContainText('Replace QA-42 with its ticket card.');
  const card = editor.getByRole('region', { name: 'Ticket QA-42' });
  await expect(card).toHaveCount(0);
  await button('Apply').click();
  await expect(card).toContainText('Review the release notes');
  await button('Undo').click();
  await expect(card).toHaveCount(0);
  await expect(editor.locator('p').last()).toHaveText('QA-42');
  await button('Insert QA-42 card').click();
  await button('Apply').click();
  await button('Mark QA-42 done').click();
  await expect(card).toContainText('Done');
});

test('cancels the old request on close and fits a phone screen', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/examples?example=ag-ui-chat');
  const chat = page.locator('app-ag-ui-chat');
  const button = (name: string) =>
    chat.getByRole('button', { name, exact: true });
  await button('Draft a review request').click();
  await button('Shorten text').click();
  await button('Stop').click();
  await expect(chat.getByRole('status')).toContainText('stopped');
  await button('Insert QA-42 card').click();
  await button('Close draft').click();
  await button('Draft a review request').click();
  await expect(chat.getByRole('status')).toContainText('call-4 · success');
  const editor = chat.locator('.ProseMirror');
  await expect(editor).toContainText('I just wanted');
  await expect(button('Apply')).toHaveCount(0);
  await expect(
    editor.getByRole('region', { name: 'Ticket QA-42' }),
  ).toHaveCount(0);
  await button('Shorten text').click();
  await expect(button('Apply')).toBeVisible();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
  await chat.getByRole('link', { name: /AG-UI guide/ }).click();
  await expect(
    page.getByRole('heading', { name: 'AG-UI tool calls' }).first(),
  ).toBeVisible();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
});

test('links the home demo to the protocol diagram and the live example', async ({
  page,
}) => {
  await page.goto('/');
  const guide = page
    .locator('#agent')
    .getByRole('link', { name: 'AG-UI guide' });
  await expect(guide).toHaveAttribute('href', /\/docs\/ag-ui$/);
  await guide.click();
  const figure = page.getByRole('figure', { name: 'AG-UI round trip' });
  await expect(figure).toContainText('rewrite_text');
  for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: 844 });
    await expect(figure).toBeVisible();
    expect(
      await figure.evaluate((el) => el.scrollWidth - el.clientWidth),
    ).toBeLessThanOrEqual(1);
  }
  await page
    .getByRole('link', { name: /Try AG-UI chat in the examples/ })
    .click();
  await expect(
    page.getByRole('button', { name: 'Draft a review request' }),
  ).toBeVisible();
});
