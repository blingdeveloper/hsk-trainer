import type { Dictionary, DictionaryEntry } from '../features/dictionary/dictionary';
import { definitionText } from '../features/dictionary/format';
import type { OfficialWord } from './writingChars';
import { WORD_MEANINGS } from './wordMeanings';
import { splitSyllabusPinyin, syllabusEntry, toneless } from '../features/dictionary/syllabus';

export { syllabusEntry };

export interface WritingWord extends OfficialWord {
  /** Pinyin exactly as the syllabus writes it (xuéshēng, shéi/shuí). */
  display: string;
  /** One tone-marked syllable per character, for each character's reading in this word. */
  syllables: string[];
  /** English meaning: checked (wordMeanings.ts) or from CC-CEDICT, for the syllabus reading of the word. */
  meaning: string;
}

/** Part-of-speech abbreviations used in the syllabus, in English. */
const POS: Record<string, string> = {
  名: 'noun',
  动: 'verb',
  形: 'adjective',
  副: 'adverb',
  代: 'pronoun',
  数: 'number',
  数量: 'number + measure word',
  量: 'measure word',
  介: 'preposition',
  连: 'conjunction',
  助: 'particle',
  叹: 'interjection',
  拟声: 'sound word',
  前缀: 'prefix',
  后缀: 'suffix',
};

/** "动、（名、量）" → "verb (also noun, measure word)". */
export function posInEnglish(pos: string): string {
  const main = pos.replace(/（.*?）/g, '').split('、').filter(Boolean);
  const also = [...pos.matchAll(/（(.*?)）/g)].flatMap((m) => m[1].split('、'));
  const en = (xs: string[]) => xs.map((x) => POS[x.trim()] ?? x.trim()).join(', ');
  return also.length ? `${en(main)} (also ${en(also)})` : en(main);
}

/** The official words, each with its syllabus reading split per character and its meaning. */
export function officialWritingWords(dict: Dictionary, words: OfficialWord[]): WritingWord[] {
  return words.map((w) => {
    const entry = syllabusEntry(dict, w.word, w.pinyin);
    const syllables = (entry && splitSyllabusPinyin(w.pinyin, entry.pinyin.split(' '))) ?? [...w.word].map(() => '');
    return {
      ...w,
      // The pinyin exactly as the syllabus gives it.
      display: w.pinyin,
      syllables,
      // A checked meaning where the dictionary's first senses would mislead (./wordMeanings.ts).
      meaning:
        WORD_MEANINGS[w.n]?.meaning ??
        (entry?.definitions ?? [])
          .filter((d) => !d.startsWith('CL:'))
          .slice(0, 3)
          .map(definitionText)
          .join('; '),
    };
  });
}

/** Meaning of one character as used in a word: the entry whose reading matches its syllable there. */
export function characterSense(dict: Dictionary, char: string, syllable: string): { pinyin: string; meaning: string } | undefined {
  const entries = dict.lookup(char);
  const same = (x: DictionaryEntry) => x.pinyin.toLowerCase() === syllable.toLowerCase();
  const e =
    entries.find((x) => x.hskReading && same(x)) ??
    entries.find(same) ??
    entries.find((x) => x.hskReading && toneless(x.pinyin) === toneless(syllable)) ??
    entries.find((x) => toneless(x.pinyin) === toneless(syllable)) ??
    entries[0];
  if (!e) return undefined;
  const defs = e.definitions.filter((d) => !d.startsWith('CL:') && !/^(old |archaic )?variant of|^see |^surname /i.test(d));
  return { pinyin: e.pinyin, meaning: defs.slice(0, 3).map(definitionText).join('; ') };
}
