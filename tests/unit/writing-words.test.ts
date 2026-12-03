import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { Dictionary } from '../../src/features/dictionary/dictionary';
import { characterSense, officialWritingWords, posInEnglish } from '../../src/content/writingWords';
import type { OfficialWord } from '../../src/content/writingChars';

const pack = JSON.parse(readFileSync('public/packs/core/dict.json', 'utf8'));
const dict = new Dictionary(pack.entries, pack.meta);
const hsk = JSON.parse(readFileSync('public/packs/core/hsk.json', 'utf8'));
const official = hsk.words as OfficialWord[];
const strokes = new Set(
  JSON.parse(readFileSync('public/packs/core/manifest.json', 'utf8')).strokeChars as string[],
);

describe('the official HSK 1–2 word list', () => {
  it('has the official counts: 300 HSK 1 words (1–300) and 200 HSK 2 words (301–500)', () => {
    expect(official.filter((w) => w.level === 1)).toHaveLength(300);
    expect(official.filter((w) => w.level === 2)).toHaveLength(200);
    expect(official.map((w) => w.n)).toEqual(Array.from({ length: 500 }, (_, i) => i + 1));
    expect(official.slice(0, 300).every((w) => w.level === 1)).toBe(true);
  });

  it('matches known rows of the syllabus', () => {
    const row = (n: number) => official[n - 1];
    expect(row(1)).toMatchObject({ word: '爱', pinyin: 'ài', pos: '动' });
    expect(row(3)).toMatchObject({ word: '爸爸', pinyin: 'bàba' });
    expect(row(181)).toMatchObject({ word: '谁', pinyin: 'shéi/shuí' });
    expect(row(301)).toMatchObject({ word: '啊', level: 2 });
    expect(row(500)).toMatchObject({ word: '左边', pinyin: 'zuǒbian' });
    // Words listed twice keep their sense numbers.
    expect(official.filter((w) => w.word === '点').map((w) => [w.n, w.sense])).toEqual([[33, 1], [336, 2]]);
  });

  it('every word can be written: Chinese characters only, all with stroke data', () => {
    for (const w of official) {
      expect(/^\p{Script=Han}+$/u.test(w.word), `#${w.n} ${w.word}`).toBe(true);
      for (const c of w.word) expect(strokes.has(c), `#${w.n} ${w.word}: ${c}`).toBe(true);
    }
  });

  const words = officialWritingWords(dict, official);

  it('every word has the syllabus reading split one syllable per character, and a meaning', () => {
    const toneless = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-zü]/g, '');
    for (const w of words) {
      expect(w.syllables.length, `#${w.n} ${w.word}`).toBe([...w.word].length);
      expect(w.syllables.every(Boolean), `#${w.n} ${w.word}`).toBe(true);
      expect(toneless(w.syllables.join('')), `#${w.n} ${w.word}`).toBe(toneless(w.pinyin.split('/')[0]));
      expect(w.meaning.length, `#${w.n} ${w.word}`).toBeGreaterThan(1);
    }
    // The pinyin shown is exactly the syllabus pinyin, and the per-character syllables keep its tones.
    for (const w of words) {
      expect(w.display, `#${w.n}`).toBe(w.pinyin);
      expect(w.syllables.join(''), `#${w.n} ${w.word}`).toBe(w.pinyin.split('/')[0].normalize('NFC').replace(/[\s'’·\-]/g, ''));
    }
    const find = (n: number) => words[n - 1];
    expect(find(248)).toMatchObject({ word: '学生', display: 'xuéshēng', syllables: ['xué', 'shēng'] });
    // The dictionary meaning follows the syllabus reading: 只 zhī is the measure word, not zhǐ "only".
    expect(find(287)).toMatchObject({ word: '只', syllables: ['zhī'] });
    expect(find(287).meaning).toMatch(/classifier|measure/i);
    expect(find(332)).toMatchObject({ word: '得', syllables: ['de'] });
    expect(find(351)).toMatchObject({ word: '过', syllables: ['guo'] });
    expect(find(351).meaning).toMatch(/experienced/);
  });

  it('every part of speech is translated into English', () => {
    for (const w of official) expect(/\p{Script=Han}/u.test(posInEnglish(w.pos)), `#${w.n} ${w.pos} → ${posInEnglish(w.pos)}`).toBe(false);
    expect(posInEnglish('动、（名、量）')).toBe('verb (also noun, measure word)');
  });

  it('a character inside a word gets the meaning of its reading there', () => {
    expect(characterSense(dict, '校', 'xiào')?.meaning).toMatch(/school/);
    expect(characterSense(dict, '觉', 'jiào')?.meaning).toMatch(/sleep/);
  });
});

describe('checked word meanings', () => {
  it('each is keyed by an official word number and names that word', async () => {
    const { WORD_MEANINGS } = await import('../../src/content/wordMeanings');
    const hsk = JSON.parse((await import('node:fs')).readFileSync('public/packs/core/hsk.json', 'utf8'));
    for (const [n, m] of Object.entries(WORD_MEANINGS)) {
      const w = hsk.words.find((x: { n: number }) => x.n === Number(n));
      expect(w?.word, `#${n}`).toBe(m.word);
      expect(m.meaning.trim()).not.toBe('');
    }
  });

  it('no official word shows slang, a bare cross-reference or a pronunciation note as its meaning', async () => {
    const { Dictionary } = await import('../../src/features/dictionary/dictionary');
    const { officialWritingWords } = await import('../../src/content/writingWords');
    const fs = await import('node:fs');
    const pack = JSON.parse(fs.readFileSync('public/packs/core/dict.json', 'utf8'));
    const hsk = JSON.parse(fs.readFileSync('public/packs/core/hsk.json', 'utf8'));
    const bad = officialWritingWords(new Dictionary(pack.entries, pack.meta), hsk.words).filter((w) =>
      /\bslang\b|sexual|erotic|erhua (variant|form) of|also pronounced|also pr\.|reactionary|Shadowsocks/i.test(w.meaning),
    );
    expect(bad.map((w) => `#${w.n} ${w.word}: ${w.meaning}`)).toEqual([]);
  });
});
