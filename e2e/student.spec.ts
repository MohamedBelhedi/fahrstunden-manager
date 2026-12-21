import { expect, test, type Page } from '@playwright/test';

const FRIDAY_EVENING = new Date('2026-12-18T18:00:00Z');

async function createWeekLink(page: Page): Promise<string> {
  await page.clock.setFixedTime(FRIDAY_EVENING);
  await page.goto('./#/einstellungen');
  await page.getByLabel('Telefonnummer', { exact: true }).fill('0170 1234567');
  await page.getByRole('button', { name: 'Nummer speichern' }).click();
  await expect(page.getByText('Gespeichert.', { exact: true })).toBeVisible();
  await page.goto('./#/woche');
  await page.getByRole('button', { name: 'Woche teilen' }).click();
  const text = await page.locator('.message').innerText();
  expect(text).toMatch(/^Die Termine für nächste Woche sind da\. Wähle bis zu 3 Wunschtermine: http\S+#w=[\w-]+$/);
  const href = await page.getByRole('link', { name: 'Mit WhatsApp senden' }).getAttribute('href');
  expect(href).toBe(`https://wa.me/?text=${encodeURIComponent(text)}`);
  return /http\S+$/.exec(text)![0];
}

test('student picks up to 3 slots and gets a finished message', async ({ page, browser }) => {
  const link = await createWeekLink(page);
  const context = await browser.newContext({ viewport: { width: 375, height: 700 } });
  const student = await context.newPage();
  await student.clock.setFixedTime(FRIDAY_EVENING);
  await student.goto(link);

  await expect(student.getByText('Andere wählen vielleicht denselben Termin.')).toBeVisible();
  await expect(student.getByRole('navigation')).toHaveCount(0);
  const monday = student.getByRole('region', { name: /^Montag/ });
  const send = student.getByRole('button', { name: 'Senden' });
  await monday.getByLabel('08:00–09:00').check();
  await expect(send).toBeDisabled();
  await student.getByLabel('Vorname').fill('Test');
  await expect(send).toBeDisabled();
  await student.getByLabel('Nachname').fill('Eins');
  await expect(send).toBeEnabled();

  await monday.getByLabel('09:00–10:00').check();
  await student.getByRole('region', { name: /^Samstag/ }).getByLabel('12:00–13:00').check();
  await expect(student.getByText('3 von 3 gewählt')).toBeVisible();
  await expect(monday.getByLabel('10:00–11:00')).toBeDisabled();
  await monday.getByLabel('09:00–10:00').uncheck();
  await expect(monday.getByLabel('10:00–11:00')).toBeEnabled();

  await send.click();
  const text = await student.locator('.message').innerText();
  expect(text).toMatch(
    /^Test Eins: Wunschtermine Montag, 21\.12\.2026, 08:00 und Samstag, 26\.12\.2026, 12:00\. http\S+#r=[\w-]+$/,
  );
  await expect(student.getByRole('link', { name: 'Mit WhatsApp senden' })).toHaveAttribute(
    'href',
    `https://wa.me/491701234567?text=${encodeURIComponent(text)}`,
  );
  await expect(student.getByRole('dialog')).toContainText('noch nicht fest');

  await student.reload();
  await expect(student.getByLabel('Vorname')).toHaveValue('Test');
  await context.close();
});

test('student page stays inside the screen and never contacts other servers', async ({ page, browser, baseURL }) => {
  const link = await createWeekLink(page);
  const context = await browser.newContext({ viewport: { width: 320, height: 640 } });
  const student = await context.newPage();
  const foreign: string[] = [];
  student.on('request', (request) => {
    if (!request.url().startsWith(baseURL!)) foreign.push(request.url());
    expect(request.url()).not.toContain('#');
  });
  await student.clock.setFixedTime(FRIDAY_EVENING);
  await student.goto(link);
  await expect(student.getByRole('button', { name: 'Senden' })).toBeVisible();
  const overflow = await student.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
  expect(foreign).toEqual([]);
  await context.close();
});

test('an old link says that the week is over', async ({ page }) => {
  const link = await createWeekLink(page);
  await page.clock.setFixedTime(new Date('2026-12-27T22:59:00Z'));
  await page.goto('about:blank');
  await page.goto(link);
  await expect(page.getByText('In diesem Link ist kein Termin mehr frei.')).toBeVisible();
  await page.clock.setFixedTime(new Date('2026-12-27T23:01:00Z'));
  await page.reload();
  await expect(page.getByText('Diese Woche ist vorbei.')).toBeVisible();
});

test('exams are visible, other reasons are not', async ({ page }) => {
  await page.clock.setFixedTime(FRIDAY_EVENING);
  await page.goto('./#/woche');
  const block = async (day: RegExp, button: string) => {
    await page.getByRole('region', { name: day }).getByRole('button', { name: button }).click();
    await page.getByRole('dialog').getByLabel('08:00–09:00').check();
    await page.getByRole('dialog').getByRole('button', { name: 'Sperren' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
  };
  await block(/^Mittwoch/, 'Prüfung');
  await block(/^Freitag/, 'Sperren');
  await page.goto(await createWeekLink(page));
  await expect(page.getByRole('region', { name: /^Mittwoch/ })).toContainText('08:00–09:00 Prüfung');
  await expect(page.getByRole('region', { name: /^Freitag/ })).toContainText('08:00–09:00 nicht verfügbar');
  await expect(page.getByText('Urlaub')).toHaveCount(0);
});

test('a damaged link is explained', async ({ page }) => {
  await page.goto('./#w=kaputt');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Link nicht lesbar');
});

test('a student without a link never lands in the planner', async ({ page, browser }) => {
  const link = await createWeekLink(page);
  const context = await browser.newContext({ viewport: { width: 375, height: 700 } });
  const student = await context.newPage();
  await student.clock.setFixedTime(FRIDAY_EVENING);
  await student.goto(new URL('./', link).href);
  await student.getByRole('link', { name: 'Ich bin Fahrschüler' }).click();
  await expect(student.getByRole('heading', { level: 1 })).toHaveText('Deine Fahrstunden');
  await expect(student.getByRole('navigation')).toHaveCount(0);

  await student.goto(link);
  await expect(student.getByRole('heading', { level: 1 })).toHaveText('Wunschtermine wählen');
  await student.goto('about:blank');
  await student.goto(new URL('./', link).href);
  await student.getByRole('link', { name: 'Wunschtermine wählen, Woche ab 21.12.2026' }).click();
  await expect(student.getByRole('button', { name: 'Senden' })).toBeVisible();
  await context.close();

  await page.goto('about:blank');
  await page.goto(new URL('./', link).href);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Woche');
});

test('an opened reply link shows the wishes and the way into the plan', async ({ page }) => {
  await page.goto(await createWeekLink(page));
  await page.getByLabel('Vorname').fill('Test');
  await page.getByLabel('Nachname').fill('Eins');
  await page.getByRole('region', { name: /^Montag/ }).getByLabel('08:00–09:00').check();
  await page.getByRole('button', { name: 'Senden' }).click();
  const message = await page.locator('.message').innerText();
  await page.goto(/http\S+$/.exec(message)![0]);
  await expect(page.getByText('Noch nicht eingetragen.')).toBeVisible();
  await expect(page.getByRole('region', { name: 'Wünsche' })).toContainText('Montag 21.12.2026, 08:00–09:00');

  await page.getByRole('link', { name: 'Weiter zu „Wünsche“' }).click();
  await page.getByRole('button', { name: 'Nachricht einfügen' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('textbox', { name: 'Nachrichten' }).fill(message);
  await dialog.getByRole('combobox').selectOption('new');
  await dialog.getByRole('button', { name: '1 Nachricht übernehmen' }).click();
  await page.getByRole('button', { name: /08:00–09:00 fest eintragen$/ }).click();
  await expect(page.getByRole('region', { name: /^Montag/ }).locator('.appointment')).toContainText('Test Eins');
});
