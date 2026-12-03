import { useEffect, useRef, useState } from 'react';
import type { Option, Question, QuestionGroup, Skill } from '../../content/types';
import HandwritingPad from '../handwriting/HandwritingPad';
import type { Paper } from './papers';
import { isCorrect, type Answers } from './scoring';
import { MEDIA, mediaUrlPath } from '../../content/media';
import { assetUrl } from '../../lib/assets';

/** Screen-reader text for an option: its Chinese, or what its picture shows. */
const optionLabel = (o: Option) => (o.image ? `picture of ${MEDIA[o.image]?.alt ?? 'an image'}` : o.text);

const isHan = (c: string) => /\p{Script=Han}/u.test(c);

interface SectionProps {
  paper: Paper;
  skill: Skill;
  answers: Answers;
  locked: Set<string>;
  showFeedback: boolean;
  /** Pinyin above reading questions and options. Writing Part 2 always shows it: it is the prompt. */
  showPinyin?: boolean;
  onAnswer?: (questionId: string, value: string) => void;
  onCheck?: (q: Question) => void;
}

/** All groups of one section. Questions are numbered through the whole paper, like the real exam. */
export function SectionBody({ paper, skill, ...rest }: SectionProps) {
  const groups = paper.groups.filter((g) => g.skill === skill);
  return (
    <div className="space-y-4">
      {groups.map((g) => (
        <GroupBlock key={g.id} group={g} paper={paper} {...rest} />
      ))}
    </div>
  );
}

function GroupBlock({ group, paper, ...rest }: Omit<SectionProps, 'skill'> & { group: QuestionGroup }) {
  const qs = paper.questions.filter((q) => q.groupId === group.id);
  const showPinyin = rest.showPinyin ?? true;
  return (
    <section className="card space-y-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="eyebrow">{group.officialPart}</p>
        <p className="text-sm text-muted">{group.instructions}</p>
      </div>
      {group.options?.some((o) => o.image) ? (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3" aria-label="Pictures" data-testid="picture-options">
          {group.options.map((o) => (
            <li key={o.key} className="relative">
              <img
                src={assetUrl(mediaUrlPath(o.image!))}
                alt={`${o.key}: ${MEDIA[o.image!]?.alt ?? ''}`}
                width={800}
                height={600}
                loading="lazy"
                className="aspect-[4/3] w-full rounded-2xl object-cover"
              />
              <span className="absolute left-2 top-2 flex h-7 w-7 items-center justify-center rounded-full bg-card text-sm font-semibold shadow-[var(--shadow-soft)]" aria-hidden>
                {o.key}
              </span>
            </li>
          ))}
        </ul>
      ) : group.options && (
        <ul className="grid grid-cols-1 gap-2 rounded-2xl bg-paper p-3 sm:grid-cols-2 lg:grid-cols-3">
          {group.options.map((o) => (
            <li key={o.key} className="flex items-baseline gap-2 rounded-xl px-2 py-1">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-card text-xs font-semibold shadow-[var(--shadow-soft)]">{o.key}</span>
              <span>
                <span className="han text-lg" lang="zh-CN">
                  {o.text}
                </span>
                {showPinyin && o.pinyin && <span className="block text-xs text-muted">{o.pinyin}</span>}
              </span>
            </li>
          ))}
        </ul>
      )}
      {group.example && (
        <div className="rounded-2xl bg-blush px-4 py-3" data-testid="group-example">
          <span className="tag bg-card">例如 Example</span>
          <div className="mt-2 flex items-center gap-3">
            <span className="min-w-0 flex-1">
              {showPinyin && group.example.pinyin && <span className="block text-sm text-muted">{group.example.pinyin}</span>}
              <span className="han text-xl" lang="zh-CN">
                {group.example.prompt}
              </span>
            </span>
            <span className="flex shrink-0 items-center gap-2 font-semibold" aria-label={`Answer: ${group.example.answer}`}>
              {group.example.answer}
              {(() => {
                const image = group.options?.find((o) => o.key === group.example!.answer)?.image;
                return image ? <img src={assetUrl(mediaUrlPath(image))} alt="" aria-hidden className="h-8 w-11 rounded-md object-cover" /> : null;
              })()}
            </span>
          </div>
        </div>
      )}
      <ol className="space-y-5">
        {qs.map((q) => (
          <QuestionItem key={q.id} number={paper.questions.indexOf(q) + 1} q={q} options={q.options ?? group.options ?? []} {...rest} />
        ))}
      </ol>
    </section>
  );
}

/**
 * Answer box for Writing Part 2. Works with pinyin keyboards (IMEs): nothing is
 * trimmed while the IME is still composing, and only a Chinese character is kept.
 */
export function CharacterAnswerInput({
  value,
  disabled,
  label,
  onCommit,
}: {
  value: string;
  disabled: boolean;
  label: string;
  onCommit: (char: string) => void;
}) {
  const [draft, setDraft] = useState(value);
  const composing = useRef(false);

  useEffect(() => {
    if (!composing.current) setDraft(value);
  }, [value]);

  function commit(text: string) {
    const han = [...text].filter(isHan);
    if (han.length) {
      const c = han[han.length - 1];
      setDraft(c);
      onCommit(c);
    } else {
      setDraft(text);
      onCommit('');
    }
  }

  const needsHan = draft.trim() !== '' && ![...draft].some(isHan) && !composing.current;

  return (
    <div>
      <input
        aria-label={label}
        lang="zh-CN"
        className="han h-14 w-24 rounded-2xl border border-line bg-card text-center text-3xl"
        value={draft}
        disabled={disabled}
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        onCompositionStart={() => (composing.current = true)}
        onCompositionEnd={(e) => {
          composing.current = false;
          commit(e.currentTarget.value);
        }}
        onChange={(e) => {
          setDraft(e.target.value);
          if (!composing.current) commit(e.target.value);
        }}
      />
      {needsHan && (
        <p className="mt-1 text-xs text-bad" role="status">
          Type a Chinese character (use a pinyin keyboard), or draw it.
        </p>
      )}
    </div>
  );
}

function QuestionItem({
  q,
  number,
  options,
  answers,
  locked,
  showFeedback,
  showPinyin = true,
  onAnswer,
  onCheck,
}: Omit<SectionProps, 'skill' | 'paper'> & { q: Question; number: number; options: Option[] }) {
  const [drawing, setDrawing] = useState(false);
  const pinyinVisible = showPinyin || q.taskType === 'writing-2-character';
  const answer = answers[q.id];
  const isLocked = locked.has(q.id);
  const reveal = showFeedback && isLocked;
  const correct = isCorrect(q, answer);

  return (
    <li className="border-t border-line pt-5 first:border-0 first:pt-0" data-testid={`q-${q.id}`}>
      <div className="flex gap-3">
        <span className="mt-1 flex h-7 min-w-7 items-center justify-center rounded-full bg-blush px-1.5 text-xs font-semibold text-rose">{number}</span>
        <div className="flex-1 space-y-3">
          {q.component ? (
            <p className="han text-2xl" lang="zh-CN">
              {[...q.component.word].map((c, i) =>
                i === q.component!.index ? (
                  <span key={i} className="mx-0.5 inline-block rounded border border-dashed border-rose px-1 text-muted">
                    ？{q.component!.shown}
                  </span>
                ) : (
                  <span key={i}>{c}</span>
                ),
              )}{' '}
              <span className="font-sans text-base text-muted">{q.component.pinyin}</span>
            </p>
          ) : (
            <>
              {pinyinVisible && q.pinyin && <p className="text-sm text-muted">{q.pinyin}</p>}
              <p className="han text-2xl leading-relaxed" lang="zh-CN">
                {q.prompt}
              </p>
              {q.question && (
                <p className="han text-lg font-medium" lang="zh-CN">
                  {q.question}
                </p>
              )}
            </>
          )}

          {q.taskType === 'writing-2-character' ? (
            <div className="space-y-2">
              <div className="flex flex-wrap items-start gap-2">
                <CharacterAnswerInput
                  label={`Answer for question ${number}`}
                  value={answer ?? ''}
                  disabled={isLocked}
                  onCommit={(c) => onAnswer?.(q.id, c)}
                />
                {!isLocked && (
                  <button type="button" className="btn-secondary text-sm" onClick={() => setDrawing((d) => !d)}>
                    {drawing ? 'Hide pad' : '✍ Draw it'}
                  </button>
                )}
              </div>
              {drawing && !isLocked && (
                <HandwritingPad
                  size={220}
                  clearOnPick
                  onPick={(c) => {
                    onAnswer?.(q.id, c);
                    setDrawing(false);
                  }}
                />
              )}
            </div>
          ) : (
            <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={`Options for question ${number}`}>
              {options.map((o) => {
                const chosen = answer === o.key;
                const state =
                  reveal && o.key === q.correctAnswer
                    ? 'border-good bg-sage text-ink'
                    : reveal && chosen
                      ? 'border-bad bg-bad/10'
                      : chosen
                        ? 'border-rose bg-rose text-on-rose shadow-[var(--shadow-soft)]'
                        : 'border-line bg-card hover:border-rose/50 hover:bg-blush';
                return (
                  <button
                    key={o.key}
                    type="button"
                    role="radio"
                    aria-checked={chosen}
                    aria-label={`${o.key}: ${optionLabel(o)}`}
                    disabled={isLocked}
                    onClick={() => onAnswer?.(q.id, o.key)}
                    className={`choice han min-w-12 ${state} disabled:cursor-default`}
                  >
                    <span className="font-sans font-semibold">{o.key}</span>
                    {q.options && <span className="ml-1.5 text-lg">{o.text}</span>}
                    {o.image && (
                      // A small copy of the picture, so it can be compared without scrolling back up.
                      <img src={assetUrl(mediaUrlPath(o.image))} alt="" aria-hidden className="ml-2 inline-block h-8 w-11 rounded-md object-cover align-middle" />
                    )}
                  </button>
                );
              })}
            </div>
          )}

          {onCheck && !isLocked && (
            <button type="button" className="btn-secondary text-sm" disabled={!answer} onClick={() => onCheck(q)}>
              Check
            </button>
          )}

          {reveal && <Feedback q={q} answer={answer} correct={correct} />}
        </div>
      </div>
    </li>
  );
}

export function Feedback({ q, answer, correct }: { q: Question; answer?: string; correct: boolean }) {
  return (
    <div className={`flex gap-3 rounded-2xl p-4 text-sm ${correct ? 'bg-sage' : 'bg-bad/10'}`} data-testid="feedback">
      <span
        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-sm font-bold ${correct ? 'bg-good text-card' : 'bg-bad text-card'}`}
        aria-hidden
      >
        {correct ? '✓' : '✗'}
      </span>
      <div>
        <p className="font-medium">{correct ? 'Correct' : `${answer ? `You chose ${answer}.` : 'Not answered.'} Answer: ${q.correctAnswer}`}</p>
        <p className="mt-1 leading-relaxed">{q.explanation}</p>
      </div>
    </div>
  );
}
