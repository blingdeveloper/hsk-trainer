import type { Dictionary } from '../features/dictionary/dictionary';
import { definitionText } from '../features/dictionary/format';
import { wordPinyin } from '../lib/pinyin';
import type { LevelId } from './types';

export interface WritingWord {
  word: string;
  /** Pinyin as textbooks write it (xuésheng, yíxià). */
  pinyin: string;
  /** One tone-marked syllable per character, for showing each character's reading in this word. */
  syllables: string[];
  meaning: string;
  level: number;
}

/**
 * HSK words up to the level that are made only of the level's writing characters, so the whole
 * word can be practised by writing (学生, 现在, 汉语). Uses the syllabus reading of each word.
 */
export function writingWords(dict: Dictionary, level: LevelId, writingChars: string[]): WritingWord[] {
  const chars = new Set(writingChars);
  const out: WritingWord[] = [];
  for (const word of dict.words()) {
    const parts = [...word];
    if (parts.length < 2 || !parts.every((c) => chars.has(c))) continue;
    const wordLevel = dict.level(word);
    if (!wordLevel || wordLevel > level) continue;
    const entry = dict.lookup(word)[0];
    const syllables = entry.pinyin.split(' ');
    if (syllables.length !== parts.length) continue;
    out.push({
      word,
      pinyin: wordPinyin(word, entry.pinyin),
      syllables,
      meaning: entry.definitions
        .filter((d) => !d.startsWith('CL:'))
        .slice(0, 3)
        .map(definitionText)
        .join('; '),
      level: wordLevel,
    });
  }
  return out.sort((a, b) => a.level - b.level || [...a.word].length - [...b.word].length || a.word.localeCompare(b.word, 'zh'));
}
