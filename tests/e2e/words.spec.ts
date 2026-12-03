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

test('the Words tab lists every official word, numbered as in the syllabus', async ({ page }) => {
  await page.goto('./#/characters');
  await page.getByRole('navigation', { name: 'Practise characters or words' }).getByRole('link', { name: 'Words' }).click();
  await expect(page).toHaveURL(/#\/words$/);
  const items = page.getByRole('list', { name: 'Words to write' }).getByRole('link');
  // HSK 2: all 500 (the HSK 2 exam includes HSK 1 words), and the 200 HSK 2 words on their own.
  await expect(items).toHaveCount(500);
  await page.getByRole('radio', { name: 'HSK 2 (301–500)' }).click();
  await expect(items).toHaveCount(200);
  await expect(items.first()).toContainText('#301');
  // Words with characters outside the writing list are included too (电脑 has 脑).
  await page.getByRole('radio', { name: /^All/ }).click();
  await page.getByTestId('words-filter').fill('电脑');
  await expect(items).toHaveCount(1);
  await page.getByTestId('words-filter').fill('xuesheng');
  await expect(items.filter({ has: page.locator('.han', { hasText: /^学生$/ }) })).toHaveCount(1);
  // HSK 1: the 300 HSK 1 words.
  await page.getByTestId('level-1').click();
  await page.getByTestId('words-filter').fill('');
  await expect(items).toHaveCount(300);
  await expect(items.last()).toContainText('#300');
});

test('write a word character by character, with each character explained', async ({ page }) => {
  await page.goto('./#/words/%E4%B8%80%E4%B8%8B'); // 一下
  await expect(page.getByTestId('word-headword')).toHaveText('一下');
  await expect(page.getByTestId('word-official')).toContainText(/Official word #\d+ · HSK \d · number \+ measure word/);
  await expect(page.getByText('yíxià').first()).toBeVisible();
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
  await expect(page.getByTestId('words-with-char')).toContainText('午饭'); // 饭 isn't a writing character, but 午饭 is an official word
  await page.getByTestId('words-with-char').getByRole('link', { name: /下午/ }).click();
  await expect(page.getByTestId('word-headword')).toHaveText('下午');
});

test('a word with characters outside the writing list can be written too, and says so', async ({ page }) => {
  await page.goto('./#/words/%E7%94%B5%E8%84%91'); // 电脑
  await expect(page.getByTestId('word-headword')).toHaveText('电脑');
  const parts = page.getByTestId('word-character');
  await expect(parts.nth(1)).toContainText('Reading only: not on the writing list');
  await expect(parts.nth(1)).toContainText('brain');
  await expect(page.getByTestId('writing-quiz')).toBeVisible();
});

test('a word that is not on the official list says so', async ({ page }) => {
  await page.goto('./#/words/%E7%94%B5%E8%A7%86%E6%9C%BA'); // 电视机: not on the HSK 1–2 list
  await expect(page.getByTestId('word-not-found')).toBeVisible();
});

test('a character read differently in the word shows both readings', async ({ page }) => {
  await page.goto('./#/words/%E4%B8%80%E4%B8%8B'); // 一下 yíxià: 一 changes tone before a 4th tone
  const yi = page.getByTestId('word-character').nth(0);
  await expect(yi).toContainText('yí in this word · yī on its own');
  await expect(page.getByTestId('word-character').nth(1).getByTestId('own-reading')).toHaveCount(0);
});

test('word pages show the syllabus pinyin exactly, and the official details', async ({ page }) => {
  await page.goto('./#/words/248');
  await expect(page.getByTestId('word-headword')).toHaveText('学生');
  await expect(page.getByText('xuéshēng').first()).toBeVisible();
  await page.goto('./#/words/287');
  await expect(page.getByTestId('word-official')).toHaveText('Official word #287 · HSK 1 · measure word');
  await expect(page.getByText(/classifier for birds and certain animals/).first()).toBeVisible();
  await page.goto('./#/words/14'); // 不客气 has no part of speech in the syllabus
  await expect(page.getByTestId('word-official')).toHaveText('Official word #14 · HSK 1');
});

test('words show checked meanings where the dictionary would mislead', async ({ page }) => {
  await page.goto('./#/words');
  await page.getByTestId('words-filter').fill('还是');
  const item = page.getByRole('list', { name: 'Words to write' }).getByRole('link').filter({ has: page.locator('.han', { hasText: /^还是$/ }) });
  await expect(item).toContainText('or (in questions');
});
