"""Makes and checks the pronunciation clips with MeloTTS (see docs/pronunciation-audio.md).

Runs on a GitHub machine with MeloTTS (MIT licence) installed. Unlike a model that reads characters
and guesses, MeloTTS is given each syllable's sounds and tone directly, so the reading and tones come
from the syllabus pinyin, not from the model:
  学生 xuéshēng → x ve(2) sh eng(1);  只 zhī → zh ir(1);  你好 nǐhǎo → n i(2) h ao(3)  (3rd-tone change)
  the -r ending (一会儿 yíhuìr) is the "er" sound joined to the syllable before, in its tone.

Every clip is made four times (four fixed seeds), and every take is measured (analyse.py): the pitch
shape of each syllable against its tone, distortion, and delivery against the rest of the set. The
takes are ranked, and the best is checked by speech recognition (check.py, Whisper); if it isn't
heard as the word, the next take is tried. The take kept gets a verdict:
  pass   heard as the word, every tone ok, nothing unusual → goes in the app
  review doubtful tone or unusual delivery → only in the app once a person approves it
  fail   → left out

Usage: python melo_build.py clips.json out_dir config.json checkpoint.pth results.json [shard count]
"""
import json
import os
import subprocess
import sys
import unicodedata

import numpy as np
import soundfile as sf
import torch
from pypinyin import Style, lazy_pinyin
from pypinyin.contrib.tone_convert import to_finals_tone3, to_initials

import melo.text.chinese_mix as chinese_mix
from melo import utils as melo_utils
from melo.api import TTS
from melo.text.chinese import pinyin_to_symbol_map

from analyse import flag_outliers, measure, rank_score, scale, spoken_tones, tone_of, tone_summary, verdict
from check import Checker

SEEDS = [20261204, 20261205, 20261206, 20261207]  # fixed, so a re-run gives the same clips
SPEED = 0.9  # a little slower than normal speech, for learners
SETTINGS = {'sdp_ratio': 0.2, 'noise_scale': 0.5, 'noise_scale_w': 0.6}  # calmer than MeloTTS's defaults
LANG = 'ZH_MIX_EN'  # the language name of MeloTTS's Chinese model

clips_file, out_dir, config_path, ckpt_path, results_file = sys.argv[1:6]
shard = int(sys.argv[6]) if len(sys.argv) > 6 else 0
count = int(sys.argv[7]) if len(sys.argv) > 7 else 1
clips = json.load(open(clips_file, encoding='utf-8'))
os.makedirs(out_dir, exist_ok=True)

# Pinyin → MeloTTS sounds, exactly as MeloTTS's own Chinese front end does it (melo/text/chinese.py).
FINAL_REP = {'uei': 'ui', 'iou': 'iu', 'uen': 'un'}
WHOLE_REP = {'ing': 'ying', 'i': 'yi', 'in': 'yin', 'u': 'wu'}
FIRST_REP = {'v': 'yu', 'e': 'e', 'i': 'y', 'u': 'w'}


def sounds_of(syllable):
    s = unicodedata.normalize('NFC', syllable)
    initial = to_initials(s, strict=True)
    final = to_finals_tone3(s, strict=True, neutral_tone_with_five=True)
    tone, final = int(final[-1]), final[:-1]
    py = initial + final
    if initial:
        if final in FINAL_REP:
            py = initial + FINAL_REP[final]
    elif py in WHOLE_REP:
        py = WHOLE_REP[py]
    elif py[0] in FIRST_REP:
        py = FIRST_REP[py[0]] + py[1:]
    assert py in pinyin_to_symbol_map, (syllable, py)
    assert tone == tone_of(syllable), (syllable, tone)
    return pinyin_to_symbol_map[py].split(' ')


def model_input(clip):
    """Sounds, tones and sounds-per-character for the word, followed by a full stop."""
    allowed = spoken_tones(clip['syllables'])
    # Where both are acceptable (a 3rd tone before a neutral one), say what the syllabus writes.
    said = [3 if t == {2, 3} else next(iter(t)) for t in allowed]
    sounds, tones, per_char, i = [], [], [], 0
    for syl in clip['syllables']:
        if syl == 'r':
            sounds.append('er')
            tones.append(said[i - 1])
            per_char.append(1)
            continue
        p = sounds_of(syl)
        sounds += p
        tones += [said[i]] * len(p)
        per_char.append(len(p))
        i += 1
    assert len(per_char) == len(clip['text']), clip['key']
    return sounds + ['.'], tones + [0], per_char + [1]


current = {}
chinese_mix.g2p = lambda text, impl='v2': (
    ['_'] + current['sounds'] + ['_'], [0] + current['tones'] + [0], [1] + current['per_char'] + [1])

tts = TTS(language='ZH', device='cpu', config_path=config_path, ckpt_path=ckpt_path)
hps, sr, hop = tts.hps, tts.hps.data.sampling_rate, tts.hps.data.hop_length
speaker = torch.LongTensor([hps.data.spk2id['ZH']])


def synthesise(clip, seed):
    sounds, tones, per_char = model_input(clip)
    current.update(sounds=sounds, tones=tones, per_char=per_char)
    bert, ja_bert, x, t, lang = melo_utils.get_text_for_tts_infer(clip['text'] + '。', LANG, hps, 'cpu', tts.symbol_to_id)
    torch.manual_seed(seed)
    with torch.no_grad():
        o, attn, *_ = tts.model.infer(
            x.unsqueeze(0), torch.LongTensor([x.size(0)]), speaker, t.unsqueeze(0), lang.unsqueeze(0),
            bert.unsqueeze(0), ja_bert.unsqueeze(0), length_scale=1 / SPEED, **SETTINGS)
    y = o[0, 0].numpy().astype(np.float64)
    frames = attn[0, 0].sum(0).numpy()  # frames given to each model input position
    # Positions per character: with MeloTTS's blanks, each sound takes two positions, plus one at the start.
    widths = [3] + [2 * n for n in per_char] + [2]
    edges = np.cumsum([0] + widths)
    ends = np.cumsum(frames) * hop / sr
    at = lambda pos: float(ends[pos - 1]) if pos > 0 else 0.0  # noqa: E731
    char_spans = [(at(edges[c + 1]), at(edges[c + 2])) for c in range(len(clip['text']))]
    spans = []
    for syl, span in zip(clip['syllables'], char_spans):
        if syl == 'r':
            spans[-1] = (spans[-1][0], span[1])  # the -r ending belongs to the syllable before
        else:
            spans.append(span)
    # Keep the word with a little air either side, and fade the edges so there's no click.
    a, b = max(0.0, spans[0][0] - 0.08), min(len(y) / sr, spans[-1][1] + 0.15)
    y = y[int(a * sr):int(b * sr)]
    fade = int(0.015 * sr)
    y[:fade] *= np.linspace(0, 1, fade)
    y[-fade:] *= np.linspace(1, 0, fade)
    # Same loudness for every clip: voiced parts at -20 dBFS RMS, peaks below -1 dBFS.
    hopn = int(0.01 * sr)
    rms = np.sqrt(np.array([np.mean(y[i:i + hopn] ** 2) for i in range(0, len(y) - hopn, hopn)]) + 1e-12)
    loud = rms[rms > rms.max() * 0.1]
    y *= 10 ** (-20 / 20) / np.sqrt(np.mean(loud ** 2))
    if np.abs(y).max() > 0.89:
        y *= 0.89 / np.abs(y).max()
    spans = [(s - a, e - a) for s, e in spans]
    text = ' '.join(f"{p}{tones[k]}" if p not in ('.',) else p for k, p in enumerate(sounds))
    return y, spans, text


def to_mp3(y, mp3):
    wav = mp3[:-4] + '.wav'
    sf.write(wav, y, sr)
    subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', wav, '-ac', '1', '-ar', '24000', '-b:a', '64k', mp3], check=True)
    os.remove(wav)


mine = [(n, c) for n, c in enumerate(clips) if n % count == shard]
print(f'{len(mine)} clips on this machine, {len(SEEDS)} takes each', flush=True)
takes = []
for n, clip in mine:
    for k, seed in enumerate(SEEDS):
        y, spans, text = synthesise(clip, seed)
        takes.append({'n': n, 'take': k + 1, 'seed': seed, 'y': y, 'spans': spans, 'modelText': text})
    print(f"made {clip['key']}: {takes[-1]['modelText']}", flush=True)

lo, hi = scale([(t['y'], sr) for t in takes])
print(f'voice range: {100 * 2 ** (lo / 12):.0f}–{100 * 2 ** (hi / 12):.0f} Hz', flush=True)
for t in takes:
    t['m'] = measure(t['y'], sr, clips[t['n']]['syllables'], lo, hi, t['spans'])
flag_outliers(takes)

checker = Checker('medium')
rows = []
for n, clip in mine:
    mine_takes = sorted([t for t in takes if t['n'] == n], key=lambda t: rank_score(t['m'], t['flags']))
    chosen, heard = None, []
    for t in mine_takes:
        mp3 = f'{out_dir}/{n:04d}-take{t["take"]}.mp3'
        to_mp3(t['y'], mp3)
        r = checker.check(mp3, clip)
        han = ''.join(ch for ch in r['heard'] if '一' <= ch <= '鿿')
        r['heardTones'] = ' '.join(lazy_pinyin(han, style=Style.TONE3, neutral_tone_with_five=True))
        t['check'] = r
        heard.append(t)
        if r['recognised']:
            chosen = t
            break
    chosen = chosen or (heard[0] if heard else mine_takes[0])
    v = verdict(chosen['m'], chosen['flags'], chosen.get('check', {}).get('recognised', False))
    for t in heard:
        p = f'{out_dir}/{n:04d}-take{t["take"]}.mp3'
        if t is chosen:
            os.replace(p, f'{out_dir}/{n:04d}.mp3')
        else:
            os.remove(p)
    row = {
        'n': n, 'key': clip['key'], 'verdict': v, 'passed': v == 'pass',
        'modelText': chosen['modelText'], 'chosenTake': chosen['take'], 'seed': chosen['seed'],
        'check': chosen.get('check'), 'flags': chosen['flags'], 'm': chosen['m'],
        'takes': [{'take': t['take'], 'score': round(rank_score(t['m'], t['flags']), 2), 'tones': tone_summary(t['m']),
                   'flags': t['flags'], 'heard': t.get('check', {}).get('heard')} for t in sorted(mine_takes, key=lambda t: t['take'])],
    }
    rows.append(row)
    syl = ' '.join(f"{s['verdict']}" for s in chosen['m']['syllables'])
    print(f"{clip['key']}: {v} (take {chosen['take']}; heard {row['check'] and row['check']['heard']!r}; tones {syl}; {'; '.join(chosen['flags'])})", flush=True)

json.dump({'speech_recognition_model': checker.asr_name, 'voice_range_hz': [round(100 * 2 ** (lo / 12)), round(100 * 2 ** (hi / 12))],
           'rows': rows}, open(results_file, 'w', encoding='utf-8'), ensure_ascii=False)
counts = {v: sum(r['verdict'] == v for r in rows) for v in ('pass', 'review', 'fail')}
print(f'{counts} of {len(rows)}', flush=True)
