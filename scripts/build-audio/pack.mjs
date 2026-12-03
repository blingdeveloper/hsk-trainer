// Step 3 of 3 of the pronunciation audio build (see docs/pronunciation-audio.md).
// Puts the MP3 clips into one file (public/packs/audio/clips.bin) with an index of where each clip
// starts, its checksum, and how it was made, so the app can download all of them at once.
// Usage: node scripts/build-audio/pack.mjs clips.json out_dir provenance.json dest_dir
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';

const [clipsFile, outDir, provenanceFile, dest] = process.argv.slice(2);
const clips = JSON.parse(await readFile(clipsFile, 'utf8'));
const provenance = JSON.parse(await readFile(provenanceFile, 'utf8'));
const sha = (b) => createHash('sha256').update(b).digest('hex');

const parts = [];
const index = {};
let offset = 0;
for (const [n, c] of clips.entries()) {
  const buf = await readFile(path.join(outDir, `${String(n).padStart(4, '0')}.mp3`));
  index[c.key] = {
    offset,
    length: buf.length,
    sha256: sha(buf),
    text: c.text,
    pinyin: c.pinyin,
    modelText: c.voice.text,
    forced: c.voice.forced,
    unforced: c.voice.unforced,
    source: c.source,
  };
  parts.push(buf);
  offset += buf.length;
}
const bin = Buffer.concat(parts);
await mkdir(dest, { recursive: true });
await writeFile(path.join(dest, 'clips.bin'), bin);
const meta = { ...provenance, clips: clips.length, bytes: bin.length, sha256: sha(bin) };
await writeFile(path.join(dest, 'index.json'), JSON.stringify({ meta, clips: index }));
console.log(`${clips.length} clips, ${(bin.length / 1024 / 1024).toFixed(2)} MB`);
