import { expect, test, type Locator, type Page } from '@playwright/test';
import { categoryOrder, poolFor } from '../../app/src/kana';
import type { Category, Mode } from '../../app/src/types';

const modes: Mode[] = ['hiragana', 'katakana', 'both'];
const modeLabel: Record<Mode, string> = {
  hiragana: '平假名',
  katakana: '片假名',
  both: '兩者',
};

function combinations(categories: readonly Category[]): Category[][] {
  const found: Category[][] = [];
  const walk = (start: number, chosen: Category[]) => {
    if (chosen.length > 0) found.push([...chosen]);
    for (let index = start; index < categories.length; index += 1) {
      const category = categories[index];
      if (!category) continue;
      chosen.push(category);
      walk(index + 1, chosen);
      chosen.pop();
    }
  };
  walk(0, []);
  return found;
}

const categoryCombinations = combinations(categoryOrder);

function shouldWalkAll(selected: readonly Category[]): boolean {
  if (selected.length === 1) return true;
  return selected.length === 2 && selected.includes('dakuon') && selected.includes('handakuon');
}

async function selectCategories(page: Page, selected: readonly Category[]) {
  for (const category of categoryOrder) {
    const button = page.locator(`[data-region=categories] button[data-category="${category}"]`);
    const pressed = (await button.getAttribute('aria-pressed')) === 'true';
    if (pressed !== selected.includes(category)) await button.click();
  }
}

async function expectCardAllowed(card: Locator, mode: Mode, selected: readonly Category[]) {
  const category = await card.getAttribute('data-category');
  const script = await card.getAttribute('data-script');
  expect(selected).toContain(category);
  if (mode === 'both') expect(['hiragana', 'katakana']).toContain(script);
  else expect(script).toBe(mode);
}

async function drawFilteredRound(page: Page, mode: Mode, selected: readonly Category[]) {
  const expected = poolFor(mode, selected);
  const steps = shouldWalkAll(selected) ? expected.length : Math.min(3, expected.length);
  const seen: string[] = [];
  for (let index = 0; index < steps; index += 1) {
    await expect(page.locator('[data-region=counter]')).toHaveText(`${index + 1} / ${expected.length}`);
    const card = page.locator('[data-region=card]');
    await expectCardAllowed(card, mode, selected);
    const id = await card.getAttribute('data-card-id');
    expect(id).toBeTruthy();
    expect(seen).not.toContain(id);
    seen.push(id ?? '');
    if (index + 1 < steps || shouldWalkAll(selected)) {
      await page.getByRole('button', { name: '下一張' }).click();
    }
  }
  if (shouldWalkAll(selected)) {
    await expect(page.locator('[data-region=end]')).toBeVisible();
    await expect(page.locator('[data-region=counter]')).toHaveText(`${expected.length} / ${expected.length}`);
    expect([...seen].sort()).toEqual(expected.map((card) => card.id).sort());
  }
}

test('category control is on the start screen and the practice screen', async ({ page }) => {
  await page.goto('/');
  const startCategories = page.locator('[data-phase=start] [data-region=categories]');
  await expect(startCategories).toBeVisible();
  await expect(startCategories.getByRole('button')).toHaveText(['清音', '濁音', '半濁音', '拗音']);
  for (const category of categoryOrder) {
    await expect(page.locator(`button[data-category="${category}"]`)).toHaveAttribute('aria-pressed', 'true');
  }

  await page.getByRole('button', { name: '片假名' }).click();
  const practiceCategories = page.locator('[data-phase=practice] [data-region=categories]');
  await expect(practiceCategories).toBeVisible();
  await expect(practiceCategories.getByRole('button')).toHaveText(['清音', '濁音', '半濁音', '拗音']);
  await expect(page.locator('[data-region=counter]')).toHaveText('1 / 104');
  await expect(page.locator('[data-region=card]')).toHaveAttribute('data-script', 'katakana');
});

test('cannot turn off every category', async ({ page }) => {
  await page.goto('/');
  for (const category of ['dakuon', 'handakuon', 'youon'] as const) {
    await page.locator(`button[data-category="${category}"]`).click();
  }
  const seion = page.locator('button[data-category="seion"]');
  await expect(seion).toHaveAttribute('aria-pressed', 'true');
  await expect(seion).toHaveAttribute('aria-disabled', 'true');
  await expect(seion).toHaveAttribute('title', '至少要選一種音類');
  await seion.click({ force: true });
  await expect(seion).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('button[data-category="dakuon"]')).toHaveAttribute('aria-pressed', 'false');

  await page.getByRole('button', { name: '平假名' }).click();
  await expect(page.locator('[data-region=counter]')).toHaveText('1 / 46');
  await expect(page.locator('[data-region=card]')).toHaveAttribute('data-category', 'seion');
  await expect(page.locator('[data-region=card]')).toHaveAttribute('data-script', 'hiragana');
  await seion.click({ force: true });
  await expect(page.locator('[data-region=counter]')).toHaveText('1 / 46');
  await expect(seion).toHaveAttribute('aria-pressed', 'true');
  await expect(seion).toHaveAttribute('aria-disabled', 'true');
});

for (const mode of modes) {
  for (const selected of categoryCombinations) {
    test(`${mode} draws ${selected.join('+')}`, async ({ page }) => {
      test.setTimeout(180_000);
      await page.goto('/');
      await selectCategories(page, selected);
      await page.getByRole('button', { name: modeLabel[mode], exact: true }).click();
      await drawFilteredRound(page, mode, selected);
    });
  }

  test(`${mode} reshuffles when categories change during practice`, async ({ page }) => {
    test.setTimeout(120_000);
    await page.goto('/');
    await page.getByRole('button', { name: modeLabel[mode], exact: true }).click();
    const full = mode === 'both' ? 208 : 104;
    const handakuon = mode === 'both' ? 10 : 5;
    await expect(page.locator('[data-region=counter]')).toHaveText(`1 / ${full}`);
    await page.getByRole('button', { name: '下一張' }).click();
    await page.getByRole('button', { name: '下一張' }).click();
    await expect(page.locator('[data-region=counter]')).toHaveText(`3 / ${full}`);

    for (const category of ['seion', 'dakuon', 'youon'] as const) {
      await page.locator(`[data-phase=practice] button[data-category="${category}"]`).click();
    }
    await expect(page.locator('button[data-category="handakuon"]')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('button[data-category="seion"]')).toHaveAttribute('aria-pressed', 'false');

    const seen: string[] = [];
    for (let index = 0; index < handakuon; index += 1) {
      await expect(page.locator('[data-region=counter]')).toHaveText(`${index + 1} / ${handakuon}`);
      const card = page.locator('[data-region=card]');
      await expect(card).toHaveAttribute('data-category', 'handakuon');
      if (mode === 'both') {
        expect(['hiragana', 'katakana']).toContain(await card.getAttribute('data-script'));
      } else {
        await expect(card).toHaveAttribute('data-script', mode);
      }
      seen.push((await card.getAttribute('data-card-id')) ?? '');
      await page.getByRole('button', { name: '下一張' }).click();
    }
    await expect(page.locator('[data-region=end]')).toBeVisible();
    await expect(page.locator('[data-phase=done] [data-region=categories]')).toBeVisible();
    expect([...seen].sort()).toEqual(poolFor(mode, ['handakuon']).map((card) => card.id).sort());

    await page.getByRole('button', { name: '再洗一輪' }).click();
    await expect(page.locator('[data-region=counter]')).toHaveText(`1 / ${handakuon}`);
    await expect(page.locator('[data-region=card]')).toHaveAttribute('data-category', 'handakuon');

    await page.locator('button[data-category="seion"]').click();
    const withSeion = mode === 'both' ? 102 : 51;
    await expect(page.locator('[data-region=end]')).toHaveCount(0);
    await expect(page.locator('[data-region=counter]')).toHaveText(`1 / ${withSeion}`);
    const category = await page.locator('[data-region=card]').getAttribute('data-category');
    expect(['seion', 'handakuon']).toContain(category);
  });
}

test('category row stays inside the mobile and desktop viewports', async ({ page }) => {
  for (const viewport of [
    { width: 390, height: 844 },
    { width: 1440, height: 900 },
  ]) {
    await page.setViewportSize(viewport);
    await page.goto('/');
    const within = () =>
      page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
    expect(await within()).toBe(true);
    const startBox = await page.locator('[data-region=categories]').boundingBox();
    expect(startBox).not.toBeNull();
    expect(startBox!.x).toBeGreaterThanOrEqual(-1);
    expect(startBox!.x + startBox!.width).toBeLessThanOrEqual(viewport.width + 1);

    await page.getByRole('button', { name: '平假名', exact: true }).click();
    expect(await within()).toBe(true);
    const practiceBox = await page.locator('[data-region=categories]').boundingBox();
    expect(practiceBox).not.toBeNull();
    expect(practiceBox!.x).toBeGreaterThanOrEqual(-1);
    expect(practiceBox!.x + practiceBox!.width).toBeLessThanOrEqual(viewport.width + 1);
    await expect(page.locator('[data-region=counter]')).toHaveText('1 / 104');
  }
});
