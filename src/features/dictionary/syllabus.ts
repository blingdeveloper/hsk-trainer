// The HSK 3.0 syllabus reading of official words, used everywhere a word's pinyin is shown, so the app
// teaches one reading. CC-CEDICT sometimes writes a word differently: neutral tones (学生 "xué sheng",
// syllabus xuéshēng; 网上 "wǎng shàng", syllabus wǎngshang). For an official word in its syllabus
// reading, the syllabus pinyin is shown; the dictionary's own spelling is mentioned on the entry page.
import { wordPinyin } from '../../lib/pinyin';
import type { Dictionary, DictionaryEntry } from './dictionary';

export const toneless = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-zü]/g, '');

const exact = (s: string) => s.normalize('NFC').toLowerCase().replace(/[\s'’·\-]/g, '');

/**
 * The dictionary entry for the syllabus reading of a word: the same pinyin with the same tones
 * first (只 zhī, the measure word, not zhǐ "only"), then the same syllables ignoring tones.
 */
export function syllabusEntry(dict: Dictionary, word: string, pinyin: string): DictionaryEntry | undefined {
  const first = pinyin.split('/')[0];
  const entries = dict.lookup(word);
  return (
    entries.find((e) => e.hskReading && exact(e.pinyin) === exact(first)) ??
    entries.find((e) => exact(e.pinyin) === exact(first)) ??
    entries.find((e) => e.hskReading && toneless(e.pinyin) === toneless(first)) ??
    entries.find((e) => toneless(e.pinyin) === toneless(first)) ??
    entries[0]
  );
}

/**
 * Splits the syllabus pinyin into one syllable per character, using the dictionary's syllables
 * only to find where each one ends: "xuéshēng" → ["xué", "shēng"] (the dictionary has "xué sheng").
 * Tone marks are kept exactly as the syllabus writes them.
 */
export function splitSyllabusPinyin(pinyin: string, guide: string[]): string[] | undefined {
  const letters = [...pinyin.split('/')[0].normalize('NFC').replace(/[\s'’·\-]/g, '')];
  const out: string[] = [];
  let at = 0;
  for (const g of guide) {
    const len = [...toneless(g)].length;
    const piece = letters.slice(at, at + len).join('');
    if (toneless(piece) !== toneless(g)) return undefined;
    out.push(piece);
    at += len;
  }
  return at === letters.length ? out : undefined;
}

/** The syllabus pinyin when `entry` is the syllabus reading of an official word, else undefined. */
export function syllabusReading(dict: Dictionary, word: string, entry: DictionaryEntry): string | undefined {
  const pinyin = dict.syllabusPinyin(word);
  return pinyin && syllabusEntry(dict, word, pinyin) === entry ? pinyin : undefined;
}

/** The pinyin to show for a reading of a word: the syllabus pinyin for official words, else the dictionary's. */
export function shownPinyin(dict: Dictionary, word: string, entry: DictionaryEntry): string {
  return syllabusReading(dict, word, entry) ?? wordPinyin(word, entry.pinyin);
}
