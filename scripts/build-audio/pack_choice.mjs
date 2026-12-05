// Packs the recordings chosen by choose.py into the app's audio pack (public/packs/audio): one file
// with every clip back to back (clips.bin) and an index of where each clip starts, its checksum, who
// is speaking, under which licence, and what the checks found. Clips whose verdict is "pass" go in
// unless a decision says otherwise; the rest are listed in meta.missing.
// A reviewer's decisions (decisions.json: {"key": {"use": "word" | "syllable" | "computer" | null, "from"?: "other key", "why": "..."}})
// override the automatic choice, for example to use a recording whose only doubt was a checker error
// visible on its pitch chart, or to leave out a clip. Every decision is recorded in the index.
// Usage: node scripts/build-audio/pack_choice.mjs clips.json run_url decisions.json dest_dir shard_dir...
//   each shard_dir holds results-<n>.json and out/NNNN-<source>.mp3 from one machine.
import { readFile, writeFile, mkdir, readdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';

const [clipsFile, runUrl, decisionsFile, dest, ...shardDirs] = process.argv.slice(2);
const decisions = JSON.parse(await readFile(decisionsFile, 'utf8'));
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
    collection:
      'made for this app (run 47051263046) with FunAudioLLM/Fun-CosyVoice3-0.5B-2512@29e01c4e8d000f4bcd70751be16fa94bf3d85a18, code FunAudioLLM/CosyVoice@074ca6dc9e80a2f424f1f74b48bdd7d3fea531cc, in the project\'s own reference voice (asset/zero_shot_prompt.wav)',
    licence: 'Apache-2.0 (model, code and reference voice); audio made for this app',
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
let offset = 0;
for (const [n, c] of clips.entries()) {
  const r = rows.get(n);
  if (r.key !== c.key) throw new Error(`clip ${n}: results are for ${r.key}, list says ${c.key}`);
  const d = decisions[c.key];
  const use = d ? d.use : r.passed ? r.source : null;
  // "from" takes the recording of another clip with exactly the same sound (the light de of 的, 地, 得).
  const fromN = d?.from ? clips.findIndex((x) => x.key === d.from) : n;
  if (fromN < 0) throw new Error(`${c.key}: no clip ${d.from}`);
  const cand = use && rows.get(fromN).candidates.find((k) => k.source === use);
  if (use && !cand) throw new Error(`${c.key}: no ${use} candidate`);
  if (!cand) {
    missing.push({ key: c.key, source: c.source, why: d?.why ?? 'no candidate passed the checks', candidates: r.candidates.map((k) => `${k.source}: ${k.verdict}`) });
    continue;
  }
  if (cand.verdict === 'fail' && !d) throw new Error(`${c.key}: failed candidate without a decision`);
  const buf = await readFile(path.join(where.get(fromN), 'out', `${String(fromN).padStart(4, '0')}-${use}.mp3`));
  index[c.key] = {
    offset,
    length: buf.length,
    sha256: sha(buf),
    text: c.text,
    pinyin: c.pinyin,
    source: c.source,
    voice: use,
    from: cand.origin,
    check: {
      heard: cand.check.heard,
      seconds: cand.m.wordSeconds,
      tones: cand.m.syllables.map((x) => x.verdict),
      automatic: cand.verdict,
      ...(d ? { reviewed: d.why } : {}),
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
  missing,
};
await writeFile(path.join(dest, 'index.json'), JSON.stringify({ meta, clips: index }));
console.log(`${parts.length} of ${clips.length} clips packed (${(bin.length / 1024 / 1024).toFixed(2)} MB):`, meta.byVoice);
console.log(`${missing.length} left out`);
