import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { CHAR_MEANINGS } from '../../src/content/charMeanings';

const hsk = JSON.parse(readFileSync('public/packs/core/hsk.json', 'utf8'));
const dict = JSON.parse(readFileSync('public/packs/core/dict.json', 'utf8')) as { entries: [string, string, string, string[], number, number][] };
const writing: string[] = hsk.writingChars['1-2'];

/**
 * Readings the syllabus uses for a character: its own marked readings, plus the syllable it has
 * inside marked syllabus words (儿 is "r" on its own but "ér" in 儿子 and 女儿).
 */
const syllabusReadings = (c: string) => {
  const out = new Set<string>();
  for (const [word, , py, , level, preferred] of dict.entries) {
    if (!preferred || !word.includes(c)) continue;
    const chars = [...word];
    const syls = py.toLowerCase().split(' ');
    if (chars.length === 1) out.add(syls[0]);
    else if (level > 0 && level <= 2 && syls.length === chars.length) chars.forEach((ch, i) => ch === c && out.add(syls[i]));
  }
  return out;
};

describe('character meanings', () => {
  it('has exactly one entry for every writing character', () => {
    expect(Object.keys(CHAR_MEANINGS).sort()).toEqual([...writing].sort());
  });

  it('every pinyin given is a reading the HSK syllabus uses', () => {
    const wrong: string[] = [];
    for (const [c, m] of Object.entries(CHAR_MEANINGS)) {
      for (const p of m.pinyin.split(' / ')) if (!syllabusReadings(c).has(p)) wrong.push(`${c}: "${p}" (syllabus: ${[...syllabusReadings(c)].join(', ')})`);
    }
    expect(wrong).toEqual([]);
  });

  it('meanings are plain English, with no raw dictionary codes', () => {
    for (const [c, m] of Object.entries(CHAR_MEANINGS)) {
      expect(m.meaning, c).not.toMatch(/\[|\||CL:|variant of/);
      expect(m.meaning.length, c).toBeGreaterThan(2);
    }
  });

  it('example words in brackets only use HSK 1–2 words', () => {
    const level = new Map<string, number>();
    for (const e of dict.entries) if (e[4] > 0) level.set(e[0], Math.min(level.get(e[0]) ?? 9, e[4]));
    const words = Object.values(CHAR_MEANINGS).flatMap((m) => m.meaning.match(/\p{Script=Han}+/gu) ?? []);
    // A few examples are short phrases (我的书, 他比我高, 两个, 八岁); their characters must be HSK 1–2.
    const above = [...new Set(words.join(''))].filter((ch) => !((level.get(ch) ?? 9) <= 2 || words.some((w) => w.includes(ch) && (level.get(w) ?? 9) <= 2)));
    expect(above).toEqual([]);
  });
});
