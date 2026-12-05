import { useEffect, useState } from 'react';
import { loadAudioIndex, playClip, voiceLabel } from '../lib/audio';
import { audioKey } from '../lib/audioKey';

/**
 * A speaker button that plays the word in its syllabus reading. Shows nothing when there is no
 * recording for this exact text and pinyin.
 */
export default function SpeakButton({ text, pinyin, size = 'md', label }: { text: string; pinyin: string; size?: 'sm' | 'md' | 'lg'; label?: string }) {
  const first = pinyin.split('/')[0];
  const [available, setAvailable] = useState(false);
  const [voice, setVoice] = useState('');
  const [state, setState] = useState<'idle' | 'playing' | 'error'>('idle');

  useEffect(() => {
    let live = true;
    loadAudioIndex().then((index) => {
      if (!live) return;
      const clip = index?.clips[audioKey(text, first)];
      setAvailable(!!clip);
      setVoice(clip ? voiceLabel(clip.voice) : '');
    });
    return () => {
      live = false;
    };
  }, [text, first]);

  if (!available) return null;

  const dims = size === 'lg' ? 'h-14 w-14 text-2xl' : size === 'sm' ? 'h-9 w-9 text-base' : 'h-11 w-11 text-xl';
  return (
    <button
      type="button"
      className={`inline-flex shrink-0 items-center justify-center rounded-full border border-line bg-card align-middle transition hover:border-rose hover:bg-blush ${dims} ${state === 'playing' ? 'border-rose bg-blush' : ''}`}
      aria-label={label ?? `Play the pronunciation of ${text}`}
      title={`Pronunciation: ${voice}`}
      data-testid="speak"
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        setState('playing');
        playClip(text, first).then(
          () => setTimeout(() => setState('idle'), 900),
          () => setState('error'),
        );
      }}
    >
      <span aria-hidden>{state === 'error' ? '⚠︎' : '🔊'}</span>
    </button>
  );
}
