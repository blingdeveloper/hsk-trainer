"""Measures every clip in an audio pack already in the app (public/packs/audio), with the same checks
as new clips (analyse.py), and writes review.json for sheets.py. The pack has no syllable timings, so
the voiced part of each clip is split into equal syllables: rougher than for new clips.

Usage: python review_pack.py index.json clips.bin clips.json review.json
"""
import json
import subprocess
import sys

import numpy as np

from analyse import flag_outliers, measure, scale, verdict

index_file, bin_file, clips_file, out_file = sys.argv[1:5]
index = json.load(open(index_file, encoding='utf-8'))
data = open(bin_file, 'rb').read()
clips = json.load(open(clips_file, encoding='utf-8'))
SR = 24000


def decode(buf):
    pcm = subprocess.run(['ffmpeg', '-loglevel', 'error', '-i', 'pipe:0', '-f', 'f32le', '-ac', '1', '-ar', str(SR), 'pipe:1'],
                         input=buf, capture_output=True, check=True).stdout
    return np.frombuffer(pcm, dtype=np.float32).astype(np.float64)


rows = []
for n, c in enumerate(clips):
    e = index['clips'].get(c['key'])
    if e:
        rows.append({'n': n, 'key': c['key'], 'clip': c, 'y': decode(data[e['offset']:e['offset'] + e['length']]), 'heard': e['check']['heard']})
lo, hi = scale([(r['y'], SR) for r in rows])
for r in rows:
    r['m'] = measure(r['y'], SR, r['clip']['syllables'], lo, hi)
flag_outliers(rows)
out = []
for r in rows:
    v = verdict(r['m'], r['flags'], True)
    out.append({'n': r['n'], 'key': r['key'], 'verdict': v, 'heard': r['heard'], 'flags': r['flags'], 'm': r['m']})
missing = [{'n': n, 'key': c['key']} for n, c in enumerate(clips) if c['key'] not in index['clips']]
json.dump({'rows': out, 'missing': missing}, open(out_file, 'w', encoding='utf-8'), ensure_ascii=False)
counts = {v: sum(r['verdict'] == v for r in out) for v in ('pass', 'review', 'fail')}
print(f'{counts} of {len(out)} clips in the pack; {len(missing)} have no clip')
for r in out:
    if r['verdict'] != 'pass':
        tones = ' '.join(f"{s['tones']}:{s['verdict']}" for s in r['m']['syllables'])
        print(f"  {r['key']}: {r['verdict']} — {tones} {'; '.join(r['flags'])}")
