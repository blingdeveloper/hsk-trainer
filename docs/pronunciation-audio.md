# Pronunciation audio: how it's made and checked

This explains the 🔊 buttons in the app: where the voice comes from, how each word is made to sound right, how it's checked, and how to make the clips again.

The research behind the choices is in `research-pronunciation-audio.md`.

## In one paragraph

Every official HSK 1–2 word (500) and every reading of the 100 writing characters gets a short audio clip, **if the clip passes an automatic check**; a clip that doesn't is left out, so that word simply has no 🔊 button. The clips are made by **Fun-CosyVoice 3**, a free, open speech model (Apache-2.0 licence), in the model project's own female reference voice. They're made once, on a temporary GitHub machine, packed into one small file, and shipped inside the app, so they work offline and nobody's phone contacts any outside service. The app says it's a computer voice.

## The current pack (made 2026-12-03, [run 47051263046](https://github.com/blingdeveloper/hsk-trainer/actions/runs/47051263046))

| | |
| --- | --- |
| Clips listed (500 words + writing-character readings) | 525 |
| **In the app** (passed the check) | **436** (313 on the first try, 123 on a later try) |
| Of those, neutral tones left to the model | 40 words (listed in `index.json`, `meta.checks`) |
| **Left out** (failed all tries; no 🔊 button) | **89**: 79 single characters and 10 words (儿子, 哪个, 哪里, 小时, 一半, 椅子, 个子, 进来, 开学, 里面) |
| Median pitch of the voice | 252 Hz (reference voice 277 Hz) |
| Size | 2.1 MB |

Most of the clips left out are single characters said alone. Speech recognition is weakest on a single syllable with no context, so many of these may be fine but couldn't be confirmed. They stay out until they can be (see "Listening").

## Where you hear it

- **Word pages** (Characters → Words → a word), and next to each word in the list.
- **Character pages:** one button per reading. For example 还 has hái and huán.
- **Flashcards:**
  - **Recognise cards:** on the front, **before the answer is shown**, for listening practice.
  - **Recall cards:** only once the answer is shown, because hearing the word would give it away.

A button only appears when there's a clip for that **exact word and exact syllabus pinyin**, so it can't play a different reading. Words whose clip failed the check have no button (the list is in `public/packs/audio/index.json` under `meta.missing`).

## Making it sound right

The syllabus gives each word's pinyin exactly, including tone changes and neutral tones (一下 yíxià, 不客气 búkèqi, 只 zhī). The model is told how to read any character that could be read another way, by replacing the character with its pinyin as two tokens: initial and final with its tone mark. This is the model's built-in "pronunciation inpainting".

| Word | Syllabus | What the model is given |
| --- | --- | --- |
| 只 | zhī (measure word) | `[zh][ī]` |
| 一下 | yíxià | `[y][í]下` |
| 不客气 | búkèqi | `[b][ú]客[q][i]` |
| 绿色 | lǜsè | `[l][ǜ][s][è]` |
| 学生 | xuéshēng | `学生` (both characters have only one reading) |

**Rules** (in `src/lib/audioKey.ts`):
1. A character keeps its normal form if it has only one reading and the word doesn't change it.
2. Otherwise it's replaced by its syllabus pinyin.
3. The -r ending (一会儿 yíhuìr) stays as 儿, which the model reads as the ending.

**Second try for neutral tones.** Forcing a neutral tone (子 zi in 孩子, 西 xi in 东西) sometimes garbles the word: in the first full run, 60 of 158 words with a forced reading were misheard. So if both forced tries fail the check, the build tries again with neutral tones left as characters (`孩子`, `东西`), for the model to say from the word, as speakers do. Non-neutral readings (只 zhī, 一 yí, 不 bú) are always forced. Each clip's index entry records exactly what the model was given (`modelText`) and which try was kept.

**Four neutral-tone syllables can't be forced,** because the model has no token for them: 谢 xie, 姐 jie, 欢 huan, 亮 liang (in 谢谢, 姐姐, 喜欢, 漂亮). These words are read from the characters. They're recorded in the audio index for each affected clip.

**Tested:** `tests/unit/audio-key.test.ts` checks, for all 500 words, that every character is either forced to exactly its syllabus syllable or has only that one reading.

## How the clips are checked

Every clip is checked straight after it's made (`scripts/build-audio/check.py`):
1. **Speech recognition** (OpenAI Whisper medium, MIT licence) listens to the clip. What it hears, turned into pinyin without tones, must match the syllabus pinyin. This catches wrong, garbled or cut-off words. For a word with the -r ending, hearing it with or without 儿 both count.
2. **Length:** between 0.25 and 4 seconds.

**Up to four tries.** If a clip fails, it's made again: two tries with the readings forced (two fixed random seeds), then, for words with a neutral tone, two with neutral tones left to the model. The first try that passes is kept. **A clip that fails all its tries isn't put in the app.**

**Also measured, not a pass/fail test:** the voice's pitch. The median over all clips is compared with the reference voice, to confirm it stays the same female voice. (Pitch detection often gives no reading on very short clips, and a single stressed syllable can peak well above the voice's usual pitch, so it can't judge single clips.)

**What the check can't do:** judge tones. Whisper hears 买 mǎi and 卖 mài as the same syllable without tones. The forced readings make the right tone very likely, but a person should still listen to a sample; see "Listening" below.

The results of every try are saved in `report.json` and `results-*.json` with the clips, and each clip's index entry records what speech recognition heard.

**Inside the app** (`tests/unit/media-and-licences.test.ts`), the tests check:
- every clip's checksum;
- that every official word and character reading is either in the pack or listed as missing, and nothing else;
- that every packed clip records a passed check.

## Listening

Speech recognition can't hear tones, so a person should listen. The run's download has every clip in `listen/` (named by its number in `clips.json`). Good ones to start with: 只 zhī, 得 de, 一下 yíxià, 不客气 búkèqi, 东西 dōngxi, 觉得 juéde, 还 hái / huán.

## Licences

| Part | Licence | Notes |
| --- | --- | --- |
| Fun-CosyVoice 3 model (`FunAudioLLM/Fun-CosyVoice3-0.5B-2512`) | Apache-2.0 | Free to use, including for the audio it makes. Pinned to one revision. |
| CosyVoice code, including the reference voice clip `asset/zero_shot_prompt.wav` | Apache-2.0 | Pinned to one commit. |
| OpenAI Whisper (used only for checking) | MIT | Not shipped in the app. |
| The clips themselves | Made for this app | Credited on the Sources & Licences screen, labelled as a computer voice. |

## Making the clips again (for example, if the official word list changes)

1. On GitHub, open the repository → **Actions** → **Pronunciation audio** → **Run workflow**.
2. Choose **sample** first. It makes 8 test words: 学生, 只, 得, 一下, 不客气, 绿色, 一会儿, 你好.
3. When it finishes, download the result ("pronunciation-audio-sample") from the run's page and listen to the files in `listen/`.
4. Run again with **all**. Four GitHub machines share the work; it takes about one to two hours.
5. Download "pronunciation-audio-all". Read the end of the "Pack the clips that passed" step's log, or `report.json`, for what was left out.
6. Copy `clips.bin` and `index.json` into `public/packs/audio/`.
7. Run `npm test`, then `UPDATE_DOCS=1 npx vitest run tests/unit/inventory.test.ts` to update the counts in `docs/content-and-sources.md`.

**What the workflow pins**, so the same voice can be made again:
- the CosyVoice code commit;
- the model revision;
- the Python package versions (the full list is saved as `pip-freeze.txt`);
- the model files' checksums (saved as `model-files.sha256`);
- fixed random seeds.

**Safety:**
- the workflow runs only when started by hand, with read-only access and no secrets;
- the downloaded model and code run only on the temporary machines, which are deleted afterwards;
- the GitHub actions it uses are pinned to exact commits.

## Files

| File | What it is |
| --- | --- |
| `.github/workflows/pronunciation-audio.yml` | The cloud build (four machines make and check the clips, a fifth packs them) |
| `scripts/build-audio/clips.mjs` | Lists the clips and what the model is told to say |
| `scripts/build-audio/synthesize.py` | Makes the clips, up to four tries each (runs inside CosyVoice) |
| `scripts/build-audio/check.py` | The automatic check on every try |
| `scripts/build-audio/pack.mjs` | Packs the clips that passed into one file with an index, and writes the report |
| `public/packs/audio/clips.bin`, `index.json` | The clips shipped in the app, and how each was made |
| `src/lib/audioKey.ts` | The reading rules (shared by the build and the app) |
| `src/lib/audio.ts`, `src/ui/SpeakButton.tsx` | Playing a clip, and the 🔊 button |
