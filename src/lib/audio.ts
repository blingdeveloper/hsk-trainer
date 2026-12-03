// Plays pronunciation clips from the offline audio pack (public/packs/audio): one file holding
// every clip back to back, plus an index of where each clip starts. Loaded once, on first use,
// and cached for offline use like the rest of the app. Uses the Web Audio API, so nothing but
// this site's own files is ever loaded.
import { assetUrl } from './assets';
import { audioKey } from './audioKey';

export interface AudioIndex {
  meta: {
    provider: string;
    model: string;
    code: string;
    voice: string;
    method: string;
    generated: string;
    workflowRun: string;
    clips: number;
    bytes: number;
    sha256: string;
  };
  clips: Record<
    string,
    { offset: number; length: number; sha256: string; text: string; pinyin: string; modelText: string; forced: string[]; unforced: string[]; source: string }
  >;
}

let indexPromise: Promise<AudioIndex | null> | undefined;
let dataPromise: Promise<ArrayBuffer> | undefined;
let context: AudioContext | undefined;
const decoded = new Map<string, AudioBuffer>();

/** The audio index, or null when the app has no audio pack. */
export function loadAudioIndex(): Promise<AudioIndex | null> {
  indexPromise ??= fetch(assetUrl('packs/audio/index.json'))
    .then((r) => (r.ok && (r.headers.get('content-type') ?? '').includes('json') ? r.json() : null))
    .catch(() => null);
  return indexPromise;
}

function loadData(): Promise<ArrayBuffer> {
  dataPromise ??= fetch(assetUrl('packs/audio/clips.bin')).then((r) => {
    if (!r.ok) throw new Error(`Audio pack failed to load (HTTP ${r.status})`);
    return r.arrayBuffer();
  });
  dataPromise.catch(() => (dataPromise = undefined));
  return dataPromise;
}

/** Plays the clip for this text and pinyin. Resolves when playback has started. */
export async function playClip(text: string, pinyin: string): Promise<void> {
  const key = audioKey(text, pinyin);
  const index = await loadAudioIndex();
  const clip = index?.clips[key];
  if (!clip) throw new Error(`No recording for ${key}`);
  context ??= new AudioContext();
  if (context.state === 'suspended') await context.resume();
  let buffer = decoded.get(key);
  if (!buffer) {
    const data = await loadData();
    buffer = await context.decodeAudioData(data.slice(clip.offset, clip.offset + clip.length));
    decoded.set(key, buffer);
  }
  const source = context.createBufferSource();
  source.buffer = buffer;
  source.connect(context.destination);
  source.start();
}
