import { expect, test } from '@playwright/test';

test('a flashcard session: front, answer, grade, and progress is kept', async ({ page }) => {
  await page.goto('./#/characters');
  await page.getByRole('navigation', { name: 'Practise characters or words' }).getByRole('link', { name: 'Flashcards' }).click();
  await expect(page).toHaveURL(/#\/cards$/);
  await expect(page.getByTestId('stat-due')).toContainText('0');
  await expect(page.getByTestId('stat-new')).toContainText('10');
  await expect(page.getByTestId('stat-learned')).toContainText('of 500');

  await page.getByTestId('start-cards').click();
  // New words come in a random order, not alphabetical: note the official number of each card.
  const card = page.getByTestId('flashcard');
  const seen: number[] = [];
  const readNumber = async () => Number((await page.getByTestId('card-back').innerText()).match(/Official word #(\d+)/)![1]);
  await expect(card).toHaveAttribute('data-direction', 'recognise');
  await expect(page.getByTestId('card-back')).toHaveCount(0);
  await page.getByTestId('show-answer').click();
  seen.push(await readNumber());
  // Each grade says when the card comes back.
  await expect(page.getByTestId('grade-again')).toContainText('1 min');
  await expect(page.getByTestId('grade-easy')).toContainText('4 days');
  await page.getByTestId('grade-easy').click();
  await expect(page.getByTestId('card-back')).toHaveCount(0); // the next card is up

  // Keyboard: Space shows the answer, 3 is Good.
  await page.keyboard.press('Space');
  seen.push(await readNumber());
  await page.keyboard.press('3');
  await expect(page.getByTestId('card-back')).toHaveCount(0);
  await page.getByTestId('show-answer').click();
  seen.push(await readNumber());
  expect(new Set(seen).size).toBe(3);
  expect(seen).not.toEqual([1, 2, 3]);
  await page.getByTestId('grade-good').click();

  await page.getByRole('button', { name: 'End session' }).click();
  await expect(page.getByTestId('stat-new')).toContainText('7');
  await expect(page.getByTestId('stat-learning')).toContainText('2');
  await expect(page.getByTestId('stat-learned')).toContainText('1');
  await page.reload();
  await expect(page.getByTestId('stat-learned')).toContainText('1');
});

test('the daily new-word limit can be changed, and decks follow the level', async ({ page }) => {
  await page.goto('./#/cards');
  await page.getByTestId('new-per-day').selectOption('5');
  await expect(page.getByTestId('start-cards')).toHaveText('Study now (5)');
  await page.getByRole('radio', { name: 'HSK 2 (301–500)' }).click();
  await expect(page.getByTestId('stat-learned')).toContainText('of 200');
  await page.getByTestId('start-cards').click();
  await page.getByTestId('show-answer').click();
  const n = Number((await page.getByTestId('card-back').innerText()).match(/Official word #(\d+) · HSK 2/)![1]);
  expect(n).toBeGreaterThanOrEqual(301);
  await page.getByRole('button', { name: 'End session' }).click();

  await page.getByTestId('level-1').click();
  await expect(page.getByTestId('stat-learned')).toContainText('of 300');
});

test('when everything is done, it says when to come back', async ({ page }) => {
  await page.goto('./#/cards');
  await page.getByTestId('new-per-day').selectOption('5');
  await page.getByTestId('start-cards').click();
  for (let i = 0; i < 5; i++) {
    await page.getByTestId('show-answer').click();
    await page.getByTestId('grade-easy').click();
  }
  await expect(page.getByTestId('cards-summary')).toContainText('5');
  await page.getByRole('button', { name: 'Back to flashcards' }).click();
  await expect(page.getByTestId('cards-done')).toContainText('The next card is due on');
  // Home shows nothing due yet (all five are scheduled for later).
  await page.goto('./#/');
  await expect(page.getByTestId('next-cards')).toHaveCount(0);
});

test('a recall card shows the meaning and offers a pinyin hint', async ({ page }) => {
  // A word learned two days ago makes its Recall card available.
  await page.goto('./#/cards');
  await page.evaluate(async () => {
    const open = indexedDB.open('hsk-trainer');
    await new Promise((r) => (open.onsuccess = r));
    const tx = open.result.transaction('cards', 'readwrite');
    const day = 86_400_000;
    tx.objectStore('cards').put({ id: '248-recognise', n: 248, direction: 'recognise', state: 'review', step: 0, interval: 3, ease: 2.5, due: Date.now() + day, reps: 3, lapses: 0, introduced: Date.now() - 2 * day });
    await new Promise((r) => (tx.oncomplete = r));
  });
  await page.reload();
  await page.getByTestId('new-per-day').selectOption('5');
  await page.getByTestId('start-cards').click();
  // Find the recall card for 学生 among the new cards.
  for (let i = 0; i < 6; i++) {
    if ((await page.getByTestId('flashcard').getAttribute('data-direction')) === 'recall') break;
    await page.getByTestId('show-answer').click();
    await page.getByTestId('grade-easy').click();
  }
  await expect(page.getByTestId('flashcard')).toHaveAttribute('data-direction', 'recall');
  await expect(page.getByTestId('card-front')).toContainText('student');
  await page.getByRole('button', { name: 'Show pinyin hint' }).click();
  await expect(page.getByText('xuéshēng')).toBeVisible();
  await page.getByTestId('show-answer').click();
  await expect(page.getByTestId('card-back')).toContainText('学生');
});

test('the grade buttons explain themselves', async ({ page }) => {
  await page.goto('./#/cards');
  // Before starting: an explanation you can open.
  const help = page.getByTestId('grade-help');
  await help.getByText('What do Again, Hard, Good and Easy mean?').click();
  await expect(help).toContainText("Again (didn't know it)");
  await expect(help).toContainText('Use Good most of the time');

  await page.getByTestId('start-cards').click();
  await page.getByTestId('show-answer').click();
  await expect(page.getByTestId('grade-again')).toContainText("Didn't know it");
  await expect(page.getByTestId('grade-hard')).toContainText('Only just');
  await expect(page.getByTestId('grade-good')).toContainText('Knew it');
  await expect(page.getByTestId('grade-easy')).toContainText('Instantly');
  await expect(page.getByTestId('grade-good')).toHaveAttribute('title', /usual answer/);
  await expect(page.getByTestId('grade-help')).toBeVisible();
});
