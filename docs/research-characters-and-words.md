# Research: characters vs. the words they make (HSK 1 and 2)

Date: 2026-12-03. Research only; nothing changed yet.

## The problem

The Characters page teaches the official list of 100 writing characters (书写字, HSK 1–2). But HSK is mostly about **words**, and many of these characters are only **parts** of words. You don't learn 么 on its own; you learn 什么 ("what"). The page shows each character with the first dictionary meaning of that character alone. For word parts, that meaning is unhelpful or misleading.

## What the data shows

Source: the official syllabus lists (via `public/packs/core/hsk.json`) and CC-CEDICT with HSK level tags (`dict.json`).

| Finding | Number |
| --- | --- |
| Writing characters (HSK 1–2) | 100 |
| …that are also an HSK 1–2 **word on their own** (人, 大, 好, 吃…) | 76 |
| …that are **only parts of words** at HSK 1–2 | **24**: 爸 儿 哥 工 汉 姐 今 可 妈 么 没 什 生 同 为 文 午 习 现 以 语 中 子 作 |
| HSK 1–2 words with two or more characters | 279 |
| …made **only** of writing characters, so you could write the whole word | **70**, e.g. 学生, 中国, 什么, 现在, 汉语, 工作, 下午, 为什么 |

**What the Characters page shows now** (first dictionary meaning of the character alone):

| Character | Shown now | What a learner needs |
| --- | --- | --- |
| 午 | "7th earthly branch: 11 a.m.–1 p.m., noon, 5th solar month…" | noon, as in 上午 / 中午 / 下午 |
| 汉 | "man" | Chinese, as in 汉语 / 汉字 |
| 么 | "suffix, used to form interrogative 什麼\|什么[shen2 me5]…" | part of 什么 (what), 这么, 那么 |
| 习 | "(bound form) to practice; to study; habit" | part of 学习 (to study) |
| 子 | "noun suffix, as in 椅子[yi3 zi5] 'chair'" | part of 儿子, 个子, 桌子… |
| 生 | "to grow; to give birth; to produce…" | part of 学生, 医生, 生日 |
| 可 | "(prefix) can; may; able to; -able…" | part of 可以 (can) |

Two problems show up:
- **Wrong focus:** for word parts, the meaning describes the character alone, not the words it's used in.
- **Unformatted dictionary codes:** the meaning is printed straight from the dictionary (`什麼|什么[shen2 me5]`). The dictionary pages already format these codes nicely, but the Characters page doesn't use that formatting.

Several characters appear in **no** two-character HSK 1–2 word and are words themselves (八, 二, 很, 吗, 写, 也…). For them, the single-character meaning is right.

## What the exam actually asks

From the official HSK 2 sample paper, Writing Part 2 (questions 56–60). HSK 1 has no writing section:

> 你想喝茶还（是）喝咖啡？ … 你（可）以在网上买机票。 … 我不（好）意思让朋友帮忙。 … 开（学）后的第一个星期就要考试。

You write **one character inside a word, inside a sentence**, with its pinyin given: 可 in 可以, 好 in 不好意思, 学 in 开学. So knowing which words a character belongs to is exactly what the exam tests.

## Options

| # | Change | Effort | Value for the exam |
| --- | --- | --- | --- |
| 1 | **"Used in" words on each character:** list the HSK 1–2 words containing it, with pinyin, level and meaning, each linking to its dictionary page. For the 24 word parts, say clearly "Not used alone: learn it in 什么, 这么, 那么". | Small. The data already exists (the dictionary's "words containing" list). | High: shows what the character is for. |
| 2 | **Better meaning per character:** use the formatted meaning, and for word parts show the meaning of their main word (午 → "noon, in 中午 / 下午"). Best done as a short hand-checked meaning for all 100, recorded with its source, plus a test that every character has one. | Medium: 100 short entries to write and review. | High: removes the misleading glosses. |
| 3 | **Key word on the character grid:** show one example word under each character (学 → 学生, 午 → 下午), so the grid itself teaches words. | Small, once 1–2 exist. | Medium. |
| 4 | **Word writing practice:** write whole words character by character (学生, 现在, 汉语), using the 70 words made only of writing characters. Same Trace and From-memory modes, with progress counted per character. | Medium–large. | High: closest to how characters are used. |
| 5 | **Writing Part 2 drills from the Characters page:** a sentence with a gap and pinyin (开（学）后…), where you write the missing character. Practice sets already have 15 such questions; this would add short drills per character. | Medium, plus original sentences for each character (all checked by the level and pinyin tests). | Highest for HSK 2 writing, since it's the real question type. |

**Suggested order:** 1 → 2 → 3 first (small, fixes what you noticed, can ship quickly), then 5, then 4. With 10 days to your exam, 1–3 plus 5 give the most help.

## Accuracy and sources

- **Which words a character belongs to:** official syllabus word lists (level tags) and CC-CEDICT. Nothing new to license.
- **Hand-written meanings (option 2):** written for this app, checked against CC-CEDICT and the syllabus words, and recorded in the code with a test that all 100 have one.
- **New drill sentences (option 5):** original, and they go through the same level, pinyin (syllabus reading) and hand-review checks as all other questions.
