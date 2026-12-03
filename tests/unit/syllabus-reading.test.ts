import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { Dictionary } from '../../src/features/dictionary/dictionary';
import { DictionarySearch } from '../../src/features/dictionary/search';
import { shownPinyin, syllabusEntry, syllabusReading } from '../../src/features/dictionary/syllabus';

// The app teaches one reading per official word: the HSK 3.0 syllabus pinyin, also in Lookup.
const pack = JSON.parse(readFileSync('public/packs/core/dict.json', 'utf8'));
const hsk = JSON.parse(readFileSync('public/packs/core/hsk.json', 'utf8'));
const dict = new Dictionary(pack.entries, pack.meta);
dict.setSyllabus(hsk.words);
const shown = (w: string) => shownPinyin(dict, w, syllabusEntry(dict, w, dict.syllabusPinyin(w)!)!);

describe('Lookup shows the syllabus reading of official words', () => {
  it('uses the syllabus pinyin where CC-CEDICT writes it differently', () => {
    expect(shown('学生')).toBe('xuéshēng'); // CC-CEDICT: xué sheng
    expect(shown('网上')).toBe('wǎngshang'); // CC-CEDICT: wǎng shàng
    expect(shown('那里')).toBe('nàlǐ'); // CC-CEDICT: nà li
    expect(shown('一下')).toBe('yíxià');
  });

  it('every official word is shown exactly as the syllabus writes it', () => {
    for (const w of hsk.words as { word: string; pinyin: string }[]) expect(shown(w.word), w.word).toBe(dict.syllabusPinyin(w.word));
  });

  it("other readings and other words keep the dictionary's pinyin", () => {
    const zhi = dict.lookup('只').find((e) => e.pinyin === 'zhǐ')!;
    expect(syllabusReading(dict, '只', zhi)).toBeUndefined();
    expect(shownPinyin(dict, '只', zhi)).toBe('zhǐ');
    expect(shownPinyin(dict, '学生会', dict.lookup('学生会')[0])).toBe('xuéshenghuì');
  });

  it('search finds official words by their syllabus tones', () => {
    const search = new DictionarySearch(dict);
    expect(search.search('xue2sheng1', 2).pinyin.map((r) => r.word)).toContain('学生');
    expect(search.search('xuesheng', 2).pinyin[0].word).toBe('学生');
  });
});
