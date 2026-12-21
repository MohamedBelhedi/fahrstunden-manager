import { deflateRawSync } from 'node:zlib';
import { expect, test, type Locator, type Page } from '@playwright/test';

type SlotTuple = [day: number, start: number, end: number];

/** Same format as the student page. Invented people only. */
function reply(n: number, firstName: string, lastName: string, s: SlotTuple[]): string {
  const content = { v: 1, i: `00000000-0000-4000-8000-00000000000${n}`, w: '2026-12-21', n: [firstName, lastName], s };
  return `${firstName} ${lastName}: Wunschtermine. https://example.test/#r=${deflateRawSync(JSON.stringify(content)).toString('base64url')}`;
}
const at = (day: number, hour: number): SlotTuple => [day, hour * 60, hour * 60 + 60];
const day = (page: Page, name: string) => page.getByRole('region', { name: new RegExp(`^${name}`) });
const dialog = (page: Page) => page.getByRole('dialog');

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-18T18:00:00Z'));
  await page.goto('./#/wuensche');
});

async function paste(page: Page, ...messages: string[]) {
  await page.getByRole('button', { name: 'Nachricht einfügen' }).click();
  await dialog(page).getByRole('textbox', { name: 'Nachrichten' }).fill(messages.join('\n'));
}

async function importNew(page: Page, ...messages: string[]) {
  await paste(page, ...messages);
  for (const select of await dialog(page).getByRole('combobox').all()) await select.selectOption('new');
  await dialog(page).getByRole('button', { name: /übernehmen$/ }).click();
  await expect(dialog(page)).toHaveCount(0);
}

async function drag(page: Page, from: Locator, to: Locator) {
  // Both ends must be on screen; the undo bar and the navigation cover the bottom.
  await to.evaluate((element) => element.scrollIntoView({ block: 'center' }));
  const start = (await from.boundingBox())!;
  const end = (await to.boundingBox())!;
  await page.mouse.move(start.x + start.width / 2, start.y + start.height / 2);
  await page.mouse.down();
  await page.mouse.move(end.x + 60, end.y + end.height / 2, { steps: 5 });
  await expect(page.locator('.target')).toHaveCount(1);
  await page.mouse.up();
}

test('imports several replies after a preview and marks competing wishes', async ({ page }) => {
  await paste(page, reply(1, 'Test', 'Eins', [at(0, 8), at(1, 9)]), reply(2, 'Test', 'Zwei', [at(0, 8)]));
  await expect(dialog(page)).toContainText('ob der Name zum Absender im Messenger passt');
  await expect(dialog(page).getByRole('region', { name: 'Antwort von Test Eins' })).toContainText('Auch gewünscht von Test Zwei');
  await expect(dialog(page).getByRole('button', { name: /übernehmen$/ })).toBeDisabled();
  for (const select of await dialog(page).getByRole('combobox').all()) await select.selectOption('new');
  await dialog(page).getByRole('button', { name: '2 Nachrichten übernehmen' }).click();
  await expect(page.getByRole('heading', { name: 'Offene Wünsche (2)' })).toBeVisible();
  await expect(day(page, 'Montag')).toContainText('2 wollen diesen Termin: Test Eins, Test Zwei');

  await page.getByRole('button', { name: 'Test Eins: Montag 21.12.2026, 08:00–09:00 fest eintragen' }).click();
  await expect(day(page, 'Montag').locator('.appointment')).toContainText('Test Eins');
  await expect(page.getByRole('listitem', { name: 'Wünsche von Test Zwei' })).toContainText('Nicht mehr möglich: schon vergeben');
  await page.getByRole('button', { name: 'Rückgängig' }).click();
  await expect(day(page, 'Montag').locator('.appointment')).toHaveCount(0);
});

test('the same message is not imported twice, a new one replaces only after confirmation', async ({ page }) => {
  const first = reply(1, 'Test', 'Eins', [at(0, 8)]);
  await importNew(page, first);
  await paste(page, first);
  await expect(dialog(page)).toContainText('Schon übernommen.');
  await expect(dialog(page).getByRole('button', { name: /übernehmen$/ })).toBeDisabled();

  await dialog(page).getByRole('textbox', { name: 'Nachrichten' }).fill(reply(2, ' test ', 'EINS', [at(2, 10)]));
  await expect(dialog(page)).toContainText('Es gibt schon offene Wünsche');
  await expect(dialog(page).getByRole('button', { name: /übernehmen$/ })).toBeDisabled();
  await dialog(page).getByLabel('Offene Wünsche durch diese ersetzen').check();
  await dialog(page).getByRole('button', { name: '1 Nachricht übernehmen' }).click();
  await expect(page.getByRole('heading', { name: 'Offene Wünsche (1)' })).toBeVisible();
  await expect(page.getByRole('listitem', { name: 'Wünsche von Test Eins' })).toContainText('Mittwoch 23.12.2026, 10:00–11:00');
});

test('forged replies: 4 slots are rejected, HTML stays text', async ({ page }) => {
  await paste(page, reply(1, 'Test', 'Eins', [at(0, 8), at(0, 9), at(0, 10), at(0, 11)]), reply(2, '<img src=x onerror=alert(1)>', '<b>X</b>', [at(0, 8)]));
  await expect(dialog(page)).toContainText('beschädigt oder unvollständig');
  await expect(dialog(page).getByRole('region')).toHaveCount(1);
  await expect(dialog(page).getByRole('region').locator('strong').first()).toHaveText('<img src=x onerror=alert(1)> <b>X</b>');
  expect(await page.locator('img, b').count()).toBe(0);
});

test('drags to move, swap and resize', async ({ page }) => {
  // The desktop width shows all days next to each other.
  await page.setViewportSize({ width: 1100, height: 1000 });
  await importNew(page, reply(1, 'Test', 'Eins', [at(0, 8)]), reply(2, 'Test', 'Zwei', [at(0, 9)]));
  await page.goto('./#/woche');
  const slot = (name: string, time: string) => day(page, name).locator('.timeline li', { hasText: time });
  const place = async (time: string, student: string) => {
    await day(page, 'Montag').getByRole('button', { name: `${time} vergeben` }).click();
    await expect(dialog(page).getByRole('combobox')).toContainText(student);
    await dialog(page).getByRole('button', { name: 'Fest eintragen' }).click();
    await expect(dialog(page)).toHaveCount(0);
  };
  await place('08:00–09:00', 'Test Eins');
  await place('09:00–10:00', 'Test Zwei');

  await drag(page, slot('Montag', '08:00').locator('.handle').first(), slot('Montag', '09:00–'));
  await expect(slot('Montag', '08:00–09:00')).toContainText('Test Zwei');
  await expect(slot('Montag', '09:00–10:00')).toContainText('Test Eins');

  await drag(page, slot('Montag', '09:00–').locator('.handle').first(), slot('Dienstag', '10:00–'));
  await expect(slot('Dienstag', '10:00–11:00')).toContainText('Test Eins');

  const handle = (await slot('Dienstag', '10:00–').locator('.handle').last().boundingBox())!;
  await page.mouse.move(handle.x + 20, handle.y + 20);
  await page.mouse.down();
  await page.mouse.move(handle.x + 20, handle.y + 52, { steps: 4 });
  await expect(page.locator('.drag-label')).toHaveText('bis 11:30 (90 min)');
  await page.mouse.up();
  await expect(slot('Dienstag', '10:00–11:30')).toContainText('Test Eins');
});

test('moves, swaps and cancels with buttons only', async ({ page }) => {
  await importNew(page, reply(1, 'Test', 'Eins', [at(0, 8), at(0, 9)]));
  await page.getByRole('button', { name: /08:00–09:00 fest eintragen/ }).click();
  await expect(day(page, 'Montag').locator('.appointment')).toHaveCount(1);
  await page.getByRole('button', { name: 'Test Eins 08:00–09:00 ändern' }).click();
  await dialog(page).getByRole('button', { name: '15 min früher' }).click();
  await expect(dialog(page).getByRole('alert')).toContainText('außerhalb der Arbeitszeit');
  await dialog(page).getByLabel('Auf einen freien Termin verschieben').selectOption({ label: 'Freitag 25.12.2026, 11:00–12:00' });
  await dialog(page).getByRole('button', { name: '15 min länger' }).click();
  await dialog(page).getByRole('button', { name: 'Änderung speichern' }).click();
  await expect(day(page, 'Freitag').locator('.appointment')).toContainText('11:00–12:15');

  await page.getByRole('button', { name: 'Test Eins 11:00–12:15 ändern' }).click();
  await dialog(page).getByRole('button', { name: /^Termin absagen/ }).click();
  await dialog(page).getByRole('button', { name: 'Termin absagen' }).click();
  await expect(day(page, 'Freitag').locator('.appointment')).toHaveCount(0);
  await page.getByRole('button', { name: 'Rückgängig' }).click();
  await expect(day(page, 'Freitag').locator('.appointment')).toContainText('11:00–12:15');
});

test('fits a small screen and plans offline', async ({ page, context }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await context.setOffline(true);
  await page.reload();
  await importNew(page, reply(1, 'Testvorname', 'Mit-Langem-Nachnamen', [at(0, 8), at(3, 9), at(5, 12)]));
  await page.getByRole('button', { name: /08:00–09:00 fest eintragen/ }).click();
  await expect(day(page, 'Montag').locator('.appointment')).toHaveCount(1);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});

test('drags with a finger without scrolling the page away', async ({ page, context, browserName }) => {
  test.skip(browserName !== 'chromium', 'Touch input needs the Chromium protocol');
  await importNew(page, reply(1, 'Test', 'Eins', [at(0, 8)]));
  await page.getByRole('button', { name: /08:00–09:00 fest eintragen/ }).click();
  const appointment = day(page, 'Montag').locator('.appointment');
  await appointment.evaluate((element) => element.scrollIntoView({ block: 'center' }));
  const from = (await appointment.locator('.handle').first().boundingBox())!;
  const to = (await day(page, 'Montag').locator('.timeline li', { hasText: '10:00–' }).boundingBox())!;
  const scrollY = await page.evaluate(() => window.scrollY);

  const touch = await context.newCDPSession(page);
  const x = from.x + from.width / 2;
  const startY = from.y + from.height / 2;
  const endY = to.y + to.height / 2;
  await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y: startY }] });
  for (let step = 1; step <= 6; step++) {
    await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: startY + ((endY - startY) * step) / 6 }] });
  }
  await expect(page.locator('.target')).toHaveCount(1);
  expect(await page.evaluate(() => window.scrollY)).toBe(scrollY);
  await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await expect(appointment).toContainText('10:00–11:00');
});
