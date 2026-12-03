"""The automatic check every clip must pass before it goes into the app (see docs/pronunciation-audio.md).

Used by synthesize.py on each try, so a clip that fails is made again rather than shipped.

1. Speech recognition (OpenAI Whisper, MIT licence) transcribes the clip. Its pinyin, ignoring tones,
   must match the syllabus pinyin. This catches wrong, garbled or cut-off words. It can't judge tones.
2. Length: between 0.25 and 4 seconds.
The voice's median pitch is also measured and recorded, to confirm it stays the female reference voice
overall. It isn't a pass/fail test: pitch detection often fails on very short clips, and a single
stressed syllable can peak well above the voice's usual pitch.
"""
import unicodedata

import librosa
import numpy as np
import whisper
from pypinyin import Style, lazy_pinyin

MIN_SECONDS, MAX_SECONDS = 0.25, 4.0


def median_pitch(y, sr):
    f0, voiced, _ = librosa.pyin(y, fmin=70, fmax=600, sr=sr)
    return float(np.nanmedian(f0)) if np.any(voiced) else None


def toneless(s: str) -> str:
    """'lǜsè' → 'luse'; pypinyin's 'lv' → 'lu'. Letters only."""
    s = unicodedata.normalize('NFD', s.lower()).replace('v', 'u')
    return ''.join(ch for ch in s if 'a' <= ch <= 'z')


def expected_forms(clip) -> set:
    """The syllabus pinyin, plus the -r ending heard as 儿 (er) or not at all (speech recognition writes 好玩儿 as 好玩)."""
    syl = [s for s in clip['syllables']]
    forms = {toneless(clip['pinyin'])}
    if syl and syl[-1] == 'r':
        base = toneless(''.join(syl[:-1]))
        forms |= {base, base + 'er'}
    return forms


class Checker:
    def __init__(self, asr_model='medium'):
        self.asr_name = f'whisper-{asr_model}'
        self.asr = whisper.load_model(asr_model)

    def check(self, mp3, clip):
        y, sr = librosa.load(mp3, sr=16000, mono=True)
        seconds = len(y) / sr
        pitch = median_pitch(y, sr)
        # No initial prompt: with very short clips Whisper tends to repeat the prompt back.
        heard = self.asr.transcribe(mp3, language='zh', fp16=False)['text'].strip()
        heard_han = ''.join(ch for ch in heard if '一' <= ch <= '鿿')
        heard_pinyin = toneless(''.join(lazy_pinyin(heard_han, style=Style.NORMAL)))
        forms = expected_forms(clip)
        words = len(clip['text'])
        recognised = heard_han == clip['text'] or heard_pinyin in forms or (
            # one extra character heard at the end (often a filler such as 啊) is allowed
            len(heard_han) <= words + 1 and any(heard_pinyin.startswith(f) for f in forms))
        length_ok = MIN_SECONDS <= seconds <= MAX_SECONDS
        return {
            'heard': heard,
            'recognised': recognised,
            'seconds': round(seconds, 2),
            'pitch_hz': round(pitch, 1) if pitch else None,
            'passed': recognised and length_ok,
        }
