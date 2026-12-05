# Research: accurate Mandarin pronunciation (a speaker button on words and flashcards)

Date: 2026-12-03. Research only; nothing built yet.

## What "accurate" has to mean here

The app's words come from the official HSK 3.0 syllabus, which gives each word's pinyin exactly, including tone changes and neutral tones:
- 学生 xuéshēng;
- 一下 yíxià;
- 不客气 búkèqi;
- 只 zhī, the measure word, not zhǐ "only".

A recording is only accurate if it says **that** reading. The hard cases are words with several readings (只, 得, 过, 还, 长, 行, 了…), the tone changes of 一 and 不, and neutral tones.

The audio must also:
- cover all 500 official words (and ideally the 100 writing characters);
- work offline, like the rest of the app;
- be clearly licensed for a free, public app with a public GitHub repo.

## Options

### A. Real recordings with an open licence: audio-cmn (Yue Tan)
- **What:** native-speaker recordings of HSK words, recorded at the University of Caen. "Copyright (c) 2009 Yue Tan", licence **CC BY-SA 3.0 United States**, curated in [github.com/hugolpz/audio-cmn](https://github.com/hugolpz/audio-cmn).
- **Coverage, checked against our list:** **453 of the 497 different official words (91%)**. The 44 missing include very common words: 你好, 中国, 手机, 早上, 哪儿, 开车, 打电话, 下雨, 出租车, 中学生, 红色, 绿茶…
  - Reason: the collection follows the old HSK 2000 list, not HSK 3.0.
- **Readings:** one file per word, so for words with several readings we can't choose which one is said (only one 只 file, for zhī or zhǐ). Each would have to be checked by ear.
- **Voice:** one speaker. The licence notice doesn't say whether it's a female voice, so this needs listening.
- **Licence:** allows use in a public app, with credit, and changed versions must be shared under the same licence. Fine for a GPL app with a public repo.
- **Verdict:** real human speech, free, but 44 common words missing and polyphones unchecked. Filling the gap with another voice would make two different voices in the app.

### B. A high-quality computer voice, generated once and shipped with the app (recommended)
- **What:** a neural text-to-speech voice. **Microsoft Azure's zh-CN "Xiaoxiao"** is a widely used, natural-sounding female Mandarin voice. Google's Chinese voices are an alternative.
- **The key advantage for accuracy:** Azure lets us give the exact pinyin to say (SSML `<phoneme>` with the SAPI phone set, tones as numbers). So every word is spoken in **the syllabus reading**: 只 as zhī, 学生 as xuéshēng, 一下 as yíxià. No guessing between readings.
- **Coverage:** all 500 words and all 100 writing characters, in **one consistent female voice**.
- **Offline:** we'd create the files once on your Mac and ship them in the app. Users' phones never contact Microsoft, and nothing about users is sent anywhere.
  - Size: short MP3s, about 3–5 MB for all words.
- **Licence:**
  - Microsoft's terms (via its Q&A answers) say **paid-tier customers may use the generated audio, including commercially, with no separate royalty**. The free tier is for evaluation and doesn't carry those output rights.
  - So it must be generated on a paid (pay-as-you-go) account. The cost for ~600 short words is a few cents (well under $1).
  - Before generating, we'd read and record the current Product Terms wording.
- **Honesty:** the app would label it "Computer voice (Microsoft Azure, Xiaoxiao)".
- **What you'd need to do:**
  - Create an Azure account with pay-as-you-go billing (only you can enter payment details), and a Speech resource.
  - Put its key in a local file on your Mac. The key never goes to GitHub (and secret scanning would block it).
- **Checking:** I can't listen. I'd check that every file exists and has a sensible length, but a person should listen to a sample, especially the polyphones and tone changes. A native speaker's spot-check would be best.

### C. The phone's own voice (Web Speech API), no files
- **What:** the browser reads the word with whatever Chinese voice the device has (iPhones have a good female voice, "Tingting"; Android uses Google's).
- **Pros:** free, nothing to license or ship.
- **Cons:**
  - Quality and gender vary by device, and some devices have no Chinese voice.
  - It may not work offline.
  - We **can't control the reading**, so 只, 得 and 一 can come out wrong.
- **Verdict:** not accurate enough as the main source. Possible as a fallback only.

### D. Syllable recordings: Tone Perfect (Michigan State University)
- **What:** 6 native speakers (3 female) recording all 410 syllables in 4 tones.
- **Cons:** syllables only, no words. Stringing syllables together sounds unnatural and ignores tone changes (一下 yíxià) and neutral tones. Its reuse licence also isn't clearly stated.
- **Verdict:** not suitable for word pronunciation.

### Not usable
- **Official CTI exam audio:** copyrighted.
- **Forvo:** its terms don't allow this kind of reuse.
- **macOS's built-in voices:** Apple's licence doesn't allow redistributing their output.
- **Unofficial "free" access to cloud voices** (scraping web demos): breaks the providers' terms.

## Recommendation

**Option B: Azure neural female voice (Xiaoxiao), generated from the syllabus pinyin, shipped as files in the app, labelled as a computer voice.**

It's the only option that is accurate to the syllabus reading for every word, covers all 500 words in one female voice, works offline, and is clearly licensed. Option A is a good free alternative if you prefer real human recordings and accept the 44 gaps and unchecked readings.

## How it would work in the app (either option)
- **Where the 🔊 button appears:**
  - every word page;
  - every character page;
  - flashcards, on the front, **before the answer is revealed**: so you can practise listening, on Recognise cards. On Recall cards the sound would give the answer away, so there it's on the back only.
- **Audio files:**
  - kept in `public/media/audio/` and part of the offline download;
  - each registered in the media register with its source, licence and checksum, like the photos;
  - the tests that check every file is registered and unchanged also apply to audio.
- **Credit:** Sources & Licences credits the voice or recordings.

## Sources
- audio-cmn repository and README: https://github.com/hugolpz/audio-cmn
- Yue Tan collection licence (archived readme): https://web.archive.org/web/2025/https://packs.shtooka.net/cmn-caen-tan/readme.txt
- Azure SSML pronunciation (phoneme element, sapi alphabet for zh-CN): https://learn.microsoft.com/en-us/azure/ai-services/speech-service/speech-synthesis-markup-pronunciation
- Azure SSML phonetic sets: https://docs.azure.cn/en-us/ai-services/speech-service/speech-ssml-phonetic-sets
- Microsoft Chinese phoneme table (tone numbers): https://learn.microsoft.com/en-us/previous-versions/aa920015(v=msdn.10)
- Microsoft Q&A on redistributing Azure TTS audio: https://learn.microsoft.com/answers/a/12933078
- Microsoft Q&A on paid vs free tier output rights: https://learn.microsoft.com/en-us/answers/questions/5805156/please-clarify-the-conflicting-information-regardi
- Azure TTS code of conduct: https://learn.microsoft.com/en-us/legal/cognitive-services/speech-service/tts-code-of-conduct
- Azure Speech pricing: https://azure.microsoft.com/en-us/pricing/details/speech/
- Tone Perfect: https://tone.lib.msu.edu and https://tone.lib.msu.edu/cite
- Lingua Libre (CC BY-SA 4.0 recordings, coverage for Mandarin not confirmed): https://en.wikipedia.org/wiki/Lingua_Libre

## Decision and terms check (2026-12-03)

- **Chosen:** option B, Azure neural voice zh-CN-XiaoxiaoNeural.
- **Product Terms:** Microsoft's Product Terms (Microsoft Customer Agreement, "Text-to-Speech (TTS) Services") were read through an automated summary because the page is very long, so this should be confirmed against the full text before generating. They say: "For Customers of the paid tier TTS Service only, Customer may use the audio output of prebuilt neural voices … including for commercial purposes."
  → The Speech resource must be on the **Standard (S0)** pricing tier, not Free (F0).
- **Code of conduct** (learn.microsoft.com/legal/ai-code-of-conduct, v4.0, 2026-05-01):
  - apps must "Disclose … the synthetic nature of generated voices";
  - no impersonating a person;
  - no using the output to build a competing voice product.
  → The app labels the voice "Computer voice (Microsoft Azure, Xiaoxiao)".
- **Pinyin format:** sapi pinyin is written as syllable + space + tone 1–5 (`ni 3 hao 3`), with 5 for the neutral tone. Words with the -r ending (11) are spoken from the plain text, because the phone set's way of writing it wasn't confirmed.
- **Tool:** `scripts/build-audio/generate.mjs`, which uses the app's own word list and pinyin split. A unit test checks the pinyin sent for all 500 words against the syllabus.

## Free options (researched 2026-12-03, after the question "what about a completely free option?")

**Standards:** syllabus-accurate readings, a natural female voice, all 500 words, offline, clearly licensed, **no cost**.

| Option | Cost | Accurate readings? | Female, natural? | Coverage | Licence | Verdict |
| --- | --- | --- | --- | --- | --- | --- |
| **MeloTTS** (MyShell), open model run on this Mac | Free, no account | **Yes**, if we feed it the syllabus pinyin instead of letting it guess (its Chinese front-end turns text into pinyin phones; we'd supply our own) | One Chinese voice; gender not stated, so listen first. Good quality for its size | All 500 | **MIT** (model and code). Training data not documented | **Best fully free candidate**, if the voice is female and passes listening |
| **CosyVoice-300M-SFT** (Alibaba FunAudioLLM), open model run on this Mac | Free, no account | Likely; CosyVoice 2 documents "pronunciation inpainting of Chinese Pinyin" | Has a built-in female speaker, "中文女"; high quality | All 500 | Project published as **Apache-2.0** (to confirm on the official model card) | Strong alternative; heavier to install (PyTorch, gigabytes) |
| **Kokoro-82M** Chinese voices (zf_xiaobei, zf_xiaoxiao…) | Free | Unclear how to force pinyin | Female, but its own grading rates the Chinese voices C/D | All 500 | Apache-2.0 | Quality too low |
| **Piper** zh_CN "huayan" | Free | Limited control | Gender not stated | All 500 | Training data licence "Unknown" | Licence risk, so no |
| **audio-cmn** (Yue Tan, human) | Free | One file per word, so readings of words like 只 can't be chosen | Real voice; gender to be checked by ear | 453 of 497 (44 missing) | CC BY-SA 3.0 | Doesn't cover everything |
| **Free tiers of paid clouds** | $0, but needs an account **with a card** | | | | | Not "completely free": |
| — Azure free account (credit, Standard S0 tier) | | Yes (exact pinyin) | Xiaoxiao | All | Paid-tier rights (S0) | Works at $0 within the credit |
| — Amazon Polly free tier (Zhiyu) | | Yes: documented `x-amazon-pinyin` phonemes | Female neural voice | All | Storing and replaying output allowed (to confirm) | Works at $0 for 12 months |
| — Google Cloud free monthly quota | | Pinyin phonemes not confirmed for Cloud TTS | Several female voices | All | To confirm | Unclear |
| Azure **Free (F0)** tier / Edge "Read aloud" | Free | | | | F0 output rights not granted; Edge's endpoint isn't licensed for this | No |

**Checking a free voice** (I can't listen):
1. **You listen** to sample words, especially 只 zhī, 得 de, 一下 yíxià, 学生 xuéshēng, 不客气 búkèqi.
2. **Automatic check:** a free open speech recogniser (Whisper, MIT licence) transcribes every clip back into characters. Any clip that doesn't come back as its word is flagged. It catches wrong or garbled words, but not wrong tones, so listening still matters.

**Downloads needed:** a Python environment and the model weights (MeloTTS a few hundred MB; CosyVoice a few GB). They live outside the app and aren't shipped. Only the finished audio pack is.

## Final decision (2026-12-03): Fun-CosyVoice 3, made on GitHub's machines

This replaces the Azure decision above. Azure was dropped in favour of a completely free option, and running a model on the Mac was ruled out, so:

- **Voice:** Fun-CosyVoice 3 (`FunAudioLLM/Fun-CosyVoice3-0.5B-2512`, Apache-2.0), in the project's own female reference voice. Free, no account, no card, and the licence covers the audio it makes.
- **Where it runs:** a GitHub Actions workflow started by hand, on temporary machines. Nothing is installed on anyone's computer; the app only ships the finished clips.
- **Readings:** forced with the model's pinyin tokens, from the syllabus pinyin.
- **Method:** "cross-lingual" mode. On the 8-word sample it beat zero-shot mode (5 against 3 words recognised, and pitch matching the reference voice).
- **Quality control:** every clip is checked by speech recognition, retried up to four times, and left out if it never passes.

How it works in detail: `pronunciation-audio.md`.

## Update (2026-12-05): native-speaker recordings first

People reported that some 🔊 clips had wrong tones, distortion, odd voices or too much emotion. A closer check of the computer-voice pack bore this out. Of the 436 clips, 266 passed a new per-syllable tone and delivery check, 103 needed review and 67 failed. For example:

- in 超市 and 电视, shì rose instead of falling;
- in 大家, jiā dipped;
- 36 clips were unusually high, an excited delivery.

So the choice was turned round:

- **Native-speaker recordings first:** audio-cmn, Yue Tan's word recordings (CC BY-SA 3.0 US) and Chen Wang's syllable recordings (CC BY-SA). These are option A above. The worry there was that a word file has only one reading. That is handled by checking each recording's tones against the syllabus pinyin, and by using Chen Wang's syllable files, which are named by exact pinyin and tone, for one-syllable clips.
- **The computer voice only where no recording passes.**
- **Every clip checked for tones,** not only by speech recognition. A person also looked at every pitch chart.
- **MeloTTS** (option C) was tried with exact pinyin and tones, and rejected after a 32-word sample.

Result: 501 of 525 clips. 445 are native-speaker recordings and 56 are computer voice; 24 are left out. Details: `pronunciation-audio.md`.
