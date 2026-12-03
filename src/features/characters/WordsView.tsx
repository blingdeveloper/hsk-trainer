import { useCallback, useEffect, useMemo, useState } from 'react';
import PageHeader from '../../ui/PageHeader';
import LevelSwitch from '../../ui/LevelSwitch';
import { db, recordWritingQuiz, type WritingProgress } from '../../db/db';
import { href } from '../../lib/router';
import { useLevel } from '../../lib/useSettings';
import { useWide, useWindowWidth } from '../../lib/useWide';
import { loadWritingChars } from '../../content/writingChars';
import { CHAR_MEANINGS } from '../../content/charMeanings';
import { writingWords, type WritingWord } from '../../content/writingWords';
import { useDictionary } from '../dictionary/useDictionary';
import WritingQuiz, { type QuizMode } from './WritingQuiz';
import { ModeTabs, quizSize, STATUS_STYLE, statusOf, type Status } from './CharactersView';
import CharsWordsTabs from './CharsWordsTabs';

/** A word's status from its characters: learned when all are learned, new when none has been practised. */
function wordStatus(word: string, progress: Map<string, WritingProgress>): Status {
  const statuses = [...word].map((c) => statusOf(progress.get(c)));
  if (statuses.every((s) => s === 'learned')) return 'learned';
  return statuses.every((s) => s === 'new') ? 'new' : 'practising';
}

export function useWritingWords() {
  const lvl = useLevel();
  const { dict, error } = useDictionary();
  const [chars, setChars] = useState<string[]>([]);
  useEffect(() => {
    loadWritingChars(lvl.id).then(setChars);
  }, [lvl.id]);
  const words = useMemo(() => (dict && chars.length ? writingWords(dict, lvl.id, chars) : null), [dict, chars, lvl.id]);
  return { words, error };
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

export default function WordsView({ word }: { word?: string }) {
  const { words, error } = useWritingWords();
  const { progress, refresh } = useProgress();
  const lvl = useLevel();

  if (error) return <p className="text-bad">{error}</p>;
  if (!words) return <p className="text-muted">Loading words…</p>;

  if (word) {
    const i = words.findIndex((w) => w.word === word);
    if (i < 0) {
      return (
        <div className="space-y-3">
          <a href={href({ name: 'words' })} className="text-sm text-rose hover:underline">
            ← All words
          </a>
          <p className="card text-muted" data-testid="word-not-found">
            {word} isn't in the {lvl.name} word list for writing practice.
          </p>
        </div>
      );
    }
    return <WordPractice key={word} item={words[i]} next={words[(i + 1) % words.length]} progress={progress} onRecorded={refresh} />;
  }

  const learned = words.filter((w) => wordStatus(w.word, progress) === 'learned').length;
  return (
    <div className="space-y-4">
      <PageHeader han="词语 · cíyǔ" title={`${lvl.name} words to write`} actions={<LevelSwitch />}>
        <p className="text-sm text-muted">
          Most characters are used inside words, and the exam's writing part asks for a character inside a word. These are the {words.length} {lvl.name}{' '}
          words made only of characters on the official writing list. Write each one character by character, and check what each character means on
          its own. Progress counts towards each character.
        </p>
      </PageHeader>
      <CharsWordsTabs current="words" />
      <p className="text-sm text-muted" data-testid="words-summary">
        <strong className="text-ink">{learned}</strong> of {words.length} words have all their characters learned.
      </p>
      <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3" aria-label="Words to write">
        {words.map((w) => {
          const s = wordStatus(w.word, progress);
          return (
            <li key={w.word}>
              <a
                href={href({ name: 'words', word: w.word })}
                data-status={s}
                className={`block rounded-2xl border px-4 py-3 transition hover:-translate-y-0.5 hover:border-rose ${STATUS_STYLE[s]}`}
              >
                <span className="han text-2xl" lang="zh-CN">
                  {w.word}
                </span>{' '}
                <span className="text-rose">{w.pinyin}</span>
                <span className="block truncate text-sm text-muted">{w.meaning}</span>
              </a>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function WordPractice({ item, next, progress, onRecorded }: { item: WritingWord; next: WritingWord; progress: Map<string, WritingProgress>; onRecorded: () => void }) {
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
            <h1 className="han text-5xl" lang="zh-CN" data-testid="word-headword">
              {item.word}
            </h1>
            <p className="mt-1">
              <span className="text-lg font-medium text-rose">{item.pinyin}</span> <span className="text-muted">{item.meaning}</span>
            </p>
          </div>
          <a href={href({ name: 'entry', word: item.word })} className="text-sm text-rose hover:underline">
            Dictionary entry →
          </a>
        </div>

        <div>
          <h2 className="text-sm font-medium">Each character on its own</h2>
          <ul className="mt-2 grid gap-2 sm:grid-cols-2" data-testid="word-characters">
            {chars.map((c, i) => {
              const m = CHAR_MEANINGS[c];
              const s = statusOf(progress.get(c));
              return (
                <li key={`${c}-${i}`}>
                  <a
                    href={href({ name: 'characters', char: c })}
                    className={`flex items-start gap-3 rounded-2xl border px-3 py-2 transition hover:border-rose ${STATUS_STYLE[s]}`}
                    data-testid="word-character"
                  >
                    <span className="han text-3xl" lang="zh-CN">
                      {c}
                    </span>
                    <span className="min-w-0 text-sm">
                      <span className="font-medium text-rose">{item.syllables[i]}</span>
                      {m && !m.pinyin.split(' / ').includes(item.syllables[i]) ? (
                        <span className="text-muted" data-testid="own-reading">
                          {' '}
                          in this word · {m.pinyin} on its own
                        </span>
                      ) : (
                        m && m.pinyin.split(' / ').length > 1 && <span className="text-muted"> (also {m.pinyin})</span>
                      )}
                      <span className="block text-muted">{m?.meaning ?? ''}</span>
                      <span className="text-xs text-muted">{s}</span>
                    </span>
                  </a>
                </li>
              );
            })}
          </ul>
        </div>

        <ModeTabs mode={mode} setMode={(m) => restart(m)} />

        <div className="flex flex-col items-center gap-3">
          <p className="flex items-center gap-2" aria-label="Characters written" data-testid="word-progress">
            {chars.map((c, i) => (
              <span
                key={`${c}-${i}`}
                lang="zh-CN"
                className={`han flex h-12 w-12 items-center justify-center rounded-xl border text-2xl ${
                  i === index ? 'border-rose bg-blush' : results[i] !== null ? (results[i]! <= 1 ? 'border-good/40 bg-sage' : 'border-bad/30 bg-bad/10') : 'border-line text-muted'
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
                <a href={href({ name: 'words', word: next.word })} className="btn-primary">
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

/** Words to practise that contain a character, for the character's own page. */
export function WordsWithChar({ char }: { char: string }) {
  const { words } = useWritingWords();
  const list = words?.filter((w) => w.word.includes(char)) ?? [];
  if (!list.length) return null;
  return (
    <section className="card space-y-2" data-testid="words-with-char">
      <h2 className="font-display text-lg font-semibold">
        Practise{' '}
        <span className="han" lang="zh-CN">
          {char}
        </span>{' '}
        in words
      </h2>
      <ul className="flex flex-wrap gap-2">
        {list.map((w) => (
          <li key={w.word}>
            <a href={href({ name: 'words', word: w.word })} className="block rounded-2xl border border-line px-3 py-2 transition hover:border-rose hover:bg-blush">
              <span className="han text-xl" lang="zh-CN">
                {w.word}
              </span>{' '}
              <span className="text-sm text-rose">{w.pinyin}</span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
