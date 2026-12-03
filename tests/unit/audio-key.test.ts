import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { Dictionary, isProper, isVariantOnly } from '../../src/features/dictionary/dictionary';
import { officialWritingWords } from '../../src/content/writingWords';
import { CHAR_MEANINGS } from '../../src/content/charMeanings';
import { audioKey, pinyinTokens, voiceText } from '../../src/lib/audioKey';

const pack = JSON.parse(readFileSync('public/packs/core/dict.json', 'utf8'));
const dict = new Dictionary(pack.entries, pack.meta);
const hsk = JSON.parse(readFileSync('public/packs/core/hsk.json', 'utf8'));
const words = officialWritingWords(dict, hsk.words);
const readingsOf = (c: string) => [...new Set(dict.lookup(c).filter((e) => !isVariantOnly(e) && !isProper(e)).map((e) => e.pinyin.toLowerCase()))];
const word = (w: string) => words.find((x) => x.word === w)!;
const sent = (w: string) => voiceText(w, word(w).syllables, readingsOf).text;

const INITIALS = new Set(['zh', 'ch', 'sh', 'b', 'p', 'm', 'f', 'd', 't', 'n', 'l', 'g', 'k', 'h', 'j', 'q', 'x', 'r', 'z', 'c', 's', 'y', 'w']);

/** Reads the model input back into one item per character: a pinyin syllable for forced characters, else the character. */
function readBack(text: string): string[] {
  const parts = [...text.matchAll(/\[([^\]]+)\]|(\p{Script=Han})/gu)].map((m) => m[1] ?? m[2]);
  const out: string[] = [];
  for (let i = 0; i < parts.length; i++) {
    const p = parts[i];
    const isToken = !/\p{Script=Han}/u.test(p);
    if (isToken && INITIALS.has(p) && parts[i + 1] && !/\p{Script=Han}/u.test(parts[i + 1])) out.push(p + parts[++i]);
    else out.push(p);
  }
  return out;
}

describe('what the voice model is told to say', () => {
  it('forces the syllabus reading where a character could be read another way', () => {
    expect(voiceText('只', ['zhī'], readingsOf).text).toBe('[zh][ī]');
    expect(sent('一下')).toBe('[y][í]下');
    expect(sent('不客气')).toBe('[b][ú]客[q][i]');
    expect(sent('爸爸')).toBe('爸[b][a]');
    expect(sent('觉得')).toBe('[j][ué][d][e]');
  });

  it('leaves characters with a single, unchanged reading as they are', () => {
    expect(sent('学生')).toBe('学生');
    expect(sent('去年')).toBe('去年');
  });

  it('can leave neutral tones to the model, for the second try', () => {
    const natural = (w: string) => voiceText(w, word(w).syllables, readingsOf, { neutralFromContext: true }).text;
    expect(natural('孩子')).toBe('孩子');
    expect(natural('东西')).toBe('东西');
    expect(natural('觉得')).toBe('[j][ué]得');
    expect(natural('不客气')).toBe('[b][ú]客气');
    // Readings that aren't neutral tones are still forced.
    expect(voiceText('只', ['zhī'], readingsOf, { neutralFromContext: true }).text).toBe('[zh][ī]');
    expect(natural('一下')).toBe('[y][í]下');
    // A character said on its own has no word to take the tone from.
    expect(voiceText('得', ['de'], readingsOf, { neutralFromContext: true }).text).toBe('[d][e]');
  });

  it('keeps the -r ending as 儿', () => {
    expect(sent('一会儿')).toBe('[y][í][h][uì]儿');
  });

  it('for every official word, each character is either forced to its syllabus syllable or has only that reading', () => {
    const wrong: string[] = [];
    const allowedUnforced = new Set(['亮 liang', '姐 jie', '欢 huan', '谢 xie']); // no token for these neutral-tone finals
    for (const w of words) {
      const v = voiceText(w.word, w.syllables, readingsOf);
      for (const u of v.unforced) if (!allowedUnforced.has(u)) wrong.push(`#${w.n} ${w.word}: can't force ${u}`);
      const back = readBack(v.text);
      if (back.length !== [...w.word].length) {
        wrong.push(`#${w.n} ${w.word}: ${v.text}`);
        continue;
      }
      back.forEach((b, i) => {
        const syl = w.syllables[i].normalize('NFC').toLowerCase();
        const c = [...w.word][i];
        if (/\p{Script=Han}/u.test(b)) {
          const readings = readingsOf(c);
          const fine = syl === 'r' || (readings.length === 1 && readings[0] === syl) || allowedUnforced.has(`${c} ${syl}`);
          if (!fine) wrong.push(`#${w.n} ${w.word}: ${c} left plain but should be ${syl} (has ${readings.join('/')})`);
        } else if (b !== syl) wrong.push(`#${w.n} ${w.word}: ${c} forced to ${b}, syllabus ${syl}`);
      });
    }
    expect(wrong).toEqual([]);
  });

  it('every writing character reading can be forced', () => {
    for (const [c, m] of Object.entries(CHAR_MEANINGS)) {
      for (const r of m.pinyin.split(' / ')) if (r !== 'r') expect(pinyinTokens(r), `${c} ${r}`).toBeTruthy();
    }
  });

  it('clip keys are text and exact pinyin', () => {
    expect(audioKey('学生', 'xuéshēng')).toBe('学生|xuéshēng');
  });
});
