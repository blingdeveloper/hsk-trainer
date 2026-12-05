"""Chooses one checked recording for every clip (see docs/pronunciation-audio.md).

For each official word and writing-character reading, the candidates are:
  word      Yue Tan's recording of the word (native speaker, audio-cmn, CC BY-SA 3.0 US)
  syllable  Chen Wang's recording of the exact syllable and tone, for one-syllable clips
            (native speaker, audio-cmn, CC BY-SA)
  computer  the Fun-CosyVoice 3 clip already in the app (computer voice), if there is one
in the order word, computer for words, and syllable, word, computer for one-syllable clips (the
syllable recording is named by its exact pinyin and tone, so its reading is certain).
Every candidate is measured (analyse.py: each syllable's tone, distortion, unusual delivery compared
with the same voice's other clips) and checked by speech recognition (check.py). Every candidate's audio and
measurements are kept for review. The first candidate
with the verdict "pass" is used. If none passes, the first "review" candidate is kept aside for a
person to listen to (it isn't in the app unless approved in approved.json), and otherwise the clip is
left out.

Usage: python choose.py clips.json audio_cmn_dir index.json clips.bin approved.json out_dir results.json [shard count]
"""
import json
import os
import subprocess
import sys
import unicodedata

import numpy as np
import soundfile as sf

from analyse import flag_outliers, measure, scale, verdict
from check import Checker

clips_file, cmn_dir, index_file, bin_file, approved_file, out_dir, results_file = sys.argv[1:8]
shard = int(sys.argv[8]) if len(sys.argv) > 8 else 0
count = int(sys.argv[9]) if len(sys.argv) > 9 else 1
clips = json.load(open(clips_file, encoding='utf-8'))
index = json.load(open(index_file, encoding='utf-8'))['clips']
pack = open(bin_file, 'rb').read()
approved = json.load(open(approved_file, encoding='utf-8')) if os.path.exists(approved_file) else {}
os.makedirs(out_dir, exist_ok=True)
SR = 22050
SOURCES = ['word', 'syllable', 'computer']
MARKS = {'̄': 1, '́': 2, '̌': 3, '̀': 4}


def numbered(syllable):
    """'zhī' → 'zhi1', 'lǜ' → 'lv4' (audio-cmn's file names)."""
    tone, letters = 5, ''
    for ch in unicodedata.normalize('NFD', syllable):
        if ch in MARKS:
            tone = MARKS[ch]
        else:
            letters += ch
    return unicodedata.normalize('NFC', letters).replace('ü', 'v') + str(tone)


def decode(data):
    pcm = subprocess.run(['ffmpeg', '-loglevel', 'error', '-i', 'pipe:0', '-f', 'f32le', '-ac', '1', '-ar', str(SR), 'pipe:1'],
                         input=data, capture_output=True, check=True).stdout
    return np.frombuffer(pcm, dtype=np.float32).astype(np.float64)


def tidy(y):
    """Trim to the word (keeping 0.08 s before and 0.15 s after), fade the edges, and set the
    loudness: voiced parts at -20 dBFS RMS, peaks below -1 dBFS. Nothing else is changed."""
    hop = int(0.01 * SR)
    rms = np.sqrt(np.array([np.mean(y[i:i + hop] ** 2) for i in range(0, len(y) - hop, hop)]) + 1e-12)
    loud = np.where(rms > rms.max() * 10 ** (-40 / 20))[0]
    a = max(0, loud[0] * hop - int(0.08 * SR))
    b = min(len(y), (loud[-1] + 1) * hop + int(0.15 * SR))
    y = y[a:b].copy()
    fade = int(0.015 * SR)
    y[:fade] *= np.linspace(0, 1, fade)
    y[-fade:] *= np.linspace(1, 0, fade)
    rms = rms[a // hop:b // hop]
    voiced = rms[rms > rms.max() * 0.1]
    y *= 10 ** (-20 / 20) / np.sqrt(np.mean(voiced ** 2))
    if np.abs(y).max() > 0.89:
        y *= 0.89 / np.abs(y).max()
    return y


def candidates(clip):
    out = []
    word = os.path.join(cmn_dir, 'hsk', f"cmn-{clip['text']}.mp3")
    if os.path.exists(word):
        out.append(('word', open(word, 'rb').read(), f"audio-cmn 64k/hsk/cmn-{clip['text']}.mp3"))
    if len(clip['syllables']) == 1:
        name = numbered(clip['syllables'][0])
        syl = os.path.join(cmn_dir, 'syllabs', f'cmn-{name}.mp3')
        if os.path.exists(syl) and not name.endswith('5'):
            out.append(('syllable', open(syl, 'rb').read(), f'audio-cmn 64k/syllabs/cmn-{name}.mp3'))
    e = index.get(clip['key'])
    if e and e.get('voiceSource', 'computer') == 'computer':
        out.append(('computer', pack[e['offset']:e['offset'] + e['length']], 'Fun-CosyVoice 3 clip in the app'))
    return out


mine = [(n, c) for n, c in enumerate(clips) if n % count == shard]
cands = []
for n, clip in mine:
    for source, data, origin in candidates(clip):
        cands.append({'n': n, 'key': clip['key'], 'source': source, 'origin': origin, 'y': tidy(decode(data))})
print(f'{len(mine)} clips, {len(cands)} candidates', flush=True)

# Each voice is measured against its own range and its own other clips.
for source in SOURCES:
    group = [c for c in cands if c['source'] == source]
    if not group:
        continue
    lo, hi = scale([(c['y'], SR) for c in group])
    print(f'{source}: {len(group)} candidates, range {100 * 2 ** (lo / 12):.0f}–{100 * 2 ** (hi / 12):.0f} Hz', flush=True)
    for c in group:
        c['m'] = measure(c['y'], SR, clips[c['n']]['syllables'], lo, hi)
    flag_outliers(group)

checker = Checker('medium')
rows = []
for n, clip in mine:
    order = ['syllable', 'word', 'computer'] if len(clip['syllables']) == 1 else SOURCES
    mine_c = sorted([c for c in cands if c['n'] == n], key=lambda c: order.index(c['source']))
    for c in mine_c:
        wav = f"{out_dir}/{n:04d}-{c['source']}.wav"
        sf.write(wav, c['y'], SR)
        c['check'] = checker.check(wav, clip)
        # A syllable recording is named by its exact pinyin and tone, so what it says is known; speech
        # recognition is often wrong on one syllable said alone, so for these it is recorded, not required.
        c['verdict'] = verdict(c['m'], c['flags'], c['check']['recognised'] or c['source'] == 'syllable')
        if approved.get(clip['key']) == c['source'] and c['verdict'] == 'review':
            c['verdict'], c['approvedByListening'] = 'pass', True
    chosen = next((c for c in mine_c if c['verdict'] == 'pass'), None)
    held = None if chosen else next((c for c in mine_c if c['verdict'] == 'review'), None)
    keep = chosen or held
    for c in mine_c:
        wav = f"{out_dir}/{n:04d}-{c['source']}.wav"
        subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', wav, '-ac', '1', '-ar', str(SR), '-b:a', '64k',
                        f"{out_dir}/{n:04d}-{c['source']}.mp3"], check=True)
        os.remove(wav)
    row = {
        'n': n, 'key': clip['key'], 'passed': chosen is not None,
        'verdict': keep['verdict'] if keep else 'fail', 'source': keep['source'] if keep else None,
        'origin': keep['origin'] if keep else None, 'flags': keep['flags'] if keep else [],
        'check': keep['check'] if keep else None, 'm': keep['m'] if keep else None,
        'approvedByListening': bool(keep and keep.get('approvedByListening')),
        'candidates': [{'source': c['source'], 'origin': c['origin'], 'verdict': c['verdict'], 'check': c['check'], 'flags': c['flags'],
                        'm': c['m'], 'tones': [f"{s['tones']}:{s['verdict']}" for s in c['m']['syllables']]} for c in mine_c],
    }
    rows.append(row)
    print(f"{clip['key']}: {row['verdict']} from {row['source']} | " +
          ' | '.join(f"{c['source']} {c['verdict']} heard {c['check']['heard']!r} {' '.join(x['verdict'] for x in c['m']['syllables'])} {';'.join(c['flags'])}" for c in mine_c), flush=True)

json.dump({'speech_recognition_model': checker.asr_name, 'rows': rows}, open(results_file, 'w', encoding='utf-8'), ensure_ascii=False)
from collections import Counter  # noqa: E402
print(Counter((r['verdict'], r['source']) for r in rows), flush=True)
