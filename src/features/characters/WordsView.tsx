import { useCallback, useEffect, useMemo, useState } from 'react';
import PageHeader from '../../ui/PageHeader';
import LevelSwitch from '../../ui/LevelSwitch';
import { db, recordWritingQuiz, type WritingProgress } from '../../db/db';
import { href } from '../../lib/router';
import { useLevel } from '../../lib/useSettings';
import { useWide, useWindowWidth } from '../../lib/useWide';
import { loadAllWritingChars, loadOfficialWords, type OfficialWord } from '../../content/writingChars';
import { CHAR_MEANINGS } from '../../content/charMeanings';
import { characterSense, officialWritingWords, posInEnglish, type WritingWord } from '../../content/writingWords';
import type { Dictionary } from '../dictionary/dictionary';
import { useDictionary } from '../dictionary/useDictionary';
import WritingQuiz, { type QuizMode } from './WritingQuiz';
import { ModeTabs, quizSize, STATUS_STYLE, statusOf, type Status } from './CharactersView';
import CharsWordsTabs from './CharsWordsTabs';
import SpeakButton from '../../ui/SpeakButton';

const toneless = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-zü]/g, '');

/** A word's status from its characters: learned when all are learned, new when none has been practised. */
function wordStatus(word: string, progress: Map<string, WritingProgress>): Status {
  const statuses = [...word].map((c) => statusOf(progress.get(c)));
  if (statuses.every((s) => s === 'learned')) return 'learned';
  return statuses.every((s) => s === 'new') ? 'new' : 'practising';
}

/** The official word list for the level you're studying, with readings and meanings. */
export function useOfficialWords() {
  const lvl = useLevel();
  const { dict, error } = useDictionary();
  const [raw, setRaw] = useState<OfficialWord[] | null>(null);
  const [writing, setWriting] = useState<Set<string>>(new Set());
  useEffect(() => {
    loadOfficialWords(lvl.id).then(setRaw);
    loadAllWritingChars().then((c) => setWriting(new Set(c)));
  }, [lvl.id]);
  const words = useMemo(() => (dict && raw ? officialWritingWords(dict, raw) : null), [dict, raw]);
  return { words, writing, dict, error };
}

function useProgress() {
  const [progress, setProgress] = useState(new Map<string, WritingProgress>());
  const refresh = useCallback(async () => {
    const rows = await db.writing.toArray();
    setProgress(new Map(rows.map((r) => [r.char, r])));
  }, []);
  useEffect(() => {
    void refresh();
  }, [refresh]);
  return { progress, refresh };
}

const wordHref = (w: OfficialWord) => href({ name: 'words', word: String(w.n) });
const senseMark = (w: OfficialWord) => (w.sense ? (['', '¹', '²', '³'][w.sense] ?? '') : '');

type Filter = 'all' | 1 | 2;

export default function WordsView({ word }: { word?: string }) {
  const { words, writing, dict, error } = useOfficialWords();
  const { progress, refresh } = useProgress();
  const lvl = useLevel();
  const [filter, setFilter] = useState<Filter>('all');
  const [query, setQuery] = useState('');

  if (error) return <p className="text-bad">{error}</p>;
  if (!words || !dict) return <p className="text-muted">Loading words…</p>;

  if (word) {
    // Words are identified by their official number (#1–#500); a plain word also works.
    const i = /^\d+$/.test(word) ? words.findIndex((w) => w.n === Number(word)) : words.findIndex((w) => w.word === word);
    if (i < 0) {
      return (
        <div className="space-y-3">
          <a href={href({ name: 'words' })} className="text-sm text-rose hover:underline">
            ← All words
          </a>
          <p className="card text-muted" data-testid="word-not-found">
            {word} isn't on the official {lvl.name} word list.
          </p>
        </div>
      );
    }
    return (
      <WordPractice
        key={words[i].n}
        item={words[i]}
        next={words[(i + 1) % words.length]}
        dict={dict}
        writing={writing}
        progress={progress}
        onRecorded={refresh}
      />
    );
  }

  const q = query.trim();
  const shown = words.filter(
    (w) =>
      (filter === 'all' || w.level === filter) &&
      (!q || w.word.includes(q) || (toneless(q) !== '' && toneless(w.pinyin).includes(toneless(q))) || w.meaning.toLowerCase().includes(q.toLowerCase())),
  );
  const learned = words.filter((w) => wordStatus(w.word, progress) === 'learned').length;

  return (
    <div className="space-y-4">
      <PageHeader han="词语 · cíyǔ" title={`${lvl.name} words`} actions={<LevelSwitch />}>
        <p className="text-sm text-muted">
          Every word on the official HSK 3.0 word list (syllabus 2025-11):{' '}
          {lvl.id === 1
            ? 'the 300 HSK 1 words, numbered 1–300.'
            : 'the 300 HSK 1 words (1–300) and the 200 HSK 2 words (301–500), since the HSK 2 exam includes HSK 1 words.'}{' '}
          Write any word character by character and check what each character means on its own. Writing a character counts towards its progress.
        </p>
        <p className="mt-1 text-sm text-muted">🔊 plays the word in its syllabus reading: a native speaker’s recording where one passed the checks, otherwise a computer voice. Its label says which.</p>
      </PageHeader>
      <CharsWordsTabs current="words" />

      <div className="flex flex-wrap items-center gap-2">
        {lvl.id === 2 && (
          <div className="flex gap-1 rounded-full bg-paper p-1" role="radiogroup" aria-label="Which words">
            {(
              [
                ['all', `All ${words.length}`],
                [1, 'HSK 1 (1–300)'],
                [2, 'HSK 2 (301–500)'],
              ] as [Filter, string][]
            ).map(([f, label]) => (
              <button
                key={String(f)}
                type="button"
                role="radio"
                aria-checked={filter === f}
                onClick={() => setFilter(f)}
                className={`min-h-11 rounded-full px-3 text-sm transition ${filter === f ? 'bg-card font-medium shadow-[var(--shadow-soft)]' : 'text-muted hover:text-ink'}`}
              >
                {label}
              </button>
            ))}
          </div>
        )}
        <input
          type="search"
          className="min-h-11 min-w-0 flex-1 rounded-2xl border border-line bg-card px-4 text-ink sm:max-w-xs"
          placeholder="Find a word: 学生, xuesheng, student"
          aria-label="Find a word"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          data-testid="words-filter"
        />
      </div>

      <p className="text-sm text-muted" data-testid="words-summary">
        Showing {shown.length} of {words.length} words · <strong className="text-ink">{learned}</strong> have all their characters learned.
      </p>
      <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3" aria-label="Words to write">
        {shown.map((w) => {
          const s = wordStatus(w.word, progress);
          return (
            <li key={w.n}>
              <a href={wordHref(w)} data-status={s} className={`block rounded-2xl border px-4 py-3 transition hover:-translate-y-0.5 hover:border-rose ${STATUS_STYLE[s]}`}>
                <span className="float-right flex items-center gap-2 text-xs text-muted">
                  #{w.n}
                  <SpeakButton text={w.word} pinyin={w.pinyin} size="sm" />
                </span>
                <span className="han text-2xl" lang="zh-CN">
                  {w.word}
                  {senseMark(w)}
                </span>{' '}
                <span className="text-rose">{w.display}</span>
                <span className="block truncate text-sm text-muted">{w.meaning}</span>
              </a>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function WordPractice({
  item,
  next,
  dict,
  writing,
  progress,
  onRecorded,
}: {
  item: WritingWord;
  next: WritingWord;
  dict: Dictionary;
  writing: Set<string>;
  progress: Map<string, WritingProgress>;
  onRecorded: () => void;
}) {
  const chars = [...item.word];
  const [mode, setMode] = useState<QuizMode>('trace');
  const [index, setIndex] = useState(0);
  const [results, setResults] = useState<(number | null)[]>(() => chars.map(() => null));
  const [round, setRound] = useState(0);
  const wide = useWide();
  const width = useWindowWidth();
  const finished = index >= chars.length;

  function restart(newMode = mode) {
    setMode(newMode);
    setIndex(0);
    setResults(chars.map(() => null));
    setRound((r) => r + 1);
  }

  return (
    <div className="space-y-4">
      <a href={href({ name: 'words' })} className="text-sm text-rose hover:underline">
        ← All words
      </a>
      <section className="card space-y-4 md:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-xs text-muted" data-testid="word-official">
              Official word #{item.n} · HSK {item.level}
              {item.pos && ` · ${posInEnglish(item.pos)}`}
            </p>
            <div className="flex items-center gap-3">
              <h1 className="han text-5xl" lang="zh-CN" data-testid="word-headword">
                {item.word}
              </h1>
              <SpeakButton text={item.word} pinyin={item.pinyin} />
            </div>
            <p className="mt-1">
              <span className="text-lg font-medium text-rose">{item.display}</span> <span className="text-muted">{item.meaning}</span>
            </p>
            {item.pinyin.includes('/') && <p className="text-sm text-muted">The syllabus gives two readings: {item.pinyin}.</p>}
          </div>
          <a href={href({ name: 'entry', word: item.word })} className="text-sm text-rose hover:underline">
            Dictionary entry →
          </a>
        </div>

        <div>
          <h2 className="text-sm font-medium">Each character on its own</h2>
          <ul className="mt-2 grid gap-2 sm:grid-cols-2" data-testid="word-characters">
            {chars.map((c, i) => {
              const checked = CHAR_MEANINGS[c];
              const sense = checked ? undefined : characterSense(dict, c, item.syllables[i]);
              const own = checked?.pinyin ?? sense?.pinyin ?? '';
              const onList = writing.has(c);
              const s = statusOf(progress.get(c));
              return (
                <li key={`${c}-${i}`}>
                  <a
                    href={onList ? href({ name: 'characters', char: c }) : href({ name: 'entry', word: c })}
                    className={`flex items-start gap-3 rounded-2xl border px-3 py-2 transition hover:border-rose ${STATUS_STYLE[s]}`}
                    data-testid="word-character"
                  >
                    <span className="han text-3xl" lang="zh-CN">
                      {c}
                    </span>
                    <span className="min-w-0 text-sm">
                      <span className="font-medium text-rose">{item.syllables[i]}</span>
                      {own && !own.split(' / ').includes(item.syllables[i]) && (
                        <span className="text-muted" data-testid="own-reading">
                          {' '}
                          in this word · {own} on its own
                        </span>
                      )}
                      <span className="block text-muted">{checked?.meaning ?? sense?.meaning ?? ''}</span>
                      <span className="text-xs text-muted">
                        {onList ? 'On the writing list (书写字)' : 'Reading only: not on the writing list'} · {s}
                        {!checked && sense && ' · dictionary meaning'}
                      </span>
                    </span>
                  </a>
                </li>
              );
            })}
          </ul>
        </div>

        <ModeTabs mode={mode} setMode={(m) => restart(m)} />

        <div className="flex flex-col items-center gap-3">
          <p className="flex flex-wrap items-center justify-center gap-2" aria-label="Characters written" data-testid="word-progress">
            {chars.map((c, i) => (
              <span
                key={`${c}-${i}`}
                lang="zh-CN"
                className={`han flex h-12 w-12 items-center justify-center rounded-xl border text-2xl ${
                  i === index
                    ? 'border-rose bg-blush'
                    : results[i] !== null
                      ? results[i]! <= 1
                        ? 'border-good/40 bg-sage'
                        : 'border-bad/30 bg-bad/10'
                      : 'border-line text-muted'
                }`}
              >
                {i < index || finished ? c : mode === 'memory' ? '？' : c}
              </span>
            ))}
          </p>

          {finished ? (
            <div className="space-y-3 text-center" data-testid="word-done">
              <p className="font-medium text-good">
                ✓ {item.word} written
                {mode !== 'watch' && `, ${results.reduce<number>((n, r) => n + (r ?? 0), 0)} mistakes`}
              </p>
              <div className="flex flex-wrap justify-center gap-2">
                <button type="button" className="btn-secondary" onClick={() => restart()}>
                  Write it again
                </button>
                <a href={wordHref(next)} className="btn-primary">
                  Next word: {next.word} →
                </a>
              </div>
            </div>
          ) : (
            <>
              <p className="text-sm text-muted">
                Character {index + 1} of {chars.length}: <span className="font-medium text-ink">{item.syllables[index]}</span>
                {mode === 'memory' && ' (from memory)'}
              </p>
              <WritingQuiz
                key={`${round}-${index}-${mode}`}
                char={chars[index]}
                mode={mode}
                size={Math.min(quizSize(wide, width), 300)}
                onFinish={async (mistakes) => {
                  if (mode === 'watch') return;
                  await recordWritingQuiz(chars[index], mode, mistakes);
                  setResults((r) => r.map((x, i) => (i === index ? mistakes : x)));
                  onRecorded();
                  setTimeout(() => setIndex((i) => i + 1), 500);
                }}
              />
              <button type="button" className="btn-ghost" onClick={() => setIndex((i) => i + 1)} data-testid="word-next-char">
                {mode === 'watch' ? 'Next character →' : 'Skip this character →'}
              </button>
            </>
          )}
        </div>
      </section>
    </div>
  );
}

/** Official words that contain a character, for the character's own page. */
export function WordsWithChar({ char }: { char: string }) {
  const { words } = useOfficialWords();
  const list = words?.filter((w) => w.word.includes(char)) ?? [];
  if (!list.length) return null;
  return (
    <section className="card space-y-2" data-testid="words-with-char">
      <h2 className="font-display text-lg font-semibold">
        Official words with{' '}
        <span className="han" lang="zh-CN">
          {char}
        </span>
      </h2>
      <ul className="flex flex-wrap gap-2">
        {list.map((w) => (
          <li key={w.n}>
            <a href={wordHref(w)} className="block rounded-2xl border border-line px-3 py-2 transition hover:border-rose hover:bg-blush">
              <span className="han text-xl" lang="zh-CN">
                {w.word}
                {senseMark(w)}
              </span>{' '}
              <span className="text-sm text-rose">{w.display}</span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
