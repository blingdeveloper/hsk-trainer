import { expect, test, type Page } from '@playwright/test';

/** Draws 一 (one horizontal stroke) on the writing pad. */
async function writeYi(page: Page) {
  const quiz = page.getByTestId('writing-quiz');
  await expect(quiz).toHaveAttribute('data-ready', 'true');
  await quiz.scrollIntoViewIfNeeded();
  const box = (await quiz.boundingBox())!;
  await page.mouse.move(box.x + box.width * 0.12, box.y + box.height * 0.5);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.88, box.y + box.height * 0.5, { steps: 15 });
  await page.mouse.up();
}

test('Characters and Words switch, and the word list', async ({ page }) => {
  await page.goto('./#/characters');
  await page.getByRole('navigation', { name: 'Practise characters or words' }).getByRole('link', { name: 'Words' }).click();
  await expect(page).toHaveURL(/#\/words$/);
  const list = page.getByRole('list', { name: 'Words to write' });
  await expect(list.getByRole('link').filter({ hasText: /^学生 / })).toContainText('xuésheng');
  await expect(list.getByRole('link').filter({ hasText: /^为什么 / })).toHaveCount(1);
  // HSK 1 only lists HSK 1 words.
  await page.getByTestId('level-1').click();
  await expect(list.getByRole('link').filter({ hasText: /^为什么 / })).toHaveCount(0);
});

test('write a word character by character, with each character explained', async ({ page }) => {
  await page.goto('./#/words/%E4%B8%80%E4%B8%8B'); // 一下
  await expect(page.getByTestId('word-headword')).toHaveText('一下');
  await expect(page.getByText('yíxià')).toBeVisible();
  const parts = page.getByTestId('word-character');
  await expect(parts).toHaveCount(2);
  await expect(parts.nth(0)).toContainText('one');
  await expect(parts.nth(1)).toContainText('down, under');

  // Trace mode is the default: write 一, then the pad moves on to 下.
  await writeYi(page);
  await expect(page.getByText('Character 2 of 2')).toBeVisible();
  await page.getByTestId('word-next-char').click();
  await expect(page.getByTestId('word-done')).toContainText('一下 written');
  await expect(page.getByRole('link', { name: /^Next word:/ })).toBeVisible();

  // Writing 一 counted towards that character.
  await parts.nth(0).click();
  await expect(page.getByText('Recalls: 0/2')).toBeVisible();
  await expect(page.locator('[data-testid="char-gloss"]')).toContainText('one');
});

test('a character page shows checked meanings and words to practise it in', async ({ page }) => {
  await page.goto('./#/characters/%E5%8D%88'); // 午
  // The checked meaning, not the dictionary's first sense ("7th earthly branch").
  await expect(page.getByTestId('char-gloss')).toContainText('noon');
  await expect(page.getByTestId('char-gloss')).not.toContainText('earthly branch');
  await expect(page.getByTestId('words-with-char')).toContainText('下午');
  await page.getByTestId('words-with-char').getByRole('link', { name: /下午/ }).click();
  await expect(page.getByTestId('word-headword')).toHaveText('下午');
});

test('an unknown word says so', async ({ page }) => {
  await page.goto('./#/words/%E7%94%B5%E8%84%91'); // 电脑: not made of writing characters
  await expect(page.getByTestId('word-not-found')).toBeVisible();
});

test('a character read differently in the word shows both readings', async ({ page }) => {
  await page.goto('./#/words/%E5%AD%A6%E7%94%9F'); // 学生 xuésheng
  const sheng = page.getByTestId('word-character').nth(1);
  await expect(sheng).toContainText('sheng in this word · shēng on its own');
  await expect(page.getByTestId('word-character').nth(0).getByTestId('own-reading')).toHaveCount(0);
});
