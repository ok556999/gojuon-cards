import { expect, test, type Page } from '@playwright/test';

function toHiragana(text: string): string {
  let out = '';
  for (const char of text) {
    const code = char.codePointAt(0);
    out += code !== undefined && code >= 0x30a1 && code <= 0x30f6 ? String.fromCodePoint(code - 96) : char;
  }
  return out;
}

function clipName(url: string): string {
  const file = decodeURIComponent(url.split('?')[0]?.split('/').pop() ?? '');
  return file.replace(/\.mp3$/i, '');
}

async function installAudioTap(page: Page) {
  await page.addInitScript(() => {
    const spoken: string[] = [];
    (window as unknown as { __spoken: string[] }).__spoken = spoken;
    const play = HTMLAudioElement.prototype.play;
    HTMLAudioElement.prototype.play = function playClip(this: HTMLAudioElement) {
      const src = this.src;
      return play.call(this).then(() => {
        spoken.push(src);
      });
    };
  });
}

async function spoken(page: Page): Promise<string[]> {
  return page.evaluate(() => (window as unknown as { __spoken: string[] }).__spoken);
}

async function openCardWhoseReadingsDifferFromMora(page: Page) {
  await page.goto('/');
  await page.getByRole('button', { name: '平假名' }).click();
  for (let attempt = 0; attempt < 110; attempt += 1) {
    if (await page.locator('[data-region=end]').isVisible()) {
      await page.getByRole('button', { name: '再洗一輪' }).click();
    }
    await page.getByRole('button', { name: '單字詞語' }).click();
    const kana = (await page.locator('[data-region=kana]').innerText()).trim();
    const readings = await page.locator('[data-action=speak-word]').evaluateAll((elements) =>
      elements.map((element) => element.getAttribute('data-speech')),
    );
    if (readings.length === 3 && readings.every((reading) => reading && reading !== kana)) return;
    await page.getByRole('button', { name: '下一張' }).click();
  }
  throw new Error('could not find a card whose example readings differ from the mora');
}

test('mobile 390×844 keeps the word sheet and three reading buttons', async ({ page }) => {
  await installAudioTap(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await openCardWhoseReadingsDifferFromMora(page);
  await page.waitForTimeout(600);
  expect(await spoken(page)).toEqual([]);

  const sheet = page.locator('[data-region=examples]');
  await expect(sheet).toBeVisible();
  const sheetPosition = await sheet.evaluate((element) => getComputedStyle(element).position);
  expect(sheetPosition).toBe('fixed');
  const sheetBox = await sheet.boundingBox();
  expect(sheetBox).not.toBeNull();
  expect(sheetBox!.width).toBeLessThanOrEqual(390);
  expect(sheetBox!.y).toBeGreaterThan(200);
  expect(sheetBox!.y + sheetBox!.height).toBeLessThanOrEqual(846);

  const kana = (await page.locator('[data-region=kana]').innerText()).trim();
  const words = await page.locator('.word-jp').allInnerTexts();
  const buttons = page.locator('[data-action=speak-word]');
  expect(words).toHaveLength(3);
  for (let index = 0; index < 3; index += 1) {
    const word = words[index] ?? '';
    const reading = word.match(/（([^）]+)）/)?.[1] ?? word;
    await expect(buttons.nth(index)).toHaveAttribute('data-speech', reading);
    expect(reading).not.toBe(kana);
    const wordBox = await page.locator('.word-jp').nth(index).boundingBox();
    const buttonBox = await buttons.nth(index).boundingBox();
    expect(wordBox).not.toBeNull();
    expect(buttonBox).not.toBeNull();
    expect(buttonBox!.x).toBeGreaterThanOrEqual(wordBox!.x + wordBox!.width - 1);
    expect(buttonBox!.x + buttonBox!.width).toBeLessThanOrEqual(390);
  }

  const wordColor = await buttons.first().evaluate((element) => getComputedStyle(element).color);
  const labelColor = await page.locator('.word-jp').first().evaluate((element) => getComputedStyle(element).color);
  expect(wordColor).toBe('rgb(196, 92, 62)');
  expect(labelColor).toBe('rgb(26, 23, 20)');
  await expect(page.locator('.word-jp').first()).toHaveCSS('font-size', '23px');

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
  expect(overflow).toBe(true);

  const reading = await buttons.first().getAttribute('data-speech');
  const clipResponse = page.waitForResponse(
    (response) => response.url().includes('/audio/') && response.url().includes('.mp3'),
  );
  await buttons.first().click();
  const response = await clipResponse;
  expect(response.status()).toBe(200);
  expect(Number(response.headers()['content-length'] ?? '0')).toBeGreaterThan(800);
  await expect.poll(() => spoken(page)).toHaveLength(1);
  const played = await spoken(page);
  expect(clipName(played[0] ?? '')).toBe(toHiragana(reading ?? ''));
  expect(reading).not.toBe(kana);
  await expect(page.locator('[data-region=word-speech-status]').first()).toHaveText('');
});

test('desktop 1440×900 keeps the side panel and speaks the word reading', async ({ page }) => {
  await installAudioTap(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await openCardWhoseReadingsDifferFromMora(page);
  await page.waitForTimeout(600);
  expect(await spoken(page)).toEqual([]);

  const sheet = page.locator('[data-region=examples]');
  const card = page.locator('[data-region=card]');
  await expect(sheet).toBeVisible();
  await expect(card).toBeVisible();
  const sheetPosition = await sheet.evaluate((element) => getComputedStyle(element).position);
  expect(sheetPosition).toBe('static');
  const sheetBox = await sheet.boundingBox();
  const cardBox = await card.boundingBox();
  expect(sheetBox).not.toBeNull();
  expect(cardBox).not.toBeNull();
  expect(sheetBox!.x).toBeGreaterThan(cardBox!.x + cardBox!.width - 1);
  expect(sheetBox!.y).toBeGreaterThanOrEqual(0);
  expect(sheetBox!.y + sheetBox!.height).toBeLessThanOrEqual(900);
  expect(cardBox!.y + cardBox!.height).toBeLessThanOrEqual(900);

  await expect(page.locator('.word-jp').first()).toHaveCSS('font-size', '24px');
  const buttons = page.locator('[data-action=speak-word]');
  await expect(buttons).toHaveCount(3);
  const kana = (await page.locator('[data-region=kana]').innerText()).trim();
  const reading = await buttons.nth(1).getAttribute('data-speech');
  expect(reading).not.toBe(kana);
  await buttons.nth(1).click();
  await expect.poll(() => spoken(page)).toHaveLength(1);
  expect(clipName((await spoken(page))[0] ?? '')).toBe(toHiragana(reading ?? ''));

  await page.getByRole('button', { name: '發音', exact: true }).click();
  await expect.poll(() => spoken(page)).toHaveLength(2);
  const cardClip = clipName((await spoken(page))[1] ?? '');
  expect(cardClip).toBe(toHiragana(kana));
  expect(cardClip).not.toBe(toHiragana(reading ?? ''));

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
  expect(overflow).toBe(true);
});
