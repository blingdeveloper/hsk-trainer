# Research: an efficient way to memorise the official words (flashcards)

Date: 2026-12-03. Written before building, then built the same day.

## What makes flashcards efficient

These are long-established findings from memory research. They're what every serious flashcard app (Anki, SuperMemo, Pleco's flashcards) is built on.

1. **Active recall (the "testing effect").** Trying to remember an answer, before seeing it, makes memories stronger than re-reading. So a card shows the front and waits for you to answer in your head; the answer only appears when you ask for it.
2. **Spacing.** Reviews spread over time beat cramming. The best moment to review is just before you'd forget. Each successful recall can wait longer before the next one: a minute, ten minutes, a day, three days, a week…
3. **Honest self-grading drives the timing.** After seeing the answer you say how it went (Again / Hard / Good / Easy). "Again" brings the card back within minutes; "Easy" pushes it further out.
4. **Both directions.** Recognising 学生 → "student" is easier than producing 学生 from "student". The exam needs recognition for reading and listening, and production for HSK 2 writing. Good decks practise both, starting with recognition.
5. **A steady daily amount.** A fixed number of new words per day (plus whatever is due) beats big bursts, because every new word creates reviews on the following days.
6. **Short sessions, little friction.** One tap or key press per step, shortcuts on a computer, and it works offline, so a few minutes on a bus count.

## Scheduling methods compared

| Method | How it works | Fit for this app |
| --- | --- | --- |
| Leitner boxes | Cards move up a box when right, back to box 1 when wrong; each box has a fixed gap | Simple, but crude: ignores how hard each word is for you |
| **SM-2 (as used by Anki)** | Each card has its own "ease"; the next gap = last gap × ease, adjusted by Again/Hard/Good/Easy; short learning steps for new cards | Well proven, small, easy to test and explain; no extra library |
| FSRS (newer, e.g. the `ts-fsrs` library, MIT licence) | Models each memory's stability and difficulty; most accurate when tuned to your own review history | More accurate after months of data. For a 300–500-word deck over a few weeks the gain is small, and it adds a dependency |

**Choice: an SM-2-style scheduler written for the app** (in `src/features/flashcards/scheduler.ts`), with Anki's learning steps. It's small, fully tested, has no new licence to track, and is easy to adapt to the exam date (below). FSRS can replace it later without changing the screens.

## Design

**Cards**
- **Two cards per official word:**
  - **Recognise:** 汉字 → pinyin and meaning.
  - **Recall:** meaning and pinyin → write or say the 汉字.
- A word's Recall card starts the day after its Recognise card is learned, never the same day, so the answer isn't still fresh. You learn to read a word before producing it.
- Recall cards for learned words come before brand-new words within the daily new-card limit.
- **The decks are the official word list:**
  - HSK 1: words #1–300.
  - HSK 2: all 500, with HSK 1 / HSK 2 choices like the Words tab.
- **On the back:**
  - the syllabus pinyin, exactly as written;
  - the meaning and the part of speech;
  - each character's own meaning;
  - links to write the word and to its dictionary page.

**Scheduling**
- **Grading:** Again / Hard / Good / Easy, each button showing when you'll see the card next.
- **New cards:** learning steps of 1 minute and 10 minutes, then 1 day. Easy jumps straight to 4 days.
- **Reviews:** the next gap is the last gap × the card's ease (starting at 2.5):
  - Hard: × 1.2, and the card gets a little harder;
  - Easy: × ease × 1.3;
  - Again: back to a 10-minute step and 1 day, with the ease lowered (never below 1.3).
- **Exam-date aware:** if an exam date is set, no card is scheduled past the day before the exam. Everything you've learned comes round at least once more before 13 December. After the exam date passes, normal gaps resume.
- **Daily new words:** 10 a day by default (5, 10, 20 or 30). Due reviews always come first.

**Sessions**
- **Order:** due reviews, mixed with today's new words, with cards in their learning steps coming back after their minute or ten minutes.
- **Random order:** new words come in a random order, never alphabetical. Each device has its own shuffle, which stays fixed so the queue doesn't jump around. Due reviews are shuffled differently each day, so the same words don't always come up together.
- **On a computer:** Space shows the answer, and 1–4 grade it.
- **When nothing is due:** the app says when the next card is due.

**Storage**
- **On the device only:** a new table `cards` in the on-device database. Nothing leaves the device.
- **In backups:** a backup includes the flashcards; older backups without them still restore.

## What it doesn't do (yet)
- No audio (that waits on the listening decision).
- No example sentences (no licensed source yet).
- No tuning of the scheduler to your history (FSRS-style).
