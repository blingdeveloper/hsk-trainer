# Pronunciation audio: how it's chosen and checked

This explains the 🔊 buttons in the app: whose voice you hear, how each clip was checked, and how to make the pack again.

The research behind the choices is in `research-pronunciation-audio.md`.

## In one paragraph

Every official HSK 1–2 word (500) and every reading of the 100 writing characters can have a short audio clip. **Native-speaker recordings come first.** These are Yue Tan's recordings of HSK words and Chen Wang's recordings of single syllables, both from the open collection audio-cmn (CC BY-SA). A **computer voice** (Fun-CosyVoice 3) is used only where no recording passed the checks. Every candidate was measured:

- the pitch of each syllable, against the tone the syllabus gives it;
- distortion and unusual delivery;
- what speech recognition hears.

A person then looked at the pitch chart of every clip. A clip that is still doubtful is left out, so that word has no 🔊 button. The 🔊 button's label names the speaker. The pack ships inside the app and works offline.

## The current pack (made 2026-12-05, [run 47461622131](https://github.com/blingdeveloper/hsk-trainer/actions/runs/47461622131))

| | |
| --- | --- |
| Clips listed (500 words + writing-character readings) | 525 |
| **In the app** | **501** |
| … Yue Tan, native speaker (word recordings) | 245 |
| … Chen Wang, native speaker (syllable recordings, one-syllable clips only) | 200 |
| … computer voice (Fun-CosyVoice 3) | 56 |
| Chosen or confirmed by a person from the pitch chart | 66 (the reason is in each clip's `check.reviewed`) |
| **Left out** (no 🔊 button) | **24**: 你好, 学生, 中国, 了, 过 (guo), 子 (zi), 么, 超市, 打电话, 大学生, 家人, 开车, 男朋友, 女朋友, 小朋友, 这儿, 公交车, 黑色, 绿茶, 女孩儿, 洗手间, 下面, 小时候, 药店 |
| Size | 4.2 MB |

Each clip left out has its reason in `public/packs/audio/index.json` under `meta.missing`. For example:

- 你好: in the computer clip, nǐ falls instead of rising;
- 了: Yue Tan's recording dips and rises like liǎo, not the light le;
- 学生: in Yue Tan's recording, shēng falls.

audio-cmn has no recording of 你好, 中国 or 超市, and the computer clips for them didn't pass.

**Computer voice** (56 clips) for: 不客气 出租车 对 好看 好玩儿 火车 可以 没事 没有 哪儿 哪些 那儿 牛奶 女儿 手机 说话 我们 下雨 小学 小学生 星期天 早上 怎么 中文 中学生 做饭 白色 帮忙 出国 出门 打车 打开 红色 机场 机票 快要 绿色 门口 门票 奶茶 男孩儿 妻子 上面 上网 虽然 所以 跳舞 网上 为什么 小孩儿 已经 一起 因为 有时 走路 儿. For most of these, audio-cmn has no recording, or its recording didn't match the syllabus tones. Words that start with a third tone are the exception: Yue Tan's recordings of them were all right, but the computer clip shows the low third tone more clearly.

## Where you hear it

- **Word pages** (Characters → Words → a word), and next to each word in the list.
- **Character pages:** one button per reading. For example 还 has hái and huán.
- **Flashcards:**
  - **Recognise cards:** on the front, **before the answer is shown**, for listening practice.
  - **Recall cards:** only once the answer is shown, because hearing the word would give it away.

A button only appears when there's a clip for that **exact word and exact syllabus pinyin**, so it can't play a different reading. Hovering over the button shows the speaker, for example "Pronunciation: native speaker (Yue Tan, audio-cmn)".

## The candidates for each clip

`scripts/build-audio/choose.py` collects up to three candidates for each clip:

| Candidate | Where it comes from | Used for |
| --- | --- | --- |
| **word** | Yue Tan's recording of the word, `audio-cmn 64k/hsk/cmn-<word>.mp3` | words and characters she recorded |
| **syllable** | Chen Wang's recording of the exact syllable and tone, `audio-cmn 64k/syllabs/cmn-<pinyin><tone>.mp3` | one-syllable clips, except neutral tones (audio-cmn has none) |
| **computer** | the Fun-CosyVoice 3 clip made earlier for this app (see "The computer voice" below) | where it exists |

For one-syllable clips the syllable recording is tried first, because its file is named by its exact pinyin and tone, so its reading is certain. For a word, Yue Tan's recording is tried first. Before checking, each candidate is trimmed to the word (keeping 0.08 s before and 0.15 s after), faded at the edges, and set to the same loudness (−20 dBFS). Nothing else is changed.

## How every candidate is checked

`scripts/build-audio/analyse.py` measures each candidate:

1. **Tones.**
   - The pitch is tracked every 5 ms (Praat, through parselmouth).
   - It is put on the 1–5 tone scale, using that voice's own range across all its clips.
   - The clip is split into syllables. The check for each syllable's tone is:
     - **1st tone:** level and high;
     - **2nd:** rising;
     - **3rd:** low;
     - **4th:** falling from high.
   - Each syllable is marked ok, doubtful or wrong.
   - The syllabus tone changes are allowed for:
     - 3-3 becomes 2-3 (你好 is said ní hǎo);
     - a third tone before a neutral tone may rise.
   - Neutral tones aren't judged.
2. **Distortion and delivery.** Each clip is compared with the same voice's other clips. It is flagged if it is:
   - drawn out or rushed;
   - unusually high or low in pitch (an excited or emotional delivery);
   - rough or noisy;
   - clipped;
   - broken by a gap inside the word, or by pitch glitches.
3. **Speech recognition** (OpenAI Whisper medium): what it hears, turned into pinyin without tones, must match the syllabus. Whisper often mishears a syllable said alone (八 was heard as "photoshoot"), so for the syllable recordings it is recorded but not required.

A candidate **passes** when every tone is ok, nothing is flagged, and speech recognition heard it. Otherwise it gets **review** or **fail**. The first candidate that passes is chosen.

## The person's check

The automatic check makes mistakes of its own, so a person looked at a chart of every candidate's pitch against its expected tones. There are 40 pages of 30 charts, made by `scripts/build-audio/sheets.py` and kept with the run's download. Each decision, and why, is in `scripts/build-audio/decisions.json`, and is copied into the clip's index entry as `check.reviewed`. The mistakes found:

- **Syllable boundaries in the wrong place.** In a recorded word the boundaries are guessed from loudness. When a guess is off, a correct tone is judged wrong (今年, 从小, 开始, 它们). The chart shows the whole word's pitch, so these were easy to see.
- **Speech recognition mishearing correct recordings** (杯子 heard as 北斗, 爸爸 as 拜拜, 生日 as 生事). Where the chart showed the right tones, the recording was used.
- **Falling tones that rise first.** Several of Chen Wang's 4th-tone syllables rise noticeably before they fall (面, 忘, 万, 右, 外, 六, 日, 让, 慢). For these, Yue Tan's recording, a clean fall, is used instead. This was measured for every 4th-tone syllable, not judged by eye. 药 and 要 kept the syllable recording, because Yue Tan's recordings of them rise just as much.
- **Light (neutral) syllables recorded with a full tone.** Recorded alone, some particles are said with their dictionary tone. 地 sounds like dì, 得 like děi, 了 like liǎo, 过 like guò and 子 like zǐ. These can't be used for the light syllable. For 地 and 得, the light de is the same sound as 的, so Yue Tan's 的 is used, and the index records that (`from`). 了, 过 (guo) and 子 (zi) are left out.
- **Computer clips with a wrong tone that the check let through.** For example, the computer's 热 rises steeply before it falls. Where a native recording is right, it is used instead.

## The computer voice

The 56 computer-voice clips were made earlier for this app by Fun-CosyVoice 3 (Apache-2.0) in the model project's own female reference voice. This was [run 47051263046](https://github.com/blingdeveloper/hsk-trainer/actions/runs/47051263046), with:

- model `FunAudioLLM/Fun-CosyVoice3-0.5B-2512@29e01c4e…`;
- code `FunAudioLLM/CosyVoice@074ca6dc…`.

Each word was spoken in its syllabus reading. The model was given the exact pinyin of any character that could be read another way (`src/lib/audioKey.ts`, tested by `tests/unit/audio-key.test.ts`). The workflow for making them is still `.github/workflows/pronunciation-audio.yml`, with `scripts/build-audio/synthesize.py` and `pack.mjs`.

A second computer voice, **MeloTTS** (MIT), was also tried with exact pinyin and tones (`pronunciation-audio-melo.yml`, `melo_build.py`). It was rejected after a 32-word sample: 8 passed, 10 needed review and 14 failed, and single syllables were short with weak tones.

## Inside the app

`tests/unit/media-and-licences.test.ts` checks:

- every clip's checksum, and the whole pack's;
- that every official word and character reading is either in the pack or listed as missing with a reason, and nothing else;
- that every clip either passed the automatic checks with no wrong tone, or has a person's reason;
- that each clip names its voice, and the voices' speakers and licences are recorded.

## Licences

| Part | Licence | Notes |
| --- | --- | --- |
| Yue Tan's word recordings (audio-cmn, from the Shtooka collection cmn-caen-tan, University of Caen, 2009) | CC BY-SA 3.0 US | Credited on the Sources & Licences screen and on each 🔊 button. Trimmed and set to an even loudness. |
| Chen Wang's syllable recordings (audio-cmn) | CC BY-SA (the version isn't stated) | As above. |
| Fun-CosyVoice 3 model, code and reference voice | Apache-2.0 | Pinned to exact versions. |
| OpenAI Whisper, Praat/parselmouth, librosa (checking only) | MIT, GPL-3.0, ISC | Run only on GitHub's machines; not shipped in the app. |

**Share-alike:** because the pack contains CC BY-SA recordings, `public/packs/audio/` may be shared and changed only with credit and under the same licence. That is already true of this public repository. The app's code is not affected.

## Making the pack again

1. On GitHub, open the repository → **Actions** → **Pronunciation audio (choose recordings)** → **Run workflow**. Four machines share the work, which takes about an hour.
2. Download the four `choose-shard-N` results from the run's page.
3. Look at the charts in `sheets-N/` and the log of each shard. Update `scripts/build-audio/decisions.json` where needed: `"use"` is `"word"`, `"syllable"`, `"computer"` or `null` to leave the clip out, with `"why"`.
4. Pack the result:

   ```bash
   node scripts/build-audio/pack_choice.mjs choose-shard-0/clips.json <run URL> scripts/build-audio/decisions.json public/packs/audio choose-shard-0 choose-shard-1 choose-shard-2 choose-shard-3
   ```

5. Run `npm test`, then `UPDATE_DOCS=1 npx vitest run tests/unit/inventory.test.ts` to update the counts in `docs/content-and-sources.md`.

**What the workflow pins:**

- the audio-cmn commit (`f759a0f1…`);
- the Python package versions (saved as `pip-freeze.txt`);
- the GitHub actions, by commit.

**Safety:** the workflow runs only when started by hand, with read-only access and no secrets, on temporary machines.

## Files

| File | What it is |
| --- | --- |
| `.github/workflows/pronunciation-audio-choose.yml` | The cloud run that measures and checks every candidate |
| `scripts/build-audio/clips.mjs` | Lists the clips (word, syllabus pinyin, syllables) |
| `scripts/build-audio/choose.py` | Collects the candidates, checks them and picks one per clip |
| `scripts/build-audio/analyse.py` | Tone, distortion and delivery measurements |
| `scripts/build-audio/check.py` | Speech recognition check |
| `scripts/build-audio/sheets.py` | Pitch charts for the person's check |
| `scripts/build-audio/decisions.json` | The person's decisions, each with its reason |
| `scripts/build-audio/pack_choice.mjs` | Packs the chosen clips into one file with an index |
| `public/packs/audio/clips.bin`, `index.json` | The clips shipped in the app; who speaks each one, its source file and its check results |
| `src/lib/audio.ts`, `src/ui/SpeakButton.tsx` | Playing a clip, and the 🔊 button with its speaker label |
