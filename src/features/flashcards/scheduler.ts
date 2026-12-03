// Spaced-repetition scheduling for flashcards, in the style of SM-2 as used by Anki.
// See docs/research-flashcards.md for why this method and these numbers.

export type Grade = 'again' | 'hard' | 'good' | 'easy';
export type Direction = 'recognise' | 'recall';

export interface Card {
  /** "<official word number>-<direction>", e.g. "248-recognise". */
  id: string;
  n: number;
  direction: Direction;
  state: 'new' | 'learning' | 'review' | 'relearning';
  /** Index into the learning steps while learning or relearning. */
  step: number;
  /** Days between reviews once in review. */
  interval: number;
  ease: number;
  /** When the card is next due (ms since epoch). 0 for new cards. */
  due: number;
  reps: number;
  lapses: number;
  /** When the card was first seen (ms), for the daily new-card limit. */
  introduced?: number;
  lastReviewed?: number;
}

const MIN = 60_000;
const DAY = 86_400_000;
export const LEARNING_STEPS = [1 * MIN, 10 * MIN];
export const RELEARNING_STEPS = [10 * MIN];
export const GRADUATING_INTERVAL = 1;
export const EASY_INTERVAL = 4;
export const START_EASE = 2.5;
export const MIN_EASE = 1.3;

export function newCard(n: number, direction: Direction): Card {
  return { id: `${n}-${direction}`, n, direction, state: 'new', step: 0, interval: 0, ease: START_EASE, due: 0, reps: 0, lapses: 0 };
}

/** Start of the local day (midnight), so "1 day" means "tomorrow", whatever the time now. */
export function startOfDay(t: number): number {
  const d = new Date(t);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

/** Due time for a gap of `days` days: the start of that day, so reviews are ready in the morning. */
function dueInDays(now: number, days: number): number {
  return startOfDay(now) + Math.round(days) * DAY;
}

export interface ScheduleOptions {
  /** Exam date (YYYY-MM-DD). Gaps are capped so cards come back at least once before it. */
  examDate?: string;
}

/** Longest gap allowed so the card is due no later than the day before the exam. */
function examCap(now: number, examDate?: string): number {
  if (!examDate) return Infinity;
  const exam = new Date(`${examDate}T00:00:00`).getTime();
  const daysLeft = Math.round((exam - startOfDay(now)) / DAY);
  // Only while the exam is still ahead (at least two days away): then the latest useful review is the day before.
  return daysLeft >= 2 ? daysLeft - 1 : Infinity;
}

function clampInterval(days: number, now: number, opts: ScheduleOptions): number {
  return Math.max(1, Math.min(days, examCap(now, opts.examDate)));
}

/** The card after answering with `grade` at time `now`. Never changes the input. */
export function review(card: Card, grade: Grade, now: number, opts: ScheduleOptions = {}): Card {
  const c: Card = { ...card, reps: card.reps + 1, lastReviewed: now, introduced: card.introduced ?? now };

  if (card.state === 'new' || card.state === 'learning') {
    const step = card.state === 'new' ? 0 : card.step;
    if (grade === 'easy') return graduate(c, EASY_INTERVAL, now, opts);
    if (grade === 'again') return { ...c, state: 'learning', step: 0, due: now + LEARNING_STEPS[0] };
    if (grade === 'hard') {
      // Repeat the current step, a little later: halfway to the next step on the first step.
      const delay = step === 0 && LEARNING_STEPS.length > 1 ? (LEARNING_STEPS[0] + LEARNING_STEPS[1]) / 2 : LEARNING_STEPS[step];
      return { ...c, state: 'learning', step, due: now + delay };
    }
    // good
    const next = step + 1;
    if (next >= LEARNING_STEPS.length) return graduate(c, GRADUATING_INTERVAL, now, opts);
    return { ...c, state: 'learning', step: next, due: now + LEARNING_STEPS[next] };
  }

  if (card.state === 'relearning') {
    if (grade === 'again') return { ...c, step: 0, due: now + RELEARNING_STEPS[0] };
    if (grade === 'hard') return { ...c, due: now + RELEARNING_STEPS[card.step] };
    const interval = clampInterval(grade === 'easy' ? card.interval + 1 : card.interval, now, opts);
    return { ...c, state: 'review', step: 0, interval, due: dueInDays(now, interval) };
  }

  // review
  if (grade === 'again') {
    const ease = Math.max(MIN_EASE, card.ease - 0.2);
    return { ...c, state: 'relearning', step: 0, ease, lapses: card.lapses + 1, interval: 1, due: now + RELEARNING_STEPS[0] };
  }
  let ease = card.ease;
  let days: number;
  if (grade === 'hard') {
    ease = Math.max(MIN_EASE, ease - 0.15);
    days = card.interval * 1.2;
  } else if (grade === 'good') {
    days = card.interval * ease;
  } else {
    ease = ease + 0.15;
    days = card.interval * card.ease * 1.3;
  }
  // Always at least one day more than before (except Hard), so "Good" really moves the card on.
  if (grade !== 'hard') days = Math.max(days, card.interval + 1);
  const interval = clampInterval(Math.round(days), now, opts);
  return { ...c, ease, interval, due: dueInDays(now, interval) };
}

function graduate(c: Card, days: number, now: number, opts: ScheduleOptions): Card {
  const interval = clampInterval(days, now, opts);
  return { ...c, state: 'review', step: 0, interval, due: dueInDays(now, interval) };
}

/** "1 min", "10 min", "1 day", "3 days", "2 mo" — when the card would come back after each grade. */
export function describeDelay(ms: number): string {
  if (ms < 60 * MIN) return `${Math.max(1, Math.round(ms / MIN))} min`;
  if (ms < DAY) return `${Math.round(ms / (60 * MIN))} h`;
  const days = Math.round(ms / DAY);
  if (days < 31) return `${days} day${days === 1 ? '' : 's'}`;
  const months = Math.round(days / 30);
  return `${months} mo`;
}

/** Previews the next due time for each grade (for the button labels). */
export function previewGrades(card: Card, now: number, opts: ScheduleOptions = {}): Record<Grade, string> {
  const out = {} as Record<Grade, string>;
  for (const g of ['again', 'hard', 'good', 'easy'] as Grade[]) {
    const next = review(card, g, now, opts);
    out[g] = next.state === 'review' ? describeDelay(Math.max(DAY, next.due - startOfDay(now))) : describeDelay(next.due - now);
  }
  return out;
}

export interface Queue {
  /** Cards to show now, in order. */
  now: Card[];
  /** New cards that may still be introduced today. */
  newLeft: number;
}

/**
 * Picks what to study: cards due now (learning first, then reviews, oldest due first), then new
 * cards up to today's limit. A word's Recall card is offered from the day after its Recognise card is learned.
 */
/**
 * A number that looks random but is always the same for the same inputs (a 32-bit integer hash).
 * Used to shuffle cards without the order jumping around every time the queue is rebuilt.
 */
export function shuffleKey(value: number, seed: number): number {
  let h = (value ^ seed) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b) >>> 0;
  return (h ^ (h >>> 16)) >>> 0;
}

/** Number of whole days since 1970, so the review order changes each day. */
const dayNumber = (t: number) => Math.floor(startOfDay(t) / DAY);
const idValue = (c: Card) => c.n * 2 + (c.direction === 'recall' ? 1 : 0);

export function buildQueue(
  all: Card[],
  words: number[],
  now: number,
  newPerDay: number,
  /** Each device's own shuffle (saved in settings). New words come in a random but fixed order. */
  seed = 0,
): Queue {
  const byId = new Map(all.map((c) => [c.id, c]));
  const today = startOfDay(now);
  const introducedToday = all.filter((c) => c.introduced !== undefined && c.introduced >= today).length;
  const newLeft = Math.max(0, newPerDay - introducedToday);

  const inDeck = new Set(words);
  // Cards in their learning steps first (by when they're due); reviews in a shuffled order that
  // changes each day, so the same words don't always come up together.
  const daySeed = seed ^ dayNumber(now);
  const due = all
    .filter((c) => inDeck.has(c.n) && c.state !== 'new' && c.due <= now)
    .sort(
      (a, b) =>
        (a.state === 'review' ? 1 : 0) - (b.state === 'review' ? 1 : 0) ||
        (a.state === 'review' ? shuffleKey(idValue(a), daySeed) - shuffleKey(idValue(b), daySeed) : a.due - b.due),
    );

  // New words in a random order (fixed per device, so the queue doesn't jump when it's rebuilt),
  // never alphabetical. Recall cards first, for words whose Recognise card was learned on an earlier
  // day (never the same day, so the answer isn't still fresh), then brand-new words.
  const order = [...words].sort((a, b) => shuffleKey(a, seed) - shuffleKey(b, seed) || a - b);
  const fresh: Card[] = [];
  for (const n of order) {
    if (fresh.length >= newLeft) break;
    const rec = byId.get(`${n}-recognise`);
    const call = byId.get(`${n}-recall`);
    if (rec?.state === 'review' && (rec.introduced ?? now) < today && (!call || call.state === 'new')) fresh.push(call ?? newCard(n, 'recall'));
  }
  for (const n of order) {
    if (fresh.length >= newLeft) break;
    const rec = byId.get(`${n}-recognise`);
    if (!rec || rec.state === 'new') fresh.push(rec ?? newCard(n, 'recognise'));
  }
  // Mix new cards in among reviews (one new after every three reviews) rather than all at the end.
  const out: Card[] = [];
  let r = 0;
  let f = 0;
  while (r < due.length || f < fresh.length) {
    for (let k = 0; k < 3 && r < due.length; k++) out.push(due[r++]);
    if (f < fresh.length) out.push(fresh[f++]);
  }
  return { now: out, newLeft };
}

/** When the next card becomes due after now (ms), or undefined if none is scheduled. */
export function nextDue(all: Card[], words: number[], now: number): number | undefined {
  const inDeck = new Set(words);
  const times = all.filter((c) => inDeck.has(c.n) && c.state !== 'new' && c.due > now).map((c) => c.due);
  return times.length ? Math.min(...times) : undefined;
}
