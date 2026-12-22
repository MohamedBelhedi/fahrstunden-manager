import { expect, test, type Browser, type Page } from '@playwright/test';

const dialog = (page: Page) => page.getByRole('dialog');
const day = (page: Page, name: string) => page.getByRole('region', { name: new RegExp(`^${name}`) });
const setTime = (page: Page, time: string) => page.clock.setFixedTime(new Date(time));

/** Student with one appointment on Monday, 2026-12-21, 09:00, confirmed and checked off. Returns the personal link. */
async function confirmAppointment(page: Page): Promise<string> {
  await setTime(page, '2026-12-18T18:00:00Z');
  await page.goto('./#/schueler');
  await page.getByRole('button', { name: 'Schüler hinzufügen' }).click();
  await page.getByLabel('Vorname').fill('Test');
  await page.getByLabel('Nachname').fill('Eins');
  await page.getByLabel(/^Telefonnummer/).fill('0170 7654321');
  await page.getByRole('button', { name: 'Speichern' }).click();
  await expect(dialog(page)).toHaveCount(0);
  await page.goto('./#/woche');
  await day(page, 'Montag').getByRole('button', { name: '09:00–10:00 vergeben' }).click();
  await dialog(page).getByRole('combobox').selectOption({ index: 1 });
  await dialog(page).getByRole('button', { name: 'Fest eintragen' }).click();
  await expect(dialog(page)).toHaveCount(0);

  await page.goto('./#/senden');
  await page.getByRole('button', { name: /^Antworten vorbereiten/ }).click();
  await expect(dialog(page)).toContainText('Bestätigung: Montag 21.12.2026, 09:00–10:00');
  await dialog(page).getByRole('button', { name: '1 Nachricht vorbereiten' }).click();
  await expect(page.locator('.badge')).toHaveText('1 offen');
  const text = await page.locator('.message').innerText();
  expect(text).toMatch(/^Deine festen Termine: Montag, 21\.12\.2026, 09:00\. Ansehen oder absagen: http\S+#t=[\w-]+$/);
  await expect(page.getByRole('link', { name: 'Mit WhatsApp senden' })).toHaveAttribute('href', /^https:\/\/wa\.me\/491707654321\?text=/);
  await page.getByRole('button', { name: /gesendet, abhaken$/ }).click();
  await expect(page.getByText('Zurzeit liegt keine Nachricht zum Senden bereit.')).toBeVisible();
  await expect(page.locator('.badge')).toHaveCount(0);
  return /http\S+$/.exec(text)![0];
}

async function openAsStudent(browser: Browser, link: string, time: string): Promise<Page> {
  const context = await browser.newContext({ viewport: { width: 320, height: 700 } });
  const student = await context.newPage();
  await setTime(student, time);
  await student.goto(link);
  return student;
}

async function pasteCancellation(page: Page, text: string, date: string, time: string) {
  await page.goto('./#/wuensche');
  await page.getByRole('button', { name: 'Nachricht einfügen' }).click();
  await dialog(page).getByRole('textbox', { name: 'Nachrichten' }).fill(text);
  await expect(dialog(page).getByRole('button', { name: /übernehmen$/ })).toBeDisabled();
  await dialog(page).getByLabel('Datum').fill(date);
  await dialog(page).getByLabel('Uhrzeit').fill(time);
}

test('late cancellation: warning, chargeable list and message about the free slot', async ({ page, browser, baseURL }) => {
  // The whole way from planning to cancelling must stay on the own server.
  const foreign: string[] = [];
  const watch = (target: Page) => target.on('request', (request) => {
    if (!request.url().startsWith(baseURL!) && !request.url().startsWith('blob:')) foreign.push(request.url());
  });
  watch(page);
  const link = await confirmAppointment(page);
  const student = await openAsStudent(browser, link, '2026-12-20T08:01:00Z');
  watch(student);
  await student.reload();
  await student.getByRole('button', { name: /absagen$/ }).click();
  await expect(dialog(student).getByRole('heading')).toHaveText('Absage kostenpflichtig');
  await expect(dialog(student)).toContainText(
    'Dein Termin am 21.12.2026 um 09:00 beginnt in weniger als 24 Stunden. Wenn du jetzt absagst, wird dir die Fahrstunde berechnet.',
  );
  await expect(dialog(student).getByRole('button', { name: 'Termin behalten' })).toHaveClass('primary');
  await dialog(student).getByRole('button', { name: 'Kostenpflichtig absagen' }).click();
  await expect(dialog(student)).toContainText('Die Absage gilt erst, wenn du die Nachricht abgeschickt hast.');
  const text = await student.locator('.message').innerText();
  expect(text).toMatch(/^Test Eins sagt ab: Montag, 21\.12\.2026, 09:00 \(kostenpflichtig\)\. http\S+#c=[\w-]+$/);
  expect(await student.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  await student.context().close();

  await setTime(page, '2026-12-20T10:00:00Z');
  await pasteCancellation(page, text, '2026-12-20', '09:00');
  await expect(dialog(page)).toContainText('Kostenlos: rechtzeitig');
  await dialog(page).getByLabel('Uhrzeit').fill('09:01');
  await expect(dialog(page)).toContainText('Kostenpflichtig: weniger als 24 Stunden');
  await dialog(page).getByRole('button', { name: '1 Nachricht übernehmen' }).click();
  await expect(day(page, 'Montag').locator('.appointment')).toHaveCount(0);

  await page.goto('./#/senden');
  await expect(page.locator('.message')).toHaveText(/^Ein Termin ist frei: Montag, 21\.12\.2026, 09:00\. http\S+#w=/);
  await page.goto('./#/absagen');
  await expect(page.getByRole('listitem', { name: 'Absage von Test Eins' })).toContainText('Absage kam an: 20.12.2026, 09:01');
  await page.getByRole('button', { name: 'Nicht berechnen' }).click();
  await expect(page.getByText('Keine offenen kostenpflichtigen Absagen.')).toBeVisible();

  await page.goto('./#/wuensche');
  await page.getByRole('button', { name: 'Nachricht einfügen' }).click();
  await dialog(page).getByRole('textbox', { name: 'Nachrichten' }).fill(text);
  await expect(dialog(page)).toContainText('Schon abgesagt.');
  expect(foreign).toEqual([]);
});

test('free cancellation, and none after the start', async ({ page, browser }) => {
  const link = await confirmAppointment(page);
  const student = await openAsStudent(browser, link, '2026-12-20T08:00:00Z');
  await student.getByRole('button', { name: /absagen$/ }).click();
  await dialog(student).getByRole('button', { name: 'Kostenlos absagen' }).click();
  await expect(student.locator('.message')).toContainText('(kostenlos)');
  const payload = /#c=([\w-]+)$/.exec(await student.locator('.message').innerText())![1]!;
  await setTime(student, '2026-12-21T08:00:00Z');
  await student.reload();
  await expect(student.getByText('Eine Absage ist nicht mehr möglich.')).toBeVisible();
  await expect(student.getByRole('button', { name: /absagen$/ })).toHaveCount(0);
  await student.context().close();

  // The instructor opens the cancellation link instead of copying it.
  await setTime(page, '2026-12-20T08:05:00Z');
  await page.goto(`./#/absage=${payload}`);
  await expect(dialog(page)).toContainText('Absage: Test Eins');
  await dialog(page).getByRole('button', { name: 'Gerade eben' }).click();
  await dialog(page).getByRole('button', { name: '1 Nachricht übernehmen' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Start');
});

test('a moved appointment prepares a message with old and new time', async ({ page, browser }) => {
  await confirmAppointment(page);
  await page.goto('./#/woche');
  await page.getByRole('button', { name: /^Test Eins .* ändern$/ }).click();
  await dialog(page).getByRole('button', { name: '15 min später' }).click();
  await dialog(page).getByRole('button', { name: 'Änderung speichern' }).click();
  await expect(dialog(page)).toHaveCount(0);
  await page.goto('./#/senden');
  const text = await page.locator('.message').innerText();
  expect(text).toContain('vorher Montag, 21.12.2026, 09:00–10:00, jetzt Montag, 21.12.2026, 09:15–10:15.');
  const student = await openAsStudent(browser, /http\S+$/.exec(text)![0], '2026-12-21T07:00:00Z');
  await expect(student.getByText('Du kannst bis zum Beginn kostenlos absagen.')).toBeVisible();
  await student.context().close();
});

test('message texts can be changed and are checked', async ({ page }) => {
  await page.goto('./#/einstellungen');
  await page.getByText('Texte ändern').click();
  const field = page.getByRole('textbox', { name: 'Bestätigung' });
  await field.fill('Fest: {Liste}');
  await expect(page.getByRole('alert')).toContainText('Es fehlt: {Link}');
  await expect(page.getByRole('button', { name: 'Texte speichern' })).toBeDisabled();
  await field.fill('Fest: {Liste} {Link}');
  await page.getByRole('button', { name: 'Texte speichern' }).click();
  await expect(page.getByText('Gespeichert.', { exact: true })).toBeVisible();
  await page.reload();
  await page.getByText('Texte ändern').click();
  await expect(field).toHaveValue('Fest: {Liste} {Link}');
});
