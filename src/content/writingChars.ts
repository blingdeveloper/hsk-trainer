import { assetUrl } from '../lib/assets';
import type { LevelId } from './types';

/** One row of the official HSK 3.0 word list (syllabus 2025-11): HSK 1 is 1–300, HSK 2 is 301–500. */
export interface OfficialWord {
  n: number;
  level: 1 | 2;
  word: string;
  /** Sense number for words listed twice (点1 / 点2). */
  sense?: number;
  /** Pinyin exactly as the syllabus gives it (谁 "shéi/shuí"). */
  pinyin: string;
  /** Part of speech as the syllabus gives it (名, 动, 量、（名）…). */
  pos: string;
}

interface HskPack {
  writingChars: Record<string, string[]>;
  readingChars: Record<string, string[]>;
  words: OfficialWord[];
}

let pack: Promise<HskPack> | undefined;

function loadPack(): Promise<HskPack> {
  pack ??= fetch(assetUrl('packs/core/hsk.json')).then((r) => r.json());
  return pack;
}

/**
 * Writing characters for a level. The syllabus gives one 书写字 list for HSK 1–2
 * together (100 characters). For HSK 1 we show the 95 of them that are HSK 1 reading
 * characters; the other 5 (比 地 过 为 长) are first read at HSK 2.
 */
export async function loadWritingChars(level: LevelId): Promise<string[]> {
  const { writingChars, readingChars } = await loadPack();
  const all = writingChars['1-2'];
  if (level === 2) return all;
  const l1 = new Set(readingChars[1]);
  return all.filter((c) => l1.has(c));
}

/** The official word list for a level: HSK 1 gives its 300 words; HSK 2 gives all 500 (the HSK 2 exam includes HSK 1 words). */
export async function loadOfficialWords(level: LevelId): Promise<OfficialWord[]> {
  const { words } = await loadPack();
  return words.filter((w) => w.level <= level);
}

/** All 100 writing characters (书写字, HSK 1–2), to mark which characters the writing exam can ask for. */
export async function loadAllWritingChars(): Promise<string[]> {
  return (await loadPack()).writingChars['1-2'];
}
