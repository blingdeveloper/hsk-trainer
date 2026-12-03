import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { Dictionary } from '../../src/features/dictionary/dictionary';
import { writingWords } from '../../src/content/writingWords';

const pack = JSON.parse(readFileSync('public/packs/core/dict.json', 'utf8'));
const dict = new Dictionary(pack.entries, pack.meta);
const hsk = JSON.parse(readFileSync('public/packs/core/hsk.json', 'utf8'));
const all: string[] = hsk.writingChars['1-2'];
const l1 = new Set<string>(hsk.readingChars[1]);
const hsk1Chars = all.filter((c) => l1.has(c));

describe('words to write', () => {
  const hsk2 = writingWords(dict, 2, all);
  const hsk1 = writingWords(dict, 1, hsk1Chars);

  it('are HSK words made only of writing characters', () => {
    for (const w of [...hsk1, ...hsk2]) {
      expect([...w.word].length, w.word).toBeGreaterThan(1);
      expect([...w.word].every((c) => all.includes(c)), w.word).toBe(true);
    }
    for (const w of hsk1) expect(w.level, w.word).toBe(1);
    for (const w of hsk2) expect(w.level, w.word).toBeLessThanOrEqual(2);
  });

  it('include the common words learners need', () => {
    const words = hsk2.map((w) => w.word);
    for (const w of ['学生', '什么', '现在', '汉语', '工作', '下午', '为什么', '中国']) expect(words, w).toContain(w);
    expect(hsk1.map((w) => w.word)).not.toContain('为什么'); // 为 is an HSK 2 character
  });

  it('use the syllabus reading and textbook pinyin, one syllable per character', () => {
    const find = (w: string) => hsk2.find((x) => x.word === w)!;
    expect(find('学生').pinyin).toBe('xuésheng');
    expect(find('一下').pinyin).toBe('yíxià'); // 一 changes tone before a 4th tone
    expect(find('什么').syllables).toEqual(['shén', 'me']);
    for (const w of hsk2) expect(w.syllables, w.word).toHaveLength([...w.word].length);
  });

  it('every character in these words has a checked meaning', async () => {
    const { CHAR_MEANINGS } = await import('../../src/content/charMeanings');
    for (const w of hsk2) for (const c of w.word) expect(CHAR_MEANINGS[c], c).toBeTruthy();
  });
});
