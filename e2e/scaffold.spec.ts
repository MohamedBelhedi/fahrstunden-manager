import { expect, test } from '@playwright/test';

test('navigates between all instructor views', async ({ page }) => {
  await page.goto('./#/uebersicht');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Start');
  for (const name of ['Woche', 'Wünsche', 'Zu senden', 'Mehr']) {
    await page.getByRole('link', { name, exact: true }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(name);
  }
  await page.getByRole('link', { name: /^Schüler/ }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Schüler');
  await page.getByRole('link', { name: 'Mehr', exact: true }).click();
  await page.getByRole('link', { name: 'Einstellungen und Backup' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Einstellungen und Backup');
});

test('returns from a legal page to the student link', async ({ page }) => {
  await page.goto('./#w=abc');
  await page.getByRole('link', { name: 'Datenschutz' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Datenschutz');
  await page.getByRole('button', { name: 'Zurück' }).click();
  await expect(page).toHaveURL(/#w=abc$/);
});

test('requests own files only and respects the CSP', async ({ page, baseURL }) => {
  const foreign: string[] = [];
  const errors: string[] = [];
  page.on('request', (request) => {
    if (!request.url().startsWith(baseURL!)) foreign.push(request.url());
  });
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  page.on('pageerror', (error) => errors.push(error.message));

  await page.goto('./#/woche');
  await expect(page.locator('meta[http-equiv="Content-Security-Policy"]')).toHaveAttribute(
    'content',
    /connect-src 'self'/,
  );
  await page.evaluate(() => navigator.serviceWorker.ready);
  expect(foreign).toEqual([]);
  expect(errors).toEqual([]);
});

test('page content does not scroll sideways', async ({ page }) => {
  for (const hash of ['#/uebersicht', '#/woche', '#/schueler', '#/einstellungen', '#/mehr', '#/datenschutz', '#/impressum', '#/senden', '#/absagen', '#/wuensche', '#/start', '#/meine-termine', '#w=abc', '#r=abc']) {
    await page.goto(`./${hash}`);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow, hash).toBeLessThanOrEqual(0);
  }
});

test('starts offline after the first visit', async ({ page, context, browserName }) => {
  test.skip(browserName === 'webkit', 'Playwright cannot serve service workers offline in WebKit');
  await page.goto('./#/woche');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Woche');
});

test('legal pages are complete', async ({ page }) => {
  for (const name of ['impressum', 'datenschutz']) {
    await page.goto(`./#/${name}`);
    await expect(page.getByRole('main')).toContainText('32427 Minden');
    await expect(page.getByRole('main')).not.toContainText(/Platzhalter|\[/);
  }
});
