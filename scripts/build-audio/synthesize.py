"""Step 2 of 3 of the pronunciation audio build (see docs/pronunciation-audio.md).

Runs on GitHub's machine, inside a checkout of FunAudioLLM/CosyVoice. Makes one clip per entry of
clips.json with Fun-CosyVoice 3, speaking in the project's own female reference voice
(asset/zero_shot_prompt.wav, part of the Apache-2.0 CosyVoice repository), and saves trimmed MP3s.

Two ways to make a clip (the method argument):
 - cross_lingual (default): the reference recording gives only the voice. Best for single words,
   because the model doesn't compare the word's length with the reference sentence.
 - zero_shot: the reference recording and its words are both given. Meant for sentences; with a
   single word the model warns the text is "too short than prompt text".

Usage: python synthesize.py clips.json out_dir model_dir [cross_lingual|zero_shot]
"""
import json
import os
import subprocess
import sys

# This script lives in the app's repository but runs inside the CosyVoice checkout (the current
# folder), so make CosyVoice's own code importable.
sys.path.insert(0, os.getcwd())
sys.path.append(os.path.join(os.getcwd(), 'third_party/Matcha-TTS'))
import torch  # noqa: E402
import torchaudio  # noqa: E402
from cosyvoice.cli.cosyvoice import AutoModel  # noqa: E402

PROMPT_WAV = 'asset/zero_shot_prompt.wav'
# The reference clip's words, with the system prefix Fun-CosyVoice 3 expects (see its example.py).
PROMPT_TEXT = 'You are a helpful assistant.<|endofprompt|>希望你以后能够做的比我还好呦。'
SPEED = 0.9  # a little slower than normal speech, for learners

clips_file, out_dir, model_dir = sys.argv[1:4]
METHOD = sys.argv[4] if len(sys.argv) > 4 else 'cross_lingual'
SYSTEM = 'You are a helpful assistant.<|endofprompt|>'
clips = json.load(open(clips_file, encoding='utf-8'))
os.makedirs(out_dir, exist_ok=True)
model = AutoModel(model_dir=model_dir)

for n, clip in enumerate(clips):
    # Same seed for every clip, so a re-run gives the same voice and timing.
    torch.manual_seed(20261203)
    text = clip['voice']['text'] + '。'
    if METHOD == 'zero_shot':
        results = model.inference_zero_shot(text, PROMPT_TEXT, PROMPT_WAV, stream=False, speed=SPEED)
    else:
        results = model.inference_cross_lingual(SYSTEM + text, PROMPT_WAV, stream=False, speed=SPEED)
    pieces = [j['tts_speech'] for j in results]
    speech = torch.cat(pieces, dim=1)
    wav = os.path.join(out_dir, f'{n:04d}.wav')
    mp3 = os.path.join(out_dir, f'{n:04d}.mp3')
    torchaudio.save(wav, speech, model.sample_rate)
    # Trim silence at both ends (keeping 0.1 s), mono 24 kHz MP3 at 48 kbit/s.
    trim = 'silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.1,areverse,' \
           'silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.1,areverse'
    subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', wav, '-af', trim, '-ac', '1', '-ar', '24000', '-b:a', '48k', mp3], check=True)
    print(f"{n + 1}/{len(clips)} {clip['key']} ← {clip['voice']['text']}", flush=True)
