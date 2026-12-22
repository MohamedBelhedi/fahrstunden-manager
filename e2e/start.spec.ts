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

test('a link that no longer matches the plan is reported until a new one is sent', async ({ page, browser }) => {
  await page.clock.setFixedTime(new Date('2026-12-18T18:00:00Z'));
  await page.context().route(/wa\.me|whatsapp/, (route) => route.abort());
  const dialog = page.getByRole('dialog');
  const monday = page.getByRole('region', { name: /^Montag/ });
  const outdated = page.getByRole('region', { name: 'Verschickter Link ist veraltet' });
  const send = async () => {
    const text = await dialog.locator('.message').innerText();
    await dialog.getByRole('link', { name: 'Mit WhatsApp senden' }).click();
    await dialog.getByRole('button', { name: 'Schließen' }).click();
    return /http\S+$/.exec(text)![0];
  };

  await page.goto('./#/schueler');
  await page.getByRole('button', { name: 'Schüler hinzufügen' }).click();
  await page.getByLabel('Vorname').fill('Test');
  await page.getByLabel('Nachname').fill('Eins');
  await page.getByRole('button', { name: 'Speichern' }).click();
  await expect(dialog).toHaveCount(0);
  await page.goto('./#/woche');
  await monday.getByRole('button', { name: '09:00–10:00 vergeben' }).click();
  await dialog.getByRole('combobox').selectOption({ index: 1 });
  await dialog.getByRole('button', { name: 'Fest eintragen' }).click();
  await expect(dialog).toHaveCount(0);
  await page.getByRole('button', { name: 'Woche teilen' }).click();
  const oldLink = await send();
  await expect(outdated).toHaveCount(0);

  await monday.getByRole('button', { name: 'Test Eins 09:00–10:00 ändern' }).click();
  await dialog.getByRole('button', { name: '15 min länger' }).click();
  await dialog.getByRole('button', { name: '15 min länger' }).click();
  await dialog.getByRole('button', { name: 'Änderung speichern' }).click();
  await expect(outdated).toContainText('Nicht mehr frei:');
  await expect(outdated.getByRole('listitem')).toHaveText(['Montag 21.12.2026, 10:00–11:00']);
  await page.getByRole('link', { name: 'Start', exact: true }).click();
  await expect(outdated).toBeVisible();

  await page.clock.setFixedTime(new Date('2026-12-18T18:20:00Z'));
  await page.reload();
  await outdated.getByRole('button', { name: 'Neuen Link verschicken' }).click();
  const newLink = await send();
  await expect(outdated).toHaveCount(0);

  const context = await browser.newContext({ viewport: { width: 320, height: 700 } });
  const student = await context.newPage();
  await student.clock.setFixedTime(new Date('2026-12-18T19:00:00Z'));
  await student.goto(oldLink);
  await expect(student.getByText('Stand: 18.12.2026, 19:00 Uhr.')).toBeVisible();
  await expect(student.getByRole('region', { name: /^Montag/ }).getByLabel('10:00–11:00')).toBeVisible();
  await student.goto(newLink);
  await expect(student.getByText('Stand: 18.12.2026, 19:20 Uhr.')).toBeVisible();
  await expect(student.getByRole('region', { name: /^Montag/ }).getByLabel('10:00–11:00')).toHaveCount(0);
  await context.close();

  await page.goto('./#/woche');
  await monday.getByRole('button', { name: 'Test Eins 09:00–10:30 ändern' }).click();
  await dialog.getByRole('button', { name: '15 min kürzer' }).click();
  await dialog.getByRole('button', { name: '15 min kürzer' }).click();
  await dialog.getByRole('button', { name: 'Änderung speichern' }).click();
  await expect(outdated).toContainText('Neu frei:');
  await outdated.getByRole('button', { name: 'Ausblenden' }).click();
  await expect(outdated).toHaveCount(0);
  await page.reload();
  await expect(monday).toBeVisible();
  await expect(outdated).toHaveCount(0);
});
