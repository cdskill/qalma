import { expect, test } from '@playwright/test';

test('streams a local email preview and lets the visitor stop, reject and accept', async ({
  page,
}) => {
  await page.goto('/examples/');
  await page.getByRole('tab', { name: /Email composer/ }).click();
  const surface = page.locator('app-mail-box .ProseMirror');
  const panel = page.locator('app-mail-box app-agent-panel');
  const first = surface.locator('p').first();
  const original = await first.innerText();
  await panel.getByText('Warm up').click();
  await panel.getByText('Stop', { exact: true }).click();
  await expect(panel.getByRole('status')).toContainText('Stopped');
  await panel.getByText('Shorten').click();
  await panel.getByText('Reject').click();
  await expect(first).toHaveText(original);
  await panel.getByText('Warm up').click();
  await expect(panel).toContainText('Thanks for your help!');
  await expect(first).toHaveText(original);
  await panel.getByText('Accept', { exact: true }).click();
  await expect(first).toContainText('Thanks for your help!');
  await surface.focus();
  await page.keyboard.press('ControlOrMeta+z');
  await expect(first).toHaveText(original);
});

test('applies structured tool calls to the selected block without losing table styles', async ({
  page,
}) => {
  await page.goto('/examples/');
  await page.getByRole('tab', { name: /Block document/ }).click();
  const surface = page.locator('app-notion-doc .ProseMirror');
  const panel = page.locator('app-notion-doc app-agent-panel');
  await expect(surface).toContainText('Sketches: Monday');
  await panel.getByText('Make table').click();
  const preview = panel.getByRole('table', { name: 'Suggested table' });
  await expect(preview.locator('td').first()).toHaveText('Sketches');
  await expect(preview.locator('td').nth(1)).toHaveText('Monday');
  await expect(preview).toHaveCSS('border-radius', '8px');
  await expect(surface.locator('table')).toHaveCount(0);
  await panel.getByText('Accept', { exact: true }).click();
  await expect(surface.locator('table')).toHaveCSS('border-radius', '8px');
  await expect(surface.locator('table tr')).toHaveCount(4);
  await expect(surface.locator('table td').last()).toHaveText('Friday');
  await surface.locator('h2').selectText();
  await panel.getByText('Bold + link').click();
  await panel.getByText('Accept', { exact: true }).click();
  await expect(surface.locator('h2 a')).toHaveText('Product brief');
  await expect(surface.locator('h2 strong')).toHaveText('Product brief');
  await surface.focus();
  await page.keyboard.press('ControlOrMeta+z');
  await expect(surface.locator('h2 a')).toHaveCount(0);
  await expect(surface.locator('table')).toHaveCount(1);
});

test('keeps the tool reference readable on a narrow phone', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/docs/ai/');
  await expect(
    page.getByRole('heading', { name: 'Choose tools' }).first(),
  ).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
});
