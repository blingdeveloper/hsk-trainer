"""Automatic checks on the generated clips (see docs/pronunciation-audio.md).

1. Speech recognition (OpenAI Whisper, MIT licence) transcribes each clip; its pinyin, ignoring tones,
   must match the syllabus pinyin. This catches wrong or garbled words, not wrong tones, so a person
   still needs to listen to a sample.
2. The voice's pitch is measured, to confirm it is the female reference voice throughout.
3. Each clip's length must be reasonable.

Usage: python verify.py clips.json out_dir report.json [whisper_model] [reference.wav]
"""
import json
import sys
import unicodedata

import librosa
import numpy as np
import whisper
from pypinyin import Style, lazy_pinyin

clips_file, out_dir, report_file = sys.argv[1:4]
ASR_MODEL = sys.argv[4] if len(sys.argv) > 4 else 'medium'
REFERENCE = sys.argv[5] if len(sys.argv) > 5 else None
clips = json.load(open(clips_file, encoding='utf-8'))
asr = whisper.load_model(ASR_MODEL)


def median_pitch(y, sr):
    f0, voiced, _ = librosa.pyin(y, fmin=70, fmax=500, sr=sr)
    return float(np.nanmedian(f0)) if np.any(voiced) else None


def toneless(s: str) -> str:
    s = unicodedata.normalize('NFD', s.lower())
    return ''.join(ch for ch in s if 'a' <= ch <= 'z')


rows = []
for n, clip in enumerate(clips):
    mp3 = f'{out_dir}/{n:04d}.mp3'
    y, sr = librosa.load(mp3, sr=16000, mono=True)
    seconds = len(y) / sr
    pitch = median_pitch(y, sr)
    # No initial prompt: with very short clips Whisper tends to repeat the prompt back.
    heard = asr.transcribe(mp3, language='zh', fp16=False)['text'].strip()
    heard_han = ''.join(ch for ch in heard if '一' <= ch <= '鿿')
    heard_pinyin = toneless(''.join(lazy_pinyin(heard_han, style=Style.NORMAL)))
    expected = toneless(clip['pinyin'])
    single = len(clip['text']) == 1
    match = heard_han == clip['text'] or heard_pinyin == expected or (len(heard_han) <= len(clip['text']) + 1 and heard_pinyin.startswith(expected))
    rows.append({
        'key': clip['key'],
        'heard': heard,
        'match': match,
        # Speech recognition is unreliable on a single syllable said alone: a miss there needs a human ear,
        # it doesn't prove the clip is wrong.
        'single_syllable': single,
        'seconds': round(seconds, 2),
        'pitch_hz': round(pitch, 1) if pitch else None,
    })
    print(f"{clip['key']}: heard {heard!r}, {rows[-1]['seconds']} s, {rows[-1]['pitch_hz']} Hz", flush=True)

pitches = [r['pitch_hz'] for r in rows if r['pitch_hz']]
summary = {
    'clips': len(rows),
    'recognised_as_expected': sum(r['match'] for r in rows),
    'not_recognised_words': [r for r in rows if not r['match'] and not r['single_syllable']],
    'single_syllables_to_listen_to': [r for r in rows if not r['match'] and r['single_syllable']],
    'too_short_or_long': [r for r in rows if not (0.3 <= r['seconds'] <= 4.0)],
    'median_pitch_hz': round(float(np.median(pitches)), 1) if pitches else None,
    'reference_voice_pitch_hz': round(median_pitch(*librosa.load(REFERENCE, sr=16000, mono=True)), 1) if REFERENCE else None,
    'speech_recognition_model': f'whisper-{ASR_MODEL}',
    'pitch_note': 'Typical adult female speaking pitch is about 165–255 Hz, male about 85–155 Hz.',
}
json.dump({'summary': summary, 'clips': rows}, open(report_file, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print(json.dumps(summary, ensure_ascii=False, indent=1))
