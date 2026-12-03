"""Step 2 of 3 of the pronunciation audio build (see docs/pronunciation-audio.md).

Runs on GitHub's machine, inside a checkout of FunAudioLLM/CosyVoice. Makes one clip per entry of
clips.json with Fun-CosyVoice 3, speaking in the project's own female reference voice
(asset/zero_shot_prompt.wav, part of the Apache-2.0 CosyVoice repository), checks it (check.py), and
saves trimmed MP3s.

Each clip gets up to four tries, stopping at the first that passes the check:
  1–2. the text with every reading that could go wrong forced (`voice`), with two fixed seeds;
  3–4. if there is one, the text with neutral tones left to the model (`voiceNatural`), same seeds.
A clip that fails all its tries is kept for listening but marked as failed, and isn't put in the app.

The model is used in "cross-lingual" mode: the reference recording gives only the voice. (Zero-shot
mode, which also gives the reference sentence, was tried on the sample and was worse for single words.)

Usage: python synthesize.py clips.json out_dir model_dir results.json [shard count] [reference.wav]
  shard/count: this machine makes clips n where n % count == shard (the build runs four machines).
"""
import json
import os
import subprocess
import sys

# This script lives in the app's repository but runs inside the CosyVoice checkout (the current
# folder), so make CosyVoice's own code importable. Its own folder (for check.py) is already on the path.
sys.path.insert(1, os.getcwd())
sys.path.append(os.path.join(os.getcwd(), 'third_party/Matcha-TTS'))
import librosa  # noqa: E402
import torch  # noqa: E402
import torchaudio  # noqa: E402
from cosyvoice.cli.cosyvoice import AutoModel  # noqa: E402

from check import Checker, median_pitch  # noqa: E402

PROMPT_WAV = 'asset/zero_shot_prompt.wav'
# The system prefix Fun-CosyVoice 3 expects (see its example.py).
SYSTEM = 'You are a helpful assistant.<|endofprompt|>'
SPEED = 0.9  # a little slower than normal speech, for learners
SEEDS = [20261203, 20261204]  # fixed, so a re-run gives the same clips

clips_file, out_dir, model_dir, results_file = sys.argv[1:5]
shard = int(sys.argv[5]) if len(sys.argv) > 5 else 0
count = int(sys.argv[6]) if len(sys.argv) > 6 else 1
reference = sys.argv[7] if len(sys.argv) > 7 else PROMPT_WAV
clips = json.load(open(clips_file, encoding='utf-8'))
os.makedirs(out_dir, exist_ok=True)
model = AutoModel(model_dir=model_dir)
checker = Checker('medium')
TRIM = 'silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.1,areverse,' \
       'silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.1,areverse'


def make(text, seed, mp3):
    torch.manual_seed(seed)
    results = model.inference_cross_lingual(SYSTEM + text + '。', PROMPT_WAV, stream=False, speed=SPEED)
    speech = torch.cat([j['tts_speech'] for j in results], dim=1)
    wav = mp3[:-4] + '.wav'
    torchaudio.save(wav, speech, model.sample_rate)
    # Trim silence at both ends (keeping 0.1 s), mono 24 kHz MP3 at 48 kbit/s.
    subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', wav, '-af', TRIM, '-ac', '1', '-ar', '24000', '-b:a', '48k', mp3], check=True)
    os.remove(wav)


rows = []
for n, clip in enumerate(clips):
    if n % count != shard:
        continue
    tries = [(clip['voice'], 'forced', s) for s in SEEDS]
    if clip.get('voiceNatural'):
        tries += [(clip['voiceNatural'], 'neutral tones from context', s) for s in SEEDS]
    final = f'{out_dir}/{n:04d}.mp3'
    attempts = []
    chosen = None
    for t, (voice, style, seed) in enumerate(tries):
        mp3 = f'{out_dir}/{n:04d}-try{t + 1}.mp3'
        make(voice['text'], seed, mp3)
        result = {'try': t + 1, 'modelText': voice['text'], 'style': style, 'seed': seed, **checker.check(mp3, clip)}
        attempts.append(result)
        print(f"{n + 1}/{len(clips)} {clip['key']} try {t + 1} ← {voice['text']}: heard {result['heard']!r}, "
              f"{result['seconds']} s, {result['pitch_hz']} Hz, {'pass' if result['passed'] else 'fail'}", flush=True)
        if result['passed']:
            chosen = (t, voice)
            break
    # The clip that passed, or the first try (kept only for listening) if none did.
    t, voice = chosen if chosen else (0, tries[0][0])
    os.replace(f'{out_dir}/{n:04d}-try{t + 1}.mp3', final)
    for a in range(len(attempts)):
        if a != t:
            os.remove(f'{out_dir}/{n:04d}-try{a + 1}.mp3')
    rows.append({
        'n': n,
        'key': clip['key'],
        'passed': chosen is not None,
        'modelText': voice['text'],
        'forced': voice['forced'],
        'unforced': voice['unforced'],
        'chosenTry': t + 1,
        'tries': attempts,
    })

json.dump({
    'speech_recognition_model': checker.asr_name,
    'reference_voice_pitch_hz': round(median_pitch(*librosa.load(reference, sr=16000, mono=True)), 1),
    'rows': rows,
}, open(results_file, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print(f"{sum(r['passed'] for r in rows)}/{len(rows)} passed", flush=True)
