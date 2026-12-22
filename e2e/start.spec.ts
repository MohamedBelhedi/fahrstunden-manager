import { expect, test } from '@playwright/test';

test('the start page leads through the whole week', async ({ page, browser }) => {
  const now = new Date('2026-12-18T18:00:00Z');
  await page.clock.setFixedTime(now);
  // WhatsApp itself must not be opened by the test.
  await page.context().route(/wa\.me|whatsapp/, (route) => route.abort());
  await page.goto('./');
  await page.getByRole('link', { name: 'Ich bin Fahrlehrer' }).click();
  const next = page.getByRole('region', { name: 'Nächster Schritt' });
  const dialog = page.getByRole('dialog');

  await next.getByRole('button', { name: 'Freie Zeiten verschicken' }).click();
  const link = /http\S+$/.exec(await dialog.locator('.message').innerText())![0];
  await dialog.getByRole('link', { name: 'Mit WhatsApp senden' }).click();
  await dialog.getByRole('button', { name: 'Schließen' }).click();
  await expect(next).toContainText('Warte auf Antworten');

  const context = await browser.newContext({ viewport: { width: 375, height: 700 } });
  const student = await context.newPage();
  await student.clock.setFixedTime(now);
  await student.goto(link);
  await student.getByLabel('Vorname').fill('Test');
  await student.getByLabel('Nachname').fill('Eins');
  await student.getByRole('region', { name: /^Montag/ }).getByLabel('08:00–09:00').check();
  await student.getByRole('button', { name: 'Senden' }).click();
  const reply = await student.locator('.message').innerText();
  await context.close();

  await next.getByRole('button', { name: 'Antwort aus WhatsApp einfügen' }).click();
  await dialog.getByRole('textbox', { name: 'Nachrichten' }).fill(reply);
  await dialog.getByRole('combobox').selectOption('new');
  await dialog.getByRole('button', { name: '1 Nachricht übernehmen' }).click();
  await expect(next).toContainText('1 Schüler wartet auf einen Termin');
  await expect(next).toContainText('Test Eins');

  await next.getByRole('link', { name: 'Wünsche ansehen' }).click();
  await page.getByRole('button', { name: /08:00–09:00 fest eintragen$/ }).click();
  await page.getByRole('link', { name: 'Start', exact: true }).click();

  await next.getByRole('button', { name: /^Antworten vorbereiten/ }).click();
  await dialog.getByRole('button', { name: '1 Nachricht vorbereiten' }).click();
  await expect(next).toContainText('1 Bestätigung abschicken');
  await next.getByRole('link', { name: 'Zum Abschicken' }).click();
  await page.getByRole('button', { name: /gesendet, abhaken$/ }).click();
  await page.getByRole('link', { name: 'Was ist als Nächstes zu tun?' }).click();
  await expect(next).toContainText('Warte auf Antworten');
});
