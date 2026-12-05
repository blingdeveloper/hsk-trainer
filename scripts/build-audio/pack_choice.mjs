// Packs the recordings chosen by choose.py into the app's audio pack (public/packs/audio): one file
// with every clip back to back (clips.bin) and an index of where each clip starts, its checksum, who
// is speaking, under which licence, and what the checks found. Only clips whose verdict is "pass"
// (or "review" approved by a person in approved.json) go in; the rest are listed in meta.missing.
// Usage: node scripts/build-audio/pack_choice.mjs clips.json run_url dest_dir shard_dir...
//   each shard_dir holds results-<n>.json and out/NNNN.mp3 from one machine.
import { readFile, writeFile, mkdir, readdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';

const [clipsFile, runUrl, dest, ...shardDirs] = process.argv.slice(2);
const clips = JSON.parse(await readFile(clipsFile, 'utf8'));
const sha = (b) => createHash('sha256').update(b).digest('hex');

export const VOICES = {
  word: {
    speaker: 'Yue Tan (native speaker)',
    collection: 'audio-cmn (hugolpz/audio-cmn), from the Shtooka "cmn-caen-tan" collection, University of Caen, 2009',
    licence: 'CC BY-SA 3.0 US',
  },
  syllable: {
    speaker: 'Chen Wang (native speaker)',
    collection: 'audio-cmn (hugolpz/audio-cmn), syllable recordings',
    licence: 'CC BY-SA',
  },
  computer: {
    speaker: 'computer voice (Fun-CosyVoice 3)',
    collection: 'made for this app with FunAudioLLM/Fun-CosyVoice3-0.5B-2512',
    licence: 'Apache-2.0 model; audio made for this app',
  },
};

const rows = new Map();
const where = new Map();
for (const d of shardDirs) {
  for (const f of (await readdir(d)).filter((f) => /^results-\d+\.json$/.test(f))) {
    for (const r of JSON.parse(await readFile(path.join(d, f), 'utf8')).rows) {
      rows.set(r.n, r);
      where.set(r.n, d);
    }
  }
}
if (rows.size !== clips.length) throw new Error(`results cover ${rows.size} of ${clips.length} clips`);

const parts = [];
const index = {};
const missing = [];
const review = [];
let offset = 0;
for (const [n, c] of clips.entries()) {
  const r = rows.get(n);
  if (r.key !== c.key) throw new Error(`clip ${n}: results are for ${r.key}, list says ${c.key}`);
  if (!r.passed) {
    missing.push({ key: c.key, source: c.source, verdict: r.verdict, candidates: r.candidates.map((k) => `${k.source}: ${k.verdict}`) });
    if (r.verdict === 'review') review.push(c.key);
    continue;
  }
  const buf = await readFile(path.join(where.get(n), 'out', `${String(n).padStart(4, '0')}.mp3`));
  index[c.key] = {
    offset,
    length: buf.length,
    sha256: sha(buf),
    text: c.text,
    pinyin: c.pinyin,
    source: c.source,
    voice: r.source,
    from: r.origin,
    check: {
      heard: r.check.heard,
      seconds: r.m.wordSeconds,
      tones: r.m.syllables.map((s) => s.verdict),
      approvedByListening: r.approvedByListening,
    },
  };
  parts.push(buf);
  offset += buf.length;
}

const bin = Buffer.concat(parts);
const count = (v) => Object.values(index).filter((c) => c.voice === v).length;
await mkdir(dest, { recursive: true });
await writeFile(path.join(dest, 'clips.bin'), bin);
const meta = {
  method:
    'Native-speaker recordings first, the computer voice only where no recording passes. Every clip is checked: each syllable\'s pitch against its syllabus tone, distortion, unusual delivery, and speech recognition (Whisper). See docs/pronunciation-audio.md.',
  voices: VOICES,
  byVoice: { word: count('word'), syllable: count('syllable'), computer: count('computer') },
  generated: new Date().toISOString().slice(0, 10),
  workflowRun: runUrl,
  clips: parts.length,
  listed: clips.length,
  bytes: bin.length,
  sha256: sha(bin),
  awaitingListening: review,
  missing,
};
await writeFile(path.join(dest, 'index.json'), JSON.stringify({ meta, clips: index }));
console.log(`${parts.length} of ${clips.length} clips packed (${(bin.length / 1024 / 1024).toFixed(2)} MB):`, meta.byVoice);
console.log(`${missing.length} left out (${review.length} of them await listening)`);
