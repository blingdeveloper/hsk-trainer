// Step 1 of 3 of the pronunciation audio build (see docs/pronunciation-audio.md).
// Lists every clip to make: each official HSK 1–2 word (syllabus pinyin) and each reading of the
// 100 writing characters, with the exact text the voice model is given: `voice` (every reading that
// could go wrong forced) and, where different, `voiceNatural` (neutral tones left to the model), which
// the build tries only if the forced version fails its check.
// Usage: node scripts/build-audio/clips.mjs [--sample] > clips.json
import { readFile } from 'node:fs/promises';
import { createServer } from 'vite';

// Load the app's own code through Vite, so the audio follows exactly the same rules as the app.
const vite = await createServer({
  server: { middlewareMode: true },
  appType: 'custom',
  logLevel: 'error',
  configFile: false,
  optimizeDeps: { noDiscovery: true, include: [] },
});
const { CHAR_MEANINGS } = await vite.ssrLoadModule('/src/content/charMeanings.ts');
const { officialWritingWords } = await vite.ssrLoadModule('/src/content/writingWords.ts');
const { Dictionary, isVariantOnly, isProper } = await vite.ssrLoadModule('/src/features/dictionary/dictionary.ts');
const { audioKey, voiceText } = await vite.ssrLoadModule('/src/lib/audioKey.ts');
await vite.close();

const hsk = JSON.parse(await readFile('public/packs/core/hsk.json', 'utf8'));
const pack = JSON.parse(await readFile('public/packs/core/dict.json', 'utf8'));
const dict = new Dictionary(pack.entries, pack.meta);

/** A character's own readings: real dictionary entries, not names or "variant of" cross-references. */
const readingsOf = (c) => [...new Set(dict.lookup(c).filter((e) => !isVariantOnly(e) && !isProper(e)).map((e) => e.pinyin.toLowerCase()))];

const voices = (text, syllables) => {
  const voice = voiceText(text, syllables, readingsOf);
  const natural = voiceText(text, syllables, readingsOf, { neutralFromContext: true });
  return natural.text === voice.text ? { voice } : { voice, voiceNatural: natural };
};

const clips = new Map();
for (const w of officialWritingWords(dict, hsk.words)) {
  const pinyin = w.pinyin.split('/')[0];
  const key = audioKey(w.word, pinyin);
  if (!clips.has(key)) clips.set(key, { key, text: w.word, pinyin, syllables: w.syllables, source: `official word #${w.n}`, ...voices(w.word, w.syllables) });
}
for (const [c, m] of Object.entries(CHAR_MEANINGS)) {
  for (const reading of m.pinyin.split(' / ')) {
    if (reading === 'r') continue; // the -r ending isn't said on its own
    const key = audioKey(c, reading);
    if (!clips.has(key)) clips.set(key, { key, text: c, pinyin: reading, syllables: [reading], source: 'writing character', ...voices(c, [reading]) });
  }
}

// The sample covers each tone, the 3rd-tone change, 一 and 不, neutral tones, the -r ending, ü and
// words people reported as wrong or distorted.
const SAMPLE = [
  '学生|xuéshēng', '只|zhī', '得|de', '一下|yíxià', '不客气|búkèqi', '绿色|lǜsè', '一会儿|yíhuìr', '你好|nǐhǎo',
  '妈妈|māma', '买|mǎi', '卖|mài', '八|bā', '十|shí', '五|wǔ', '四|sì', '哪儿|nǎr', '东西|dōngxi', '谢谢|xièxie',
  '喜欢|xǐhuan', '水果|shuǐguǒ', '洗手间|xǐshǒujiān', '女儿|nǚ\u2019ér', '飞机|fēijī', '电视|diànshì', '一起|yìqǐ',
  '还|hái', '还|huán', '长|cháng', '长|zhǎng', '了|le', '儿子|érzi', '椅子|yǐzi',
];
const list = process.argv.includes('--sample') ? SAMPLE.map((k) => clips.get(k)).filter(Boolean) : [...clips.values()];
process.stdout.write(JSON.stringify(list, null, 1));
