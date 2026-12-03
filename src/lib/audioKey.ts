// Shared by the audio build scripts and the app: how a clip is named, and how a word is written
// for the voice model so it says the HSK 3.0 syllabus reading.
//
// The voice is Fun-CosyVoice 3 (FunAudioLLM, Apache-2.0). It can be told a character's reading with
// "pronunciation inpainting": the character is replaced by its pinyin as two tokens, initial + final
// with the tone mark, e.g. 给 → [j][ǐ]. Neutral tone is a final without a mark ([m][a]).

/** Key of a clip: the Chinese text and the exact pinyin it is spoken with ("学生|xuéshēng"). */
export function audioKey(text: string, pinyin: string): string {
  return `${text}|${pinyin.normalize('NFC')}`;
}

/**
 * Pinyin tokens the model understands, copied from its tokenizer (FunAudioLLM/CosyVoice,
 * cosyvoice/tokenizer/tokenizer.py, commit 074ca6dc9e80a2f424f1f74b48bdd7d3fea531cc, Apache-2.0).
 */
export const PINYIN_TOKENS = new Set([
  'a', 'ai', 'an', 'ang', 'ao', 'b', 'c', 'ch', 'd', 'e', 'ei', 'en', 'eng', 'f', 'g', 'h', 'hissing', 'i', 'ian',
  'in', 'ing', 'iu', 'ià', 'iàn', 'iàng', 'iào', 'iá', 'ián', 'iáng', 'iáo', 'iè', 'ié', 'iòng', 'ióng', 'iù', 'iú',
  'iā', 'iān', 'iāng', 'iāo', 'iē', 'iě', 'iōng', 'iū', 'iǎ', 'iǎn', 'iǎng', 'iǎo', 'iǒng', 'iǔ', 'j', 'k', 'l',
  'lipsmack', 'm', 'mn', 'n', 'o', 'ong', 'ou', 'p', 'q', 'r', 's', 'sh', 'sigh', 't', 'u', 'uang', 'ue', 'un', 'uo',
  'uà', 'uài', 'uàn', 'uàng', 'uá', 'uái', 'uán', 'uáng', 'uè', 'ué', 'uì', 'uí', 'uò', 'uó', 'uā', 'uāi', 'uān',
  'uāng', 'uē', 'uě', 'uī', 'uō', 'uǎ', 'uǎi', 'uǎn', 'uǎng', 'uǐ', 'uǒ', 'vè', 'w', 'x', 'y', 'z', 'zh', 'à', 'ài',
  'àn', 'àng', 'ào', 'á', 'ái', 'án', 'áng', 'áo', 'è', 'èi', 'èn', 'èng', 'èr', 'é', 'éi', 'én', 'éng', 'ér', 'ì',
  'ìn', 'ìng', 'í', 'ín', 'íng', 'ò', 'òng', 'òu', 'ó', 'óng', 'óu', 'ù', 'ùn', 'ú', 'ún', 'ā', 'āi', 'ān', 'āng',
  'āo', 'ē', 'ēi', 'ēn', 'ēng', 'ě', 'ěi', 'ěn', 'ěng', 'ěr', 'ī', 'īn', 'īng', 'ō', 'ōng', 'ōu', 'ū', 'ūn', 'ǎ',
  'ǎi', 'ǎn', 'ǎng', 'ǎo', 'ǐ', 'ǐn', 'ǐng', 'ǒ', 'ǒng', 'ǒu', 'ǔ', 'ǔn', 'ǘ', 'ǚ', 'ǜ',
]);

const INITIALS = ['zh', 'ch', 'sh', 'b', 'p', 'm', 'f', 'd', 't', 'n', 'l', 'g', 'k', 'h', 'j', 'q', 'x', 'r', 'z', 'c', 's', 'y', 'w'];

/** "xué" → ["x", "ué"]; "ài" → ["", "ài"]; undefined when the model has no token for it. */
export function pinyinTokens(syllable: string): [string, string] | undefined {
  const s = syllable.normalize('NFC').toLowerCase();
  const initial = INITIALS.find((i) => s.startsWith(i) && s.length > i.length) ?? '';
  const final = s.slice(initial.length);
  if ((initial && !PINYIN_TOKENS.has(initial)) || !PINYIN_TOKENS.has(final)) return undefined;
  return [initial, final];
}

export interface VoiceText {
  /** What the model is given, e.g. "学[sh][ēng]" for 学生 (生 forced to shēng). */
  text: string;
  /** Characters whose reading was forced, and characters that couldn't be (no token for that syllable). */
  forced: string[];
  unforced: string[];
}

/** "shēng" → "sheng": the syllable without its tone mark (ü kept). */
function toneless(s: string): string {
  return s.normalize('NFD').replace(/[\u0300\u0301\u0304\u030c]/g, '').normalize('NFC');
}

/**
 * Writes a word for the model: each character stays as it is, unless its reading needs forcing
 * (it has more than one reading, or the word changes its tone, as in 一下 yíxià or 爸爸 bàba),
 * in which case it becomes its pinyin tokens.
 * `readingsOf(char)` gives a character's own readings from the dictionary.
 *
 * With `neutralFromContext`, a neutral-tone syllable that is otherwise one of the character's own
 * readings (子 zi in 孩子, 西 xi in 东西, 得 de in 觉得) is left as the character, for the model to
 * say from the word, as people do. The build tries this only when the forced version fails its
 * check: forcing a neutral tone sometimes garbles the word. It never applies to a character on its
 * own (得 de said alone), where there is no word to take the tone from.
 */
export function voiceText(
  text: string,
  syllables: string[],
  readingsOf: (c: string) => string[],
  { neutralFromContext = false } = {},
): VoiceText {
  const chars = [...text];
  const forced: string[] = [];
  const unforced: string[] = [];
  const out = chars.map((c, i) => {
    const syl = syllables[i]?.normalize('NFC').toLowerCase();
    // The -r ending (一会儿 yíhuìr) is left as 儿: it isn't a syllable of its own.
    if (!syl || syl === 'r') return c;
    const readings = new Set(readingsOf(c).map((r) => r.normalize('NFC').toLowerCase()));
    const needsForcing = readings.size !== 1 || !readings.has(syl);
    if (!needsForcing) return c;
    const isNeutral = toneless(syl) === syl;
    if (neutralFromContext && chars.length > 1 && isNeutral && [...readings].some((r) => toneless(r) === syl)) return c;
    const t = pinyinTokens(syl);
    if (!t) {
      unforced.push(`${c} ${syl}`);
      return c;
    }
    forced.push(`${c} ${syl}`);
    return t.map((x) => (x ? `[${x}]` : '')).join('');
  });
  return { text: out.join(''), forced, unforced };
}
