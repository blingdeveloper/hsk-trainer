// Turns the raw datasets in data-raw/ into the small offline packs in public/packs/.
// Run after `npm run fetch:data` with: npm run build:data
import { readFile, writeFile, mkdir, rm, copyFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import path from 'node:path';
import { numberedToMarked } from '../../src/lib/pinyin.ts';

const RAW = path.resolve('data-raw');
const OUT = path.resolve('public/packs');
const require = createRequire(import.meta.url);

// ---------- 1. Official HSK 3.0 syllabus: level tags only ----------

function pdfPages(first, last) {
  return execFileSync(
    'pdftotext',
    ['-raw', '-f', String(first), '-l', String(last), path.join(RAW, 'hsk-syllabus-2025.pdf'), '-'],
    { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 },
  );
}

/** Vocabulary list rows: "403 2（5） 面1 miàn 后缀、（动、名、量）". */
/**
 * Returns word → level, word → syllabus pinyin (all listed readings), and the official
 * HSK 1–2 word list row by row (number, level, word, sense number, pinyin, part of speech).
 */
function parseVocab(text) {
  const levels = new Map();
  const pinyin = new Map();
  const list = [];
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    const m = /^(\d+) (\d(?:-\d)?)(?:（[\d-]+）)* (\S+?)(\d?) ([a-zA-Zāáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜü'’·\-/ ]+)/.exec(line);
    if (!m) continue;
    const [whole, num, lvl, word, sense, py] = m;
    const level = lvl.includes('-') ? 7 : Number(lvl);
    if (level <= 2) {
      // Sense numbers tell apart words listed twice (点1 / 点2); the rest of the line is the part of speech.
      list.push({ n: Number(num), level, word, sense: sense ? Number(sense) : undefined, pinyin: py.trim(), pos: line.slice(whole.length).trim() });
    }
    // Some words are listed with alternatives, e.g. "爸爸|爸". Tag each form.
    for (const form of word.split(/[|｜]/)) {
      if (!levels.has(form) || levels.get(form) > level) levels.set(form, level);
      const readings = pinyin.get(form) ?? [];
      readings.push({ pinyin: py.trim(), level });
      pinyin.set(form, readings);
    }
  }
  return { levels, pinyin, list };
}

/** Pinyin compared without spaces, apostrophes, hyphens or case: "xué xiào" ~ "xuéxiào". */
const normPinyin = (p) => p.toLowerCase().replace(/[\s'’·\-/]/g, '');

/**
 * Character lists: "1. 爱" / "169.四". The PDF has a faint 汉考国际 watermark whose
 * characters sometimes stick to the start of a line ("际169.四"), so allow them there.
 */
function parseCharList(text) {
  const chars = [];
  for (const line of text.split('\n')) {
    const m = /^[汉考国际]*\s*(\d+)\.\s*(\S)/u.exec(line.trim());
    if (m) chars.push({ n: Number(m[1]), c: m[2] });
  }
  // Keep list order and report gaps, so a dropped line can't go unnoticed again.
  chars.sort((a, b) => a.n - b.n);
  const gaps = chars.filter((x, i) => x.n !== i + 1);
  if (gaps.length) console.warn(`character list has gaps near: ${gaps.slice(0, 5).map((g) => g.n).join(', ')}`);
  return chars.map((x) => x.c);
}

/** Splits a page range into the lists that start with the given headings. */
function splitByHeadings(text, headings) {
  const out = {};
  const positions = headings.map((h) => [h, text.indexOf(h)]).filter(([, i]) => i >= 0);
  positions.sort((a, b) => a[1] - b[1]);
  positions.forEach(([h, start], i) => {
    const end = i + 1 < positions.length ? positions[i + 1][1] : text.length;
    out[h] = text.slice(start + h.length, end);
  });
  return out;
}

const { levels: vocabLevels, pinyin: vocabPinyin, list: officialWords } = parseVocab(pdfPages(80, 355));
// The official list numbers HSK 1 words 1–300 and HSK 2 words 301–500. Stop if a row was missed.
{
  const l1 = officialWords.filter((w) => w.level === 1).length;
  const l2 = officialWords.filter((w) => w.level === 2).length;
  const continuous = officialWords.every((w, i) => w.n === i + 1);
  if (l1 !== 300 || l2 !== 200 || !continuous) throw new Error(`official word list: L1 ${l1}, L2 ${l2}, numbered 1… continuously: ${continuous}`);
}
const readingText = splitByHeadings(pdfPages(356, 376), [
  'HSK（一级）认读字',
  'HSK（二级）认读字',
  'HSK（三级）认读字',
  'HSK（四级）认读字',
]);
const readingChars = {
  1: parseCharList(readingText['HSK（一级）认读字']),
  2: parseCharList(readingText['HSK（二级）认读字']),
  3: parseCharList(readingText['HSK（三级）认读字']),
};
const writingText = splitByHeadings(pdfPages(377, 378), ['HSK（一级）~（二级）书写字', 'HSK（三级）书写字']);
const writingChars12 = parseCharList(writingText['HSK（一级）~（二级）书写字']);

const countAtLevel = (n) => [...vocabLevels.values()].filter((l) => l === n).length;
console.log(
  `syllabus: ${vocabLevels.size} words (L1 ${countAtLevel(1)}, L2 ${countAtLevel(2)}, L3 ${countAtLevel(3)}), ` +
    `reading chars L1 ${readingChars[1].length} / L2 ${readingChars[2].length} / L3 ${readingChars[3].length}, ` +
    `writing chars L1–2 ${writingChars12.length}`,
);

// ---------- 2. CC-CEDICT subset ----------

const cedictText = await readFile(path.join(RAW, 'cedict_ts.u8'), 'utf8');
const cedictDate = /#! date=(\S+)/.exec(cedictText)?.[1] ?? 'unknown';
const mmah = JSON.parse(await readFile(path.join(RAW, 'mmah.json'), 'utf8'));
const recognisable = new Set(mmah.chars.map((c) => c[0]));

// Words are kept when every character is an HSK 1–3 reading character, so the
// "words containing this character" lists stay relevant to your level.
const studyChars = new Set([...readingChars[1], ...readingChars[2], ...readingChars[3]]);

const parsed = [];
for (const line of cedictText.split('\n')) {
  if (!line || line.startsWith('#')) continue;
  const m = /^(\S+) (\S+) \[([^\]]*)\] \/(.*)\/\s*$/.exec(line);
  if (!m) continue;
  const [, trad, simp, pinyin, defs] = m;
  const chars = [...simp];
  const keep = chars.length === 1 ? recognisable.has(simp) || studyChars.has(simp) : chars.every((c) => studyChars.has(c));
  if (!keep) continue;
  const definitions = defs.split('/').filter(Boolean);
  parsed.push({ simp, trad: trad === simp ? '' : trad, pinyin: numberedToMarked(pinyin), definitions });
}

// ---------- 2b. Which reading is the HSK one? ----------
// A CC-CEDICT entry is "preferred" when its pinyin matches the syllabus. Characters
// that only appear inside words (么 in 什么) get the reading those words use, weighted
// towards lower levels: 么 → me, 为 → wèi.
const bySimp = new Map();
for (const e of parsed) {
  const list = bySimp.get(e.simp);
  if (list) list.push(e);
  else bySimp.set(e.simp, [e]);
}
// Real entries before "variant of …" cross-references, and common-noun readings before
// proper nouns ("dà xué" before "Dà xué"), so they win ties.
const isProper = (e) => e.pinyin[0] !== e.pinyin[0].toLowerCase();
const isVariantOnly = (e) => e.definitions.every((d) => /^(old |archaic |erroneous )?variant of|^see /i.test(d));
const tieRank = (e) => (isVariantOnly(e) ? 2 : 0) + (isProper(e) ? 1 : 0);
for (const list of bySimp.values()) list.sort((a, b) => tieRank(a) - tieRank(b));
// Where CC-CEDICT has several entries for the same word and reading, the first one is not always the
// HSK sense. These were found by checking every HSK 1–2 word with more than one such entry by hand
// (2026-12-03): key "word|syllabus pinyin" → traditional form of the entry with the HSK meaning
// ('' when it is written the same as the simplified form).
const HSK_SENSE = new Map([
  ['后|hòu', '後'], // after, behind; not 后 "empress"
  ['家|jiā', ''], // home; not 傢 "used in 傢伙"
  ['岁|suì', '歲'], // years of age; not 嵗 "variant of 歲"
  ['只|zhī', '隻'], // measure word for animals; not 秖 "grain that has begun to ripen"
  ['考|kǎo', ''], // to test, to check; not 攷 "to beat"
  ['药|yào', '藥'], // medicine; not 葯 "leaf of the iris"
  ['周|zhōu', '週'], // week; not 周 "to make a circuit"
]);
const pickEntry = (word, pinyin) => {
  const candidates = (bySimp.get(word) ?? []).filter((e) => normPinyin(e.pinyin) === normPinyin(pinyin));
  const trad = HSK_SENSE.get(`${word}|${pinyin}`);
  return (trad !== undefined && candidates.find((e) => e.trad === trad)) || candidates[0];
};
const preferred = new Set();
const votes = new Map(); // char → Map(lowercase syllable → weight)
for (const [word, readings] of vocabPinyin) {
  for (const { pinyin, level } of readings) {
    if (level > 3) continue;
    const match = pickEntry(word, pinyin);
    if (!match) continue;
    preferred.add(match);
    const syllables = match.pinyin.split(' ');
    const chars = [...word];
    if (syllables.length !== chars.length) continue;
    chars.forEach((c, i) => {
      const v = votes.get(c) ?? new Map();
      const syl = syllables[i].toLowerCase();
      v.set(syl, (v.get(syl) ?? 0) + (4 - level));
      votes.set(c, v);
    });
  }
}
for (const [c, v] of votes) {
  if ((vocabPinyin.get(c) ?? []).some((r) => r.level <= 3)) continue; // listed on its own: syllabus wins
  const best = [...v].sort((a, b) => b[1] - a[1])[0][0];
  const match = (bySimp.get(c) ?? []).find((e) => e.pinyin.toLowerCase() === best);
  if (match) preferred.add(match);
}

// Compact row: [simplified, traditional, tone-marked pinyin, definitions, hskLevel|0, preferred 1|0]
const entries = parsed.map((e) => [e.simp, e.trad, e.pinyin, e.definitions, vocabLevels.get(e.simp) ?? 0, preferred.has(e) ? 1 : 0]);
console.log(`readings: ${preferred.size} entries marked as the HSK reading`);

const taggedWords = new Set(entries.filter((e) => e[4]).map((e) => e[0]));
const untagged = [...vocabLevels].filter(([w, l]) => l <= 2 && !taggedWords.has(w)).map(([w]) => w);
console.log(`cedict: ${entries.length} entries kept; HSK 1–2 words with no CC-CEDICT match: ${untagged.join(' ') || 'none'}`);

// ---------- 3. Stroke-order data (hanzi-writer-data, Arphic licence) ----------

const strokeChars = [...new Set([...studyChars, ...writingChars12])];
const strokeDir = path.join(OUT, 'strokes');
await rm(strokeDir, { recursive: true, force: true });
await mkdir(strokeDir, { recursive: true });
const hwdDir = path.dirname(require.resolve('hanzi-writer-data/package.json'));
let strokeCount = 0;
const missingStrokes = [];
for (const ch of strokeChars) {
  try {
    await copyFile(path.join(hwdDir, `${ch}.json`), path.join(strokeDir, `${ch}.json`));
    strokeCount++;
  } catch {
    missingStrokes.push(ch);
  }
}
console.log(`strokes: ${strokeCount} characters copied, missing: ${missingStrokes.join('') || 'none'}`);

// ---------- 4. Recogniser (HanziLookupJS) ----------

const vendorDir = path.resolve('public/vendor/hanzilookup');
await mkdir(vendorDir, { recursive: true });
await copyFile(path.join(RAW, 'hanzilookup.min.js'), path.join(vendorDir, 'hanzilookup.min.js'));
await copyFile(path.join(RAW, 'mmah.json'), path.join(vendorDir, 'mmah.json'));
await copyFile(path.join(RAW, 'HanziLookupJS-LICENSE-APL.txt'), path.join(vendorDir, 'LICENSE-APL.txt'));

// ---------- 5. Write packs + manifest ----------

await mkdir(path.join(OUT, 'core'), { recursive: true });
const dict = {
  meta: {
    source: 'CC-CEDICT',
    url: 'https://cc-cedict.org/',
    licence: 'CC BY-SA 4.0',
    version: cedictDate,
    hskTags: 'HSK 3.0 syllabus (CTI, published 2025-11) — level tags only',
  },
  entries,
};
const dictJson = JSON.stringify(dict);
await writeFile(path.join(OUT, 'core', 'dict.json'), dictJson);

const hsk = {
  meta: {
    source: '中文水平考试 HSK 考试大纲 (Chinese Testing International, 2025-11, effective 2026-07)',
    url: 'https://www.chinesetest.cn/hsk',
    licence: 'Copyright CTI. Character lists used for level tagging only.',
    syllabusVersion: 'HSK3.0-2025-11',
  },
  writingChars: { '1-2': writingChars12 },
  readingChars,
  /** The official HSK 1 (1–300) and HSK 2 (301–500) word list, in syllabus order. */
  words: officialWords,
};
await writeFile(path.join(OUT, 'core', 'hsk.json'), JSON.stringify(hsk));

const manifest = {
  id: 'core',
  version: `cedict-${cedictDate.slice(0, 10)}`,
  files: {
    'packs/core/dict.json': { bytes: Buffer.byteLength(dictJson), sha256: createHash('sha256').update(dictJson).digest('hex') },
  },
  strokeChars: strokeChars.filter((c) => !missingStrokes.includes(c)),
};
await writeFile(path.join(OUT, 'core', 'manifest.json'), JSON.stringify(manifest, null, 2));
console.log(`dict.json: ${(Buffer.byteLength(dictJson) / 1024 / 1024).toFixed(2)} MB`);
