"""Draws every clip's pitch against the tones it should have, 30 clips to a page, for reviewing by eye.

Each panel: the voice's pitch (dots) on the 1–5 tone scale, the syllable boundaries (grey lines), the
ideal shape of each expected tone (dashed), and the clip's verdict in the title (green ok, amber
review, red fail).

Usage: python sheets.py review.json out_dir [--all]
  review.json: {"rows": [{"key", "verdict", "m": measure(...), "flags": [...]}, ...]}
"""
import json
import os
import sys

import matplotlib

matplotlib.use('Agg')
import matplotlib.pyplot as plt  # noqa: E402

plt.rcParams['font.sans-serif'] = ['Noto Sans CJK SC', 'Noto Sans CJK JP', 'WenQuanYi Zen Hei', 'DejaVu Sans']
SHAPES = {1: [(0, 5), (1, 5)], 2: [(0, 3), (1, 5)], 3: [(0, 2), (0.6, 1), (1, 1.5)], 4: [(0, 5), (1, 1)]}
COLOURS = {'pass': '#1a7f37', 'review': '#b7791f', 'fail': '#c62828'}


def panel(ax, r):
    m = r['m']
    t, lv = m['pitch']['times'], m['pitch']['levels']
    ax.scatter([a for a, b in zip(t, lv) if b is not None], [b for b in lv if b is not None], s=3, c='#1f4e79')
    for s in m['syllables']:
        a, b = s['span']
        ax.axvline(a, color='#bbb', lw=0.6)
        ax.axvline(b, color='#bbb', lw=0.6)
        for tone in s['tones']:
            if tone in SHAPES:
                xs = [a + (b - a) * p for p, _ in SHAPES[tone]]
                ax.plot(xs, [v for _, v in SHAPES[tone]], '--', color='#999', lw=1)
        mark = {'ok': '✓', 'doubtful': '?', 'wrong': '✗', 'no pitch': '∅', 'neutral': '·'}[s['verdict']]
        ax.text((a + b) / 2, 5.7, mark, ha='center', fontsize=8)
    ax.set_ylim(0.3, 6.2)
    ax.set_yticks([1, 2, 3, 4, 5])
    ax.tick_params(labelsize=5)
    title = f"{r['n']:04d} {r['key']}" + (f" ({r['source']})" if r.get('source') else '')
    ax.set_title(title, fontsize=7, color=COLOURS.get(r['verdict'], 'k'))
    if r.get('flags'):
        ax.text(0.01, 0.02, '; '.join(r['flags'])[:60], transform=ax.transAxes, fontsize=4.5, color='#c62828')


def main():
    review, out = json.load(open(sys.argv[1], encoding='utf-8')), sys.argv[2]
    os.makedirs(out, exist_ok=True)
    rows = [r for r in review['rows'] if r.get('m')]
    if '--all' in sys.argv:  # every candidate of every clip, not only the one chosen
        rows = [{'n': r['n'], 'key': r['key'], **c} for r in review['rows'] for c in r.get('candidates', [])]
    per = 30
    for page in range(0, len(rows), per):
        fig, axes = plt.subplots(6, 5, figsize=(15, 14))
        for ax, r in zip(axes.flat, rows[page:page + per]):
            panel(ax, r)
        for ax in list(axes.flat)[len(rows[page:page + per]):]:
            ax.axis('off')
        fig.tight_layout()
        fig.savefig(f'{out}/sheet-{page // per + 1:02d}.png', dpi=80)
        plt.close(fig)


if __name__ == '__main__':
    main()
