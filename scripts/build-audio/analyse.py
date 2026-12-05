"""Measures a clip so it can be judged without listening (see docs/pronunciation-audio.md).

For every syllable it follows the voice's pitch and compares its shape with the tone the syllabus
gives (after the 3rd-tone change: 你好 is said ní hǎo). It also looks for distortion (breaks inside
the word, pitch glitches, a rough or noisy voice, clipping) and for unusual delivery (a syllable much
longer, higher or wider in pitch than the rest of the set: the "emotional" or exaggerated takes).

Pitch is measured with Praat (through parselmouth) and put on a five-level scale, like the tone
numbers teachers use (5 = the top of this voice's range, 1 = the bottom), from the whole set of clips:
  tone 1  high and level        55
  tone 2  rising                35
  tone 3  low (dipping)         21(4)
  tone 4  falling from the top  51
  neutral not judged (it depends on the syllable before)
Each syllable gets a verdict: ok, doubtful (close to the rule, worth a listen) or wrong.
"""
import unicodedata

import numpy as np
import parselmouth

MARKS = {'̄': 1, '́': 2, '̌': 3, '̀': 4}
STEP = 0.005  # seconds between pitch measurements


def tone_of(syllable: str):
    if syllable == 'r':
        return 'r'
    for ch in unicodedata.normalize('NFD', syllable):
        if ch in MARKS:
            return MARKS[ch]
    return 5


def spoken_tones(syllables):
    """The tones as said, one set of acceptable tones per spoken syllable (the -r ending isn't one).

    A 3rd tone before another 3rd tone is said as a 2nd (你好 ní hǎo, 洗手间 xíshǒujiān). Before a
    neutral tone that was a 3rd tone underneath (哪里 nǎli, said náli or nǎli) either is heard, so both
    are accepted. The changes of 一 and 不 are already written in the syllabus pinyin.
    """
    t = [tone_of(s) for s in syllables if s != 'r']
    out = [{x} for x in t]
    for i in range(len(t) - 1):
        if t[i] == 3 and t[i + 1] == 3:
            out[i] = {2}
        elif t[i] == 3 and t[i + 1] == 5:
            out[i] = {2, 3}
    return out


def pitch_track(y, sr):
    snd = parselmouth.Sound(y.astype(np.float64), sampling_frequency=sr)
    p = snd.to_pitch_ac(time_step=STEP, pitch_floor=90, pitch_ceiling=600)
    f = p.selected_array['frequency']
    f[f == 0] = np.nan
    return p.xs(), f


def semitones(hz):
    return 12 * np.log2(hz / 100.0)


def _medfilt(x, k=5):
    if len(x) < k:
        return x
    pad = k // 2
    xp = np.pad(x, pad, mode='edge')
    return np.array([np.median(xp[i:i + k]) for i in range(len(x))])


def syllable_features(times, st, a, b, lo, hi):
    """Pitch shape of one syllable between a and b seconds, on the 1–5 scale."""
    m = (times >= a) & (times < b) & ~np.isnan(st)
    expected = max(1, int(round((b - a) / STEP)))
    coverage = float(m.sum() / expected)
    x = st[m]
    if len(x) < 6:
        return {'coverage': round(coverage, 2), 'measured': False, 'glitches': 0}
    smooth = _medfilt(x, 5)
    glitches = int(np.sum(np.abs(x - smooth) > 4))  # sudden jumps of more than 4 semitones
    k = len(smooth)
    # Leave out the first 15% (the consonant pulls the pitch) and the last 8% (the voice fading).
    core = smooth[int(k * 0.15): max(int(k * 0.15) + 4, int(np.ceil(k * 0.92)))]
    lv = 1 + 4 * (core - lo) / (hi - lo)
    q = max(1, len(lv) // 4)
    contour = np.interp(np.linspace(0, len(lv) - 1, 12), np.arange(len(lv)), lv)
    return {
        'measured': True,
        'coverage': round(coverage, 2),
        'glitches': glitches,
        'start': round(float(lv[:q].mean()), 2),
        'end': round(float(lv[-q:].mean()), 2),
        'min': round(float(lv.min()), 2),
        'max': round(float(lv.max()), 2),
        'mean': round(float(lv.mean()), 2),
        'argmin': round(float(np.argmin(lv) / max(1, len(lv) - 1)), 2),
        'contour': [round(float(v), 2) for v in contour],
    }


def _h(v):
    return max(0.0, v)


def tone_penalty(tone, f, final):
    """How far a measured shape is from a tone (0 = clearly that tone)."""
    rise, fall, span = f['end'] - f['start'], f['start'] - f['end'], f['max'] - f['min']
    if tone == 1:
        return _h(3.4 - f['mean']) + _h(abs(rise) - 1.0) + _h(span - 1.6)
    if tone == 2:
        return _h(0.8 - rise) + _h(2.8 - f['end']) + _h(f['argmin'] - 0.65)
    if tone == 3:
        return _h(f['min'] - 2.2) + _h(f['start'] - 3.9)
    if tone == 4:
        return _h((1.2 if final else 0.7) - fall) + _h(3.0 - f['start'])
    return 0.0


def judge_syllable(f, allowed, final):
    if allowed == {5}:
        return {'verdict': 'neutral', 'penalty': 0.0, 'heardAs': None}
    if not f['measured'] or f['coverage'] < 0.35:
        return {'verdict': 'no pitch', 'penalty': 2.0, 'heardAs': None}
    pens = {t: round(tone_penalty(t, f, final), 2) for t in (1, 2, 3, 4)}
    p = min(pens[t] for t in allowed if t in pens)
    best = min(pens, key=pens.get)
    verdict = 'ok' if p <= 0.35 else 'doubtful' if p <= 1.0 else 'wrong'
    return {'verdict': verdict, 'penalty': p, 'heardAs': best, 'penalties': pens}


def equal_spans(times, st, n):
    """No timing from the model: split the voiced part of the clip into n equal syllables."""
    v = times[~np.isnan(st)]
    if len(v) == 0:
        return [(0.0, 0.0)] * n
    a, b = float(v[0]), float(v[-1]) + STEP
    edges = np.linspace(a, b, n + 1)
    return [(float(edges[i]), float(edges[i + 1])) for i in range(n)]


def _rms_track(y, sr, hop_s=0.005):
    hop = max(1, int(hop_s * sr))
    win = hop * 4
    n = max(1, (len(y) - win) // hop)
    return np.array([np.sqrt(np.mean(y[i * hop:i * hop + win] ** 2) + 1e-12) for i in range(n)]), hop_s


def guess_spans(y, sr, times, st, n):
    """No timing from the model (a recording): split the voiced part into n syllables, putting each
    boundary at the quietest moment near where an equal split would put it (syllables meet at a
    consonant or a dip in loudness)."""
    spans = equal_spans(times, st, n)
    if n == 1:
        return spans
    rms, hop_s = _rms_track(y, sr)
    edges = [spans[0][0]] + [b for _, b in spans[:-1]] + [spans[-1][1]]
    width = (edges[-1] - edges[0]) / n
    for i in range(1, n):
        lo, hi = edges[i] - 0.35 * width, edges[i] + 0.35 * width
        a, b = int(lo / hop_s), min(len(rms), int(hi / hop_s) + 1)
        if b - a > 2:
            edges[i] = (a + int(np.argmin(rms[a:b]))) * hop_s + 2 * hop_s
    return [(float(edges[i]), float(edges[i + 1])) for i in range(n)]


def longest_break(y, sr, a, b):
    """Longest near-silent stretch strictly inside the word (a broken or stuttered clip)."""
    seg = y[int(a * sr):int(b * sr)]
    hop = int(0.01 * sr)
    if len(seg) < hop * 3:
        return 0.0
    rms = np.sqrt(np.array([np.mean(seg[i:i + hop] ** 2) for i in range(0, len(seg) - hop, hop)]) + 1e-12)
    quiet = rms < rms.max() * 10 ** (-35 / 20)
    best = run = 0
    for q in quiet[3:-3]:
        run = run + 1 if q else 0
        best = max(best, run)
    return best * 0.01


def measure(y, sr, syllables, lo, hi, spans=None):
    """Everything measured for one clip. `spans`: (start, end) seconds per spoken syllable, if known."""
    allowed = spoken_tones(syllables)
    times, f = pitch_track(y, sr)
    st = semitones(f)
    if spans is None:
        spans = guess_spans(y, sr, times, st, len(allowed))
    sylls = []
    for i, ((a, b), ok) in enumerate(zip(spans, allowed)):
        feats = syllable_features(times, st, a, b, lo, hi)
        sylls.append({'tones': sorted(ok), 'span': [round(a, 3), round(b, 3)], **feats,
                      **judge_syllable(feats, ok, i == len(allowed) - 1)})
    snd = parselmouth.Sound(y.astype(np.float64), sampling_frequency=sr)
    hnr = snd.to_harmonicity_cc(time_step=0.01, minimum_pitch=90).values[0]
    hnr = hnr[hnr > -100]
    voiced = st[~np.isnan(st)]
    word = (spans[0][0], spans[-1][1])
    return {
        'syllables': sylls,
        'seconds': round(len(y) / sr, 3),
        'wordSeconds': round(word[1] - word[0], 3),
        'medianHz': round(float(100 * 2 ** (np.median(voiced) / 12)), 1) if len(voiced) else None,
        'peakLevel': round(float(1 + 4 * (np.percentile(voiced, 98) - lo) / (hi - lo)), 2) if len(voiced) else None,
        'hnrDb': round(float(np.median(hnr)), 1) if len(hnr) else None,
        'clipped': round(float(np.mean(np.abs(y) >= 0.995)), 4),
        'breakSeconds': round(longest_break(y, sr, *word), 2),
        'glitches': int(sum(s['glitches'] for s in sylls)),
        'pitch': {'times': [round(float(t), 3) for t in times[::2]],
                  'levels': [None if np.isnan(v) else round(float(1 + 4 * (v - lo) / (hi - lo)), 2) for v in st[::2]]},
    }


def scale(clips_audio):
    """The voice's range over a whole set of clips: 5th and 95th percentile of pitch, in semitones."""
    allst = []
    for y, sr in clips_audio:
        _, f = pitch_track(y, sr)
        s = semitones(f)
        allst.append(s[~np.isnan(s)])
    allst = np.concatenate(allst)
    return float(np.percentile(allst, 5)), float(np.percentile(allst, 95))


def flag_outliers(rows, key='m'):
    """Marks clips whose delivery or sound stands out from the set (z-scores against all clips).

    rows: list of dicts with row[key] = measure(...) output. Adds row['flags'] (list of strings).
    """
    def stat(fn):
        vals = np.array([fn(r[key]) if fn(r[key]) is not None else np.nan for r in rows], dtype=float)
        mu, sd = np.nanmean(vals), np.nanstd(vals) or 1.0
        return (vals - mu) / sd

    per_syl = stat(lambda m: m['wordSeconds'] / max(1, len(m['syllables'])))
    hz = stat(lambda m: m['medianHz'])
    peak = stat(lambda m: m['peakLevel'])
    hnr = stat(lambda m: m['hnrDb'])
    for i, r in enumerate(rows):
        m, flags = r[key], []
        if per_syl[i] > 3:
            flags.append('drawn out')
        if per_syl[i] < -2.5:
            flags.append('rushed')
        if hz[i] > 2.5 or (m['peakLevel'] or 0) > 6.0 or peak[i] > 3:
            flags.append('pitch unusually high (excited delivery)')
        if hz[i] < -3:
            flags.append('pitch unusually low')
        if hnr[i] < -2.5:
            flags.append('rough or noisy voice')
        if m['breakSeconds'] >= 0.12:
            flags.append(f"break inside the word ({m['breakSeconds']} s)")
        if m['glitches'] >= 4:
            flags.append(f"pitch glitches ({m['glitches']})")
        if m['clipped'] > 0.001:
            flags.append('clipping')
        r['flags'] = flags
    return rows


def tone_summary(m):
    v = [s['verdict'] for s in m['syllables']]
    return {
        'wrong': sum(x in ('wrong', 'no pitch') for x in v),
        'doubtful': v.count('doubtful'),
        'penalty': round(sum(s['penalty'] for s in m['syllables']), 2),
    }


def verdict(m, flags, recognised):
    """pass: heard as the word, every tone ok, nothing unusual. review: heard as the word with only
    doubtful tones or unusual delivery, for a person to decide. fail: anything else."""
    t = tone_summary(m)
    if not recognised or t['wrong']:
        return 'fail'
    if t['doubtful'] or flags:
        return 'review'
    return 'pass'


def rank_score(m, flags):
    """Lower is better: used to pick the best of several takes of one clip."""
    t = tone_summary(m)
    return 4 * t['wrong'] + 1.5 * t['doubtful'] + t['penalty'] + 2 * len(flags)
