import { expect, test } from '@playwright/test';

const SCAM =
  'We want to collab with you! Pay a refundable registration fee within 24 hours and send your OTP. WhatsApp us. Regards, Acme';

const isTooWide = (page) =>
  page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);

test('checks a message, shares the report and deletes it', async ({ page, browser }) => {
  const problems = [];
  page.on('console', (message) => message.type() === 'error' && problems.push(message.text()));

  await page.goto('/');
  expect(await isTooWide(page)).toBe(false);
  await page.getByLabel('Message').fill(SCAM);
  await page.getByRole('button', { name: 'Check this message' }).click();

  // 30 + 25 + 15 + 10 + 10 = 90 points from the text, which count for 15%.
  await expect(page.getByRole('heading', { name: 'Unverified' })).toBeVisible();
  await expect(page.getByText('adds 13.5 of 15 possible points')).toBeVisible();
  await expect(page.getByText('The message asks you to pay')).toBeVisible();
  expect(await isTooWide(page)).toBe(false);

  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download PDF' }).click();
  expect((await download).suggestedFilename()).toBe('report.pdf');

  await page.getByRole('button', { name: 'Share', exact: true }).click();
  await page.getByRole('button', { name: 'Create link' }).click();
  const link = await page.getByLabel('Share link').inputValue();
  const friend = await (await browser.newContext()).newPage();
  await friend.goto(link);
  await expect(friend.getByRole('heading', { name: 'Unverified' })).toBeVisible();
  await expect(friend.getByRole('button', { name: 'Delete report' })).toHaveCount(0);

  page.on('dialog', (dialog) => dialog.accept());
  await page.getByRole('button', { name: 'Delete report' }).click();
  await expect(page.getByLabel('Message')).toBeVisible();
  await friend.reload();
  await expect(friend.getByRole('alert')).toContainText('expired');
  expect(problems).toEqual([]);
});

test('a published community report raises the tier', async ({ page }, { project }) => {
  const handle = `@fake_deals_${project.name}`;
  const check = async () => {
    await page.goto('/');
    await page.getByLabel('Message').fill(`Hello from ${handle}, we loved your last video.`);
    await page.getByRole('button', { name: 'Check this message' }).click();
  };
  await check();
  await expect(page.getByRole('heading', { name: 'Unverified' })).toBeVisible();

  await page.goto('/community');
  const form = page.locator('form').filter({ hasText: 'What happened?' });
  await form.getByLabel('What is it?').selectOption('HANDLE');
  await form.getByLabel('Social media handle').fill(handle);
  await form.getByLabel('What happened?').fill('Asked for a deposit before a contract.');
  await form.getByLabel('What shows this?').fill('A direct message of 3 December.');
  await form.getByRole('button', { name: 'Send report' }).click();
  await expect(page.getByText('Thank you.')).toBeVisible();
  expect(await isTooWide(page)).toBe(false);

  await page.goto('/moderation');
  await page.getByLabel('Username').fill('e2e');
  await page.getByLabel('Password').fill('only-for-browser-tests');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.getByRole('button', { name: handle }).click();
  await page.getByLabel('Reason').fill('Looking at it.');
  await page.getByRole('button', { name: 'Save decision' }).click();
  await page.getByLabel('Public summary').fill('Asked a creator for a deposit.');
  await page.getByLabel('Reason').fill('The message shows it.');
  await page.getByRole('button', { name: 'Save decision' }).click();
  await expect(page.getByLabel('Take down')).toBeVisible();
  expect(await isTooWide(page)).toBe(false);

  await check();
  await expect(page.getByRole('heading', { name: 'Caution' })).toBeVisible();
  await expect(page.getByText('Community reports raised it')).toBeVisible();
});

test('reads a screenshot', async ({ page }) => {
  const picture = await page.context().newPage();
  await picture.setContent(
    '<body style="font:32px Arial;padding:30px;width:800px">Please pay a refundable registration fee to join our campaign.</body>',
  );
  const buffer = await picture.screenshot();
  await picture.close();

  await page.goto('/');
  await page.getByRole('tab', { name: 'Screenshot' }).click();
  await page
    .getByLabel('Screenshot', { exact: true })
    .setInputFiles({ name: 'message.png', mimeType: 'image/png', buffer });
  await page.getByRole('button', { name: 'Check this message' }).click();

  await expect(page.getByText('The message asks you to pay')).toBeVisible({ timeout: 45_000 });
});
