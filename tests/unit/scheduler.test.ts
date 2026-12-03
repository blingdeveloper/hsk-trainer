import { describe, expect, it } from 'vitest';
import { buildQueue, describeDelay, newCard, previewGrades, review, startOfDay, type Card } from '../../src/features/flashcards/scheduler';

const MIN = 60_000;
const DAY = 86_400_000;
const T0 = new Date('2026-11-01T09:00:00').getTime();
const daysAfter = (c: Card, from: number) => Math.round((c.due - startOfDay(from)) / DAY);

describe('learning a new card', () => {
  it('Good goes 1 min → 10 min → 1 day', () => {
    let c = review(newCard(1, 'recognise'), 'good', T0);
    expect(c).toMatchObject({ state: 'learning', step: 1, due: T0 + 10 * MIN });
    c = review(c, 'good', T0 + 10 * MIN);
    expect(c.state).toBe('review');
    expect(c.interval).toBe(1);
    expect(daysAfter(c, T0)).toBe(1);
  });

  it('Again restarts at 1 minute; Easy jumps to 4 days', () => {
    expect(review(newCard(1, 'recognise'), 'again', T0).due).toBe(T0 + MIN);
    const easy = review(newCard(1, 'recognise'), 'easy', T0);
    expect(easy).toMatchObject({ state: 'review', interval: 4 });
  });

  it('records when a card was first studied (for the daily limit)', () => {
    expect(review(newCard(1, 'recognise'), 'good', T0).introduced).toBe(T0);
  });
});

describe('reviews', () => {
  const learned = (interval: number, ease = 2.5): Card => ({ ...newCard(1, 'recognise'), state: 'review', interval, ease, due: T0 });

  it('Good multiplies the gap by the ease; Hard by 1.2; Easy by ease × 1.3', () => {
    expect(review(learned(10), 'good', T0).interval).toBe(25);
    expect(review(learned(10), 'hard', T0)).toMatchObject({ interval: 12, ease: 2.35 });
    expect(review(learned(10), 'easy', T0)).toMatchObject({ interval: 33, ease: 2.65 });
  });

  it('Good always moves a card on by at least a day', () => {
    expect(review(learned(1, 1.3), 'good', T0).interval).toBe(2);
  });

  it('Again is a lapse: relearn in 10 minutes, lower ease, then back to 1 day', () => {
    const lapse = review(learned(20), 'again', T0);
    expect(lapse).toMatchObject({ state: 'relearning', ease: 2.3, lapses: 1, due: T0 + 10 * MIN });
    const back = review(lapse, 'good', T0 + 10 * MIN);
    expect(back).toMatchObject({ state: 'review', interval: 1 });
  });

  it('ease never drops below 1.3', () => {
    let c = learned(5, 1.35);
    c = review(c, 'again', T0);
    expect(c.ease).toBe(1.3);
  });
});

describe('the exam date', () => {
  it('caps gaps so every card comes back by the day before the exam', () => {
    const c: Card = { ...newCard(1, 'recognise'), state: 'review', interval: 30, ease: 2.5, due: T0 };
    // Exam in 12 days: the longest gap is 11 days.
    const next = review(c, 'good', T0, { examDate: '2026-11-13' });
    expect(next.interval).toBe(11);
    expect(new Date(next.due).toDateString()).toBe(new Date('2026-11-12T00:00:00').toDateString());
  });

  it('has no effect once the exam has passed', () => {
    const c: Card = { ...newCard(1, 'recognise'), state: 'review', interval: 10, ease: 2.5, due: T0 };
    expect(review(c, 'good', T0, { examDate: '2026-10-01' }).interval).toBe(25);
  });
});

describe('what to study', () => {
  const words = Array.from({ length: 30 }, (_, i) => i + 1);

  it('offers new words up to the daily limit, counting ones already started today', () => {
    expect(buildQueue([], words, T0, 10).now).toHaveLength(10);
    const startedToday = [1, 2, 3].map((n) => review(newCard(n, 'recognise'), 'good', T0 - MIN));
    const q = buildQueue(startedToday, words, T0, 10);
    expect(q.newLeft).toBe(7);
    expect(q.now.every((c) => c.direction === 'recognise')).toBe(true);
  });

  it('puts due cards first, learning before reviews, and new words in among them', () => {
    const due = [5, 6, 7, 8].map((n): Card => ({ ...newCard(n, 'recognise'), state: 'review', interval: 3, due: T0 - DAY, introduced: T0 - 5 * DAY }));
    const learning: Card = { ...newCard(9, 'recognise'), state: 'learning', step: 1, due: T0 - MIN, introduced: T0 - 6 * DAY };
    const q = buildQueue([...due, learning], words, T0, 2);
    expect(q.now[0].id).toBe('9-recognise');
    expect(q.now.map((c) => c.state)).toEqual(['learning', 'review', 'review', 'new', 'review', 'review', 'new']);
  });

  it("only offers a word's Recall card once its Recognise card has been learned", () => {
    const learning = review(newCard(1, 'recognise'), 'good', T0 - DAY);
    expect(buildQueue([learning], [1], T0, 10).now.some((c) => c.direction === 'recall')).toBe(false);
    const learned: Card = { ...newCard(1, 'recognise'), state: 'review', interval: 3, due: T0 + 2 * DAY, introduced: T0 - 3 * DAY };
    expect(buildQueue([learned], [1], T0, 10).now.map((c) => c.id)).toEqual(['1-recall']);
    // Not on the same day it was learned, even if graded Easy.
    const today = review(newCard(1, 'recognise'), 'easy', T0 - MIN);
    expect(buildQueue([today], [1], T0, 10).now).toHaveLength(0);
  });

  it('recall cards for learned words come before brand-new words', () => {
    const learned: Card = { ...newCard(20, 'recognise'), state: 'review', interval: 3, due: T0 + DAY, introduced: T0 - 3 * DAY };
    const q = buildQueue([learned], words, T0, 2).now;
    expect(q.map((c) => c.direction)).toEqual(['recall', 'recognise']);
    expect(q[0].id).toBe('20-recall');
  });

  it('ignores cards outside the chosen deck', () => {
    const other: Card = { ...newCard(400, 'recognise'), state: 'review', interval: 1, due: T0 - DAY, introduced: T0 - 2 * DAY };
    expect(buildQueue([other], [1, 2], T0, 0).now).toHaveLength(0);
  });
});

describe('random order', () => {
  const all500 = Array.from({ length: 500 }, (_, i) => i + 1);
  const firstNew = (seed: number, count = 20) => buildQueue([], all500, T0, count, seed).now.map((c) => c.n);

  it('new words are shuffled, not in list (alphabetical) order', () => {
    const picked = firstNew(12345);
    expect(picked).not.toEqual([...picked].sort((a, b) => a - b));
    expect(new Set(picked).size).toBe(20);
    // Spread across the whole list, not bunched at the start (A words).
    expect(Math.max(...picked)).toBeGreaterThan(250);
  });

  it('the same device always gets the same order, so the queue does not jump when rebuilt', () => {
    expect(firstNew(12345)).toEqual(firstNew(12345));
    expect(buildQueue([], all500, T0 + 5 * 60_000, 20, 12345).now.map((c) => c.n)).toEqual(firstNew(12345));
  });

  it('different devices get different orders', () => {
    expect(firstNew(1)).not.toEqual(firstNew(2));
  });

  it('due reviews are shuffled, differently each day', () => {
    const reviews = Array.from({ length: 30 }, (_, i): Card => ({ ...newCard(i + 1, 'recognise'), state: 'review', interval: 2, due: T0 - DAY, introduced: T0 - 9 * DAY }));
    const order = (t: number) => buildQueue(reviews, all500, t, 0, 7).now.map((c) => c.n);
    const today = order(T0);
    expect(today).not.toEqual([...today].sort((a, b) => a - b));
    expect(order(T0 + DAY)).not.toEqual(today);
  });
});

describe('labels', () => {
  it('describe delays in plain words', () => {
    expect(describeDelay(MIN)).toBe('1 min');
    expect(describeDelay(10 * MIN)).toBe('10 min');
    expect(describeDelay(DAY)).toBe('1 day');
    expect(describeDelay(4 * DAY)).toBe('4 days');
  });

  it('preview each grade for a new card', () => {
    expect(previewGrades(newCard(1, 'recognise'), T0)).toEqual({ again: '1 min', hard: '6 min', good: '10 min', easy: '4 days' });
  });
});
