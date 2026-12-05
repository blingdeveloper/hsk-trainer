import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';

// Words are chosen from the real pack, since a clip that failed its check is left out.
const index = JSON.parse(readFileSync('public/packs/audio/index.json', 'utf8'));
const hsk = JSON.parse(readFileSync('public/packs/core/hsk.json', 'utf8'));
const charMeanings = (c: string) => Object.keys(index.clips).filter((k) => k.startsWith(`${c}|`)).map((k) => k.split('|')[1]);
const hasClip = (w: { word: string; pinyin: string }) => `${w.word}|${w.pinyin.split('/')[0].normalize('NFC')}` in index.clips;
const packed = hsk.words.filter(hasClip) as { n: number; word: string; pinyin: string }[];
const voiceOf = (w: { word: string; pinyin: string }) => index.clips[`${w.word}|${w.pinyin.split('/')[0].normalize('NFC')}`].voice as string;
// A two-character word recorded by a native speaker (老师 if it is one), and one in the computer voice.
const word = packed.find((w) => w.word === '老师' && voiceOf(w) === 'word') ?? packed.find((w) => [...w.word].length === 2 && voiceOf(w) === 'word')!;
const computerWord = packed.find((w) => voiceOf(w) === 'computer')!;
const missing = hsk.words.find((w: { word: string; pinyin: string }) => !hasClip(w)) as { n: number; word: string } | undefined;

// Records every clip that starts playing (its length in seconds), without needing speakers.
async function recordPlayback(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as { played: number[] };
    w.played = [];
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args: Parameters<typeof start>) {
      w.played.push(this.buffer?.duration ?? 0);
      return start.apply(this, args);
    };
  });
}
const played = (page: Page) => page.evaluate(() => (window as unknown as { played: number[] }).played);

test('a word page plays its pronunciation and names the speaker', async ({ page }) => {
  await recordPlayback(page);
  await page.goto(`./#/words/${word.n}`);
  const speak = page.getByTestId('speak');
  await expect(speak).toHaveCount(1);
  await expect(speak).toHaveAttribute('aria-label', `Play the pronunciation of ${word.word}`);
  await expect(speak).toHaveAttribute('title', 'Pronunciation: native speaker (Yue Tan, audio-cmn)');
  await speak.click();
  await expect.poll(() => played(page)).toHaveLength(1);
  expect((await played(page))[0]).toBeGreaterThan(0.2);
});

test('a computer-voice clip says so', async ({ page }) => {
  await page.goto(`./#/words/${computerWord.n}`);
  await expect(page.getByTestId('speak')).toHaveAttribute('title', 'Pronunciation: computer voice (Fun-CosyVoice 3)');
});

test('in the word list, the speaker plays without opening the word', async ({ page }) => {
  await recordPlayback(page);
  await page.goto('./#/words');
  await expect(page.getByText(/a native speaker’s recording where one passed the checks, otherwise a computer voice/)).toBeVisible();
  await page.getByTestId('words-filter').fill(word.word);
  const item = page.getByRole('list', { name: 'Words to write' }).getByRole('link').filter({ has: page.locator('.han', { hasText: new RegExp(`^${word.word}$`) }) });
  await item.getByTestId('speak').click();
  await expect.poll(() => played(page)).toHaveLength(1);
  await expect(page).toHaveURL(/#\/words$/);
});

test('character pages have one speaker per reading that has a clip', async ({ page }) => {
  const readings = charMeanings('还'); // 还 hái / huán
  await page.goto('./#/characters/%E8%BF%98');
  await expect(page.getByTestId('char-gloss').getByTestId('speak')).toHaveCount(readings.length);
  for (const r of readings) await expect(page.getByRole('button', { name: `Play 还 read ${r}` })).toBeVisible();
});

test('a word whose clip failed the check has no speaker', async ({ page }) => {
  test.skip(!missing, 'every word has a clip');
  await page.goto(`./#/words/${missing!.n}`);
  await expect(page.getByTestId('word-headword')).toHaveText(missing!.word);
  await expect(page.getByTestId('speak')).toHaveCount(0);
});

test('flashcards: Recognise cards can be heard before the answer; Recall cards only after', async ({ page }) => {
  await recordPlayback(page);
  const day = 86_400_000;
  const put = (card: object) =>
    page.evaluate(async (c) => {
      const open = indexedDB.open('hsk-trainer');
      await new Promise((r) => (open.onsuccess = r));
      const tx = open.result.transaction('cards', 'readwrite');
      tx.objectStore('cards').put(c);
      await new Promise((r) => (tx.oncomplete = r));
    }, card);
  await page.goto('./#/cards');
  await expect(page.getByTestId('start-cards')).toBeVisible();

  // A Recognise card being learned and due now comes first; answer hidden, the speaker is already there.
  await put({ id: `${word.n}-recognise`, n: word.n, direction: 'recognise', state: 'learning', step: 0, interval: 0, ease: 2.5, due: Date.now() - 1000, reps: 1, lapses: 0, introduced: Date.now() });
  await page.reload();
  await page.getByTestId('start-cards').click();
  await expect(page.getByTestId('flashcard')).toHaveAttribute('data-direction', 'recognise');
  await expect(page.getByTestId('card-back')).toHaveCount(0);
  await page.getByTestId('flashcard').getByTestId('speak').click();
  await expect.poll(() => played(page)).toHaveLength(1);
  await page.getByRole('button', { name: 'End session' }).click();

  // A Recall card (its word learned two days ago): no speaker until the answer is shown.
  await put({ id: `${word.n}-recognise`, n: word.n, direction: 'recognise', state: 'review', step: 0, interval: 3, ease: 2.5, due: Date.now() + day, reps: 3, lapses: 0, introduced: Date.now() - 2 * day });
  await page.reload();
  await page.getByTestId('start-cards').click();
  await expect(page.getByTestId('flashcard')).toHaveAttribute('data-direction', 'recall');
  await expect(page.getByTestId('flashcard').getByTestId('speak')).toHaveCount(0);
  await page.getByTestId('show-answer').click();
  await expect(page.getByTestId('card-back').getByTestId('speak')).toHaveCount(1);
});

test('the voices are credited on Sources & Licences', async ({ page }) => {
  await page.goto('./#/licences');
  await expect(page.getByTestId('sources')).toContainText('Yue Tan');
  await expect(page.getByTestId('sources')).toContainText('Chen Wang');
  await expect(page.getByTestId('sources')).toContainText('CC BY-SA 3.0 US');
  await expect(page.getByTestId('sources')).toContainText('Fun-CosyVoice 3');
  await expect(page.getByTestId('sources')).toContainText('Apache License 2.0');
});

test('pronunciation works offline', async ({ page, context }) => {
  const { waitForOfflineReady } = await import('./helpers');
  await recordPlayback(page);
  await waitForOfflineReady(page);
  await context.setOffline(true);
  await page.goto(`./#/words/${word.n}`);
  await page.reload();
  await page.getByTestId('speak').click();
  await expect.poll(() => played(page)).toHaveLength(1);
});

test('Lookup shows the syllabus reading of official words, with the same speaker', async ({ page }) => {
  await page.goto('./#/write');
  await page.getByRole('searchbox', { name: 'Search by pinyin or English' }).fill('xuesheng');
  const result = page.getByTestId('search-result').filter({ has: page.locator('.han', { hasText: /^学生$/ }) });
  await expect(result).toContainText('xuéshēng');
  await result.click();
  await expect(page.getByTestId('entry-pinyin').first()).toHaveText('xuéshēng');
  await expect(page.getByTestId('syllabus-note').first()).toContainText('CC-CEDICT writes it xuésheng');
  if ('学生|xuéshēng' in index.clips) await expect(page.getByTestId('speak').first()).toHaveAttribute('aria-label', 'Play the pronunciation of 学生');
});
