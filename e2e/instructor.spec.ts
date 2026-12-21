import { expect, test, type Page } from '@playwright/test';

// Friday evening in Berlin: the upcoming week starts on 2026-12-21.
test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-18T18:00:00Z'));
});

const day = (page: Page, name: string) => page.getByRole('region', { name: new RegExp(`^${name}`) });

async function addStudent(page: Page, firstName: string, lastName: string) {
  await page.goto('./#/schueler');
  await page.getByRole('button', { name: 'Schüler hinzufügen' }).click();
  await page.getByLabel('Vorname').fill(firstName);
  await page.getByLabel('Nachname').fill(lastName);
  await page.getByRole('button', { name: 'Speichern' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
}

test('shows the upcoming week with the default slots', async ({ page }) => {
  await page.goto('./#/woche');
  await expect(page.getByText('Kommende Woche')).toBeVisible();
  await expect(day(page, 'Montag')).toContainText('21.12.2026');
  await expect(day(page, 'Montag')).toContainText('8 frei');
  await expect(day(page, 'Freitag')).toContainText('7 frei');
  await expect(day(page, 'Samstag')).toContainText('5 frei');
  await expect(day(page, 'Montag').getByRole('button', { name: 'Prüfung' })).toHaveCount(0);
  await expect(day(page, 'Mittwoch').getByRole('button', { name: 'Prüfung' })).toBeVisible();
});

test('changes start and break of one day and keeps them after a reload', async ({ page }) => {
  await page.goto('./#/woche');
  await day(page, 'Montag').getByRole('button', { name: 'Zeiten' }).click();
  await page.getByLabel('08:30').check();
  await page.getByRole('button', { name: '15 min früher' }).click();
  await expect(page.getByLabel('von')).toHaveValue('13:15');
  await page.getByRole('button', { name: 'Speichern' }).click();
  await expect(day(page, 'Montag')).toContainText('08:30–09:30');
  await page.reload();
  await expect(day(page, 'Montag')).toContainText('13:15–14:30');
  await expect(day(page, 'Dienstag')).toContainText('08:00–09:00');
});

test('does not accept a Friday after 17:30', async ({ page }) => {
  await page.goto('./#/woche');
  await day(page, 'Freitag').getByRole('button', { name: 'Zeiten' }).click();
  await page.getByLabel(/^Ende/).fill('17:45');
  await expect(page.getByRole('alert')).toContainText('spätestens um 17:30');
  await expect(page.getByRole('button', { name: 'Speichern' })).toBeDisabled();
});

test('plans an exam and removes it again', async ({ page }) => {
  await page.goto('./#/woche');
  await day(page, 'Mittwoch').getByRole('button', { name: 'Prüfung' }).click();
  await page.getByRole('dialog').getByLabel('08:00–09:00').check();
  await page.getByRole('dialog').getByLabel('09:00–10:00').check();
  await expect(page.getByRole('dialog')).toContainText('Von 08:00 bis 10:00 sind keine Termine möglich.');
  await page.getByRole('dialog').getByRole('button', { name: 'Sperren' }).click();
  await expect(day(page, 'Mittwoch')).toContainText('6 frei');
  await day(page, 'Mittwoch').getByRole('button', { name: 'Prüfung 08:00–10:00 aufheben' }).click();
  await page.getByRole('button', { name: 'Aufheben', exact: true }).click();
  await expect(day(page, 'Mittwoch')).toContainText('8 frei');
});

test('blocks a whole day', async ({ page }) => {
  await page.goto('./#/woche');
  await day(page, 'Samstag').getByRole('button', { name: 'Sperren' }).click();
  await page.getByLabel('Ganzer Tag').check();
  await page.getByRole('dialog').getByRole('button', { name: 'Sperren' }).click();
  await expect(day(page, 'Samstag')).toContainText('0 frei');
  await expect(day(page, 'Samstag')).toContainText('Urlaub');
});

test('shows HTML in names as text only', async ({ page }) => {
  await addStudent(page, '<img src=x onerror=alert(1)>', '<b>Test</b>');
  await expect(page.getByRole('heading', { level: 2 })).toHaveText('<img src=x onerror=alert(1)> <b>Test</b>');
  expect(await page.locator('.people img, .people b').count()).toBe(0);
});

test('requires both names, edits and deletes a student', async ({ page }) => {
  await page.goto('./#/schueler');
  await page.getByRole('button', { name: 'Schüler hinzufügen' }).click();
  await page.getByLabel('Vorname').fill('Test');
  await expect(page.getByRole('button', { name: 'Speichern' })).toBeDisabled();
  await page.getByRole('button', { name: 'Abbrechen' }).click();

  await addStudent(page, 'Test', 'Eins');
  await page.getByRole('button', { name: 'Test Eins bearbeiten' }).click();
  await page.getByLabel(/^Telefonnummer/).fill('0170 1234567');
  await page.getByRole('button', { name: 'Speichern' }).click();
  await expect(page.getByText('+491701234567')).toBeVisible();
  await page.getByRole('button', { name: 'Test Eins löschen' }).click();
  await page.getByRole('button', { name: 'Endgültig löschen' }).click();
  await expect(page.getByText('Noch keine Schüler eingetragen.')).toBeVisible();
});

test('restores a backup on another device', async ({ page, browser, baseURL }) => {
  const password = 'nur-ein-testwert';
  // The test runner sets a download folder, which makes Chromium cancel the download
  // on Windows. So the file content is taken from the blob that the app offers.
  await page.addInitScript(() => {
    const original = URL.createObjectURL.bind(URL);
    URL.createObjectURL = (blob: Blob) => {
      (window as unknown as { offeredFile: Blob }).offeredFile = blob;
      return original(blob);
    };
  });
  await addStudent(page, 'Test', 'Eins');
  await page.goto('./#/einstellungen');
  await page.getByLabel(/^Neues Passwort/).fill(password);
  await page.getByLabel('Passwort wiederholen').fill(password);
  const downloading = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Backup herunterladen' }).click();
  const name = 'fahrstunden-backup-2026-12-18.json';
  expect((await downloading).suggestedFilename()).toBe(name);
  const content = await page.evaluate(() => (window as unknown as { offeredFile: Blob }).offeredFile.text());
  await expect(page.getByText('Letztes Backup: 18.12.2026, 19:00')).toBeVisible();

  const otherDevice = await browser.newContext({ baseURL: baseURL! });
  const other = await otherDevice.newPage();
  await other.goto('./#/einstellungen');
  await other.getByLabel('Backup-Datei').setInputFiles({ name, mimeType: 'application/json', buffer: Buffer.from(content) });
  await other.getByLabel('Passwort des Backups').fill('falsches-passwort');
  await other.getByRole('button', { name: 'Backup prüfen' }).click();
  await expect(other.getByRole('alert')).toContainText('Das Passwort ist falsch');
  await other.getByLabel('Passwort des Backups').fill(password);
  await other.getByRole('button', { name: 'Backup prüfen' }).click();
  await expect(other.getByRole('dialog')).toContainText('Schüler: 1');
  await other.getByRole('button', { name: 'Alles ersetzen' }).click();
  await expect(other.getByText('Backup eingespielt.')).toBeVisible();
  await other.goto('./#/schueler');
  await expect(other.getByRole('heading', { name: 'Test Eins' })).toBeVisible();
  await otherDevice.close();
});

test('reminds of a missing backup after 7 days', async ({ page }) => {
  await addStudent(page, 'Test', 'Eins');
  await page.clock.setFixedTime(new Date('2026-12-25T18:00:01Z'));
  await page.goto('./#/woche');
  await expect(page.getByText('Backup fällig.')).toBeVisible();
});
