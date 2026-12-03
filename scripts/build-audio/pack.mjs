// Step 3 of 3 of the pronunciation audio build (see docs/pronunciation-audio.md).
// Puts the clips that passed their check into one file (public/packs/audio/clips.bin) with an index of
// where each clip starts, its checksum, how it was made and what the check heard, so the app can
// download all of them at once. Clips that failed every try are left out (the app then shows no 🔊 for
// them) and listed in the index's meta.missing and in report.json.
// Usage: node scripts/build-audio/pack.mjs clips.json out_dir provenance.json dest_dir results.json...
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';

const [clipsFile, outDir, provenanceFile, dest, ...resultFiles] = process.argv.slice(2);
const clips = JSON.parse(await readFile(clipsFile, 'utf8'));
const provenance = JSON.parse(await readFile(provenanceFile, 'utf8'));
const sha = (b) => createHash('sha256').update(b).digest('hex');

const results = await Promise.all(resultFiles.map(async (f) => JSON.parse(await readFile(f, 'utf8'))));
const rows = new Map(results.flatMap((r) => r.rows).map((r) => [r.n, r]));
if (rows.size !== clips.length) throw new Error(`results cover ${rows.size} of ${clips.length} clips`);

const parts = [];
const index = {};
const missing = [];
let offset = 0;
for (const [n, c] of clips.entries()) {
  const r = rows.get(n);
  if (r.key !== c.key) throw new Error(`clip ${n}: results are for ${r.key}, list says ${c.key}`);
  const chosen = r.tries[r.chosenTry - 1];
  if (!r.passed) {
    missing.push({ key: c.key, source: c.source, heard: r.tries.map((t) => t.heard) });
    continue;
  }
  const buf = await readFile(path.join(outDir, `${String(n).padStart(4, '0')}.mp3`));
  index[c.key] = {
    offset,
    length: buf.length,
    sha256: sha(buf),
    text: c.text,
    pinyin: c.pinyin,
    modelText: r.modelText,
    forced: r.forced,
    unforced: r.unforced,
    source: c.source,
    check: { heard: chosen.heard, seconds: chosen.seconds, pitchHz: chosen.pitch_hz, try: r.chosenTry, seed: chosen.seed },
  };
  parts.push(buf);
  offset += buf.length;
}

const pitches = [...rows.values()].filter((r) => r.passed).map((r) => r.tries[r.chosenTry - 1].pitch_hz).filter((p) => p != null).sort((a, b) => a - b);
const checks = {
  speechRecognition: results[0]?.speech_recognition_model,
  referenceVoicePitchHz: results[0]?.reference_voice_pitch_hz,
  medianPitchHz: pitches[Math.floor(pitches.length / 2)] ?? null,
  passedFirstTry: [...rows.values()].filter((r) => r.passed && r.chosenTry === 1).length,
  passedLaterTry: [...rows.values()].filter((r) => r.passed && r.chosenTry > 1).length,
  neutralTonesFromContext: [...rows.values()].filter((r) => r.passed && r.tries[r.chosenTry - 1].style !== 'forced').map((r) => r.key),
};

const bin = Buffer.concat(parts);
await mkdir(dest, { recursive: true });
await writeFile(path.join(dest, 'clips.bin'), bin);
const meta = { ...provenance, clips: parts.length, listed: clips.length, bytes: bin.length, sha256: sha(bin), checks, missing };
await writeFile(path.join(dest, 'index.json'), JSON.stringify({ meta, clips: index }));
await writeFile(
  path.join(dest, 'report.json'),
  JSON.stringify({ summary: { ...checks, listed: clips.length, packed: parts.length, missing }, rows: [...rows.values()] }, null, 1),
);
console.log(`${parts.length} of ${clips.length} clips packed (${(bin.length / 1024 / 1024).toFixed(2)} MB); ${missing.length} failed every try:`);
for (const m of missing) console.log(`  ${m.key} (heard ${m.heard.map((h) => JSON.stringify(h)).join(', ')})`);
