// Plays pronunciation clips from the offline audio pack (public/packs/audio): one file holding
// every clip back to back, plus an index of where each clip starts. Loaded once, on first use,
// and cached for offline use like the rest of the app. Uses the Web Audio API, so nothing but
// this site's own files is ever loaded.
import { assetUrl } from './assets';
import { audioKey } from './audioKey';

export type VoiceSource = 'word' | 'syllable' | 'computer';

export interface AudioIndex {
  meta: {
    method: string;
    voices: Record<VoiceSource, { speaker: string; collection: string; licence: string }>;
    generated: string;
    workflowRun: string;
    clips: number;
    bytes: number;
    sha256: string;
  };
  clips: Record<string, { offset: number; length: number; sha256: string; text: string; pinyin: string; source: string; voice: VoiceSource; from: string }>;
}

/** How the 🔊 button describes who is speaking. */
export function voiceLabel(voice: VoiceSource): string {
  return voice === 'computer' ? 'computer voice (Fun-CosyVoice 3)' : voice === 'word' ? 'native speaker (Yue Tan, audio-cmn)' : 'native speaker (Chen Wang, audio-cmn)';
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
