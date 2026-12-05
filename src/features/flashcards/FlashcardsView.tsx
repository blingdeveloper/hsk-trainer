import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import PageHeader from '../../ui/PageHeader';
import LevelSwitch from '../../ui/LevelSwitch';
import { db } from '../../db/db';
import { href } from '../../lib/router';
import { useLevel, useSettings } from '../../lib/useSettings';
import { CHAR_MEANINGS } from '../../content/charMeanings';
import { characterSense, posInEnglish, type WritingWord } from '../../content/writingWords';
import type { Dictionary } from '../dictionary/dictionary';
import { useOfficialWords } from '../characters/WordsView';
import CharsWordsTabs from '../characters/CharsWordsTabs';
import SpeakButton from '../../ui/SpeakButton';
import { buildQueue, describeDelay, nextDue, previewGrades, review, type Card, type Grade } from './scheduler';

/** How far ahead a card still in its learning steps may be shown when nothing else is due. */
const LEARN_AHEAD = 20 * 60_000;
const NEW_PER_DAY_CHOICES = [5, 10, 20, 30];
const GRADES: { grade: Grade; label: string; key: string; style: string; short: string; explain: string }[] = [
  {
    grade: 'again',
    label: 'Again',
    key: '1',
    style: 'border-bad/40 hover:bg-bad/10',
    short: "Didn't know it",
    explain: 'You forgot it or got part of it wrong (meaning, pinyin or tone). It comes back in a few minutes so you can try again.',
  },
  {
    grade: 'hard',
    label: 'Hard',
    key: '2',
    style: 'border-line hover:bg-blush',
    short: 'Only just',
    explain: 'You got it, but it was a struggle. It comes back a little sooner than Good would bring it.',
  },
  {
    grade: 'good',
    label: 'Good',
    key: '3',
    style: 'border-good/40 hover:bg-sage',
    short: 'Knew it',
    explain: 'You remembered it after a moment. The usual answer: the gap before you see it again grows each time.',
  },
  {
    grade: 'easy',
    label: 'Easy',
    key: '4',
    style: 'border-line hover:bg-blush',
    short: 'Instantly',
    explain: 'You knew it straight away. It jumps much further ahead, so you spend your time on harder words.',
  },
];

/** What the four grades mean, in plain words. Shown before a session and under the buttons. */
function GradeHelp({ examDate }: { examDate?: string }) {
  return (
    <details className="rounded-2xl bg-paper px-4 py-3 text-sm" data-testid="grade-help">
      <summary className="cursor-pointer font-medium">What do Again, Hard, Good and Easy mean?</summary>
      <div className="mt-2 space-y-2 text-muted">
        <p>After you see the answer, say honestly how well you remembered it. That decides when the card comes back: soon if you struggled, later if it was easy. Each button shows when that will be.</p>
        <ul className="space-y-1">
          {GRADES.map((g) => (
            <li key={g.grade}>
              <span className="font-medium text-ink">{g.label}</span> ({g.short.toLowerCase()}): {g.explain}
            </li>
          ))}
        </ul>
        <p>Use Good most of the time. On a computer, press 1, 2, 3 or 4.{examDate && ' While your exam date is set, every word you learn comes back at least once before it.'}</p>
      </div>
    </details>
  );
}

type Deck = 'all' | 1 | 2;

function useCards() {
  const [cards, setCards] = useState<Card[] | null>(null);
  const refresh = useCallback(async () => setCards(await db.cards.toArray()), []);
  useEffect(() => {
    void refresh();
  }, [refresh]);
  return { cards, refresh };
}

export default function FlashcardsView() {
  const lvl = useLevel();
  const [settings, update] = useSettings();
  const { words, dict, error } = useOfficialWords();
  const { cards, refresh } = useCards();
  const [deck, setDeck] = useState<Deck>('all');
  const [studying, setStudying] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const newPerDay = settings.newCardsPerDay ?? 10;
  const seed = settings.cardSeed ?? 0;

  // Give this device its own random order of new words, once.
  useEffect(() => {
    if (settings.cardSeed === undefined) update({ cardSeed: Math.floor(Math.random() * 2 ** 31) });
  }, [settings.cardSeed, update]);

  useEffect(() => setDeck('all'), [lvl.id]);
  // Keep "due now" counts fresh while the page is open.
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);

  const deckWords = useMemo(() => (words ?? []).filter((w) => deck === 'all' || w.level === deck), [words, deck]);
  const numbers = useMemo(() => deckWords.map((w) => w.n), [deckWords]);

  if (error) return <p className="text-bad">{error}</p>;
  if (!words || !dict || !cards) return <p className="text-muted">Loading flashcards…</p>;

  if (studying) {
    return (
      <Session
        words={new Map(words.map((w) => [w.n, w]))}
        numbers={numbers}
        dict={dict}
        newPerDay={newPerDay}
        seed={seed}
        examDate={settings.examDate}
        onExit={() => {
          setStudying(false);
          setNow(Date.now());
          void refresh();
        }}
      />
    );
  }

  const inDeck = new Set(numbers);
  const deckCards = cards.filter((c) => inDeck.has(c.n));
  const queue = buildQueue(cards, numbers, now, newPerDay, seed);
  const dueNow = deckCards.filter((c) => c.state !== 'new' && c.due <= now).length;
  const learning = deckCards.filter((c) => c.state === 'learning' || c.state === 'relearning').length;
  const learnedWords = new Set(deckCards.filter((c) => c.direction === 'recognise' && c.state === 'review').map((c) => c.n)).size;
  const next = nextDue(cards, numbers, now);

  return (
    <div className="space-y-4">
      <PageHeader han="闪卡 · shǎnkǎ" title={`${lvl.name} flashcards`} actions={<LevelSwitch />}>
        <p className="text-sm text-muted">
          Memorise the official word list with spaced repetition: each card comes back just before you'd forget it. New words come in a random order, not alphabetically. Read the front, answer in your
          head, then show the answer and say how it went. First you learn to recognise each word, then to recall it from its meaning.
          {settings.examDate && ' Cards are scheduled so everything you learn comes round again before your exam date.'}
        </p>
        <p className="mt-1 text-sm text-muted">
          🔊 plays the word in its syllabus reading: a native speaker’s recording where one passed the checks, otherwise a computer voice. On Recognise cards you can listen before showing the answer.
        </p>
      </PageHeader>
      <CharsWordsTabs current="cards" />

      {lvl.id === 2 && (
        <div className="flex gap-1 rounded-full bg-paper p-1 sm:max-w-md" role="radiogroup" aria-label="Which words">
          {(
            [
              ['all', `All ${words.length}`],
              [1, 'HSK 1 (1–300)'],
              [2, 'HSK 2 (301–500)'],
            ] as [Deck, string][]
          ).map(([d, label]) => (
            <button
              key={String(d)}
              type="button"
              role="radio"
              aria-checked={deck === d}
              onClick={() => setDeck(d)}
              className={`min-h-11 flex-1 rounded-full px-3 text-sm transition ${deck === d ? 'bg-card font-medium shadow-[var(--shadow-soft)]' : 'text-muted hover:text-ink'}`}
            >
              {label}
            </button>
          ))}
        </div>
      )}

      <section className="card space-y-4" data-testid="cards-overview">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Stat label="Due now" value={dueNow} testid="stat-due" />
          <Stat label="New today" value={queue.newLeft} hint={`of ${newPerDay} a day`} testid="stat-new" />
          <Stat label="Learning" value={learning} testid="stat-learning" />
          <Stat label="Words learned" value={learnedWords} hint={`of ${deckWords.length}`} testid="stat-learned" />
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" className="btn-primary" disabled={queue.now.length === 0} onClick={() => setStudying(true)} data-testid="start-cards">
            {queue.now.length ? `Study now (${queue.now.length})` : 'Nothing to study right now'}
          </button>
          <label className="flex items-center gap-2 text-sm">
            New words a day
            <select
              className="min-h-11 rounded-2xl border border-line bg-card px-3 text-ink"
              value={newPerDay}
              onChange={(e) => update({ newCardsPerDay: Number(e.target.value) })}
              data-testid="new-per-day"
            >
              {NEW_PER_DAY_CHOICES.map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </label>
        </div>
        <GradeHelp examDate={settings.examDate} />
        {queue.now.length === 0 && (
          <p className="text-sm text-muted" data-testid="cards-done">
            {next ? `All done for now. The next card is due ${formatWhen(next, now)}.` : `Today's new words are done. Come back tomorrow for more.`}
          </p>
        )}
      </section>
    </div>
  );
}

function Stat({ label, value, hint, testid }: { label: string; value: number; hint?: string; testid: string }) {
  return (
    <div className="rounded-2xl bg-paper p-3" data-testid={testid}>
      <p className="text-xs text-muted">{label}</p>
      <p className="font-display text-2xl font-semibold">{value}</p>
      {hint && <p className="text-xs text-muted">{hint}</p>}
    </div>
  );
}

function formatWhen(t: number, now: number): string {
  const ms = t - now;
  if (ms < 86_400_000 && new Date(t).getDate() === new Date(now).getDate()) return `in ${describeDelay(ms)}`;
  return `on ${new Date(t).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })}`;
}

function Session({
  words,
  numbers,
  dict,
  newPerDay,
  seed,
  examDate,
  onExit,
}: {
  words: Map<number, WritingWord>;
  numbers: number[];
  dict: Dictionary;
  newPerDay: number;
  seed: number;
  examDate?: string;
  onExit: () => void;
}) {
  const [card, setCard] = useState<Card | null | undefined>(undefined);
  const [left, setLeft] = useState(0);
  const [shown, setShown] = useState(false);
  const [hint, setHint] = useState(false);
  const [done, setDone] = useState({ reviewed: 0, again: 0 });
  const [nextAt, setNextAt] = useState<number | undefined>();

  const pick = useCallback(async () => {
    const all = await db.cards.toArray();
    const now = Date.now();
    const queue = buildQueue(all, numbers, now, newPerDay, seed);
    let next = queue.now[0];
    if (!next) {
      // Nothing due: show a card still in its learning steps if it's due within a few minutes.
      const soon = all.filter((c) => numbers.includes(c.n) && (c.state === 'learning' || c.state === 'relearning') && c.due <= now + LEARN_AHEAD).sort((a, b) => a.due - b.due);
      next = soon[0];
    }
    setCard(next ?? null);
    setLeft(queue.now.length);
    setShown(false);
    setHint(false);
    if (!next) setNextAt(nextDue(all, numbers, now));
  }, [numbers, newPerDay, seed]);

  useEffect(() => {
    void pick();
  }, [pick]);

  // Ignores a second grade while the first is still being saved (a double tap or a held key),
  // so the session count isn't inflated and the next card isn't picked twice.
  const busy = useRef(false);
  const grade = useCallback(
    async (g: Grade) => {
      if (!card || busy.current) return;
      busy.current = true;
      try {
        await db.cards.put(review(card, g, Date.now(), { examDate }));
        setDone((d) => ({ reviewed: d.reviewed + 1, again: d.again + (g === 'again' ? 1 : 0) }));
        await pick();
      } finally {
        busy.current = false;
      }
    },
    [card, examDate, pick],
  );

  // Keyboard: Space or Enter shows the answer; 1–4 grade it.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!card || e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
      if (!shown && (e.key === ' ' || e.key === 'Enter')) {
        e.preventDefault();
        setShown(true);
      } else if (shown) {
        const g = GRADES.find((x) => x.key === e.key);
        if (g) void grade(g.grade);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [card, shown, grade]);

  if (card === undefined) return <p className="text-muted">Loading…</p>;

  if (card === null) {
    return (
      <div className="space-y-4">
        <p className="eyebrow">Session done</p>
        <h1 className="font-display text-3xl font-semibold">{done.reviewed ? 'Nice work.' : 'Nothing to study right now.'}</h1>
        <section className="card space-y-1" data-testid="cards-summary">
          <p className="text-3xl font-semibold">{done.reviewed}</p>
          <p className="text-sm text-muted">
            cards reviewed{done.again ? ` · ${done.again} to see again soon` : ''}
          </p>
          <p className="text-sm text-muted">{nextAt ? `Next card due ${formatWhen(nextAt, Date.now())}.` : 'Come back tomorrow for new words.'}</p>
        </section>
        <button type="button" className="btn-primary" onClick={onExit}>
          Back to flashcards
        </button>
      </div>
    );
  }

  const w = words.get(card.n)!;
  const previews = previewGrades(card, Date.now(), { examDate });
  const isNew = card.state === 'new';

  return (
    <div className="space-y-4">
      <header className="flex items-center justify-between gap-3">
        <p className="text-sm text-muted" data-testid="cards-left">
          {left} to go · {card.direction === 'recognise' ? 'Recognise' : 'Recall'}
          {isNew && <span className="tag ml-2">New</span>}
        </p>
        <button type="button" className="text-sm text-muted hover:underline" onClick={onExit}>
          End session
        </button>
      </header>

      <section className="card mx-auto max-w-xl space-y-5 text-center md:p-8" data-testid="flashcard" data-direction={card.direction}>
        {card.direction === 'recognise' ? (
          <>
            <p className="text-sm text-muted">What does this word mean, and how is it read?</p>
            <p className="han text-6xl" lang="zh-CN" data-testid="card-front">
              {w.word}
            </p>
            {/* Listening practice: hear it before the answer is shown. */}
            <div className="flex justify-center">
              <SpeakButton text={w.word} pinyin={w.pinyin} size="lg" />
            </div>
          </>
        ) : (
          <>
            <p className="text-sm text-muted">Write or say the Chinese for:</p>
            <p className="text-xl font-medium" data-testid="card-front">
              {w.meaning}
            </p>
            {w.pos && <p className="text-sm text-muted">{posInEnglish(w.pos)}</p>}
            {!shown &&
              (hint ? (
                <p className="text-lg text-rose">{w.display}</p>
              ) : (
                <button type="button" className="btn-ghost" onClick={() => setHint(true)}>
                  Show pinyin hint
                </button>
              ))}
          </>
        )}

        {shown ? (
          <div className="space-y-3 border-t border-line pt-4" data-testid="card-back">
            {card.direction === 'recall' && (
              <div className="flex items-center justify-center gap-3">
                <p className="han text-6xl" lang="zh-CN">
                  {w.word}
                </p>
                {/* On Recall cards the sound would give the answer away, so it's only on the back. */}
                <SpeakButton text={w.word} pinyin={w.pinyin} />
              </div>
            )}
            <p className="text-2xl font-medium text-rose">{w.display}</p>
            {card.direction === 'recognise' && <p className="text-lg">{w.meaning}</p>}
            <p className="text-xs text-muted">
              Official word #{w.n} · HSK {w.level}
              {w.pos && ` · ${posInEnglish(w.pos)}`}
            </p>
            {[...w.word].length > 1 && (
              <ul className="mx-auto grid max-w-md gap-1 text-left text-sm">
                {[...w.word].map((c, i) => {
                  const m = CHAR_MEANINGS[c]?.meaning ?? characterSense(dict, c, w.syllables[i])?.meaning;
                  return (
                    <li key={`${c}-${i}`} className="flex gap-2">
                      <span className="han text-lg" lang="zh-CN">
                        {c}
                      </span>
                      <span className="text-rose">{w.syllables[i]}</span>
                      <span className="truncate text-muted">{m}</span>
                    </li>
                  );
                })}
              </ul>
            )}
            <p className="flex justify-center gap-4 text-sm">
              <a className="text-rose hover:underline" href={href({ name: 'words', word: String(w.n) })}>
                Write it
              </a>
              <a className="text-rose hover:underline" href={href({ name: 'entry', word: w.word })}>
                Dictionary
              </a>
            </p>
          </div>
        ) : (
          <button type="button" className="btn-primary w-full" onClick={() => setShown(true)} data-testid="show-answer">
            Show answer <span className="hidden text-xs opacity-70 md:inline">(Space)</span>
          </button>
        )}
      </section>

      {shown && (
        <div className="mx-auto grid max-w-xl grid-cols-4 gap-2" role="group" aria-label="How did it go?">
          {GRADES.map((g) => (
            <button
              title={g.explain}
              key={g.grade}
              type="button"
              className={`flex min-h-16 flex-col items-center justify-center rounded-2xl border bg-card px-2 py-2 text-sm transition ${g.style}`}
              onClick={() => void grade(g.grade)}
              data-testid={`grade-${g.grade}`}
            >
              <span className="font-medium">{g.label}</span>
              <span className="text-[11px] leading-tight text-muted">{g.short}</span>
              <span className="text-xs font-medium text-rose">{previews[g.grade]}</span>
              <span className="hidden text-[10px] text-muted md:block">key {g.key}</span>
            </button>
          ))}
        </div>
      )}
      {shown && (
        <div className="mx-auto max-w-xl">
          <GradeHelp examDate={examDate} />
        </div>
      )}
    </div>
  );
}
